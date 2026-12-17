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
import base64
import io
import json
import os
import re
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


def load_minicpmo(model_id, quant_mode='4bit', device='cuda'):
    print(f'[Stage] loading {model_id} (quant={quant_mode}, device={device})', flush=True)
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
        sliding_window_mode='basic',
        basic_window_high_tokens=6000,
        basic_window_low_tokens=4000,
        max_new_speak_tokens_per_chunk=24,
    )

    ref_wav_path = None
    ref_audio = None
    try:
        ref_wav_path = hf_hub_download(model_id, 'assets/HT_ref_audio.wav')
        ref_audio, _ = librosa.load(ref_wav_path, sr=16000, mono=True)
        print(f'[Info] loaded reference voice: {ref_wav_path}', flush=True)
    except Exception as exc:
        print(f'[Warn] could not load default reference audio: {exc}', flush=True)

    if torch.cuda.is_available():
        alloc_gb = torch.cuda.memory_allocated() / (1024 ** 3)
        res_gb = torch.cuda.memory_reserved() / (1024 ** 3)
        print(f'[Info] VRAM allocated={alloc_gb:.2f} GB reserved={res_gb:.2f} GB', flush=True)

    return duplex, tokenizer, ref_wav_path, ref_audio


class DuplexServer:
    def __init__(self, duplex, ref_wav_path, ref_audio, max_fps=4):
        self.duplex = duplex
        self.ref_wav_path = ref_wav_path
        self.ref_audio = ref_audio
        self.max_fps = max(1, min(5, int(max_fps)))
        self.gpu_lock = asyncio.Lock()

    async def handle_client(self, ws):
        print('[Info] Skydive client connected', flush=True)
        audio_queue = deque()
        audio_samples = 0
        frame_queue = deque(maxlen=self.max_fps)
        context_queue = deque(maxlen=8)
        closed = asyncio.Event()
        prepared = asyncio.Event()
        call_seq = 0
        turn_text_buf = ''

        default_prompt = (
            'You are Acestes, a live full-duplex desktop copilot watching the user screen in real time. '
            'Keep spoken answers crisp (one short sentence). '
            'When the user asks you to act on screen, you may append concise tags: '
            '[CLICK:x,y:label], [TYPE:text], [KEYS:combo], [SCROLL:down], [OPEN:app], '
            '[DRAW:circle:x,y:label], [AGENT:complex task], or [STOP].'
        )
        session_prompt = default_prompt

        async def prepare_session(prompt_text):
            async with self.gpu_lock:
                def _prep():
                    self.duplex.prepare(
                        prefix_system_prompt=prompt_text,
                        ref_audio=self.ref_audio,
                        prompt_wav_path=self.ref_wav_path,
                    )
                await asyncio.to_thread(_prep)
            prepared.set()
            await ws.send(json.dumps({'type': 'session.created', 'session': {'model': 'openbmb/MiniCPM-o-4_5'}}))

        async def recv_loop():
            nonlocal session_prompt
            try:
                async for raw in ws:
                    try:
                        msg = json.loads(raw)
                    except Exception:
                        continue
                    mtype = msg.get('type', '')
                    if mtype == 'session.update':
                        inst = (msg.get('session') or {}).get('instructions') or ''
                        if inst.strip():
                            session_prompt = (
                                inst.strip()
                                + ' If performing a direct action, append compact tags: '
                                '[CLICK:x,y:label], [TYPE:text], [KEYS:combo], [SCROLL:down], [OPEN:app], '
                                '[DRAW:circle:x,y:label], [AGENT:task], [STOP].'
                            )
                        if not prepared.is_set():
                            await prepare_session(session_prompt)
                        else:
                            await ws.send(json.dumps({'type': 'session.updated'}))
                    elif mtype == 'input_audio_buffer.append':
                        b64 = msg.get('audio') or ''
                        if b64:
                            pcm24 = np.frombuffer(base64.b64decode(b64), dtype='<i2')
                            f16 = downsample_24k_to_16k(pcm24)
                            if f16.size > 0:
                                audio_queue.append(f16)
                                audio_samples_ref[0] += f16.size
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
                                        frame_queue.append(img)
                                    except Exception:
                                        pass
                            elif ptype == 'input_text' and part.get('text'):
                                context_queue.append(str(part['text']))
            except websockets.exceptions.ConnectionClosed:
                pass
            finally:
                closed.set()

        audio_samples_ref = [0]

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
            # Wait briefly for session.update, else auto-prepare with default prompt.
            try:
                await asyncio.wait_for(prepared.wait(), timeout=2.5)
            except asyncio.TimeoutError:
                if not closed.is_set() and not prepared.is_set():
                    await prepare_session(session_prompt)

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
                frames = list(frame_queue)
                frame_queue.clear()
                texts = list(context_queue)
                context_queue.clear()

                def _step():
                    t_pre = time.time()
                    self.duplex.streaming_prefill(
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
                        max_new_speak_tokens_per_chunk=24,
                        temperature=0.6,
                        top_p=0.85,
                    )
                    gen_ms = (time.time() - t_gen) * 1000.0
                    return res, pre_ms, gen_ms

                try:
                    async with self.gpu_lock:
                        res, pre_ms, gen_ms = await asyncio.to_thread(_step)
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
                if tick_idx % 3 == 0 or not is_listen or frames:
                    print(
                        f'[Tick {tick_idx}] frames={len(frames)} listen={is_listen} '
                        f'prefill={pre_ms:.0f}ms gen={gen_ms:.0f}ms text={raw_text!r}',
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


async def serve(args):
    duplex, _, ref_wav_path, ref_audio = load_minicpmo(
        args.model,
        quant_mode=args.quant,
        device=args.device,
    )
    server_impl = DuplexServer(duplex, ref_wav_path, ref_audio, max_fps=args.fps)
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


def main():
    parser = argparse.ArgumentParser(description='Acestes MiniCPM-o 4.5 Full-Duplex Server')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8999)
    parser.add_argument('--model', default='openbmb/MiniCPM-o-4_5')
    parser.add_argument('--quant', choices=['4bit', '8bit', 'bf16'], default='4bit')
    parser.add_argument('--device', default='cuda')
    parser.add_argument('--fps', type=int, default=4)
    args = parser.parse_args()
    os.environ['HF_HUB_ENABLE_HF_TRANSFER'] = '0'
    os.environ.setdefault('HF_HUB_DOWNLOAD_TIMEOUT', '30')
    asyncio.run(serve(args))


if __name__ == '__main__':
    main()
