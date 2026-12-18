"""
Acestes local live voice bridge for MiniCPM-o 4.5 on OpenBMB's llama.cpp-omni.

One llama-server process does two jobs on the same weights:

  The voice (sequence 0). Microphone audio and screen frames go in a chunk at a
  time through /v1/stream/prefill and /v1/stream/decode, and speech comes back as
  24 kHz WAV pieces. Quiet goes in a second at a time. A sentence goes in whole,
  the moment the user stops, so the model answers what was said and not its
  first second, and without waiting out the rest of a second.

  The hands (slot 1). The base model only talks: asked to open a browser it says
  "done" and does nothing. So what the user said (as text, from the app's own
  speech recognition) and what is on screen go to a second slot, which answers
  with one tool call at a time, held to the tools' JSON schema by a grammar. The
  result of each call comes back and it is asked again until it answers "done".

It speaks an OpenAI-Realtime-style WebSocket protocol on /v1/realtime:

  in   session.update              instructions, tools, planner_instructions
       input_audio_buffer.append   16 kHz PCM16 microphone audio
       conversation.item.create    a screen frame, or a tool's result
       acestes.screen              what is on screen, while the user is still talking
       acestes.utterance           what the user just said, and what is on screen
       response.cancel             the user talked over the reply: stop it
  out  session.updated, response.created, response.audio.delta,
       response.audio_transcript.delta, response.done,
       response.function_call_arguments.done, error
"""

import argparse
import asyncio
import atexit
import base64
import io
import json
import os
import shutil
import struct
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

# OpenBMB's own duplex prompt frame: the reference voice goes between the two.
VOICE_CLONE_PROMPT = (
    '<|im_start|>system\n'
    'Streaming Duplex Conversation! Replicate the tone and style from the input audio.\n'
    '<|audio_start|>'
)
DEFAULT_VOICE_INSTRUCTIONS = (
    'Your task is to be a helpful assistant using this voice pattern. '
    'Please answer the user\'s questions seriously and in a high quality. '
    'Please chat with the user in a high naturalness style. '
    'You are in duplex mode, where you can listen and speak at the same time, and you can also see the user\'s screen.'
)
NO_ACTION = 'conversation'
ALL_DONE = 'done'
DEFAULT_PLANNER_INSTRUCTIONS = (
    'You choose what to do on the user\'s computer from what they just said out loud. '
    'A voice assistant is already talking with them, so you never answer in words: '
    'you reply with the next action, or with none.'
)

RATE = 16000
CHUNK = 16000            # a second: what the model was trained to hear at a time
SHORT_CHUNK = 8000       # half a second: while a reply is awaited, or its lead is being built
MIN_FLUSH = 6400         # the shortest chunk worth sending when the user stops
HANGOVER = 5600          # 350 ms of quiet ends what the user was saying
PAUSE = 1600             # 100 ms of quiet is a pause that might be the end
MIN_SPOKEN = 3200        # a chunk cut at the user's last word is at least this long
MAX_UNIT = 80000         # five seconds: the longest sentence heard in one piece
MAX_BACKLOG = 112000     # audio older than this is dropped rather than answered late
REPLY_CHUNK = 4800       # 300 ms: how often the model is asked for its reply once the user has stopped
AWAIT_REPLY_S = 3.5
LEAD_TARGET_S = 0.7      # how far ahead of the speakers a reply is kept
MAX_PLAN_STEPS = 4
# How sure the planner has to be that there is something to do before it acts.
# Its first choice alone ("conversation" unless acting is the likelier) missed
# one clear command in four, such as "type hello there". Counting anything it
# gave a tenth of its choice to as a request, and asking it then for the action,
# missed one in twelve (11 of 134), with none of 138 remarks acted on.
ACT_BAR = 0.1
# The same question once an action has been taken: is there more to do? Left to
# its first choice it stopped after the first half of "open Notepad and type
# hello" two times in three. What it gives a request with nothing left is a
# few parts in a hundred, and a second half still to do a tenth or more.
NEXT_BAR = 0.1
# The planner holds the GPU for most of a second, and the voice cannot start
# its answer meanwhile. So the voice is given this long to start first.
VOICE_FIRST_S = 0.7
# A request cut in two by a pause is read whole: what was said in the last seconds and led to nothing goes with it.
MERGE_S = 12.0
# The voice hears the user itself. When the words alone gave the planner nothing to do, it is asked
# again with what the voice answered: waited for this long after the words came, a reply that began
# up to ANSWER_BEFORE_S ahead of them counts as the answer, and one still going is read after ANSWER_ENOUGH_S.
ANSWER_WAIT_S = 4.5
ANSWER_BEFORE_S = 2.0
ANSWER_ENOUGH_S = 2.0
REPLY_BAR = 0.1
# A reply the model began while the user was still mid-sentence waits for them
# to stop, this long at most. After that it is stale, and is not said at all.
HOLD_MAX_S = 6.0
TOOL_TIMEOUT_S = 25.0

LISTEN_PROB_SCALE = 0.9
MAX_SPEAK_TOKENS = 20
TTS_TEMPERATURE = 0.8
# Above 1 the model is held back from ending its turn, and a one-line answer grows a tail of small talk.
LENGTH_PENALTY = 1.0
# Qwen's thinking marker, which the model now and then says out loud at the start of a reply.
NOT_SPEECH = ('<think>', '</think>')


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
    pcm16 = (np.clip(arr, -1.0, 1.0) * 32767.0).astype('<i2')
    return base64.b64encode(pcm16.tobytes()).decode('ascii')


def read_complete_wav(path):
    """
    A finished WAV as (float32 mono samples, rate), or None while it is still being written.

    The server writes the header and then the samples, so a file read too soon is
    a valid WAV that stops early: half a word, played and then never completed.
    It is only taken once every byte its header promises is there.
    """
    try:
        with open(path, 'rb') as handle:
            raw = handle.read()
    except OSError:
        return None
    if len(raw) < 44 or raw[:4] != b'RIFF' or raw[8:12] != b'WAVE':
        return None
    pos = 12
    fmt = None
    while pos + 8 <= len(raw):
        chunk_id = raw[pos:pos + 4]
        size = struct.unpack('<I', raw[pos + 4:pos + 8])[0]
        body = pos + 8
        if chunk_id == b'fmt ' and body + 16 <= len(raw):
            fmt = struct.unpack('<HHIIHH', raw[body:body + 16])
        elif chunk_id == b'data':
            if fmt is None or size == 0 or body + size > len(raw):
                return None
            kind, channels, rate, _, _, bits = fmt
            data = raw[body:body + size]
            if kind == 1 and bits == 16:
                samples = np.frombuffer(data[:len(data) // 2 * 2], dtype='<i2').astype(np.float32) / 32768.0
            elif kind == 3 and bits == 32:
                samples = np.frombuffer(data[:len(data) // 4 * 4], dtype='<f4').astype(np.float32)
            else:
                return None
            if channels > 1:
                samples = samples[:samples.size // channels * channels].reshape(-1, channels).mean(axis=1)
            return samples, int(rate)
        pos = body + size + (size & 1)
    return None


def wav_index(name):
    """wav_12.wav -> 12, or -1 for anything else in the folder."""
    if not (name.startswith('wav_') and name.endswith('.wav')):
        return -1
    digits = name[4:-4]
    return int(digits) if digits.isdigit() else -1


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


# ---------------------------------------------------------------------------
# The planner's side of a tool list
# ---------------------------------------------------------------------------

def clean_tools(raw):
    """The tools a session offers, as {name, description, parameters, final}."""
    tools = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        fn = item.get('function') if isinstance(item.get('function'), dict) else item
        name = str(fn.get('name') or '').strip()
        if not name or name == 'none':
            continue
        params = fn.get('parameters') if isinstance(fn.get('parameters'), dict) else {}
        props = params.get('properties') if isinstance(params.get('properties'), dict) else {}
        required = [key for key in (params.get('required') or []) if key in props]
        tools.append({
            'name': name,
            'description': str(fn.get('description') or '').strip(),
            'properties': props,
            'required': required,
            'final': bool(item.get('final')),
        })
    return tools


def _schema_of(prop):
    """One argument's schema with the prose taken out: the grammar only needs its shape."""
    if not isinstance(prop, dict):
        return {'type': 'string'}
    out = {}
    for key in ('type', 'enum', 'const', 'minimum', 'maximum'):
        if key in prop:
            out[key] = prop[key]
    if isinstance(prop.get('items'), dict):
        out['items'] = _schema_of(prop['items'])
    if not out:
        out['type'] = 'string'
    return out


def planner_schema(tools, must_act=False):
    """
    What the planner may answer: that this is conversation, that the request is
    done, or exactly one call to one tool with that tool's own arguments.

    The kind comes first on purpose. A small model asked "which tool?" finds a
    tool for anything; asked first whether there is anything to do at all, it
    answers that question. Other shapes were tried and were worse: a kind of
    its own for questions took real jobs for questions, and a shorter answer
    keyed by the tool's name (half the tokens, so half the wait) called one
    command in five conversation or done.

    Every token of the answer is a wait, so two shorter spellings of this same
    answer were measured as well, each held by a grammar of its own. JSON
    with no spaces in it (a fifth fewer tokens) decided as well but sent jobs
    meant for the agent to open_app five times in twelve. A plain line
    ("action press_keys {...}", a third of the tokens) filled the arguments
    with stray punctuation. The model writes JSON the way it learnt to.
    """
    variants = [
        {
            'type': 'object',
            'properties': {'kind': {'const': kind}},
            'required': ['kind'],
            'additionalProperties': False,
        }
        for kind in (NO_ACTION, ALL_DONE)
    ]
    if must_act:
        variants = []
    for tool in tools:
        variants.append({
            'type': 'object',
            'properties': {
                'kind': {'const': 'action'},
                'tool': {'const': tool['name']},
                'args': {
                    'type': 'object',
                    'properties': {key: _schema_of(value) for key, value in tool['properties'].items()},
                    'required': list(tool['required']),
                    'additionalProperties': False,
                },
            },
            'required': ['kind', 'tool', 'args'],
            'additionalProperties': False,
        })
    return {'oneOf': variants}


def planner_system(instructions, tools):
    lines = [str(instructions or DEFAULT_PLANNER_INSTRUCTIONS).strip(), '', 'Actions:']
    for tool in tools:
        lines.append(f'- {tool["name"]}: {tool["description"]}')
        for key, prop in tool['properties'].items():
            prop = prop if isinstance(prop, dict) else {}
            kind = '|'.join(str(v) for v in prop['enum']) if isinstance(prop.get('enum'), list) else str(prop.get('type') or 'string')
            need = 'required' if key in tool['required'] else 'optional'
            note = str(prop.get('description') or '').strip()
            lines.append(f'    {key} ({kind}, {need}){": " + note if note else ""}')
    lines.append('')
    lines.append('Reply with one JSON object:')
    lines.append('{"kind": "%s"} when they are only talking and there is nothing to do,' % NO_ACTION)
    lines.append('{"kind": "%s"} when what they asked for has been done,' % ALL_DONE)
    lines.append('{"kind": "action", "tool": name, "args": {...}} for the next action.')
    return '\n'.join(lines)


def planner_request(screen, said, earlier=(), answered=''):
    """
    What the planner is asked about one thing the user said: what is on screen
    now, the last few things they said and whether each was a request, and the
    words themselves. Without the words (said is None) it is the part that can
    be read ahead, while they are still talking.

    The earlier ones are a line each, in the user's words, and neither the
    exchanges themselves nor the calls that were made. Shown its own earlier
    replies, the model carries on in their manner: after one search it would
    search for the answer to every question it heard, and after one stray click
    it answered the next four requests with clicks. Their words are enough for
    "more" and "again". Worked examples put before the request did the same
    (one remark in four acted on), and so did the model's own tool-call format,
    which looks things up to answer.

    `answered` is what the voice said back. The voice hears the user itself,
    where the words here went through speech recognition, so its answer is the
    better witness to what was meant: asked "can you open the notes", it says
    "I'll open the notes app" while the words alone read as small talk.
    """
    lines = [str(screen or '').strip()]
    if earlier:
        lines.append('Earlier:')
        for was_said, did in earlier:
            lines.append(f'- they said "{was_said}": ' + ('that was done' if did else 'only talking, nothing was done'))
    if said is not None:
        lines.append(f'The user said: "{said}"')
    if answered:
        lines.append(f'The voice assistant answered: "{answered}"')
    return '\n'.join(line for line in lines if line)


def planner_followup(name, output, after, said):
    """What the planner is told once an action has been taken, and asked again."""
    return (
        f'Result of {name}: {str(output)[:400]}\n{str(after or "")[:2400]}\n'
        f'The user said: "{said}". What is the next action, or is that done?'
    ).strip()


def act_share(choice):
    """
    How much of the model's choice between acting and not acting went to
    acting, from the odds it gave the first token of the kind. None when the
    server did not say.
    """
    try:
        tokens = choice['logprobs']['content']
    except Exception:
        return None
    text = ''
    for item in tokens or []:
        before = text
        text += str(item.get('token') or '')
        if not before.replace(' ', '').endswith('"kind":"'):
            continue
        act = other = 0.0
        for top in item.get('top_logprobs') or []:
            word = str(top.get('token') or '').strip().strip('"')
            if not word:
                continue
            try:
                p = float(np.exp(float(top.get('logprob'))))
            except Exception:
                continue
            if 'action'.startswith(word) or word.startswith('action'):
                act += p
            elif any(kind.startswith(word) or word.startswith(kind) for kind in (NO_ACTION, ALL_DONE)):
                other += p
        return act / (act + other) if act + other > 0 else None
    return None


def merge_roles(messages):
    """Chat templates want the roles to take turns: neighbours with the same role become one message."""
    out = []
    for message in messages:
        if out and out[-1]['role'] == message['role']:
            out[-1] = {'role': message['role'], 'content': f'{out[-1]["content"]}\n\n{message["content"]}'}
        else:
            out.append(dict(message))
    return out


def parse_plan(text, tools):
    """The planner's reply as (name, args), or None when there is nothing to do, or nonsense."""
    try:
        obj = json.loads(str(text or '').strip())
    except Exception:
        return None
    if not isinstance(obj, dict):
        return None
    name = str(obj.get('tool') or '').strip()
    if obj.get('kind') != 'action' or not any(tool['name'] == name for tool in tools):
        return None
    args = obj.get('args') if isinstance(obj.get('args'), dict) else {}
    return name, args


class LlamaOmniBackend:
    """The llama-server process and its HTTP endpoints."""

    def __init__(self, bin_dir, model_dir, ref_audio_path='', cpp_port=19080, ctx_size=10240, n_gpu_layers=99, llm_model=''):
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
        # The planner talks to the server from its own thread: a requests session is not to be shared.
        self.plan_http = requests.Session()
        self.plan_http.trust_env = False
        self.seen_wavs = set()
        self.chunk_cnt = 0
        self.planner_cached = False
        self.wav_lock = threading.Lock()

    # -- process ------------------------------------------------------------

    def alive(self):
        return self.proc is not None and self.proc.poll() is None

    def _server_exe(self):
        exe = os.path.join(self.bin_dir, 'llama-server.exe' if os.name == 'nt' else 'llama-server')
        if not os.path.exists(exe):
            raise FileNotFoundError(f'llama-server binary not found: {exe}')
        return exe

    def _reset_output_dir(self):
        shutil.rmtree(self.output_dir, ignore_errors=True)
        for name in ('tts_wav', 'tts_txt', 'llm_debug'):
            os.makedirs(os.path.join(self.output_dir, name), exist_ok=True)
        with self.wav_lock:
            self.seen_wavs.clear()
        self.chunk_cnt = 0

    def stop(self):
        proc = self.proc
        self.proc = None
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
        cmd = [
            self._server_exe(),
            '--host', '127.0.0.1',
            '--port', str(self.cpp_port),
            '--model', self.llm_path,
            '--ctx-size', str(self.ctx_size),
            '--n-gpu-layers', str(self.n_gpu_layers),
            # Two slots sharing one context: the voice keeps sequence 0, the planner takes slot 1.
            '--parallel', '2',
            '--kv-unified',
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
        proc = self.proc

        def _drain_logs():
            try:
                for line in proc.stdout:
                    s = line.rstrip()
                    if 'tts_output_chunk_' in s or 'no valid WAV files to merge' in s:
                        continue
                    if any(k in s for k in ('ggml_cuda', 'omni_init', 'ERROR', 'error', 'failed', 'loaded', 'listening')):
                        print(f'[CPP] {s}', flush=True)
            except Exception:
                pass

        threading.Thread(target=_drain_logs, daemon=True).start()

        # /health is only for startup: asking it during a stream stalls the stream.
        ready = False
        for _ in range(180):
            if proc.poll() is not None:
                raise RuntimeError(f'llama-server exited early with code {proc.returncode}')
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

        # The first time its slots go idle the server wipes every sequence in the
        # context, the voice's included. Spend that on a throwaway completion now,
        # before the voice has anything to lose.
        try:
            self.plan_http.post(
                f'{self.base_url}/v1/chat/completions',
                json={'messages': [{'role': 'user', 'content': 'hi'}], 'max_tokens': 4, 'id_slot': 1, 'cache_prompt': False},
                timeout=60.0,
                proxies=NO_PROXY,
            )
        except Exception as exc:
            print(f'[Warn] planner warmup failed: {exc}', flush=True)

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
            'assistant_prompt': f'<|audio_end|>{DEFAULT_VOICE_INSTRUCTIONS}<|im_end|>\n',
        }
        if self.ref_audio_path and os.path.exists(self.ref_audio_path):
            req_body['voice_audio'] = self.ref_audio_path

        t_init = time.time()
        r = self.http.post(f'{self.base_url}/v1/stream/omni_init', json=req_body, timeout=180.0, proxies=NO_PROXY)
        if r.status_code != 200:
            raise RuntimeError(f'omni_init failed ({r.status_code}): {r.text[:400]}')
        self.chunk_cnt = 0
        self.planner_cached = False  # omni_init cleared the planner's sequence too
        # One silent chunk with a frame, so the first real one does not pay for CUDA's first run of each model.
        try:
            warm_img = Image.new('RGB', (448, 252), (24, 24, 28))
            _, w_pre_ms, _ = self.prefill_chunk(np.zeros(CHUNK, dtype=np.float32), warm_img)
            w_dec = self.decode_chunk()
            print(f'[Info] CUDA warmup tick done (prefill={w_pre_ms:.0f}ms decode={w_dec.get("ms", 0):.0f}ms)', flush=True)
        except Exception as exc:
            print(f'[Warn] warmup tick skipped: {exc}', flush=True)
        print(f'[Info] llama.cpp-omni duplex ready in {time.time() - t_init:.2f}s (total {time.time() - t0:.1f}s)', flush=True)

    # -- the voice ----------------------------------------------------------

    def send_break(self, reason='user_interrupt'):
        """Stop the reply being generated and spoken. What was already said stays in the model's memory."""
        if not self.alive():
            return
        try:
            self.http.post(f'{self.base_url}/v1/stream/break', json={'reason': reason}, timeout=8.0, proxies=NO_PROXY)
        except Exception:
            pass

    def reset_session(self, instructions='', force_listen_count=1):
        """
        A fresh conversation on the loaded model, in a fraction of a second.

        Also the only way to make the model stop talking and listen: a break ends
        the audio, but its next chunk picks the sentence up where it left off.
        """
        t0 = time.perf_counter()
        self.send_break('session_reset')
        body = {
            'media_type': 2,
            'duplex_mode': True,
            'voice_clone_prompt': VOICE_CLONE_PROMPT,
            'assistant_prompt': f'<|audio_end|>{str(instructions or DEFAULT_VOICE_INSTRUCTIONS).strip()}<|im_end|>\n',
            'listen_prob_scale': LISTEN_PROB_SCALE,
            'force_listen_count': int(force_listen_count),
            'max_new_speak_tokens_per_chunk': MAX_SPEAK_TOKENS,
            'tts_temperature': TTS_TEMPERATURE,
            # Without a window the context only grows, and the voice goes deaf after a few minutes.
            'sliding_window_mode': 'basic',
        }
        if self.ref_audio_path and os.path.exists(self.ref_audio_path):
            body['voice_audio'] = self.ref_audio_path
        r = self.http.post(f'{self.base_url}/v1/stream/update_session_config', json=body, timeout=90.0, proxies=NO_PROXY)
        if r.status_code != 200:
            raise RuntimeError(f'session reset failed ({r.status_code}): {r.text[:300]}')
        self.chunk_cnt = 0
        self.skip_pending_wavs()
        return (time.perf_counter() - t0) * 1000.0

    def prefill_chunk(self, audio_16k, pil_image=None):
        # Chunk 0 is the system prompt's own; what the user says starts at 1.
        self.chunk_cnt += 1
        cnt = self.chunk_cnt
        audio_path = os.path.join(self.temp_dir, f'a_{cnt}.wav')
        arr = np.asarray(audio_16k, dtype=np.float32)
        if arr.size < 1600:
            arr = np.pad(arr, (0, 1600 - arr.size), mode='constant')
        sf.write(audio_path, np.clip(arr, -1.0, 1.0), RATE, format='WAV', subtype='PCM_16')

        img_path = ''
        if pil_image is not None:
            img_path = os.path.join(self.temp_dir, f'v_{cnt}.png')
            im = pil_image.convert('RGB') if pil_image.mode != 'RGB' else pil_image
            im.save(img_path, format='PNG', compress_level=1)

        body = {
            'audio_path_prefix': audio_path,
            'img_path_prefix': img_path,
            'cnt': cnt,
            'max_slice_nums': 1,
        }
        t0 = time.perf_counter()
        ok = False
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

    def decode_chunk(self):
        t0 = time.perf_counter()
        is_listen = True
        pieces = []
        kv_len = 0
        with self.http.post(
            f'{self.base_url}/v1/stream/decode',
            json={'stream': True, 'length_penalty': LENGTH_PENALTY},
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
                tok = ev.get('content') or ev.get('text') or ''
                if tok:
                    pieces.append(tok)
        return {
            'is_listen': is_listen,
            'text': ''.join(pieces),
            'kv_len': kv_len,
            'ms': (time.perf_counter() - t0) * 1000.0,
        }

    def _wav_names(self):
        tts_dir = os.path.join(self.output_dir, 'tts_wav')
        try:
            names = [fn for fn in os.listdir(tts_dir) if wav_index(fn) >= 0]
        except OSError:
            return tts_dir, []
        names.sort(key=wav_index)
        return tts_dir, names

    def skip_pending_wavs(self):
        """Whatever speech is on disk now is never to be played: it belongs to a reply that was cut."""
        _, names = self._wav_names()
        with self.wav_lock:
            self.seen_wavs.update(names)

    def collect_new_wavs(self):
        """The finished speech pieces not sent yet, in order, as (name, pcm16 base64, seconds)."""
        tts_dir, names = self._wav_names()
        out = []
        for fn in names:
            with self.wav_lock:
                if fn in self.seen_wavs:
                    continue
            got = read_complete_wav(os.path.join(tts_dir, fn))
            if got is None:
                # Still being written: it and everything after it wait for the next look.
                break
            data, rate = got
            if rate != 24000 and rate > 0 and data.size:
                n_out = int(round(data.size * 24000.0 / rate))
                data = np.interp(np.linspace(0, data.size - 1, n_out), np.arange(data.size), data).astype(np.float32)
            with self.wav_lock:
                if fn in self.seen_wavs:
                    continue
                self.seen_wavs.add(fn)
            if data.size:
                out.append((fn, float32_to_pcm16_b64(data), data.size / 24000.0))
        return out

    # -- the hands ----------------------------------------------------------

    def _plan_call(self, messages, schema, **extra):
        body = {
            'messages': messages,
            'max_tokens': 220,
            'temperature': 0.1,
            'id_slot': 1,
            'cache_prompt': bool(self.planner_cached),
            'response_format': {'type': 'json_schema', 'json_schema': {'name': 'action', 'schema': schema}},
        }
        body.update(extra)
        t0 = time.perf_counter()
        r = self.plan_http.post(f'{self.base_url}/v1/chat/completions', json=body, timeout=40.0, proxies=NO_PROXY)
        ms = (time.perf_counter() - t0) * 1000.0
        if r.status_code != 200:
            raise RuntimeError(f'planner HTTP {r.status_code}: {r.text[:200]}')
        self.planner_cached = True
        try:
            return r.json()['choices'][0], ms
        except Exception:
            return {}, ms

    def plan(self, messages, schema):
        """One schema-held completion on the planner's slot. Returns (text, ms)."""
        choice, ms = self._plan_call(messages, schema)
        return str((choice.get('message') or {}).get('content') or ''), ms

    def decide(self, messages, schema):
        """
        The planner's answer, with how far it leaned towards acting: the share of
        its choice of kind that went to "action". Returns (text, share, ms);
        share is None when the server gave no odds.
        """
        choice, ms = self._plan_call(messages, schema, logprobs=True, top_logprobs=8)
        return str((choice.get('message') or {}).get('content') or ''), act_share(choice), ms

    def warm(self, messages, schema):
        """Read a request into the planner's slot without answering it. Returns ms."""
        _, ms = self._plan_call(messages, schema, max_tokens=1)
        return ms


class DuplexSession:
    """One connected client: its audio in, the model's speech and tool calls out."""

    def __init__(self, gateway, ws):
        self.gw = gateway
        self.backend = gateway.backend
        self.ws = ws
        self.closed = asyncio.Event()
        self.configured = asyncio.Event()
        self.started = asyncio.Event()

        # Microphone audio waiting to be heard, and where the user's voice is in it.
        self.audio = deque()
        self.buffered = 0
        self.rx_total = 0
        self.fed_total = 0
        self.voiced_end = 0
        self.voiced_run = 0
        # The user has said something that no chunk has yet closed off.
        self.user_pending = False
        # This sentence has already been cut once for running long.
        self.unit_spent = False
        self.noise = 0.003
        self.audio_evt = asyncio.Event()

        self.frame = None
        self.frame_seq = 0
        self.frame_sent = 0
        self.ticks_since_image = 99

        # Raised each time the reply is cut: a chunk decoded for an older one is thrown away.
        self.epoch = 0
        self.turn_open = False
        self.speak_ticks = 0
        self.reply_text = ''
        self.reply_audio_at = 0.0
        self.reply_audio_s = 0.0
        self.await_reply_until = 0.0
        self.wav_guard_until = 0.0
        # A reply begun over the user's sentence: its audio, kept until they stop.
        self.held = []
        self.hold_until = 0.0
        self.tick = 0
        # The chunk that closed what the user was saying, and a bell rung after each chunk.
        self.flush_tick = 0
        self.ticked = asyncio.Event()

        self.instructions = ''
        self.tools = []
        self.plan_system = ''
        self.plan_schema = None
        self.act_schema = None
        # The last few things the user said, each with what was done about it.
        self.earlier = deque(maxlen=3)
        # What they said lately that led to nothing, with when: (time, words).
        self.unacted = deque(maxlen=3)
        # The voice's latest reply: when it began, and its words once it was over.
        self.reply_open_at = 0.0
        self.last_reply = ''
        # What the planner's slot has read ahead, and whether it is in the middle of a request.
        self.warmed = ''
        self.planning = False
        self.utterances = asyncio.Queue()
        self.pending_calls = {}
        self.call_seq = 0
        self.dialog = deque(maxlen=6)

    async def send(self, obj):
        if self.closed.is_set():
            return False
        try:
            await self.ws.send(json.dumps(obj))
            return True
        except Exception:
            return False

    # -- what arrives -------------------------------------------------------

    def configure(self, session):
        if self.configured.is_set():
            return
        self.instructions = str(session.get('instructions') or '').strip()
        self.tools = clean_tools(session.get('tools'))
        if self.tools:
            self.plan_system = planner_system(session.get('planner_instructions'), self.tools)
            self.plan_schema = planner_schema(self.tools)
            self.act_schema = planner_schema(self.tools, must_act=True)
        self.configured.set()

    def on_audio(self, msg):
        b64 = msg.get('audio') or ''
        if not b64:
            return
        pcm_in = np.frombuffer(base64.b64decode(b64), dtype='<i2')
        rate = int(msg.get('sample_rate') or 24000)
        chunk = (pcm_in.astype(np.float32) / 32768.0) if rate == RATE else downsample_24k_to_16k(pcm_in)
        if chunk.size == 0:
            return
        self.audio.append(chunk)
        self.buffered += chunk.size
        self.rx_total += chunk.size
        level = float(np.sqrt(np.mean(chunk * chunk)))
        if level >= max(0.01, self.noise * 3.5):
            self.voiced_run += 1
            # A click is one frame. A voice is several.
            if self.voiced_run >= 2:
                self.voiced_end = self.rx_total
                self.user_pending = True
        else:
            self.voiced_run = 0
            self.noise = self.noise * 0.97 + level * 0.03
        while self.buffered > MAX_BACKLOG and len(self.audio) > 1:
            dropped = self.audio.popleft()
            self.buffered -= dropped.size
            self.fed_total += dropped.size
        self.audio_evt.set()

    def clear_audio(self):
        self.audio.clear()
        self.fed_total = self.rx_total
        self.buffered = 0
        self.voiced_end = min(self.voiced_end, self.fed_total)
        self.voiced_run = 0
        self.user_pending = False
        self.unit_spent = False

    def on_item(self, msg):
        item = msg.get('item') or {}
        if item.get('type') == 'function_call_output':
            future = self.pending_calls.pop(str(item.get('call_id') or ''), None)
            if future is not None and not future.done():
                future.set_result((str(item.get('output') or ''), str(msg.get('screen') or '')))
            return
        for part in item.get('content') or []:
            if part.get('type') != 'input_image':
                continue
            img_url = part.get('image_url') or ''
            if 'base64,' not in img_url:
                continue
            try:
                img = Image.open(io.BytesIO(base64.b64decode(img_url.split('base64,', 1)[1]))).convert('RGB')
                # One native SigLip2 tile: a third of the time a sliced frame takes to take in.
                if max(img.size) > 448:
                    img.thumbnail((448, 448), Image.Resampling.BILINEAR)
                self.frame = img
                self.frame_seq += 1
            except Exception:
                pass

    def on_utterance(self, msg):
        text = str(msg.get('text') or '').strip()
        if not text:
            return
        self.dialog.append(('User', text[:200]))
        if self.plan_schema is not None:
            self.utterances.put_nowait((text[:600], str(msg.get('screen') or '')[:2400], time.time()))

    def on_screen(self, msg):
        """What is on screen, sent while the user is still talking: read now, it is not waited for later."""
        if self.plan_schema is None or self.planning or not self.utterances.empty():
            return
        ahead = planner_request(str(msg.get('screen') or '')[:2400], None, self.earlier)
        if not ahead or ahead == self.warmed:
            return
        self.warmed = ahead
        asyncio.ensure_future(self.read_ahead(ahead))

    async def read_ahead(self, ahead):
        messages = [{'role': 'system', 'content': self.plan_system}, {'role': 'user', 'content': ahead}]
        try:
            async with self.gw.gpu_lock:
                if self.warmed != ahead or self.planning or not self.utterances.empty() or self.closed.is_set():
                    return
                ms = await asyncio.to_thread(self.backend.warm, messages, self.plan_schema)
            print(f'[Plan] screen read ahead in {ms:.0f}ms', flush=True)
        except Exception as exc:
            print(f'[Warn] reading ahead failed: {exc}', flush=True)

    async def recv_loop(self):
        try:
            async for raw in self.ws:
                try:
                    msg = json.loads(raw)
                except Exception:
                    continue
                mtype = msg.get('type', '')
                if mtype == 'session.update':
                    self.configure(msg.get('session') or {})
                elif mtype == 'input_audio_buffer.append':
                    if self.started.is_set():
                        self.on_audio(msg)
                elif mtype == 'conversation.item.create':
                    self.on_item(msg)
                elif mtype == 'acestes.utterance':
                    self.on_utterance(msg)
                elif mtype == 'acestes.screen':
                    self.on_screen(msg)
                elif mtype == 'response.cancel':
                    asyncio.ensure_future(self.interrupt())
        except websockets.exceptions.ConnectionClosed:
            pass
        except Exception as exc:
            print(f'[Error] recv_loop failed: {exc}', flush=True)
        finally:
            self.closed.set()
            self.audio_evt.set()
            for future in self.pending_calls.values():
                if not future.done():
                    future.cancel()
            self.pending_calls.clear()

    # -- the voice ----------------------------------------------------------

    def voice_prompt(self, recap=False):
        base = self.instructions or DEFAULT_VOICE_INSTRUCTIONS
        if not recap or not self.dialog:
            return base
        lines = [f'{who}: {text}' for who, text in list(self.dialog)[-4:]]
        return f'{base}\nThe conversation so far:\n' + '\n'.join(lines)

    def speaking(self):
        return self.turn_open

    def user_talking(self):
        return self.user_pending and self.rx_total - self.voiced_end < HANGOVER

    def lead_is_short(self):
        """Whether the reply should be generated faster than it plays, to stay ahead of the speakers."""
        if self.speak_ticks < 2:
            return True
        if not self.reply_audio_at:
            return False
        return self.reply_audio_s - (time.time() - self.reply_audio_at) < LEAD_TARGET_S

    def next_chunk(self):
        """(samples to take, whether this ends what the user was saying). Zero samples: keep waiting."""
        have = self.buffered
        if self.speaking():
            need = SHORT_CHUNK if self.lead_is_short() else CHUNK
            return (need if have >= need else 0), False
        if self.user_pending:
            quiet = self.rx_total - self.voiced_end
            if quiet >= HANGOVER:
                # The user stopped: send what they said now, not when the second fills up.
                self.user_pending = False
                self.unit_spent = False
                return min(MAX_UNIT, max(MIN_FLUSH, have)), True
            if not self.unit_spent:
                # Asked after each second of a sentence, the model answers what it has heard so
                # far: "what is the ca" got "how about a quick weather check?". So a sentence is
                # heard whole, and nothing is asked of the model until the user pauses. One
                # that runs longer than MAX_UNIT goes on a second at a time, as does steady noise.
                if have < MAX_UNIT:
                    return 0, False
                self.unit_spent = True
                return MAX_UNIT, False
            if have < CHUNK:
                return 0, False
            if quiet < PAUSE:
                return CHUNK, False
            # A pause has begun, and it may be the end or only a breath. A chunk
            # that stops inside it sounds finished to the model, which then starts
            # answering over the rest of the sentence. So this chunk stops at the
            # last word, and the pause waits until it can be told which it is.
            spoken = self.voiced_end - self.fed_total
            return (spoken if spoken >= MIN_SPOKEN else 0), False
        if time.time() < self.await_reply_until:
            return (REPLY_CHUNK if have >= REPLY_CHUNK else 0), False
        return (CHUNK if have >= CHUNK else 0), False

    def pop_audio(self, size):
        parts = []
        got = 0
        while self.audio and got < size:
            head = self.audio.popleft()
            need = size - got
            if head.size <= need:
                parts.append(head)
                got += head.size
            else:
                parts.append(head[:need])
                self.audio.appendleft(head[need:])
                got += need
        self.buffered = max(0, self.buffered - got)
        self.fed_total += got
        out = np.concatenate(parts) if parts else np.zeros(0, dtype=np.float32)
        if out.size < size:
            out = np.pad(out, (0, size - out.size), mode='constant')
        return out.astype(np.float32)

    def pick_image(self, flush):
        """
        The newest frame, when it is worth its cost: a frame takes a few hundred
        milliseconds to take in and 80 tokens to keep, so none while the model is
        talking (that is a hole in its speech), and not on every quiet second.
        """
        self.ticks_since_image += 1
        if self.frame is None or self.frame_seq == self.frame_sent or self.speaking():
            return None
        wait = 1 if self.user_pending else 4
        if flush:
            wait = 5
        if self.ticks_since_image < wait:
            return None
        self.frame_sent = self.frame_seq
        self.ticks_since_image = 0
        return self.frame

    async def duplex_loop(self):
        await self.started.wait()
        while not self.closed.is_set():
            size, flush = self.next_chunk()
            if not size:
                self.audio_evt.clear()
                try:
                    await asyncio.wait_for(self.audio_evt.wait(), timeout=1.2)
                    continue
                except asyncio.TimeoutError:
                    # The microphone stalled. A reply under way still has to be finished, on silence.
                    if not self.speaking():
                        continue
                    size = CHUNK
            if self.closed.is_set():
                break

            epoch = self.epoch
            chunk = self.pop_audio(size)
            if flush:
                # Said before it is heard: the planner waits for this chunk, and the one after it.
                self.flush_tick = self.tick + 1
            image = self.pick_image(flush)
            level = float(np.sqrt(np.mean(chunk * chunk))) if chunk.size else 0.0

            def _step():
                pre_ok, pre_ms, cnt = self.backend.prefill_chunk(chunk, image)
                return pre_ok, pre_ms, cnt, self.backend.decode_chunk()

            try:
                async with self.gw.gpu_lock:
                    if epoch != self.epoch or self.closed.is_set():
                        continue
                    pre_ok, pre_ms, cnt, dec = await asyncio.to_thread(_step)
            except Exception as exc:
                print(f'[Error] duplex step failed: {exc}', flush=True)
                await self.send({'type': 'error', 'error': {'message': str(exc)}})
                await asyncio.sleep(0.5)
                continue

            self.tick += 1
            is_listen = bool(dec.get('is_listen', True))
            text = str(dec.get('text') or '')
            for marker in NOT_SPEECH:
                text = text.replace(marker, '')
            print(
                f'[Tick {self.tick} cnt={cnt}] n={size} rms={level:.4f} img={1 if image is not None else 0} '
                f'flush={int(flush)} listen={is_listen} kv={int(dec.get("kv_len") or 0)} '
                f'prefill={pre_ms:.0f}ms decode={float(dec.get("ms") or 0):.0f}ms '
                f'{"(dropped) " if epoch != self.epoch else ""}text={text!r}',
                flush=True,
            )
            if epoch != self.epoch:
                continue
            if flush:
                self.await_reply_until = time.time() + AWAIT_REPLY_S

            if not is_listen:
                if text and not self.turn_open:
                    self.turn_open = True
                    self.reply_open_at = time.time()
                    self.speak_ticks = 0
                    self.reply_text = ''
                    self.reply_audio_at = 0.0
                    self.reply_audio_s = 0.0
                    self.await_reply_until = 0.0
                    if not flush and self.user_talking():
                        # It took a breath for the end. What it says waits until they have stopped.
                        self.hold_until = time.time() + HOLD_MAX_S
                        print('[Hold] reply began over the user, kept until they stop', flush=True)
                    await self.send({'type': 'response.created'})
                if self.turn_open:
                    self.speak_ticks += 1
                    if text:
                        self.reply_text += text
                        await self.send({'type': 'response.audio_transcript.delta', 'delta': text})
            elif self.turn_open:
                # The server marks an end of turn on every chunk: a reply is over when the model goes back to listening.
                self.turn_open = False
                said = ' '.join(self.reply_text.split())
                self.last_reply = said
                if said:
                    self.dialog.append(('You', said[:200]))
                await self.send({'type': 'response.done'})
            self.ticked.set()

    async def say(self, name, b64, seconds):
        if not self.reply_audio_at:
            self.reply_audio_at = time.time()
        self.reply_audio_s += seconds
        await self.send({'type': 'response.audio.delta', 'delta': b64})
        print(f'[WAV] {name} ({seconds * 1000:.0f}ms)', flush=True)

    async def wav_loop(self):
        await self.started.wait()
        while not self.closed.is_set():
            try:
                for name, b64, seconds in await asyncio.to_thread(self.backend.collect_new_wavs):
                    if self.closed.is_set():
                        break
                    if time.time() < self.wav_guard_until:
                        # The tail of a reply that was cut, finished after the cut.
                        print(f'[WAV] dropped {name} ({seconds * 1000:.0f}ms)', flush=True)
                        continue
                    if self.hold_until:
                        self.held.append((name, b64, seconds))
                        continue
                    await self.say(name, b64, seconds)
                if self.hold_until and not self.user_talking():
                    held, self.held, self.hold_until = self.held, [], 0.0
                    print(f'[Hold] the user stopped: saying {len(held)} kept piece(s)', flush=True)
                    for piece in held:
                        await self.say(*piece)
                elif self.hold_until and time.time() >= self.hold_until:
                    print(f'[Hold] the user kept talking: {len(self.held)} piece(s) never said', flush=True)
                    self.held, self.hold_until = [], 0.0
            except Exception as exc:
                print(f'[Warn] wav_loop: {exc}', flush=True)
            await asyncio.sleep(0.03)

    async def interrupt(self):
        """The user talked over the reply. Stop it now, and listen."""
        if self.closed.is_set() or not self.started.is_set():
            return
        self.epoch += 1
        was_speaking = self.turn_open
        self.wav_guard_until = time.time() + 0.8
        self.held, self.hold_until = [], 0.0
        # What is queued is the silence the app sent while the speakers were on;
        # the user's first words come right behind this message.
        self.clear_audio()
        await asyncio.to_thread(self.backend.send_break, 'user_interrupt')
        self.backend.skip_pending_wavs()
        if self.turn_open:
            said = ' '.join(self.reply_text.split())
            self.last_reply = said
            if said:
                self.dialog.append(('You', f'{said[:160]} (cut short by the user)'))
        self.turn_open = False
        self.speak_ticks = 0
        self.await_reply_until = 0.0
        await self.send({'type': 'response.done', 'interrupted': True})
        print(f'[Interrupt] reply cut (model was {"speaking" if was_speaking else "done"})', flush=True)
        if not was_speaking:
            return
        try:
            async with self.gw.gpu_lock:
                ms = await asyncio.to_thread(self.backend.reset_session, self.voice_prompt(recap=True), 1)
            self.wav_guard_until = time.time() + 0.6
            print(f'[Interrupt] listening again after {ms:.0f}ms', flush=True)
        except Exception as exc:
            print(f'[Error] reset after interrupt failed: {exc}', flush=True)

    # -- the hands ----------------------------------------------------------

    async def call_tool(self, name, args):
        self.call_seq += 1
        call_id = f'cpp_{self.call_seq}'
        future = asyncio.get_running_loop().create_future()
        self.pending_calls[call_id] = future
        print(f'[Action] {name} {json.dumps(args)}', flush=True)
        sent = await self.send({
            'type': 'response.function_call_arguments.done',
            'call_id': call_id,
            'name': name,
            'arguments': json.dumps(args),
        })
        if not sent:
            self.pending_calls.pop(call_id, None)
            return None
        try:
            output, screen = await asyncio.wait_for(future, timeout=TOOL_TIMEOUT_S)
        except (asyncio.TimeoutError, asyncio.CancelledError):
            self.pending_calls.pop(call_id, None)
            return None
        print(f'[ActionResult] {output[:200]}', flush=True)
        return output, screen

    async def run_plan(self, said, screen, heard_at):
        self.planning = True
        # Speech recognition cuts a sentence at every pause ("can you draw a dog", "in Paint"):
        # what was said a moment ago and led to nothing is read together with this.
        now = time.time()
        lately = [words for at, words in self.unacted if now - at <= MERGE_S]
        whole = ' '.join(lately + [said])[-600:]
        earlier = list(self.earlier)[:max(0, len(self.earlier) - len(lately))]
        try:
            did = await self.plan_steps(whole, screen, earlier, heard_at)
        finally:
            self.planning = False
        # Enough to know what "again", "more" and "the other one" mean.
        self.earlier.append((said[:200], did))
        if did:
            self.unacted.clear()
        else:
            self.unacted.append((now, said[:200]))

    async def voice_answer(self, heard_at):
        """
        What the voice said back to what was heard at `heard_at`, once it has
        said it, or enough of it. Empty when it said nothing in time.
        """
        deadline = heard_at + ANSWER_WAIT_S
        while not self.closed.is_set():
            mine = self.reply_open_at >= heard_at - ANSWER_BEFORE_S
            if mine and not self.turn_open:
                return self.last_reply
            so_far = ' '.join(self.reply_text.split())
            if mine and so_far and time.time() - self.reply_open_at >= ANSWER_ENOUGH_S:
                return so_far
            left = deadline - time.time()
            if left <= 0:
                return so_far if mine else ''
            self.ticked.clear()
            try:
                await asyncio.wait_for(self.ticked.wait(), timeout=min(left, 0.5))
            except asyncio.TimeoutError:
                pass
        return ''

    async def voice_first(self):
        """
        Wait, briefly, for the voice to have had its chance to start answering:
        the chunk that closes what the user said, and the one after it. Most
        replies start on one of those two, and one that has not is not waited for.
        """
        deadline = time.time() + VOICE_FIRST_S
        while not self.turn_open and not self.closed.is_set():
            heard = not self.user_pending and self.tick > self.flush_tick
            left = deadline - time.time()
            if heard or left <= 0:
                return
            self.ticked.clear()
            try:
                await asyncio.wait_for(self.ticked.wait(), timeout=left)
            except asyncio.TimeoutError:
                return

    async def plan_steps(self, said, screen, earlier, heard_at):
        """
        What to do about what was said: asked from the words first, which is
        quickest, and when those gave nothing to do, asked once more with what
        the voice answered. The voice hears the user itself, and tells them
        what it took the request to be.
        """
        await self.voice_first()
        did = await self.plan_chain(said, planner_request(screen, said, earlier), ACT_BAR)
        if did or self.closed.is_set() or not self.utterances.empty():
            return did
        answered = await self.voice_answer(heard_at)
        if not answered or self.closed.is_set() or not self.utterances.empty():
            return did
        print(f'[Plan] the voice answered {answered[:120]!r}: asked again', flush=True)
        return await self.plan_chain(said, planner_request(screen, said, earlier, answered[:300]), REPLY_BAR)

    async def plan_chain(self, said, request, first_bar):
        steps = [{'role': 'user', 'content': request}]
        did = []
        used = set()
        last_call = ''
        for _ in range(MAX_PLAN_STEPS):
            if self.closed.is_set():
                break
            messages = merge_roles([{'role': 'system', 'content': self.plan_system}] + steps)
            # Whether there is anything (more) to do is settled by how far it leans, not by its
            # first word: it calls a good many plain commands conversation, or done, by a whisker.
            bar = first_bar if len(steps) == 1 else NEXT_BAR
            try:
                async with self.gw.gpu_lock:
                    reply, share, ms = await asyncio.to_thread(self.backend.decide, messages, self.plan_schema)
                    pressed = share is not None and share >= bar and parse_plan(reply, self.tools) is None
                    if pressed:
                        reply, more = await asyncio.to_thread(self.backend.plan, messages, self.act_schema)
                        ms += more
            except Exception as exc:
                print(f'[Warn] planner failed: {exc}', flush=True)
                break
            call = parse_plan(reply, self.tools)
            odds = '' if share is None else f' act={share:.2f}'
            print(f'[Plan] {ms:.0f}ms{odds} said={said!r} -> {reply}', flush=True)
            # Kept word for word: the server has these very tokens cached, and a re-spelling would cost them.
            steps.append({'role': 'assistant', 'content': reply or json.dumps({'kind': ALL_DONE})})
            if call is None or reply == last_call:
                break
            last_call = reply
            name, args = call
            if pressed and name in used:
                # It was in two minds about there being more to do, and what it came up with is
                # what it has just done. Pressed like that it would click its way round the page.
                print(f'[Plan] {name} again, on a hunch: left at that', flush=True)
                break
            used.add(name)
            did.append(f'{name} {json.dumps(args)[:160]}')
            outcome = await self.call_tool(name, args)
            if outcome is None:
                break
            output, after = outcome
            done = any(tool['name'] == name and tool['final'] for tool in self.tools)
            if done or not self.utterances.empty():
                # A hand-off needs no follow-up, and something new the user said outranks finishing this.
                break
            steps.append({'role': 'user', 'content': planner_followup(name, output, after, said)})
        return did

    async def planner_loop(self):
        await self.started.wait()
        while not self.closed.is_set():
            getter = asyncio.ensure_future(self.utterances.get())
            closer = asyncio.ensure_future(self.closed.wait())
            done, pending = await asyncio.wait({getter, closer}, return_when=asyncio.FIRST_COMPLETED)
            for task in pending:
                task.cancel()
            if getter not in done:
                break
            said, screen, heard_at = getter.result()
            try:
                await self.run_plan(said, screen, heard_at)
            except Exception as exc:
                print(f'[Warn] planner step failed: {exc}', flush=True)
                traceback.print_exc()

    # -- life ---------------------------------------------------------------

    async def start(self):
        """Wait for the client to say who it is, then hand it a fresh conversation."""
        try:
            await asyncio.wait_for(self.configured.wait(), timeout=3.0)
        except asyncio.TimeoutError:
            pass
        if self.closed.is_set():
            return
        try:
            async with self.gw.gpu_lock:
                if not self.backend.alive():
                    await asyncio.to_thread(self.backend.start_and_init)
                ms = await asyncio.to_thread(self.backend.reset_session, self.voice_prompt(), 1)
            print(f'[Info] session ready in {ms:.0f}ms ({len(self.tools)} tools)', flush=True)
        except Exception as exc:
            print(f'[Error] session start failed: {exc}', flush=True)
            traceback.print_exc()
            await self.send({'type': 'error', 'error': {'message': str(exc)}})
            self.closed.set()
            return
        self.started.set()
        await self.send({
            'type': 'session.updated',
            'session': {'model': f'llama.cpp-omni/{os.path.basename(self.backend.llm_path)}'},
        })

    async def run(self):
        await asyncio.gather(
            self.recv_loop(),
            self.start(),
            self.duplex_loop(),
            self.wav_loop(),
            self.planner_loop(),
            return_exceptions=True,
        )


class CppDuplexGateway:
    def __init__(self, backend):
        self.backend = backend
        self.gpu_lock = asyncio.Lock()
        self.active = None

    async def handle_client(self, ws):
        print('[Info] Skydive client connected (llama.cpp-omni C++ CUDA)', flush=True)
        # One conversation at a time: a new client takes over from the old.
        if self.active is not None:
            self.active.closed.set()
            self.active.audio_evt.set()
        session = DuplexSession(self, ws)
        self.active = session
        try:
            await session.run()
        finally:
            session.closed.set()
            print('[Info] Skydive client disconnected', flush=True)
            if self.active is session:
                self.active = None
                # Stop anything still being said. The model stays loaded: the next client gets a reset, not a reload.
                await asyncio.to_thread(self.backend.send_break, 'session_end')
                self.backend.skip_pending_wavs()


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
    async with websockets.serve(
        gw.handle_client,
        args.host,
        args.port,
        max_size=16 * 1024 * 1024,
        ping_interval=20,
        ping_timeout=20,
    ):
        # Said once the port is open: the app dials the moment it reads this line.
        print(f'[Stage] ready ws://{args.host}:{args.port}/v1/realtime', flush=True)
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
    parser.add_argument('--ctx-size', type=int, default=10240)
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
