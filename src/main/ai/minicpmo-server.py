"""
Acestes Local Full-Duplex Omni Server for openbmb/MiniCPM-o-4_5.

Speaks the OpenAI-Realtime-compatible WebSocket protocol on `/v1/realtime`:
  - Receives 24 kHz mono PCM16 mic audio (`input_audio_buffer.append`) -> downsamples to 16 kHz float32
  - Receives up to 4 FPS live desktop JPEG frames (`conversation.item.create` with `input_image`)
  - Runs MiniCPMODuplex (`streaming_prefill` + `streaming_generate`) continuously on CUDA
  - Streams 24 kHz PCM16 voice audio (`response.audio.delta`) + text (`response.audio_transcript.delta`)
  - Parses inline action directives into native `response.function_call_arguments.done` tool calls
    so Acestes Buddy executes Tier-1 fast reflexes and Tier-2 background agent delegation live.
"""

import argparse
import asyncio
import atexit
import base64
import gc
import io
import json
import os
import re
import subprocess
import sys
import time
import traceback
from collections import deque

import librosa
import numpy as np
import torch
import websockets
from huggingface_hub import hf_hub_download
from PIL import Image
from transformers import AutoModel, AutoTokenizer, BitsAndBytesConfig

ACTION_PATTERNS = [
    (re.compile(r'\[CLICK:\s*(\d+)\s*,\s*(\d+)(?:\s*:\s*([^\]]+))?\]', re.IGNORECASE), 'click_screen'),
    (re.compile(r'\[TYPE:\s*([^\]]+)\]', re.IGNORECASE), 'type_text'),
    (re.compile(r'\[KEYS:\s*([^\]]+)\]', re.IGNORECASE), 'press_keys'),
    (re.compile(r'\[SCROLL:\s*(up|down)(?:\s*,\s*(\d+))?\]', re.IGNORECASE), 'scroll_screen'),
    (re.compile(r'\[OPEN:\s*([^\]]+)\]', re.IGNORECASE), 'open_app'),
    (re.compile(r'\[DRAW:\s*(circle|highlight|arrow|underline)\s*:\s*(\d+)\s*,\s*(\d+)(?:\s*:\s*([^\]]+))?\]', re.IGNORECASE), 'draw_on_screen'),
    (re.compile(r'\[AGENT:\s*([^\]]+)\]', re.IGNORECASE), 'delegate_to_agent'),
    (re.compile(r'\[STEER:\s*([^\]]+)\]', re.IGNORECASE), 'steer_agent'),
    (re.compile(r'\[STOP\]', re.IGNORECASE), 'stop_agent'),
]


def parse_action_tags(text):
    """Extract optional inline Skydive tool tags emitted by MiniCPM-o into structured tool calls."""
    calls = []
    clean = text
    for pattern, name in ACTION_PATTERNS:
        for match in pattern.finditer(text):
            if name == 'click_screen':
                args = {'x': int(match.group(1)), 'y': int(match.group(2))}
                if match.group(3):
                    args['label'] = match.group(3).strip()
            elif name == 'type_text':
                args = {'text': match.group(1).strip()}
            elif name == 'press_keys':
                args = {'keys': match.group(1).strip()}
            elif name == 'scroll_screen':
                args = {'direction': match.group(1).lower(), 'amount': int(match.group(2) or 4)}
            elif name == 'open_app':
                args = {'name': match.group(1).strip()}
            elif name == 'draw_on_screen':
                args = {'kind': match.group(1).lower(), 'x': int(match.group(2)), 'y': int(match.group(3))}
                if match.group(4):
                    args['label'] = match.group(4).strip()
            elif name == 'delegate_to_agent':
                args = {'task': match.group(1).strip()}
            elif name == 'steer_agent':
                args = {'note': match.group(1).strip()}
            else:
                args = {}
            calls.append((name, args))
        clean = pattern.sub('', clean)
    return clean.strip(), calls


def downsample_24k_to_16k(int16_pcm):
    """Fast linear 24 kHz -> 16 kHz resampling (3:2 ratio) returning float32 in [-1, 1]."""
    if int16_pcm.size == 0:
        return np.zeros(0, dtype=np.float32)
    floats = int16_pcm.astype(np.float32) / 32768.0
    n_out = max(1, (floats.size * 2) // 3)
    xp = np.linspace(0.0, floats.size - 1, floats.size, dtype=np.float32)
    x = np.linspace(0.0, floats.size - 1, n_out, dtype=np.float32)
    return np.interp(x, xp, floats).astype(np.float32)


def float32_to_pcm16_b64(waveform):
    """Convert 24 kHz float32 audio waveform to base64 signed 16-bit LE PCM."""
    if waveform is None:
        return ''
    if isinstance(waveform, torch.Tensor):
        waveform = waveform.detach().cpu().float().numpy()
    arr = np.asarray(waveform, dtype=np.float32).reshape(-1)
    if arr.size == 0:
        return ''
    clipped = np.clip(arr, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype('<i2')
    return base64.b64encode(pcm16.tobytes()).decode('ascii')


def ensure_english_ref_audio(model_id):
    """Ensure a clean 16 kHz English reference voice WAV so MiniCPM-o never anchors on Chinese."""
    en_wav = os.path.join(os.getcwd(), 'en_ref_audio.wav')
    if not os.path.exists(en_wav) or os.path.getsize(en_wav) < 16000:
        if sys.platform == 'win32':
            try:
                ps = (
                    'Add-Type -AssemblyName System.Speech; '
                    '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; '
                    '$v = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like "en-*" } | Select-Object -First 1; '
                    'if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }; '
                    '$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, '
                    '[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, '
                    '[System.Speech.AudioFormat.AudioChannel]::Mono); '
                    f'$s.SetOutputToWaveFile("{en_wav}", $f); '
                    '$s.Speak("Hello, I am Acestes, your live desktop voice assistant. How can I help you today?"); '
                    '$s.Dispose()'
                )
                subprocess.run(['powershell', '-NoProfile', '-Command', ps], check=True, timeout=15)
                print(f'[Info] generated English reference voice: {en_wav}', flush=True)
            except Exception as exc:
                print(f'[Warn] could not generate English reference audio: {exc}', flush=True)
    if os.path.exists(en_wav) and os.path.getsize(en_wav) >= 16000:
        try:
            ref_audio, _ = librosa.load(en_wav, sr=16000, mono=True)
            return en_wav, ref_audio
        except Exception as exc:
            print(f'[Warn] could not read English reference audio: {exc}', flush=True)
    try:
        ref_wav_path = hf_hub_download(model_id, 'assets/HT_ref_audio.wav')
        ref_audio, _ = librosa.load(ref_wav_path, sr=16000, mono=True)
        return ref_wav_path, ref_audio
    except Exception as exc:
        print(f'[Warn] could not load default reference audio: {exc}', flush=True)
        return None, None


def load_minicpmo(model_id, quant_mode='4bit', device='cuda'):
    print(f'[Stage] loading {model_id} (quant={quant_mode}, device={device})', flush=True)
    if device == 'cuda' and torch.cuda.is_available():
        try:
            # Cap PyTorch CUDA allocations to dedicated VRAM (~80% of physical GPU) so
            # Windows WDDM never spills tensors into slow Shared GPU Memory (system RAM).
            torch.cuda.set_per_process_memory_fraction(0.80, 0)
        except Exception as exc:
            print(f'[Warn] set_per_process_memory_fraction failed: {exc}', flush=True)

    kwargs = {
        'trust_remote_code': True,
        'attn_implementation': 'sdpa',
        'init_vision': True,
        'init_audio': True,
        'init_tts': True,
    }
    if device == 'cuda' and torch.cuda.is_available():
        if quant_mode == '4bit':
            kwargs['quantization_config'] = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_compute_dtype=torch.bfloat16,
                bnb_4bit_use_double_quant=True,
                bnb_4bit_quant_type='nf4',
                # Keep only small projection/audio heads unquantized; quantizing vpm, apm,
                # and tts.model.layers saves ~2.5-3 GB VRAM so the whole server stays in
                # dedicated GPU memory with generous headroom.
                llm_int8_skip_modules=[
                    'resampler',
                    'audio_projection_layer',
                    'audio_avg_pooler',
                    'lm_head',
                    'head_code',
                    'projector_spk',
                    'projector_semantic',
                    'emb_code',
                    'emb_text',
                ],
            )
            kwargs['device_map'] = {'': 0}
            kwargs['torch_dtype'] = torch.bfloat16
        elif quant_mode == '8bit':
            kwargs['quantization_config'] = BitsAndBytesConfig(
                load_in_8bit=True,
                llm_int8_skip_modules=[
                    'vpm',
                    'apm',
                    'resampler',
                    'audio_projection_layer',
                    'audio_avg_pooler',
                    'tts',
                    'lm_head',
                ],
            )
            kwargs['device_map'] = {'': 0}
            kwargs['torch_dtype'] = torch.bfloat16
        else:
            kwargs['torch_dtype'] = torch.bfloat16
    else:
        kwargs['torch_dtype'] = torch.float32

    t0 = time.time()
    model = AutoModel.from_pretrained(model_id, **kwargs)
    if device == 'cuda' and torch.cuda.is_available() and 'device_map' not in kwargs:
        model = model.to('cuda')
    model = model.eval()
    tokenizer = AutoTokenizer.from_pretrained(model_id, trust_remote_code=True)
    print(f'[Stage] model_loaded in {time.time() - t0:.1f}s', flush=True)

    print('[Stage] init_tts initializing CosyVoice2 streaming duplex...', flush=True)
    duplex = model.as_duplex(
        device='cuda' if (device == 'cuda' and torch.cuda.is_available()) else 'cpu',
        generate_audio=True,
        enable_float16=False,
        n_timesteps=6,
        force_listen_count=2,
        sliding_window_mode='basic',
        basic_window_high_tokens=2400,
        basic_window_low_tokens=1600,
        max_new_speak_tokens_per_chunk=14,
    )

    ref_wav_path, ref_audio = ensure_english_ref_audio(model_id)
    if ref_wav_path:
        print(f'[Info] loaded reference voice: {ref_wav_path}', flush=True)

    if torch.cuda.is_available():
        alloc_gb = torch.cuda.memory_allocated() / (1024 ** 3)
        res_gb = torch.cuda.memory_reserved() / (1024 ** 3)
        print(f'[Info] VRAM allocated={alloc_gb:.2f} GB reserved={res_gb:.2f} GB', flush=True)

    return duplex, tokenizer, ref_wav_path, ref_audio


DEFAULT_SYSTEM_PROMPT = (
    'You are Acestes, a helpful, natural live desktop voice and vision assistant watching the user screen in real time. '
    'Always speak ONLY in plain, concise English (one or two short sentences). '
    'Stay completely silent and listen until the user speaks to you.'
)


class DuplexServer:
    def __init__(self, duplex, ref_wav_path, ref_audio, max_fps=4):
        self.duplex = duplex
        self.ref_wav_path = ref_wav_path
        self.ref_audio = ref_audio
        self.max_fps = max(1, min(5, int(max_fps)))
        self.gpu_lock = asyncio.Lock()
        self.is_warm = False
        self.active_closed = None
        self.rewarm_task = None

    def prepare_sync(self, prompt_text=DEFAULT_SYSTEM_PROMPT):
        t_p = time.time()
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        self.duplex.prepare(
            prefix_system_prompt=prompt_text,
            ref_audio=self.ref_audio,
            prompt_wav_path=self.ref_wav_path,
        )
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        self.is_warm = True
        vram_info = ''
        if torch.cuda.is_available():
            alloc_gb = torch.cuda.memory_allocated() / (1024 ** 3)
            res_gb = torch.cuda.memory_reserved() / (1024 ** 3)
            vram_info = f' (VRAM alloc={alloc_gb:.2f}GB res={res_gb:.2f}GB)'
        print(f'[Info] duplex.prepare ready in {time.time() - t_p:.2f}s{vram_info}', flush=True)

    async def _background_rewarm(self):
        try:
            async with self.gpu_lock:
                if not self.is_warm:
                    await asyncio.to_thread(self.prepare_sync, DEFAULT_SYSTEM_PROMPT)
        except Exception as exc:
            print(f'[Warn] background rewarm failed: {exc}', flush=True)

    async def handle_client(self, ws):
        print('[Info] Skydive client connected', flush=True)
        # Immediately cancel any stale previous client loop so it releases gpu_lock promptly.
        if self.active_closed is not None:
            self.active_closed.set()
        audio_queue = deque()
        audio_samples_ref = [0]
        rx_chunks_ref = [0]
        # Keep only the single freshest diff-gated frame per 1-second tick so SigLip2
        # never bloats VRAM past 12.5 GB or stalls the 16 GB laptop GPU into PCIe paging.
        frame_queue = deque(maxlen=1)
        context_queue = deque(maxlen=8)
        closed = asyncio.Event()
        self.active_closed = closed
        prepared = asyncio.Event()
        call_seq = 0
        turn_text_buf = ''

        # Reuse pre-warmed state for instant 0 ms handshake; reset cleanly if not warm yet.
        try:
            async with self.gpu_lock:
                if not self.is_warm:
                    await asyncio.to_thread(self.prepare_sync, DEFAULT_SYSTEM_PROMPT)
                self.is_warm = False
            prepared.set()
            await ws.send(json.dumps({'type': 'session.created', 'session': {'model': 'openbmb/MiniCPM-o-4_5'}}))
        except Exception as exc:
            print(f'[Error] prepare_session failed: {exc}', flush=True)
            traceback.print_exc()
            try:
                await ws.send(json.dumps({'type': 'error', 'error': {'message': f'prepare failed: {exc}'}}))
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
                            if sr == 16000:
                                f16 = (pcm_in.astype(np.float32) / 32768.0)
                            else:
                                f16 = downsample_24k_to_16k(pcm_in)
                            if f16.size > 0:
                                audio_queue.append(f16)
                                audio_samples_ref[0] += f16.size
                                rx_chunks_ref[0] += 1
                                # Cap buffered audio at 1.5s so we never fall behind live speech!
                                while audio_samples_ref[0] > 24000 and len(audio_queue) > 1:
                                    dropped = audio_queue.popleft()
                                    audio_samples_ref[0] -= dropped.size
                    elif mtype == 'conversation.item.create':
                        item = msg.get('item') or {}
                        for part in item.get('content') or []:
                            ptype = part.get('type')
                            if ptype == 'input_image':
                                img_url = part.get('image_url') or ''
                                if 'base64,' in img_url:
                                    b64 = img_url.split('base64,', 1)[1]
                                    try:
                                        img = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB')
                                        # Resize to <=640px long edge for fast SigLip2 prefill (<120ms) and low VRAM.
                                        if max(img.size) > 640:
                                            img.thumbnail((640, 640), Image.Resampling.BILINEAR)
                                        frame_queue.append(img)
                                    except Exception:
                                        pass
                            elif ptype == 'input_text' and part.get('text'):
                                context_queue.append(str(part['text']))
            except websockets.exceptions.ConnectionClosed:
                pass
            except Exception as exc:
                print(f'[Error] recv_loop failed: {exc}', flush=True)
                traceback.print_exc()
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

        async def duplex_loop():
            nonlocal call_seq, turn_text_buf
            await prepared.wait()

            tick_idx = 0
            while not closed.is_set():
                t_start = time.time()
                # Wait until ~1.0s of audio accumulated or 1.0s elapsed so MiniCPM-o stays locked to its 1 Hz timeline.
                waited = 0.0
                while not closed.is_set() and audio_samples_ref[0] < 16000 and waited < 0.95:
                    await asyncio.sleep(0.05)
                    waited += 0.05
                if closed.is_set():
                    break

                chunk_16k = pop_audio_1s()
                rx_now = rx_chunks_ref[0]
                rx_chunks_ref[0] = 0
                audio_rms = float(np.sqrt(np.mean(chunk_16k * chunk_16k))) if chunk_16k.size else 0.0
                frames = list(frame_queue)
                frame_queue.clear()
                texts = list(context_queue)
                context_queue.clear()

                def _step():
                    t_pre = time.time()
                    pre_res = self.duplex.streaming_prefill(
                        audio_waveform=chunk_16k,
                        frame_list=frames if frames else None,
                        text_list=texts if texts else None,
                        max_slice_nums=1,
                        batch_vision_feed=True,
                    )
                    pre_ms = (time.time() - t_pre) * 1000.0
                    t_gen = time.time()
                    res = self.duplex.streaming_generate(
                        prompt_wav_path=self.ref_wav_path,
                        max_new_speak_tokens_per_chunk=14,
                        temperature=0.6,
                        top_p=0.85,
                    )
                    gen_ms = (time.time() - t_gen) * 1000.0
                    return pre_res, res, pre_ms, gen_ms

                try:
                    async with self.gpu_lock:
                        pre_res, res, pre_ms, gen_ms = await asyncio.to_thread(_step)
                except Exception as exc:
                    print(f'[Error] duplex step failed: {exc}', flush=True)
                    traceback.print_exc()
                    await ws.send(json.dumps({'type': 'error', 'error': {'message': str(exc)}}))
                    await asyncio.sleep(0.5)
                    continue

                tick_idx += 1
                is_listen = bool(res.get('is_listen', True))
                raw_text = str(res.get('text') or '')
                wav = res.get('audio_waveform')
                pre_ok = pre_res.get('success', True) if isinstance(pre_res, dict) else True
                print(
                    f'[Tick {tick_idx}] rx={rx_now} rms={audio_rms:.4f} frames={len(frames)} '
                    f'pre_ok={pre_ok} listen={is_listen} prefill={pre_ms:.0f}ms gen={gen_ms:.0f}ms text={raw_text!r}',
                    flush=True,
                )

                if not is_listen:
                    turn_text_buf += raw_text
                    clean_delta, calls = parse_action_tags(turn_text_buf)
                    if calls:
                        turn_text_buf = clean_delta
                        for name, args in calls:
                            call_seq += 1
                            await ws.send(json.dumps({
                                'type': 'response.function_call_arguments.done',
                                'call_id': f'mcpm_{call_seq}',
                                'name': name,
                                'arguments': json.dumps(args),
                            }))
                    if raw_text:
                        clean_piece, _ = parse_action_tags(raw_text)
                        if clean_piece:
                            await ws.send(json.dumps({
                                'type': 'response.audio_transcript.delta',
                                'delta': clean_piece + ' ',
                            }))
                    audio_b64 = float32_to_pcm16_b64(wav)
                    if audio_b64:
                        await ws.send(json.dumps({
                            'type': 'response.audio.delta',
                            'delta': audio_b64,
                        }))
                elif res.get('end_of_turn'):
                    turn_text_buf = ''

                spent = time.time() - t_start
                if spent < 0.25:
                    await asyncio.sleep(0.25 - spent)

        await asyncio.gather(recv_loop(), duplex_loop(), return_exceptions=True)
        print('[Info] Skydive client disconnected', flush=True)
        # Re-warm in the background while muted so the next unmute connects in 0 ms!
        if self.active_closed is closed:
            self.active_closed = None
            self.rewarm_task = asyncio.create_task(self._background_rewarm())


async def serve(args):
    duplex, _, ref_wav_path, ref_audio = load_minicpmo(
        args.model,
        quant_mode=args.quant,
        device=args.device,
    )
    server_impl = DuplexServer(duplex, ref_wav_path, ref_audio, max_fps=args.fps)
    # Pre-warm the duplex session before accepting WebSockets so unmuting is 0 ms instant.
    await asyncio.to_thread(server_impl.prepare_sync, DEFAULT_SYSTEM_PROMPT)
    print(f'[Stage] ready ws://{args.host}:{args.port}/v1/realtime', flush=True)
    async with websockets.serve(
        server_impl.handle_client,
        args.host,
        args.port,
        max_size=16 * 1024 * 1024,
        ping_interval=20,
        ping_timeout=20,
    ):
        await asyncio.Future()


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


def main():
    parser = argparse.ArgumentParser(description='Acestes MiniCPM-o 4.5 Full-Duplex Server')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8999)
    parser.add_argument('--model', default='openbmb/MiniCPM-o-4_5')
    parser.add_argument('--quant', choices=['4bit', '8bit', 'bf16'], default='4bit')
    parser.add_argument('--device', default='cuda')
    parser.add_argument('--fps', type=int, default=4)
    args = parser.parse_args()
    pid_path = os.path.join(os.getcwd(), 'server.pid')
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
        log_path = os.path.join(os.getcwd(), 'server.log')
        with open(log_path, 'w', encoding='utf-8') as f:
            f.write(f'=== MiniCPM-o server start pid={os.getpid()} ===\n')
        sys.stdout = _TeeStream(sys.stdout, log_path)
        sys.stderr = _TeeStream(sys.stderr, log_path)
    except Exception:
        pass
    os.environ['CUDA_DEVICE_ORDER'] = 'PCI_BUS_ID'
    os.environ['HF_HUB_ENABLE_HF_TRANSFER'] = '0'
    os.environ.setdefault('HF_HUB_DOWNLOAD_TIMEOUT', '30')
    asyncio.run(serve(args))


if __name__ == '__main__':
    main()
