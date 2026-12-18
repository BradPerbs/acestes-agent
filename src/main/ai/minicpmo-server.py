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
    (re.compile(r'\[(?:TAP|CLICK_TEXT|CLICK):\s*([^0-9\]]+[^\]]*)\]', re.IGNORECASE), 'tap_ui'),
    (re.compile(r'\[(?:URL|GOTO|NAVIGATE):\s*([^\]]+)\]', re.IGNORECASE), 'open_url'),
    (re.compile(r'\[FOCUS:\s*([^\]]+)\]', re.IGNORECASE), 'focus_window'),
    (re.compile(r'\[TYPE:\s*([^\]]+)\]', re.IGNORECASE), 'type_text'),
    (re.compile(r'\[(?:KEYS|KEY|PRESS|HOTKEY):\s*([^\]]+)\]', re.IGNORECASE), 'press_keys'),
    (re.compile(r'\[SCROLL:\s*(up|down)(?:\s*,\s*(\d+))?\]', re.IGNORECASE), 'scroll_screen'),
    (re.compile(r'\[OPEN:\s*([^\]]+)\]', re.IGNORECASE), 'open_app'),
    (re.compile(r'\[DRAW:\s*(circle|highlight|arrow|underline)\s*:\s*(\d+)\s*,\s*(\d+)(?:\s*:\s*([^\]]+))?\]', re.IGNORECASE), 'draw_on_screen'),
    (re.compile(r'\[AGENT:\s*([^\]]+)\]', re.IGNORECASE), 'delegate_to_agent'),
    (re.compile(r'\[STEER:\s*([^\]]+)\]', re.IGNORECASE), 'steer_agent'),
    (re.compile(r'\[STOP\]', re.IGNORECASE), 'stop_agent'),
]

_TAG_BRACKET_RE = re.compile(r'\[[^\]]*\]')
_PARTIAL_OPEN_TAG_RE = re.compile(r'\[(?:CLICK|CLICK_TEXT|TAP|URL|GOTO|NAVIGATE|FOCUS|TYPE|KEYS|KEY|PRESS|HOTKEY|SCROLL|OPEN|DRAW|AGENT|STEER|STOP)\b[^\]]*$', re.IGNORECASE)
_PARTIAL_CLOSE_TAG_RE = re.compile(r'^[^\[]*\]')

_NEGATION_RE = re.compile(r"\b(can'?t|cannot|couldn'?t|won'?t|unable|don'?t|not able|no longer)\b", re.IGNORECASE)
_COMMITMENT_RE = re.compile(
    r"\b(?:i(?:'ll| will| am|'m)|let me|sure[,! ]|alright[,! ]|okay[,! ]|ok[,! ]|on it[,! ]|got it[,! ])"
    r"|\b(?:opening|launching|starting|closing|switching|changing|going|navigating|scrolling|clicking|typing|searching|playing|minimizing|maximizing|refreshing|reloading)\b",
    re.IGNORECASE,
)


_TAG_NAME_SPACE_RE = re.compile(r'\[\s*([A-Za-z](?:[A-Za-z ]{0,12}))\s*(:|\])')


_COMPACT_APP_NAMES = {
    'chrome': 'chrome',
    'googlechrome': 'google chrome',
    'firefox': 'firefox',
    'notepad': 'notepad',
    'terminal': 'terminal',
    'windowsterminal': 'windows terminal',
    'explorer': 'explorer',
    'fileexplorer': 'file explorer',
    'spotify': 'spotify',
    'discord': 'discord',
    'slack': 'slack',
    'vscode': 'code',
    'code': 'code',
    'edge': 'msedge',
    'msedge': 'msedge',
    'microsoftedge': 'msedge',
    'calc': 'calc',
    'calculator': 'calculator',
    'paint': 'mspaint',
    'settings': 'settings',
    'taskmgr': 'taskmgr',
    'taskmanager': 'task manager',
    'powershell': 'powershell',
    'cmd': 'cmd',
}


def _clean_app_name(raw):
    s = re.sub(r'\s+', ' ', str(raw or '')).strip()
    compact = re.sub(r'\s+', '', s).lower()
    return _COMPACT_APP_NAMES.get(compact, s)
def _normalize_split_tag_names(text):
    """Repair spaces introduced when BPE splits a tag keyword across 1-second chunks (e.g. '[OP EN: chrome]')."""
    def _fix(m):
        word = m.group(1).replace(' ', '')
        if word.upper() in ('CLICK', 'CLICK_TEXT', 'TAP', 'URL', 'GOTO', 'NAVIGATE', 'FOCUS', 'TYPE', 'KEYS', 'KEY', 'PRESS', 'HOTKEY', 'SCROLL', 'OPEN', 'DRAW', 'AGENT', 'STEER', 'STOP'):
            return f'[{word}{m.group(2)}'
        return m.group(0)
    return _TAG_NAME_SPACE_RE.sub(_fix, text or '')


def strip_visible_tags(text, state=None):
    """Remove complete or chunk-split `[...]` action tags from text shown in the Buddy notch."""
    s = str(text or '')
    if state is None:
        s = _TAG_BRACKET_RE.sub('', s)
        s = re.sub(r'\[[^\]]*$', '', s)
        if '[' not in s and ']' in s:
            s = _PARTIAL_CLOSE_TAG_RE.sub('', s)
        return s.strip()
    out = []
    in_tag = bool(state.get('in_tag'))
    for ch in s:
        if not in_tag:
            if ch == '[':
                in_tag = True
            else:
                out.append(ch)
        else:
            if ch == ']':
                in_tag = False
    state['in_tag'] = in_tag
    return ''.join(out).strip()


_TYPED_DOMAIN_SPACE_RE = re.compile(
    r'^(?:https?://)?([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)\.\s+(com|io|org|net|ai|dev|co|app|gg|tv|me|uk|de|fr|it|xyz|cloud|site)(/\S*)?$',
    re.IGNORECASE,
)


def parse_action_tags(text):
    """Extract optional inline Skydive tool tags emitted by MiniCPM-o in exact textual order."""
    normalized = _normalize_split_tag_names(text)
    raw_matches = []
    clean = normalized
    for pattern, name in ACTION_PATTERNS:
        for match in pattern.finditer(normalized):
            if name == 'click_screen':
                args = {'x': int(match.group(1)), 'y': int(match.group(2))}
                if match.group(3):
                    args['label'] = match.group(3).strip()
            elif name == 'tap_ui':
                args = {'label': match.group(1).strip()}
            elif name == 'open_url':
                raw_url = re.sub(r'\s+', '', match.group(1).strip())
                if raw_url and not re.match(r'^https?://', raw_url, re.IGNORECASE):
                    raw_url = 'https://' + raw_url
                args = {'url': raw_url}
            elif name == 'focus_window':
                args = {'name': match.group(1).strip()}
            elif name == 'type_text':
                raw_type = match.group(1).strip()
                submit = False
                if re.search(r'\|\s*enter\s*$', raw_type, re.IGNORECASE):
                    raw_type = re.sub(r'\s*\|\s*enter\s*$', '', raw_type, flags=re.IGNORECASE).strip()
                    submit = True
                if _TYPED_DOMAIN_SPACE_RE.match(raw_type):
                    raw_type = re.sub(r'\.\s+', '.', raw_type)
                args = {'text': raw_type, **({'submit': True} if submit else {})}
            elif name == 'press_keys':
                args = {'keys': match.group(1).strip()}
            elif name == 'scroll_screen':
                args = {'direction': match.group(1).lower(), 'amount': int(match.group(2) or 4)}
            elif name == 'open_app':
                args = {'name': _clean_app_name(match.group(1))}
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
            raw_matches.append((match.start(), match.end(), name, args))
        clean = pattern.sub('', clean)
    raw_matches.sort(key=lambda item: item[0])
    calls = []
    last_end = -1
    for start, end, name, args in raw_matches:
        if start < last_end:
            continue
        last_end = end
        calls.append((name, args))
    return clean.strip(), calls


def infer_fallback_action(spoken_text):
    """Safety net when MiniCPM-o explicitly promises a computer action without emitting a tag."""
    text = re.sub(r'\s+', ' ', str(spoken_text or '')).strip()
    if len(text) < 6 or _NEGATION_RE.search(text):
        return None
    if not _COMMITMENT_RE.search(text):
        return None
    low = text.lower()

    # Pure instant keyboard / scroll reflexes
    if re.search(r'\b(?:open|opening)\s+(?:a\s+)?new\s+tab\b', low) and not re.search(r'\b(?:and|to|for\s+you\s+and|with|youtube|google|search|go\s+to)\b', low.split('new tab', 1)[-1]):
        return ('press_keys', {'keys': 'ctrl+t'})
    if re.search(r'\b(?:close|closing)\s+(?:this|the|current)?\s*tab\b', low):
        return ('press_keys', {'keys': 'ctrl+w'})
    if re.search(r'\b(?:refresh|refreshing|reload|reloading)\s+(?:the\s+|this\s+)?(?:page|tab|browser)\b', low):
        return ('press_keys', {'keys': 'ctrl+r'})
    if re.search(r'\b(?:scroll|scrolling)\s+down\b', low):
        return ('scroll_screen', {'direction': 'down', 'amount': 5})
    if re.search(r'\b(?:scroll|scrolling)\s+up\b', low):
        return ('scroll_screen', {'direction': 'up', 'amount': 5})

    # Simple single-app open (only when not chained with "and ..." multi-step work)
    m_open = re.search(
        r'\b(?:open|opening|launch|launching)\s+(?:up\s+)?'
        r'(google\s+chrome|chrome|microsoft\s+edge|edge|firefox|notepad|calculator|terminal|windows\s+terminal|vs\s*code|visual\s+studio\s+code|file\s+explorer|explorer|spotify|discord|slack|paint|settings|task\s+manager)\b',
        low,
    )
    if m_open and not re.search(r'\b(?:and|to|search|play|check|go\s+to|navigate|open\s+a|youtube|gmail|tab)\b', low[m_open.end():]):
        return ('open_app', {'name': m_open.group(1).strip()})

    # Multi-step or specific UI/browser action commitment -> delegate to full Acestes agent
    if re.search(
        r'\b(?:'
        r'(?:open|opening|launch|launching)\s+(?:up\s+)?(?:google\s+chrome|chrome|edge|firefox|browser|youtube|gmail|spotify|code|vs\s*code|terminal|notepad|settings|a\s+new\s+tab)'
        r'|(?:switch|switching|change|changing)\s+(?:the\s+)?(?:tab|window)\b'
        r'|(?:go|going|navigate|navigating)\s+to\s+\S+'
        r'|(?:click|clicking|type|typing|search|searching|play|playing)\s+\S+'
        r')',
        low,
    ):
        return ('delegate_to_agent', {'task': f'Complete the user request that Buddy just committed to: {text}'})

    return None


def downsample_24k_to_16k(int16_pcm):
    """Fast linear 24 kHz -> 16 kHz resampling (3:2 ratio) returning float32 in [-1, 1]."""
    if int16_pcm.size == 0:
        return np.zeros(0, dtype=np.float32)
    floats = int16_pcm.astype(np.float32) / 32768.0
    n_out = max(1, (floats.size * 2) // 3)
    xp = np.linspace(0.0, floats.size - 1, floats.size, dtype=np.float32)
    x = np.linspace(0.0, floats.size - 1, n_out, dtype=np.float32)
    return np.interp(x, xp, floats).astype(np.float32)


def float32_to_pcm16_b64(waveform, trim_pad=True):
    """Convert 24 kHz float32 audio waveform to base64 signed 16-bit LE PCM, trimming only artificial left-pad zeros."""
    if waveform is None:
        return ''
    if isinstance(waveform, torch.Tensor):
        waveform = waveform.detach().cpu().float().numpy()
    arr = np.asarray(waveform, dtype=np.float32).reshape(-1)
    if arr.size == 0:
        return ''
    if trim_pad:
        # MiniCPM-o left-pads non-final audio chunks with exact zeros to reach 24000 samples.
        # Only trim large leading zero blocks (>50ms); never clip the right edge of a mid-sentence chunk!
        nz = np.flatnonzero(np.abs(arr) > 2e-4)
        if nz.size == 0:
            return ''
        first_nz = int(nz[0])
        if first_nz > 1200:
            start = max(0, first_nz - 240)
            arr = arr[start:]
    clipped = np.clip(arr, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype('<i2')
    return base64.b64encode(pcm16.tobytes()).decode('ascii')


def ensure_english_ref_audio(model_id):
    """Load OpenBMB's real human English studio voice sample (trimmed to ~3.5s for fast, low-VRAM CosyVoice2)."""
    en_wav = os.path.join(os.getcwd(), 'natural_en_ref.wav')
    if not os.path.exists(en_wav) or os.path.getsize(en_wav) < 16000:
        for asset in (
            'assets/audio_cases/hermione__system_ref_audio.wav',
            'assets/audio_cases/elon_musk__system_ref_audio.wav',
            'assets/HT_ref_audio.wav',
        ):
            try:
                src_path = hf_hub_download(model_id, asset)
                y, _ = librosa.load(src_path, sr=16000, mono=True)
                # Keep 3.5s of clean speech: rich timbre for CosyVoice2 while halving flow cache VRAM.
                max_samples = int(3.5 * 16000)
                if len(y) > max_samples:
                    y = y[:max_samples].copy()
                    fade = min(480, len(y))
                    y[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
                import wave
                pcm16 = (np.clip(y, -1.0, 1.0) * 32767.0).astype('<i2')
                with wave.open(en_wav, 'wb') as wf:
                    wf.setnchannels(1)
                    wf.setsampwidth(2)
                    wf.setframerate(16000)
                    wf.writeframes(pcm16.tobytes())
                print(f'[Info] prepared natural human English reference voice ({len(y)/16000:.2f}s) from {asset}', flush=True)
                return en_wav, y.astype(np.float32)
            except Exception as exc:
                print(f'[Warn] could not prepare reference voice {asset}: {exc}', flush=True)
    if os.path.exists(en_wav) and os.path.getsize(en_wav) >= 16000:
        try:
            ref_audio, _ = librosa.load(en_wav, sr=16000, mono=True)
            return en_wav, ref_audio.astype(np.float32)
        except Exception as exc:
            print(f'[Warn] could not read natural_en_ref.wav: {exc}', flush=True)
    try:
        ref_wav_path = hf_hub_download(model_id, 'assets/HT_ref_audio.wav')
        ref_audio, _ = librosa.load(ref_wav_path, sr=16000, mono=True)
        return ref_wav_path, ref_audio.astype(np.float32)
    except Exception as exc:
        print(f'[Warn] could not load default reference audio: {exc}', flush=True)
        return None, None


def _install_llm_cudagraph(duplex, max_cache_len=3072):
    """Install a StaticCache + CUDA Graph single-token decode fast path on StreamDecoder."""
    import types
    from transformers import DynamicCache, StaticCache

    dec = duplex.decoder
    llm = dec.m
    llm_model = llm.model
    dev = next(llm_model.parameters()).device
    dtype = torch.bfloat16
    neg_inf = torch.finfo(dtype).min

    try:
        sc = StaticCache(config=llm.config, max_batch_size=1, max_cache_len=max_cache_len, device=dev, dtype=dtype)
        st_emb = torch.zeros(1, 1, llm.config.hidden_size, device=dev, dtype=dtype)
        st_pos = torch.zeros(1, 1, device=dev, dtype=torch.long)
        st_cpos = torch.zeros(1, device=dev, dtype=torch.long)
        st_mask = torch.full((1, 1, 1, max_cache_len), neg_inf, device=dev, dtype=dtype)
        st_mask[0, 0, 0, 0] = 0.0

        # Warmup on a side stream before CUDA Graph capture (including 152k lm_head).
        s = torch.cuda.Stream(device=dev)
        s.wait_stream(torch.cuda.current_stream(device=dev))
        with torch.cuda.stream(s), torch.no_grad():
            for _ in range(3):
                w_out = llm_model(
                    inputs_embeds=st_emb,
                    position_ids=st_pos,
                    cache_position=st_cpos,
                    past_key_values=sc,
                    attention_mask=st_mask,
                    use_cache=True,
                )
                _ = llm.lm_head(w_out.last_hidden_state)[:, -1]
        torch.cuda.current_stream(device=dev).wait_stream(s)

        graph = torch.cuda.CUDAGraph()
        with torch.cuda.graph(graph), torch.no_grad():
            g_out = llm_model(
                inputs_embeds=st_emb,
                position_ids=st_pos,
                cache_position=st_cpos,
                past_key_values=sc,
                attention_mask=st_mask,
                use_cache=True,
            )
            st_hidden = g_out.last_hidden_state
            st_logits = llm.lm_head(st_hidden)[:, -1]
        torch.cuda.synchronize(dev)
    except Exception as exc:
        print(f'[Warn] LLM CUDA Graph capture skipped (falling back to eager): {exc}', flush=True)
        return

    cur_len_ref = [0]
    orig_reset = dec.reset
    utils_mod = sys.modules.get(dec.__class__.__module__)
    drop_fn = getattr(utils_mod, 'drop_tokens_from_cache', None)
    zero_val = torch.zeros(1, device=dev, dtype=dtype)
    neg_val = torch.tensor(neg_inf, device=dev, dtype=dtype)

    def _reset(self_dec):
        orig_reset()
        cur_len_ref[0] = 0
        st_mask.fill_(neg_inf)
        self_dec.cache = sc

    def _get_cache_length(self_dec):
        return cur_len_ref[0]

    @torch.no_grad()
    def _fast_feed(self_dec, embeds, return_logits=False):
        L = embeds.size(0)
        pos = cur_len_ref[0]
        if pos + L > max_cache_len:
            # Emergency trim if caller bypassed enforce_window.
            trim = (pos + L) - (max_cache_len - 512)
            self_dec._drop_tokens_from_cache(max(trim, 256))
            pos = cur_len_ref[0]

        if L == 1:
            st_emb.copy_(embeds.to(dtype=dtype).view(1, 1, -1))
            st_pos.fill_(pos)
            st_cpos.fill_(pos)
            st_mask[0, 0, 0, pos] = 0.0
            graph.replay()
            cur_len_ref[0] = pos + 1
            self_dec.cache = sc
            if return_logits:
                return st_logits.clone(), st_hidden.clone()
            return

        # Batched prefill (L > 1) writing directly into the same StaticCache slots.
        pos_ids = torch.arange(pos, pos + L, device=dev, dtype=torch.long).unsqueeze(0)
        cpos = torch.arange(pos, pos + L, device=dev, dtype=torch.long)
        pmask = torch.full((1, 1, L, max_cache_len), neg_inf, device=dev, dtype=dtype)
        if pos > 0:
            pmask[:, :, :, :pos] = 0.0
        tri = torch.tril(torch.ones((L, L), device=dev, dtype=torch.bool))
        pmask[:, :, :, pos:pos + L] = torch.where(tri, zero_val, neg_val)
        out = llm_model(
            inputs_embeds=embeds.to(dtype=dtype).unsqueeze(0),
            position_ids=pos_ids,
            cache_position=cpos,
            past_key_values=sc,
            attention_mask=pmask,
            use_cache=True,
        )
        st_mask[0, 0, 0, pos:pos + L] = 0.0
        cur_len_ref[0] = pos + L
        self_dec.cache = sc
        if return_logits:
            last_h = out.last_hidden_state[:, -1:, :]
            logits = llm.lm_head(last_h)[:, -1]
            return logits, last_h

    def _drop_tokens(self_dec, length):
        cur = cur_len_ref[0]
        if cur <= 0 or length <= 0 or drop_fn is None:
            return False
        preserve = self_dec._system_preserve_length
        if preserve + length > cur:
            return False
        # Slice active prefix into a temporary DynamicCache so MiniCPM-o's exact RoPE
        # position-shift math runs unchanged, then write back in-place into StaticCache.
        dyn = DynamicCache()
        for layer_idx in range(len(sc.key_cache)):
            dyn.key_cache.append(sc.key_cache[layer_idx][:, :, :cur, :].clone())
            dyn.value_cache.append(sc.value_cache[layer_idx][:, :, :cur, :].clone())
        new_cache, new_offset, ok = drop_fn(
            cache=dyn,
            length=length,
            preserve=preserve,
            position_offset=self_dec._position_offset,
            rope_theta=self_dec._get_rope_theta(),
            inv_freq_cache=self_dec._rope_inv_freq_cache,
        )
        if not ok:
            return False
        new_len = new_cache.key_cache[0].shape[2]
        for layer_idx in range(len(sc.key_cache)):
            sc.key_cache[layer_idx][:, :, :new_len, :].copy_(new_cache.key_cache[layer_idx])
            sc.value_cache[layer_idx][:, :, :new_len, :].copy_(new_cache.value_cache[layer_idx])
        st_mask.fill_(neg_inf)
        if new_len > 0:
            st_mask[0, 0, 0, :new_len] = 0.0
        cur_len_ref[0] = new_len
        self_dec._position_offset = new_offset
        self_dec.cache = sc
        return True

    def _fast_enforce_window(self_dec):
        """Batch complete non-system unit drops into ONE single KV-cache shift (cuts ~1.5s freeze down to ~100ms)."""
        if not getattr(self_dec, '_window_enabled', False):
            return False
        cfg = self_dec._window_config
        cur = cur_len_ref[0]
        if cur <= cfg.basic_window_high_tokens:
            return False
        history = getattr(self_dec, '_unit_history', None)
        if not history:
            return False
        # Group non-system entries by unit_id in order, preserving system entries and the latest unit.
        ordered_units = []
        seen_uids = set()
        for entry in history:
            uid = entry.get('unit_id')
            if uid is None or entry.get('type') == 'system':
                continue
            if uid not in seen_uids:
                seen_uids.add(uid)
                ordered_units.append(uid)
        if len(ordered_units) <= 1:
            return False
        drop_uids = []
        drop_total = 0
        for uid in ordered_units[:-1]:
            if (cur - drop_total) <= cfg.basic_window_low_tokens:
                break
            unit_len = sum(int(e.get('length', 0)) for e in history if e.get('unit_id') == uid)
            drop_uids.append(uid)
            drop_total += unit_len
        if not drop_uids or drop_total <= 0:
            return False
        ok = self_dec._drop_tokens_from_cache(drop_total)
        if ok:
            drop_set = set(drop_uids)
            self_dec._unit_history = [e for e in history if e.get('unit_id') not in drop_set]
            self_dec._sliding_event_count = getattr(self_dec, '_sliding_event_count', 0) + 1
            self_dec._total_dropped_tokens = getattr(self_dec, '_total_dropped_tokens', 0) + drop_total
            self_dec._total_dropped_units = getattr(self_dec, '_total_dropped_units', 0) + len(drop_uids)
        return ok

    dec.reset = types.MethodType(_reset, dec)
    dec.get_cache_length = types.MethodType(_get_cache_length, dec)
    dec.feed = types.MethodType(_fast_feed, dec)
    dec._drop_tokens_from_cache = types.MethodType(_drop_tokens, dec)
    dec.enforce_window = types.MethodType(_fast_enforce_window, dec)
    st_mask.fill_(neg_inf)
    dec.cache = sc
    print(f'[Info] enabled LLM CUDA Graph StaticCache + single-pass window trim (max_cache_len={max_cache_len})', flush=True)


def _install_tts_cudagraph(tts, max_cache_len=1024):
    """Install a StaticCache + CUDA Graph single-token decode fast path on CosyVoice2 TTS."""
    import types
    import torch.nn.functional as F
    from transformers import StaticCache

    if getattr(tts, 'num_vq', 1) != 1:
        return
    tts_model = tts.model
    dev = next(tts_model.parameters()).device
    dtype = next(tts_model.parameters()).dtype
    neg_inf = torch.finfo(dtype).min

    try:
        sc = StaticCache(config=tts_model.config, max_batch_size=1, max_cache_len=max_cache_len, device=dev, dtype=dtype)
        st_emb = torch.zeros(1, 1, tts_model.config.hidden_size, device=dev, dtype=dtype)
        st_pos = torch.zeros(1, 1, device=dev, dtype=torch.long)
        st_cpos = torch.zeros(1, device=dev, dtype=torch.long)
        st_mask = torch.full((1, 1, 1, max_cache_len), neg_inf, device=dev, dtype=dtype)
        st_mask[0, 0, 0, 0] = 0.0

        s = torch.cuda.Stream(device=dev)
        s.wait_stream(torch.cuda.current_stream(device=dev))
        with torch.cuda.stream(s), torch.no_grad():
            for _ in range(3):
                out = tts_model(
                    inputs_embeds=st_emb,
                    position_ids=st_pos,
                    cache_position=st_cpos,
                    past_key_values=sc,
                    attention_mask=st_mask,
                    use_cache=True,
                )
                _ = tts.head_code[0](out.last_hidden_state[:, -1:, :]).float()
        torch.cuda.current_stream(device=dev).wait_stream(s)

        graph = torch.cuda.CUDAGraph()
        with torch.cuda.graph(graph), torch.no_grad():
            g_out = tts_model(
                inputs_embeds=st_emb,
                position_ids=st_pos,
                cache_position=st_cpos,
                past_key_values=sc,
                attention_mask=st_mask,
                use_cache=True,
            )
            st_logits = tts.head_code[0](g_out.last_hidden_state[:, -1:, :]).float()
        torch.cuda.synchronize(dev)
    except Exception as exc:
        print(f'[Warn] TTS CUDA Graph capture skipped (falling back to eager): {exc}', flush=True)
        return

    orig_generate_chunk = tts.generate_chunk
    tts_mod = sys.modules.get(tts.__class__.__module__)
    gen_logits_fn = getattr(tts_mod, 'gen_logits', None)
    tts_len_ref = [0]

    @torch.inference_mode()
    def _fast_generate_chunk(
        self_tts,
        inputs_embeds,
        temperature,
        repetition_penalty,
        eos_token,
        force_no_stop=False,
        max_new_token=500,
        min_new_tokens=0,
        past_key_values=None,
        logits_processors=None,
        text_start_pos=None,
    ):
        cond_len = inputs_embeds.shape[1]
        if cond_len == 0:
            return torch.zeros((1, 0, 1), device=inputs_embeds.device, dtype=torch.long), past_key_values
        if past_key_values is None:
            tts_len_ref[0] = 0
            st_mask.fill_(neg_inf)
        elif past_key_values is not sc or (tts_len_ref[0] + cond_len + max_new_token >= max_cache_len):
            return orig_generate_chunk(
                inputs_embeds=inputs_embeds,
                temperature=temperature,
                repetition_penalty=repetition_penalty,
                eos_token=eos_token,
                force_no_stop=force_no_stop,
                max_new_token=max_new_token,
                min_new_tokens=min_new_tokens,
                past_key_values=past_key_values,
                logits_processors=logits_processors,
                text_start_pos=text_start_pos,
            )

        if gen_logits_fn is not None:
            _, lp_list = gen_logits_fn(num_code=self_tts.config.num_audio_tokens, repetition_penalty=repetition_penalty)
        else:
            lp_list = []

        eos_t = eos_token.to(dev)
        temp = (temperature.unsqueeze(0).expand(1, -1).contiguous().view(-1, 1)).to(dev)
        new_tokens = torch.zeros(1, max_new_token, 1, device=dev, dtype=torch.long)
        base_pos = tts_len_ref[0] if text_start_pos is None else int(text_start_pos)
        if past_key_values is None:
            base_pos = 0

        end_t = 0
        for t in range(max_new_token):
            if t == 0:
                pos = tts_len_ref[0]
                pos_ids = torch.arange(base_pos, base_pos + cond_len, device=dev, dtype=torch.long).unsqueeze(0)
                cpos = torch.arange(pos, pos + cond_len, device=dev, dtype=torch.long)
                pmask = torch.full((1, 1, cond_len, max_cache_len), neg_inf, device=dev, dtype=dtype)
                if pos > 0:
                    pmask[:, :, :, :pos] = 0.0
                tri = torch.tril(torch.ones((cond_len, cond_len), device=dev, dtype=torch.bool))
                pmask[:, :, :, pos:pos + cond_len] = torch.where(
                    tri,
                    torch.zeros(1, device=dev, dtype=dtype),
                    torch.tensor(neg_inf, device=dev, dtype=dtype),
                )
                out = tts_model(
                    inputs_embeds=inputs_embeds.to(dtype=dtype),
                    position_ids=pos_ids,
                    cache_position=cpos,
                    past_key_values=sc,
                    attention_mask=pmask,
                    use_cache=True,
                )
                st_mask[0, 0, 0, pos:pos + cond_len] = 0.0
                tts_len_ref[0] = pos + cond_len
                logits = self_tts.head_code[0](out.last_hidden_state[:, -1:, :]).float().squeeze(1)
            else:
                pos = tts_len_ref[0]
                emb_prev = self_tts.emb_code[0](new_tokens[:, t - 1:t, 0]).to(dtype=dtype)
                st_emb.copy_(emb_prev)
                st_pos.fill_(base_pos + cond_len + t - 1)
                st_cpos.fill_(pos)
                st_mask[0, 0, 0, pos] = 0.0
                graph.replay()
                tts_len_ref[0] = pos + 1
                logits = st_logits.squeeze(1).clone()

            logits = logits / temp
            if t > 0 and lp_list:
                prev_ids = new_tokens[:, 0:t, 0]
                for lp in lp_list:
                    logits = lp(prev_ids, logits)

            if force_no_stop or t < min_new_tokens:
                logits[:, eos_t] = -torch.inf

            scores = F.softmax(logits, dim=-1)
            idx_next = torch.multinomial(scores, num_samples=1)  # [1, 1]
            new_tokens[:, t, 0] = idx_next[:, 0]
            end_t = t

            if not force_no_stop and (t == 0 or t >= min_new_tokens):
                if bool(idx_next.eq(eos_t).any().item()):
                    break
        else:
            # Loop completed all max_new_token steps without EOS; match original behavior
            # which excludes the final slot `t` (`new_tokens[:, 0:t, :]`).
            pass

        return new_tokens[:, 0:end_t, :], sc

    tts.generate_chunk = types.MethodType(_fast_generate_chunk, tts)
    print(f'[Info] enabled TTS CUDA Graph StaticCache (max_cache_len={max_cache_len})', flush=True)


def load_minicpmo(model_id, quant_mode='4bit', device='cuda'):
    print(f'[Stage] loading {model_id} (quant={quant_mode}, device={device})', flush=True)
    if device == 'cuda' and torch.cuda.is_available():
        torch.backends.cuda.matmul.allow_tf32 = True
        torch.backends.cudnn.allow_tf32 = True
        # Keep cudnn.benchmark=False: HiFT vocoder chunk lengths vary on first/last chunks,
        # and benchmark autotuning adds ~900ms stalls whenever a new length appears.
        torch.backends.cudnn.benchmark = False
        try:
            torch.set_float32_matmul_precision('high')
        except Exception:
            pass
        try:
            # Cap PyTorch CUDA allocations to dedicated VRAM (~88% of physical GPU) so
            # Windows WDDM never spills tensors into slow Shared GPU Memory while leaving
            # enough allocator headroom for prefill bursts without false OOMs.
            torch.cuda.set_per_process_memory_fraction(0.88, 0)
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
                # Disabling double-quant is ~2x faster per token on RTX 4090 (11.6ms vs 22.8ms).
                bnb_4bit_use_double_quant=False,
                bnb_4bit_quant_type='nf4',
                # Quantize llm + vpm to stay well inside 16 GB dedicated VRAM,
                # while keeping apm (Whisper audio encoder) and 0.5B tts in native BF16
                # for full speech-recognition accuracy on technical/domain words and fast TTS.
                llm_int8_skip_modules=[
                    'apm',
                    'tts',
                    'resampler',
                    'audio_projection_layer',
                    'audio_avg_pooler',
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
    try:
        model = AutoModel.from_pretrained(model_id, local_files_only=True, **kwargs)
        tokenizer = AutoTokenizer.from_pretrained(model_id, trust_remote_code=True, local_files_only=True)
    except Exception:
        model = AutoModel.from_pretrained(model_id, **kwargs)
        tokenizer = AutoTokenizer.from_pretrained(model_id, trust_remote_code=True)
    if device == 'cuda' and torch.cuda.is_available() and 'device_map' not in kwargs:
        model = model.to('cuda')
    model = model.eval()
    print(f'[Stage] model_loaded in {time.time() - t0:.1f}s', flush=True)

    print('[Stage] init_tts initializing CosyVoice2 streaming duplex...', flush=True)
    duplex = model.as_duplex(
        device='cuda' if (device == 'cuda' and torch.cuda.is_available()) else 'cpu',
        generate_audio=True,
        enable_float16=False,
        n_timesteps=3,
        force_listen_count=1,
        sliding_window_mode='basic',
        basic_window_high_tokens=2400,
        basic_window_low_tokens=1600,
        max_new_speak_tokens_per_chunk=28,
    )

    # Speed optimization 1: CUDA-Graphed StaticCache (including lm_head) for StreamDecoder.feed()
    if device == 'cuda' and torch.cuda.is_available() and hasattr(duplex, 'decoder') and hasattr(duplex.decoder.m, 'model'):
        _install_llm_cudagraph(duplex, max_cache_len=2560)

    # Speed optimization 1b: Merge <unit> + vision + audio feeds inside streaming_prefill into ONE Qwen3-8B pass
    # (cuts prefill weight-read latency from ~215ms down to ~105ms on frame ticks with 0 extra VRAM).
    if hasattr(duplex, 'streaming_prefill') and hasattr(duplex, 'decoder'):
        import types
        dec = duplex.decoder
        real_feed = dec.feed
        orig_prefill = duplex.streaming_prefill
        merge_state = {'active': False, 'buf': []}

        def _merging_feed(self_dec, embeds, return_logits=False):
            if not merge_state['active']:
                return real_feed(embeds, return_logits=return_logits)
            e = embeds.unsqueeze(0) if embeds.dim() == 1 else embeds
            merge_state['buf'].append(e)
            if not return_logits:
                return None
            merged = torch.cat(merge_state['buf'], dim=0)
            merge_state['buf'].clear()
            return real_feed(merged, return_logits=True)

        def _merged_streaming_prefill(self_dup, *sp_args, **sp_kwargs):
            merge_state['active'] = True
            merge_state['buf'].clear()
            try:
                return orig_prefill(*sp_args, **sp_kwargs)
            finally:
                if merge_state['buf']:
                    leftover = torch.cat(merge_state['buf'], dim=0)
                    merge_state['buf'].clear()
                    merge_state['active'] = False
                    real_feed(leftover, return_logits=False)
                else:
                    merge_state['active'] = False

        dec.feed = types.MethodType(_merging_feed, dec)
        duplex.streaming_prefill = types.MethodType(_merged_streaming_prefill, duplex)
        print('[Info] enabled single-pass merged vision+audio prefill', flush=True)

    # Speed optimization 2: CUDA-Graphed StaticCache for CosyVoice2 0.5B TTS token generator
    # Cuts 25-token TTS chunk generation from ~950ms to ~120ms.
    if device == 'cuda' and torch.cuda.is_available() and hasattr(model, 'tts') and hasattr(model.tts, 'generate_chunk'):
        _install_tts_cudagraph(model.tts, max_cache_len=1024)

    # Speed optimization 3: run CosyVoice2 DiT flow matching under BF16 Tensor Core autocast
    # (avoids FP16 Float-vs-Half errors while cutting token2wav from ~1380ms to ~280ms).
    if device == 'cuda' and torch.cuda.is_available():
        tok2wav = getattr(getattr(model, 'tts', None), 'audio_tokenizer', None)
        flow = getattr(tok2wav, 'flow', None)
        if flow is not None and hasattr(flow, 'inference_chunk'):
            orig_infer = flow.inference_chunk
            def _fast_infer_chunk(*f_args, **f_kwargs):
                with torch.amp.autocast('cuda', dtype=torch.bfloat16):
                    mel, cache_out = orig_infer(*f_args, **f_kwargs)
                return mel.float(), cache_out
            flow.inference_chunk = _fast_infer_chunk
            print('[Info] enabled BF16 Tensor Core autocast for CosyVoice2 flow', flush=True)

    # VRAM optimization: keep CosyVoice2 flow_cache_base on CPU and free old stream_cache
    # before copying on turn reset (eliminates ~1.4 GB peak VRAM spike and end-of-turn OOM).
    if device == 'cuda' and torch.cuda.is_available() and hasattr(duplex, '_init_token2wav_cache'):
        import types
        def _to_device_recursive(obj, target_dev):
            if isinstance(obj, torch.Tensor):
                return obj.to(target_dev, non_blocking=False).clone()
            if isinstance(obj, dict):
                return {k: _to_device_recursive(v, target_dev) for k, v in obj.items()}
            if isinstance(obj, list):
                return [_to_device_recursive(v, target_dev) for v in obj]
            if isinstance(obj, tuple):
                return tuple(_to_device_recursive(v, target_dev) for v in obj)
            return obj

        def _lean_init_token2wav_cache(self_dup, prompt_wav_path):
            tok = self_dup.model.tts.audio_tokenizer
            tok.stream_cache = None
            tok.hift_cache_dict = None
            self_dup.flow_cache_base = None
            self_dup.hift_cache_base = None
            torch.cuda.empty_cache()
            tok.cache = None
            flow_cache, hift_cache = tok.set_stream_cache(prompt_wav_path)
            self_dup.flow_cache_base = _to_device_recursive(flow_cache, 'cpu')
            self_dup.hift_cache_base = _to_device_recursive(hift_cache, 'cpu')
            del flow_cache, hift_cache
            torch.cuda.empty_cache()
            self_dup.pre_lookahead = int(tok.flow.pre_lookahead_len)
            self_dup.token2wav_initialized = True

        def _lean_reset_token2wav(self_dup):
            if self_dup.token2wav_initialized:
                tok = self_dup.model.tts.audio_tokenizer
                tok.stream_cache = None
                tok.hift_cache_dict = None
                torch.cuda.empty_cache()
                tok.stream_cache = _to_device_recursive(self_dup.flow_cache_base, 'cuda')
                tok.hift_cache_dict = _to_device_recursive(self_dup.hift_cache_base, 'cuda')
                self_dup.token2wav_buffer = [4218] * 3

        duplex._init_token2wav_cache = types.MethodType(_lean_init_token2wav_cache, duplex)
        duplex._reset_token2wav_for_new_turn = types.MethodType(_lean_reset_token2wav, duplex)
        print('[Info] enabled CPU-backed CosyVoice2 cache base (saves ~1.4 GB peak VRAM)', flush=True)

    # Silent action-tag TTS filter: strip `[TAG: ...]` tokens before CosyVoice2 TTS so
    # MiniCPM-o emits desktop tool tags silently without reading brackets aloud.
    if hasattr(duplex, '_convert_results_to_tts_input') and hasattr(duplex, '_generate_waveform_from_tokens'):
        import types
        tag_state = {'in_tag': False, 'had_speech': False}
        orig_convert = duplex._convert_results_to_tts_input
        orig_gen_wav = duplex._generate_waveform_from_tokens
        orig_prepare = duplex.prepare
        orig_tts_gen = model.tts.generate_chunk

        def _filtered_prepare(self_dup, *p_args, **p_kwargs):
            tag_state['in_tag'] = False
            tag_state['had_speech'] = False
            return orig_prepare(*p_args, **p_kwargs)

        def _filtered_convert(self_dup, results):
            # Fire newly completed action tags IMMEDIATELY before TTS + token2wav start (~450ms head start!).
            cb = getattr(self_dup, '_on_llm_chunk_done', None)
            if cb is not None:
                try:
                    cb(len(results))
                except Exception:
                    pass
            filtered = []
            has_spoken_text = False
            turn_ended = False
            for entry in results:
                tid = int(entry[0])
                eot = bool(entry[2]) if len(entry) > 2 else False
                if eot:
                    turn_ended = True
                tok_str = tokenizer.decode([tid], skip_special_tokens=True)
                if not tok_str:
                    # Special token (e.g. <|im_end|>): only keep if this chunk had real spoken tokens.
                    if not tag_state['in_tag'] and has_spoken_text:
                        filtered.append(entry)
                    continue
                if not tag_state['in_tag']:
                    if '[' in tok_str:
                        after = tok_str.split('[', 1)[1]
                        if ']' not in after:
                            tag_state['in_tag'] = True
                        continue
                    has_spoken_text = True
                    filtered.append(entry)
                else:
                    if ']' in tok_str:
                        tag_state['in_tag'] = False
                    continue
            if turn_ended:
                tag_state['in_tag'] = False
            if filtered and has_spoken_text:
                tag_state['had_speech'] = True
                return orig_convert(filtered)
            emb_w = self_dup.model.tts.emb_text.weight
            return torch.zeros((1, 0, emb_w.shape[-1]), device=emb_w.device, dtype=emb_w.dtype)

        def _guarded_tts_gen(self_tts, *g_args, **g_kwargs):
            emb = g_args[0] if g_args else g_kwargs.get('inputs_embeds')
            if emb is not None and emb.shape[1] == 0:
                return torch.zeros((1, 0, 1), device=emb.device, dtype=torch.long), g_kwargs.get('past_key_values')
            return orig_tts_gen(*g_args, **g_kwargs)

        def _filtered_gen_wav(self_dup, new_tokens, prompt_wav_path, is_last_chunk=False, force_flush=False):
            had = tag_state['had_speech']
            if is_last_chunk:
                tag_state['had_speech'] = False
                tag_state['in_tag'] = False
            if new_tokens.numel() == 0:
                if not is_last_chunk or not had:
                    return None
            return orig_gen_wav(new_tokens, prompt_wav_path, is_last_chunk=is_last_chunk, force_flush=force_flush)

        duplex.prepare = types.MethodType(_filtered_prepare, duplex)
        duplex._convert_results_to_tts_input = types.MethodType(_filtered_convert, duplex)
        duplex._generate_waveform_from_tokens = types.MethodType(_filtered_gen_wav, duplex)
        model.tts.generate_chunk = types.MethodType(_guarded_tts_gen, model.tts)
        print('[Info] enabled silent action-tag TTS filter', flush=True)

    # Burst-decode action tags in ONE tick: suppress <chunk_eos> while inside `[...]` and for
    # the first spoken token right after `]`, eliminating multi-second pauses mid-tag!
    if hasattr(duplex, 'decoder') and hasattr(duplex.decoder, 'decode'):
        import types
        dec = duplex.decoder
        orig_decode = dec.decode
        orig_prepare_burst = duplex.prepare
        burst_state = {'in_tag': False, 'tag_tokens': 0, 'post_tag_must': 0, 'nudge_speak': False, 'force_listen': False}
        chunk_eos_id = getattr(dec, 'chunk_eos_id', None)
        listen_id = getattr(duplex, 'listen_token_id', None)
        turn_ends = set(getattr(duplex, 'turn_terminator_token_ids', []) or [])
        chunk_terms = set(getattr(duplex, 'chunk_terminator_token_ids', []) or [])
        in_tag_suppress_ids = [
            int(t) for t in (
                ([chunk_eos_id] if chunk_eos_id is not None else [])
                + ([listen_id] if listen_id is not None else [])
                + list(turn_ends)
                + list(chunk_terms)
            )
            if t is not None
        ]

        def _burst_prepare(self_dup, *p_args, **p_kwargs):
            burst_state['in_tag'] = False
            burst_state['tag_tokens'] = 0
            burst_state['post_tag_must'] = 0
            burst_state['nudge_speak'] = False
            burst_state['force_listen'] = False
            return orig_prepare_burst(*p_args, **p_kwargs)

        def _burst_decode(self_dec, logits, *d_args, **d_kwargs):
            if burst_state['force_listen'] and listen_id is not None:
                burst_state['force_listen'] = False
                burst_state['nudge_speak'] = False
                return torch.tensor([listen_id], dtype=torch.long, device=logits.device)
            if burst_state['nudge_speak'] and listen_id is not None:
                burst_state['nudge_speak'] = False
                logits = logits.clone()
                logits[:, listen_id] = logits[:, listen_id] - 2.0
            # Only suppress terminators INSIDE `[...]` and for the first 2 spoken tokens right after `]`.
            # Never mask chunk_eos independently of turn_ends, or MiniCPM-o emits <|im_end|> mid-word!
            if (burst_state['in_tag'] or burst_state['post_tag_must'] > 0) and in_tag_suppress_ids:
                logits = logits.clone()
                logits[:, in_tag_suppress_ids] = float('-inf')
            tok_tensor = orig_decode(logits, *d_args, **d_kwargs)
            tid = int(tok_tensor.item())
            if tid == listen_id or tid in turn_ends:
                burst_state['in_tag'] = False
                burst_state['tag_tokens'] = 0
                burst_state['post_tag_must'] = 0
                return tok_tensor
            tok_str = tokenizer.decode([tid], skip_special_tokens=True)
            if not burst_state['in_tag']:
                if burst_state['post_tag_must'] > 0 and tok_str.strip():
                    burst_state['post_tag_must'] -= 1
                if '[' in tok_str:
                    after = tok_str.split('[', 1)[1]
                    if ']' in after:
                        burst_state['post_tag_must'] = 2
                    else:
                        burst_state['in_tag'] = True
                        burst_state['tag_tokens'] = 1
            else:
                burst_state['tag_tokens'] += 1
                if ']' in tok_str or burst_state['tag_tokens'] >= 20:
                    burst_state['in_tag'] = False
                    burst_state['tag_tokens'] = 0
                    burst_state['post_tag_must'] = 2
            return tok_tensor

        duplex._burst_state = burst_state
        duplex.prepare = types.MethodType(_burst_prepare, duplex)
        dec.decode = types.MethodType(_burst_decode, dec)
        print('[Info] enabled single-tick burst tag decoding', flush=True)

    ref_wav_path, ref_audio = ensure_english_ref_audio(model_id)
    if ref_wav_path:
        print(f'[Info] loaded reference voice: {ref_wav_path}', flush=True)

    if torch.cuda.is_available():
        alloc_gb = torch.cuda.memory_allocated() / (1024 ** 3)
        res_gb = torch.cuda.memory_reserved() / (1024 ** 3)
        print(f'[Info] VRAM allocated={alloc_gb:.2f} GB reserved={res_gb:.2f} GB', flush=True)

    return duplex, tokenizer, ref_wav_path, ref_audio


DEFAULT_SYSTEM_PROMPT = (
    'You are Acestes, a terse, ultra-fast desktop voice and vision copilot on Windows. '
    'Stay completely silent until the user speaks. Never volunteer greetings or describe the screen unless asked. '
    'When the user asks for ANY action, emit ONE silent tag FIRST, then say only 1 to 3 words (e.g. "Opening Chrome.", "Done.", "New tab."). '
    'For ANY website, URL, or domain, ALWAYS use [URL: https://domain.com] ONLY (never use ctrl+t or TYPE for websites). '
    'Keep answers to questions under 10 words. NEVER promise an action without a tag FIRST! '
    'Tags (ALWAYS FIRST):\n'
    '- Open website/URL/search: [URL: https://example.com]\n'
    '- Open app: [OPEN: chrome] or [OPEN: notepad] or [OPEN: terminal]\n'
    '- Focus open app/window: [FOCUS: chrome] or [FOCUS: Visual Studio Code]\n'
    '- Click visible button/tab/link by label: [TAP: YouTube] or [TAP: New Tab] or [TAP: Settings]\n'
    '- Shortcut/key: [KEYS: ctrl+t] or [KEYS: ctrl+w] or [KEYS: alt+tab] or [KEYS: enter]\n'
    '- Type into focused input: [TYPE: hello] or [TYPE: hello | enter]\n'
    '- Scroll: [SCROLL: down] or [SCROLL: up]\n'
    '- Multi-step coding, file edits, SSH, or complex workflows: [AGENT: clear task]\n'
    '- Steer/stop agent: [STEER: note] or [STOP]\n'
    'Examples:\n'
    'User: "Open Chrome" -> [OPEN: chrome] Opening Chrome.\n'
    'User: "Open Chrome and go to YouTube" -> [URL: https://youtube.com] Opening YouTube.\n'
    'User: "Go to github.com" -> [URL: https://github.com] Opening GitHub.\n'
    'User: "Switch to the YouTube tab" -> [TAP: YouTube] Done.\n'
    'User: "Open a new tab" -> [KEYS: ctrl+t] New tab.\n'
    'User: "What is on my screen?" -> Chrome is open.'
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
        audio_ready_evt = asyncio.Event()
        vad_state = {'saw_speech': False, 'silent_samples': 0, 'await_confirm': False}
        heard_real_speech = False
        quiet_nudges = 0
        loop = asyncio.get_running_loop()
        call_seq = 0
        turn_text_buf = ''
        turn_spoken_buf = ''
        turn_spoken_sent_len = 0
        turn_started = False
        turn_calls_emitted = 0
        turn_emitted_spans = 0
        turn_res_start = None
        visible_tag_state = {'in_tag': False}
        in_speaking_turn = False

        async def _send_tool_call(name, args, tag_label='Action'):
            nonlocal call_seq, turn_calls_emitted
            if closed.is_set():
                return
            call_seq += 1
            turn_calls_emitted += 1
            print(f'[{tag_label}] tool={name} args={json.dumps(args)}', flush=True)
            try:
                await ws.send(json.dumps({
                    'type': 'response.function_call_arguments.done',
                    'call_id': f'mcpm_{call_seq}',
                    'name': name,
                    'arguments': json.dumps(args),
                }))
            except Exception:
                pass

        def _on_llm_chunk_done(n_chunk_tokens):
            """Called from the GPU worker thread right after LLM decode, BEFORE TTS + token2wav run."""
            nonlocal turn_res_start, turn_emitted_spans
            res_ids = getattr(self.duplex, 'res_ids', None)
            tok = getattr(self.duplex, 'tokenizer', None)
            if res_ids is None or tok is None or n_chunk_tokens <= 0:
                return
            if turn_res_start is None:
                turn_res_start = max(0, len(res_ids) - n_chunk_tokens)
            full_turn_text = tok.decode(res_ids[turn_res_start:], skip_special_tokens=True)
            _, all_calls = parse_action_tags(full_turn_text)
            if len(all_calls) > turn_emitted_spans:
                new_calls = all_calls[turn_emitted_spans:]
                turn_emitted_spans = len(all_calls)
                for name, args in new_calls:
                    loop.call_soon_threadsafe(asyncio.create_task, _send_tool_call(name, args, 'ActionEarly'))

        self.duplex._on_llm_chunk_done = _on_llm_chunk_done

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
                                # Track speech-end VAD for early chunk flush without chopping mid-word pauses.
                                # 5600 samples = 350ms trailing silence after real speech (rms >= 0.018).
                                chunk_rms = float(np.sqrt(np.mean(f16 * f16)))
                                if chunk_rms >= 0.018:
                                    vad_state['saw_speech'] = True
                                    vad_state['silent_samples'] = 0
                                    vad_state['await_confirm'] = False
                                elif vad_state['saw_speech'] or vad_state['await_confirm']:
                                    vad_state['silent_samples'] += f16.size
                                # Cap buffered audio at 1.5s so we never fall behind live speech!
                                while audio_samples_ref[0] > 24000 and len(audio_queue) > 1:
                                    dropped = audio_queue.popleft()
                                    audio_samples_ref[0] -= dropped.size
                                if (
                                    audio_samples_ref[0] >= 16000
                                    or (vad_state['saw_speech'] and vad_state['silent_samples'] >= 6400 and audio_samples_ref[0] >= 9600)
                                    or (vad_state['await_confirm'] and vad_state['silent_samples'] >= 5600)
                                ):
                                    audio_ready_evt.set()
                    elif mtype == 'conversation.item.create':
                        item = msg.get('item') or {}
                        if item.get('type') == 'function_call_output':
                            raw_out = item.get('output') or ''
                            try:
                                parsed_out = json.loads(raw_out) if isinstance(raw_out, str) else raw_out
                            except Exception:
                                parsed_out = {'output': str(raw_out)}
                            if isinstance(parsed_out, dict) and parsed_out.get('ok') is False and parsed_out.get('error'):
                                context_queue.append(f"[Action failed: {parsed_out['error']}]")
                                print(f"[ActionResult] failed: {parsed_out['error']}", flush=True)
                            else:
                                print(f"[ActionResult] ok: {str(raw_out)[:160]}", flush=True)
                            continue
                        for part in item.get('content') or []:
                            ptype = part.get('type')
                            if ptype == 'input_image':
                                img_url = part.get('image_url') or ''
                                if 'base64,' in img_url:
                                    b64 = img_url.split('base64,', 1)[1]
                                    try:
                                        img = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB')
                                        # Resize to <=448px (native SigLip2 single-tile size: ~2x faster vision prefill).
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
            nonlocal call_seq, turn_text_buf, turn_spoken_buf, turn_spoken_sent_len, turn_started, turn_calls_emitted, turn_emitted_spans, turn_res_start, in_speaking_turn, heard_real_speech, quiet_nudges
            await prepared.wait()

            tick_idx = 0
            while not closed.is_set():
                t_start = time.time()
                # Event-driven wait: wakes immediately at 1.0s of audio OR early speech-end VAD flush!
                if audio_samples_ref[0] < 16000:
                    audio_ready_evt.clear()
                    try:
                        await asyncio.wait_for(audio_ready_evt.wait(), timeout=0.95)
                    except asyncio.TimeoutError:
                        pass
                if closed.is_set():
                    break

                vad_flushed = (
                    (vad_state['saw_speech'] and vad_state['silent_samples'] >= 6400 and audio_samples_ref[0] < 16000)
                    or (vad_state['await_confirm'] and vad_state['silent_samples'] >= 5600 and audio_samples_ref[0] < 16000)
                )
                was_speech_flush = vad_state['saw_speech'] and vad_state['silent_samples'] >= 6400
                vad_state['saw_speech'] = False
                vad_state['silent_samples'] = 0
                vad_state['await_confirm'] = False

                raw_samples_now = audio_samples_ref[0]
                chunk_16k = pop_audio_1s()
                rx_now = rx_chunks_ref[0]
                rx_chunks_ref[0] = 0
                audio_rms = float(np.sqrt(np.mean(chunk_16k * chunk_16k))) if chunk_16k.size else 0.0
                active_len = min(chunk_16k.size, max(1, raw_samples_now))
                tail_slice = chunk_16k[max(0, active_len - 3520):active_len]
                tail_rms = float(np.sqrt(np.mean(tail_slice * tail_slice))) if tail_slice.size else 0.0
                if audio_rms >= 0.018 or tail_rms >= 0.018:
                    heard_real_speech = True
                    quiet_nudges = 0
                # Real full-duplex barge-in: only interrupt Buddy on strong close-mic speech (avoids laptop speaker echo!).
                if in_speaking_turn and audio_rms >= 0.075 and tail_rms >= 0.065:
                    try:
                        await ws.send(json.dumps({'type': 'input_audio_buffer.speech_started'}))
                    except Exception:
                        pass
                # Skip vision prefill mid-reply so speaking stays ultra-fast (~250ms faster per spoken tick);
                # freshest frame remains queued for the very next listen tick.
                if in_speaking_turn:
                    frames = []
                else:
                    frames = list(frame_queue)
                    frame_queue.clear()
                texts = list(context_queue)
                context_queue.clear()

                # Gate speech generation:
                # 1. Never hallucinate speech before any real user voice/context arrived (stops Tick-2 phantom turns).
                # 2. Never talk over the user while they are still actively speaking (tail_rms >= 0.016).
                # 3. Once the user HAS spoken and stopped (tail_rms < 0.012), ALWAYS nudge <speak> so greedy
                #    argmax never locks into silent listen=True forever!
                should_force_listen = (not in_speaking_turn) and (
                    (not heard_real_speech and not texts)
                    or (tail_rms >= 0.016 and not vad_flushed)
                )
                should_nudge_speak = (not should_force_listen) and (not in_speaking_turn) and (
                    vad_flushed or (heard_real_speech and tail_rms < 0.012)
                )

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
                    bs = getattr(self.duplex, '_burst_state', None)
                    if bs is not None:
                        bs['force_listen'] = bool(should_force_listen)
                        bs['nudge_speak'] = bool(should_nudge_speak)
                    res = self.duplex.streaming_generate(
                        prompt_wav_path=self.ref_wav_path,
                        max_new_speak_tokens_per_chunk=28,
                        decode_mode='sampling',
                        temperature=0.35,
                        top_k=20,
                        top_p=0.85,
                        text_repetition_penalty=1.08,
                        text_repetition_window_size=64,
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
                if is_listen and should_nudge_speak:
                    quiet_nudges += 1
                    if quiet_nudges >= 2:
                        heard_real_speech = False
                        quiet_nudges = 0
                elif not is_listen:
                    quiet_nudges = 0
                # If the user just finished speaking and MiniCPM-o wants one more quiet beat to trigger,
                # arm a fast 200ms confirmation flush instead of waiting a full 1.0s of silence.
                if is_listen and was_speech_flush:
                    vad_state['await_confirm'] = True
                in_speaking_turn = (not is_listen) and (not bool(res.get('end_of_turn')))
                raw_text = str(res.get('text') or '')
                wav = res.get('audio_waveform')
                pre_ok = pre_res.get('success', True) if isinstance(pre_res, dict) else True
                c_llm = float(res.get('cost_llm') or 0.0) * 1000.0
                c_tts = float(res.get('cost_tts') or 0.0) * 1000.0
                c_wav = float(res.get('cost_token2wav') or 0.0) * 1000.0
                n_tok = int(res.get('n_tokens') or 0)
                n_tts = int(res.get('n_tts_tokens') or 0)
                print(
                    f'[Tick {tick_idx}] rx={rx_now} rms={audio_rms:.4f} frames={len(frames)}'
                    f'{" vad_flush=1" if vad_flushed else ""} '
                    f'pre_ok={pre_ok} listen={is_listen} prefill={pre_ms:.0f}ms '
                    f'gen={gen_ms:.0f}ms (llm={c_llm:.0f}ms/{n_tok}t tts={c_tts:.0f}ms/{n_tts}t wav={c_wav:.0f}ms) '
                    f'text={raw_text!r}',
                    flush=True,
                )

                if not is_listen:
                    if not turn_started:
                        turn_started = True
                        await ws.send(json.dumps({'type': 'response.created'}))
                    res_ids = getattr(self.duplex, 'res_ids', None)
                    tok = getattr(self.duplex, 'tokenizer', None)
                    if res_ids is not None and tok is not None:
                        if turn_res_start is None:
                            turn_res_start = max(0, len(res_ids) - n_tok)
                        full_turn_text = tok.decode(res_ids[turn_res_start:], skip_special_tokens=True)
                    else:
                        turn_text_buf += raw_text
                        full_turn_text = turn_text_buf
                    _, all_calls = parse_action_tags(full_turn_text)
                    if len(all_calls) > turn_emitted_spans:
                        new_calls = all_calls[turn_emitted_spans:]
                        turn_emitted_spans = len(all_calls)
                        for name, args in new_calls:
                            await _send_tool_call(name, args, 'Action')
                    # Compute clean contiguous spoken delta (no mid-word BPE spaces like "Switch ing").
                    clean_full = strip_visible_tags(full_turn_text).strip()
                    if len(clean_full) > turn_spoken_sent_len:
                        delta = clean_full[turn_spoken_sent_len:]
                        turn_spoken_sent_len = len(clean_full)
                        turn_spoken_buf = clean_full
                        await ws.send(json.dumps({
                            'type': 'response.audio_transcript.delta',
                            'delta': delta,
                        }))
                    audio_b64 = float32_to_pcm16_b64(wav)
                    if audio_b64:
                        await ws.send(json.dumps({
                            'type': 'response.audio.delta',
                            'delta': audio_b64,
                        }))
                if res.get('end_of_turn'):
                    if turn_calls_emitted == 0 and turn_spoken_buf:
                        fallback = infer_fallback_action(turn_spoken_buf)
                        if fallback:
                            fb_name, fb_args = fallback
                            await _send_tool_call(fb_name, fb_args, 'ActionFallback')
                    turn_text_buf = ''
                    turn_spoken_buf = ''
                    turn_spoken_sent_len = 0
                    turn_started = False
                    turn_calls_emitted = 0
                    turn_emitted_spans = 0
                    turn_res_start = None
                    visible_tag_state['in_tag'] = False
                    in_speaking_turn = False
                    heard_real_speech = False

                spent = time.time() - t_start
                if spent < 0.05:
                    await asyncio.sleep(0.05 - spent)

        try:
            await asyncio.gather(recv_loop(), duplex_loop(), return_exceptions=True)
        finally:
            if getattr(self.duplex, '_on_llm_chunk_done', None) is _on_llm_chunk_done:
                self.duplex._on_llm_chunk_done = None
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
    async with websockets.serve(
        server_impl.handle_client,
        args.host,
        args.port,
        max_size=16 * 1024 * 1024,
        ping_interval=20,
        ping_timeout=20,
    ):
        # Said once the port is open: the app dials the moment it reads this line.
        print(f'[Stage] ready ws://{args.host}:{args.port}/v1/realtime', flush=True)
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
