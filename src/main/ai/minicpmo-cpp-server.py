"""
Acestes Local Full-Duplex Omni Server backed by OpenBMB's C++ CUDA `llama.cpp-omni` (`llama-server.exe`).

Speaks the OpenAI-Realtime-compatible WebSocket protocol on `/v1/realtime`:
  - Spawns and manages OpenBMB's native C++ CUDA `llama-server.exe` on `127.0.0.1:19080`
    (F16 SigLip2 Vision + F16 Whisper Audio + Q6_K/Q4_K_M Qwen3-8B LLM + F16 CosyVoice2 TTS + C++ Token2Wav)
  - Streams 16 kHz mic PCM16 + diff-gated desktop frames into `/v1/stream/prefill` + `/v1/stream/decode` (SSE)
  - Concurrently polls async C++ Token2Wav chunks (`tts_wav/wav_*.wav`) every 35 ms and streams 24 kHz PCM16 audio
  - Parses optional inline desktop action tags into `response.function_call_arguments.done` tool calls
"""

import argparse
import asyncio
import atexit
import base64
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from collections import deque

import numpy as np
import requests
import soundfile as sf
import websockets
from PIL import Image

NO_PROXY = {'http': None, 'https': None}

_TOOL_CALL_RE = re.compile(r'<tool_call>\s*(\{.*?\})\s*</tool_call>', re.DOTALL)

# OpenBMB's exact native English duplex prompt (`english_call.yaml` + `cpp_backend.py`):
# zero hardcoded action examples, zero parroting, pure full-duplex voice + live screen vision.
VOICE_CLONE_PROMPT = (
    '<|im_start|>system\n'
    'Streaming Duplex Conversation! Replicate the tone and style from the input audio.\n'
    '<|audio_start|>'
)
ASSISTANT_PROMPT = (
    '<|audio_end|>'
    'Your task is to be a helpful assistant using this voice pattern. '
    'Please answer the user\'s questions seriously and in a high quality. '
    'Please chat with the user in a high naturalness style. '
    'You are in duplex mode, where you can listen and speak at the same time, and you can also see the user\'s screen.'
    '<|im_end|>\n'
)


def strip_visible_tags(text):
    s = _TOOL_CALL_RE.sub('', str(text or ''))
    return re.sub(r'\s+', ' ', s).strip()


def parse_tool_calls(text):
    """Parse structured `<tool_call>{"name": ..., "arguments": {...}}</tool_call>` blocks (for fine-tuned models)."""
    calls = []
    for match in _TOOL_CALL_RE.finditer(str(text or '')):
        try:
            obj = json.loads(match.group(1))
            name = str(obj.get('name') or '').strip()
            args = obj.get('arguments') if isinstance(obj.get('arguments'), dict) else {}
            if name:
                calls.append((name, args))
        except Exception:
            continue
    return calls


def downsample_24k_to_16k(int16_pcm):
    if int16_pcm.size == 0:
        return np.zeros(0, dtype=np.float32)
    floats = int16_pcm.astype(np.float32) / 32768.0
    n_out = max(1, (floats.size * 2) // 3)
    xp = np.linspace(0.0, floats.size - 1, floats.size, dtype=np.float32)
    x = np.linspace(0.0, floats.size - 1, n_out, dtype=np.float32)
    return np.interp(x, xp, floats).astype(np.float32)


def float32_to_pcm16_b64(arr):
    if arr is None or arr.size == 0:
        return ''
    arr = np.asarray(arr, dtype=np.float32).reshape(-1)
    clipped = np.clip(arr, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype('<i2')
    return base64.b64encode(pcm16.tobytes()).decode('ascii')


def pick_llm_gguf(model_dir, preferred=''):
    if preferred:
        cand = os.path.join(model_dir, preferred) if not os.path.isabs(preferred) else preferred
        if os.path.exists(cand):
            return cand
    for name in (
        'MiniCPM-o-4_5-Q6_K.gguf',
        'MiniCPM-o-4_5-Q8_0.gguf',
        'MiniCPM-o-4_5-Q5_K_M.gguf',
        'MiniCPM-o-4_5-Q4_K_M.gguf',
        'MiniCPM-o-4_5-F16.gguf',
    ):
        cand = os.path.join(model_dir, name)
        if os.path.exists(cand):
            return cand
    if os.path.isdir(model_dir):
        for fn in sorted(os.listdir(model_dir)):
            if fn.endswith('.gguf') and 'audio' not in fn.lower() and 'vision' not in fn.lower() and 'tts' not in fn.lower():
                return os.path.join(model_dir, fn)
    raise FileNotFoundError(f'No MiniCPM-o-4_5 LLM GGUF found in {model_dir}')


class LlamaOmniBackend:
    """Manages OpenBMB's native C++ CUDA llama-server.exe process and HTTP omni duplex endpoints."""

    def __init__(self, bin_dir, model_dir, ref_audio_path='', cpp_port=19080, ctx_size=8192, n_gpu_layers=99, llm_model=''):
        self.bin_dir = bin_dir
        self.model_dir = model_dir
        self.ref_audio_path = ref_audio_path
        self.cpp_port = int(cpp_port)
        self.ctx_size = int(ctx_size)
        self.n_gpu_layers = int(n_gpu_layers)
        self.llm_path = pick_llm_gguf(model_dir, llm_model)
        self.base_url = f'http://127.0.0.1:{self.cpp_port}'
        self.output_dir = os.path.join(os.path.dirname(os.path.abspath(bin_dir)), f'output_{self.cpp_port}')
        self.temp_dir = tempfile.mkdtemp(prefix='acestes_omni_cpp_')
        self.proc = None
        self.http = requests.Session()
        self.http.trust_env = False
        self.sent_wavs = set()
        self.is_warm = False
        self.chunk_cnt = 0
        self.last_break_time = 0.0

    def _server_exe(self):
        exe = os.path.join(self.bin_dir, 'llama-server.exe' if os.name == 'nt' else 'llama-server')
        if not os.path.exists(exe):
            raise FileNotFoundError(f'llama-server binary not found: {exe}')
        return exe

    def _reset_output_dir(self):
        shutil.rmtree(self.output_dir, ignore_errors=True)
        os.makedirs(os.path.join(self.output_dir, 'tts_wav'), exist_ok=True)
        os.makedirs(os.path.join(self.output_dir, 'tts_txt'), exist_ok=True)
        os.makedirs(os.path.join(self.output_dir, 'llm_debug'), exist_ok=True)
        self.sent_wavs.clear()
        self.chunk_cnt = 0

    def stop(self):
        proc = self.proc
        self.proc = None
        self.is_warm = False
        if proc is not None:
            try:
                if proc.poll() is None:
                    proc.terminate()
                    try:
                        proc.wait(timeout=4)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait(timeout=3)
            except Exception:
                pass
            print('[Info] llama-server stopped', flush=True)

    def start_and_init(self):
        t0 = time.time()
        self.stop()
        self._reset_output_dir()
        exe = self._server_exe()
        cmd = [
            exe,
            '--host', '127.0.0.1',
            '--port', str(self.cpp_port),
            '--model', self.llm_path,
            '--ctx-size', str(self.ctx_size),
            '--n-gpu-layers', str(self.n_gpu_layers),
            '--repeat-penalty', '1.05',
            '--temp', '0.7',
        ]
        print(f'[Stage] loading {os.path.basename(self.llm_path)} via llama.cpp-omni CUDA', flush=True)
        creationflags = getattr(subprocess, 'CREATE_NO_WINDOW', 0) if os.name == 'nt' else 0
        self.proc = subprocess.Popen(
            cmd,
            cwd=self.bin_dir,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            bufsize=1,
            encoding='utf-8',
            errors='replace',
            creationflags=creationflags,
        )

        def _drain_logs():
            try:
                for line in self.proc.stdout:
                    s = line.rstrip()
                    if 'tts_output_chunk_' in s or 'no valid WAV files to merge' in s:
                        continue
                    if any(k in s for k in ('ggml_cuda', 'omni_init', 'ERROR', 'error', 'failed', 'T2W', 'loaded', 'listening')):
                        print(f'[CPP] {s}', flush=True)
            except Exception:
                pass

        threading.Thread(target=_drain_logs, daemon=True).start()

        # Poll /health until ready (never poll /health once streaming starts!)
        ready = False
        for _ in range(180):
            if self.proc.poll() is not None:
                raise RuntimeError(f'llama-server exited early with code {self.proc.returncode}')
            try:
                r = self.http.get(f'{self.base_url}/health', timeout=2.0, proxies=NO_PROXY)
                if r.status_code == 200:
                    ready = True
                    break
            except Exception:
                pass
            time.sleep(0.5)
        if not ready:
            self.stop()
            raise RuntimeError('llama-server health timeout (90s)')
        print(f'[Stage] model_loaded in {time.time() - t0:.1f}s', flush=True)

        print('[Stage] init_tts initializing llama.cpp-omni full-duplex (VPM + APM + TTS + Token2Wav)...', flush=True)
        req_body = {
            'media_type': 2,
            'use_tts': True,
            'duplex_mode': True,
            'model_dir': self.model_dir,
            'tts_bin_dir': os.path.join(self.model_dir, 'tts'),
            'tts_gpu_layers': 100,
            'token2wav_device': 'gpu:0',
            'output_dir': self.output_dir,
            'voice_clone_prompt': VOICE_CLONE_PROMPT,
            'assistant_prompt': ASSISTANT_PROMPT,
        }
        if self.ref_audio_path and os.path.exists(self.ref_audio_path):
            req_body['voice_audio'] = self.ref_audio_path

        t_init = time.time()
        r = self.http.post(f'{self.base_url}/v1/stream/omni_init', json=req_body, timeout=180.0, proxies=NO_PROXY)
        if r.status_code != 200:
            raise RuntimeError(f'omni_init failed ({r.status_code}): {r.text[:400]}')
        self.chunk_cnt = 0
        # Run 1 silent warmup tick (1s silence + 448px frame) so CUDA vision/audio/LLM kernels
        # are already compiled before [Stage] ready (avoids a 9s cold stall on the user's first word).
        try:
            warm_img = Image.new('RGB', (448, 252), (24, 24, 28))
            _, w_pre_ms, _ = self.prefill_chunk(np.zeros(16000, dtype=np.float32), warm_img)
            w_dec = self.decode_chunk(length_penalty=1.1)
            print(f'[Info] CUDA warmup tick done (prefill={w_pre_ms:.0f}ms decode={w_dec.get("ms", 0):.0f}ms)', flush=True)
        except Exception as exc:
            print(f'[Warn] warmup tick skipped: {exc}', flush=True)
        self.is_warm = True
        print(f'[Info] llama.cpp-omni duplex ready in {time.time() - t_init:.2f}s (total {time.time() - t0:.1f}s)', flush=True)

    def send_break(self):
        self.last_break_time = time.time()
        if self.proc is None or self.proc.poll() is not None:
            return
        try:
            self.http.post(
                f'{self.base_url}/v1/stream/break',
                json={'reason': 'session_end'},
                timeout=8.0,
                proxies=NO_PROXY,
            )
        except Exception:
            pass

    def prefill_chunk(self, audio_16k, pil_image=None, extra_text=''):
        cnt = self.chunk_cnt
        self.chunk_cnt += 1
        audio_path = os.path.join(self.temp_dir, f'a_{cnt}.wav')
        arr = np.asarray(audio_16k, dtype=np.float32)
        if arr.size < 1600:
            arr = np.pad(arr, (0, 1600 - arr.size), mode='constant')
        sf.write(audio_path, np.clip(arr, -1.0, 1.0), 16000, format='WAV', subtype='PCM_16')

        img_path = ''
        if pil_image is not None:
            img_path = os.path.join(self.temp_dir, f'v_{cnt}.png')
            im = pil_image.convert('RGB') if pil_image.mode != 'RGB' else pil_image
            im.save(img_path, format='PNG')

        body = {
            'audio_path_prefix': audio_path,
            'img_path_prefix': img_path,
            'cnt': cnt,
            'max_slice_nums': 1,
        }
        if extra_text:
            body['text'] = extra_text

        t0 = time.perf_counter()
        try:
            r = self.http.post(f'{self.base_url}/v1/stream/prefill', json=body, timeout=30.0, proxies=NO_PROXY)
            ok = (r.status_code == 200)
            if not ok:
                print(f'[Warn] prefill cnt={cnt} HTTP {r.status_code}: {r.text[:200]}', flush=True)
        finally:
            for p in (audio_path, img_path):
                if p and os.path.exists(p):
                    try:
                        os.remove(p)
                    except OSError:
                        pass
        return ok, (time.perf_counter() - t0) * 1000.0, cnt

    def decode_chunk(self, length_penalty=1.1, on_token=None):
        t0 = time.perf_counter()
        is_listen = True
        end_of_turn = False
        pieces = []
        kv_len = 0
        with self.http.post(
            f'{self.base_url}/v1/stream/decode',
            json={'stream': True, 'length_penalty': float(length_penalty)},
            stream=True,
            timeout=120.0,
            proxies=NO_PROXY,
        ) as resp:
            if resp.status_code != 200:
                raise RuntimeError(f'decode HTTP {resp.status_code}: {resp.text[:200]}')
            for raw_line in resp.iter_lines(decode_unicode=True):
                if not raw_line:
                    continue
                line = raw_line.strip()
                if not line.startswith('data: '):
                    continue
                data_str = line[6:]
                if data_str == '[DONE]':
                    break
                try:
                    ev = json.loads(data_str)
                except Exception:
                    continue
                if 'kv_cache_length' in ev:
                    try:
                        kv_len = int(ev['kv_cache_length'] or 0)
                    except Exception:
                        pass
                if 'is_listen' in ev:
                    is_listen = bool(ev['is_listen'])
                if 'end_of_turn' in ev:
                    end_of_turn = bool(ev['end_of_turn'])
                tok = ev.get('content') or ev.get('text') or ''
                if tok:
                    pieces.append(tok)
                    if on_token is not None:
                        on_token(tok)
        return {
            'is_listen': is_listen,
            'end_of_turn': end_of_turn,
            'text': ''.join(pieces),
            'kv_len': kv_len,
            'ms': (time.perf_counter() - t0) * 1000.0,
        }

    def collect_new_wav_pcm16_b64(self):
        """Non-blocking poll for new 24 kHz WAV chunks written by C++ async Token2Wav."""
        tts_dir = os.path.join(self.output_dir, 'tts_wav')
        if not os.path.isdir(tts_dir):
            return []
        try:
            names = [f for f in os.listdir(tts_dir) if f.startswith('wav_') and f.endswith('.wav')]
        except OSError:
            return []
        if not names:
            return []
        names.sort(key=lambda fn: int(re.search(r'wav_(\d+)', fn).group(1)) if re.search(r'wav_(\d+)', fn) else 0)
        out = []
        for fn in names:
            if fn in self.sent_wavs:
                continue
            wp = os.path.join(tts_dir, fn)
            try:
                if os.path.getsize(wp) < 64:
                    continue
                data, sr = sf.read(wp, dtype='float32')
                if data.ndim > 1:
                    data = data.mean(axis=1)
                if data.size == 0:
                    continue
                if sr != 24000 and sr > 0:
                    n_out = int(round(data.size * 24000.0 / sr))
                    data = np.interp(np.linspace(0, data.size - 1, n_out), np.arange(data.size), data).astype(np.float32)
                b64 = float32_to_pcm16_b64(data)
                self.sent_wavs.add(fn)
                if b64:
                    out.append((fn, b64, int(data.size / 24.0)))
            except Exception:
                # File may still be flushing on Windows; retry on next 35 ms tick.
                break
        return out


class CppDuplexGateway:
    def __init__(self, backend):
        self.backend = backend
        self.gpu_lock = asyncio.Lock()
        self.active_closed = None
        self.rewarm_task = None

    async def _background_reinit(self):
        try:
            async with self.gpu_lock:
                if not self.backend.is_warm:
                    await asyncio.to_thread(self.backend.start_and_init)
        except Exception as exc:
            print(f'[Warn] background llama.cpp-omni reinit failed: {exc}', flush=True)

    async def handle_client(self, ws):
        print('[Info] Skydive client connected (llama.cpp-omni C++ CUDA)', flush=True)
        if self.active_closed is not None:
            self.active_closed.set()
        closed = asyncio.Event()
        self.active_closed = closed
        prepared = asyncio.Event()
        audio_ready_evt = asyncio.Event()

        audio_queue = deque()
        audio_samples_ref = [0]
        rx_chunks_ref = [0]
        frame_queue = deque(maxlen=1)
        context_queue = deque(maxlen=6)

        loop = asyncio.get_running_loop()
        call_seq = 0
        turn_raw_buf = ''
        turn_spoken_sent = 0
        turn_emitted_calls = 0
        turn_started = False

        async def _send_tool_call(name, args):
            nonlocal call_seq
            if closed.is_set():
                return
            call_seq += 1
            print(f'[Action] tool={name} args={json.dumps(args)}', flush=True)
            try:
                await ws.send(json.dumps({
                    'type': 'response.function_call_arguments.done',
                    'call_id': f'cpp_{call_seq}',
                    'name': name,
                    'arguments': json.dumps(args),
                }))
            except Exception:
                pass

        try:
            async with self.gpu_lock:
                if not self.backend.is_warm or self.backend.proc is None or self.backend.proc.poll() is not None:
                    await asyncio.to_thread(self.backend.start_and_init)
                self.backend.is_warm = False
            prepared.set()
            await ws.send(json.dumps({
                'type': 'session.created',
                'session': {'model': f'llama.cpp-omni/{os.path.basename(self.backend.llm_path)}'},
            }))
        except Exception as exc:
            print(f'[Error] llama.cpp-omni init failed: {exc}', flush=True)
            traceback.print_exc()
            try:
                await ws.send(json.dumps({'type': 'error', 'error': {'message': str(exc)}}))
            except Exception:
                pass
            return

        async def recv_loop():
            try:
                async for raw in ws:
                    try:
                        msg = json.loads(raw)
                    except Exception:
                        continue
                    mtype = msg.get('type', '')
                    if mtype == 'session.update':
                        await ws.send(json.dumps({'type': 'session.updated'}))
                    elif mtype == 'input_audio_buffer.append':
                        b64 = msg.get('audio') or ''
                        if b64:
                            pcm_in = np.frombuffer(base64.b64decode(b64), dtype='<i2')
                            sr = int(msg.get('sample_rate') or 24000)
                            f16 = (pcm_in.astype(np.float32) / 32768.0) if sr == 16000 else downsample_24k_to_16k(pcm_in)
                            if f16.size > 0:
                                audio_queue.append(f16)
                                audio_samples_ref[0] += f16.size
                                rx_chunks_ref[0] += 1
                                while audio_samples_ref[0] > 40000 and len(audio_queue) > 1:
                                    dropped = audio_queue.popleft()
                                    audio_samples_ref[0] -= dropped.size
                                if audio_samples_ref[0] >= 16000:
                                    audio_ready_evt.set()
                    elif mtype == 'conversation.item.create':
                        item = msg.get('item') or {}
                        if item.get('type') == 'function_call_output':
                            raw_out = item.get('output') or ''
                            print(f'[ActionResult] {str(raw_out)[:160]}', flush=True)
                            continue
                        for part in item.get('content') or []:
                            ptype = part.get('type')
                            if ptype == 'input_image':
                                img_url = part.get('image_url') or ''
                                if 'base64,' in img_url:
                                    b64 = img_url.split('base64,', 1)[1]
                                    try:
                                        img = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB')
                                        # Single native SigLip2 tile (<=448px) cuts vision prefill from ~420ms to ~120ms!
                                        if max(img.size) > 448:
                                            img.thumbnail((448, 448), Image.Resampling.BILINEAR)
                                        frame_queue.append(img)
                                    except Exception:
                                        pass
                            elif ptype == 'input_text' and part.get('text'):
                                context_queue.append(str(part['text']))
            except websockets.exceptions.ConnectionClosed:
                pass
            except Exception as exc:
                print(f'[Error] recv_loop failed: {exc}', flush=True)
            finally:
                closed.set()

        def pop_audio_1s():
            target = 16000
            if audio_samples_ref[0] <= 0:
                return np.zeros(target, dtype=np.float32)
            chunks = []
            got = 0
            while audio_queue and got < target:
                c = audio_queue.popleft()
                need = target - got
                if c.size <= need:
                    chunks.append(c)
                    got += c.size
                else:
                    chunks.append(c[:need])
                    audio_queue.appendleft(c[need:])
                    got += need
            audio_samples_ref[0] = max(0, audio_samples_ref[0] - got)
            out = np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)
            if out.size < target:
                out = np.pad(out, (0, target - out.size), mode='constant')
            return out.astype(np.float32)

        async def wav_poll_loop():
            await prepared.wait()
            while not closed.is_set():
                try:
                    chunks = await asyncio.to_thread(self.backend.collect_new_wav_pcm16_b64)
                    for fn, b64, dur_ms in chunks:
                        if closed.is_set():
                            break
                        await ws.send(json.dumps({
                            'type': 'response.audio.delta',
                            'delta': b64,
                        }))
                        print(f'[WAV] streamed {fn} ({dur_ms}ms)', flush=True)
                except websockets.exceptions.ConnectionClosed:
                    break
                except Exception as exc:
                    print(f'[Warn] wav_poll error: {exc}', flush=True)
                await asyncio.sleep(0.035)

        async def duplex_loop():
            nonlocal turn_raw_buf, turn_spoken_sent, turn_emitted_calls, turn_started
            await prepared.wait()
            tick = 0
            while not closed.is_set():
                t_loop = time.time()
                if audio_samples_ref[0] < 16000:
                    audio_ready_evt.clear()
                    try:
                        await asyncio.wait_for(audio_ready_evt.wait(), timeout=0.98)
                    except asyncio.TimeoutError:
                        pass
                if closed.is_set():
                    break

                chunk_16k = pop_audio_1s()
                rx_now = rx_chunks_ref[0]
                rx_chunks_ref[0] = 0
                rms = float(np.sqrt(np.mean(chunk_16k * chunk_16k))) if chunk_16k.size else 0.0
                img = frame_queue.pop() if frame_queue else None
                extra_txt = ' '.join(context_queue) if context_queue else ''
                context_queue.clear()

                def _step():
                    pre_ok, pre_ms, cnt = self.backend.prefill_chunk(chunk_16k, img, extra_txt)
                    dec = self.backend.decode_chunk(length_penalty=1.1)
                    return pre_ok, pre_ms, cnt, dec

                try:
                    async with self.gpu_lock:
                        pre_ok, pre_ms, cnt, dec = await asyncio.to_thread(_step)
                except Exception as exc:
                    print(f'[Error] cpp duplex step failed: {exc}', flush=True)
                    try:
                        await ws.send(json.dumps({'type': 'error', 'error': {'message': str(exc)}}))
                    except Exception:
                        pass
                    await asyncio.sleep(0.5)
                    continue

                tick += 1
                is_listen = bool(dec.get('is_listen', True))
                end_of_turn = bool(dec.get('end_of_turn', False))
                raw_text = str(dec.get('text') or '')
                kv_len = int(dec.get('kv_len') or 0)
                gen_ms = float(dec.get('ms') or 0.0)
                print(
                    f'[Tick {tick} cnt={cnt}] rx={rx_now} rms={rms:.4f} img={1 if img else 0} '
                    f'pre_ok={pre_ok} listen={is_listen} eot={end_of_turn} kv={kv_len} '
                    f'prefill={pre_ms:.0f}ms decode={gen_ms:.0f}ms text={raw_text!r}',
                    flush=True,
                )

                if not is_listen and raw_text:
                    if not turn_started:
                        turn_started = True
                        await ws.send(json.dumps({'type': 'response.created'}))
                    turn_raw_buf += raw_text
                    all_calls = parse_tool_calls(turn_raw_buf)
                    if len(all_calls) > turn_emitted_calls:
                        new_calls = all_calls[turn_emitted_calls:]
                        turn_emitted_calls = len(all_calls)
                        for name, args in new_calls:
                            await _send_tool_call(name, args)
                    clean_full = strip_visible_tags(turn_raw_buf)
                    if len(clean_full) > turn_spoken_sent:
                        delta = clean_full[turn_spoken_sent:]
                        turn_spoken_sent = len(clean_full)
                        await ws.send(json.dumps({
                            'type': 'response.audio_transcript.delta',
                            'delta': delta,
                        }))

                # Note: llama-server.exe sets end_of_turn=True per chunk even mid-sentence;
                # only close the turn when llama-server switches back to listening (`is_listen=True`).
                if turn_started and is_listen:
                    turn_raw_buf = ''
                    turn_spoken_sent = 0
                    turn_emitted_calls = 0
                    turn_started = False

                spent = time.time() - t_loop
                if spent < 0.05:
                    await asyncio.sleep(0.05 - spent)

        try:
            await asyncio.gather(recv_loop(), duplex_loop(), wav_poll_loop(), return_exceptions=True)
        finally:
            print('[Info] Skydive client disconnected', flush=True)
            if self.active_closed is closed:
                self.active_closed = None
                await asyncio.to_thread(self.backend.send_break)
                self.rewarm_task = asyncio.create_task(self._background_reinit())


class _TeeStream:
    def __init__(self, orig, path):
        self._orig = orig
        self._file = open(path, 'a', encoding='utf-8', buffering=1)

    def write(self, data):
        try:
            self._orig.write(data)
        except Exception:
            pass
        try:
            self._file.write(data)
        except Exception:
            pass
        return len(data)

    def flush(self):
        try:
            self._orig.flush()
        except Exception:
            pass
        try:
            self._file.flush()
        except Exception:
            pass


async def serve(args):
    backend = LlamaOmniBackend(
        bin_dir=args.bin_dir,
        model_dir=args.model_dir,
        ref_audio_path=args.ref_audio,
        cpp_port=args.cpp_port,
        ctx_size=args.ctx_size,
        n_gpu_layers=args.ngl,
        llm_model=args.llm_model,
    )
    atexit.register(backend.stop)
    await asyncio.to_thread(backend.start_and_init)
    gw = CppDuplexGateway(backend)
    print(f'[Stage] ready ws://{args.host}:{args.port}/v1/realtime', flush=True)
    async with websockets.serve(
        gw.handle_client,
        args.host,
        args.port,
        max_size=16 * 1024 * 1024,
        ping_interval=20,
        ping_timeout=20,
    ):
        await asyncio.Future()


def main():
    default_base = os.path.join(os.environ.get('APPDATA', ''), 'acestes-agent', 'minicpmo-cpp')
    parser = argparse.ArgumentParser(description='Acestes MiniCPM-o 4.5 C++ CUDA Duplex Bridge (llama.cpp-omni)')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8999)
    parser.add_argument('--cpp-port', type=int, default=19080)
    parser.add_argument('--bin-dir', default=os.path.join(default_base, 'bin'))
    parser.add_argument('--model-dir', default=os.path.join(default_base, 'models'))
    parser.add_argument('--llm-model', default='')
    parser.add_argument('--ref-audio', default=os.path.join(default_base, 'ref_en_dlc_1.wav'))
    parser.add_argument('--ctx-size', type=int, default=8192)
    parser.add_argument('--ngl', type=int, default=99)
    args = parser.parse_args()

    os.makedirs(args.bin_dir, exist_ok=True)
    log_dir = os.path.dirname(os.path.abspath(args.bin_dir))
    pid_path = os.path.join(log_dir, 'server.pid')
    try:
        with open(pid_path, 'w', encoding='utf-8') as f:
            f.write(str(os.getpid()))
        def _rm_pid():
            try:
                if os.path.exists(pid_path) and open(pid_path, encoding='utf-8').read().strip() == str(os.getpid()):
                    os.remove(pid_path)
            except Exception:
                pass
        atexit.register(_rm_pid)
    except Exception:
        pass
    try:
        log_path = os.path.join(log_dir, 'server.log')
        with open(log_path, 'w', encoding='utf-8') as f:
            f.write(f'=== MiniCPM-o llama.cpp-omni bridge start pid={os.getpid()} ===\n')
        sys.stdout = _TeeStream(sys.stdout, log_path)
        sys.stderr = _TeeStream(sys.stderr, log_path)
    except Exception:
        pass

    asyncio.run(serve(args))


if __name__ == '__main__':
    main()
