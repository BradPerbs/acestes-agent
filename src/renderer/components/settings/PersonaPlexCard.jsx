import { useCallback, useEffect, useState } from 'react';
import SettingCard from './ui/SettingCard';
import SettingRow, { DIVIDED } from './ui/SettingRow';
import Toggle from './ui/Toggle';
import Select from '../ui/Select';
import Button from '../ui/Button';
import Reveal from '../ui/Reveal';
import SegmentedControl from '../ui/SegmentedControl';
import { FIELD_CLASS } from './useAssistantSettings';
import { useT } from '../../i18n';

const DUPLEX_MODELS = [
    { value: 'kyutai/moshika-pytorch-q8', label: 'Moshika 8-bit (Female, ~8 GB VRAM, no key)' },
    { value: 'kyutai/moshiko-pytorch-q8', label: 'Moshiko 8-bit (Male, ~8 GB VRAM, no key)' },
    { value: 'kyutai/moshika-pytorch-bf16', label: 'Moshika BF16 (Female, ~15 GB VRAM, no key)' },
    { value: 'kyutai/moshiko-pytorch-bf16', label: 'Moshiko BF16 (Male, ~15 GB VRAM, no key)' },
    { value: 'nvidia/personaplex-7b-v1', label: 'NVIDIA PersonaPlex 7B (18 voices, HF token)' },
];

const SKYDIVE_PROVIDERS = [
    { value: 'gemini-live', label: 'Gemini Live (Vision + Audio + Non-blocking tools)' },
    { value: 'openai-realtime', label: 'OpenAI Realtime (Vision + Audio + Tools)' },
    { value: 'local-omni', label: 'Local Omni (MiniCPM-o / Qwen3-Omni / Acestes-Live)' },
];

const SKYDIVE_GEMINI_VOICES = [
    { value: 'Aoede', label: 'Aoede' },
    { value: 'Kore', label: 'Kore' },
    { value: 'Puck', label: 'Puck' },
    { value: 'Charon', label: 'Charon' },
    { value: 'Fenrir', label: 'Fenrir' },
    { value: 'Zephyr', label: 'Zephyr' },
];

const SKYDIVE_OPENAI_VOICES = [
    { value: 'marin', label: 'Marin' },
    { value: 'cedar', label: 'Cedar' },
    { value: 'alloy', label: 'Alloy' },
    { value: 'ash', label: 'Ash' },
    { value: 'ballad', label: 'Ballad' },
    { value: 'coral', label: 'Coral' },
    { value: 'echo', label: 'Echo' },
    { value: 'sage', label: 'Sage' },
    { value: 'shimmer', label: 'Shimmer' },
    { value: 'verse', label: 'Verse' },
];

const SKYDIVE_FPS_OPTIONS = [
    { value: '1', label: '1 FPS (lowest cost)' },
    { value: '2', label: '2 FPS (balanced)' },
    { value: '4', label: '4 FPS (Skydive fast)' },
    { value: '5', label: '5 FPS (max responsiveness)' },
];

const IDLE_MINUTES_OPTIONS = [
    { value: '3', label: '3 minutes' },
    { value: '5', label: '5 minutes' },
    { value: '10', label: '10 minutes' },
    { value: '15', label: '15 minutes' },
    { value: '30', label: '30 minutes' },
    { value: '60', label: '60 minutes' },
];

const PERSONAPLEX_VOICES = [
    { value: 'heading:natf', label: 'Natural Female', heading: true },
    { value: 'NATF0.pt', label: 'Natural Female 0 (NATF0)' },
    { value: 'NATF1.pt', label: 'Natural Female 1 (NATF1)' },
    { value: 'NATF2.pt', label: 'Natural Female 2 (NATF2)' },
    { value: 'NATF3.pt', label: 'Natural Female 3 (NATF3)' },
    { value: 'heading:natm', label: 'Natural Male', heading: true },
    { value: 'NATM0.pt', label: 'Natural Male 0 (NATM0)' },
    { value: 'NATM1.pt', label: 'Natural Male 1 (NATM1)' },
    { value: 'NATM2.pt', label: 'Natural Male 2 (NATM2)' },
    { value: 'NATM3.pt', label: 'Natural Male 3 (NATM3)' },
    { value: 'heading:varf', label: 'Variety Female', heading: true },
    { value: 'VARF0.pt', label: 'Variety Female 0 (VARF0)' },
    { value: 'VARF1.pt', label: 'Variety Female 1 (VARF1)' },
    { value: 'VARF2.pt', label: 'Variety Female 2 (VARF2)' },
    { value: 'VARF3.pt', label: 'Variety Female 3 (VARF3)' },
    { value: 'VARF4.pt', label: 'Variety Female 4 (VARF4)' },
    { value: 'heading:varm', label: 'Variety Male', heading: true },
    { value: 'VARM0.pt', label: 'Variety Male 0 (VARM0)' },
    { value: 'VARM1.pt', label: 'Variety Male 1 (VARM1)' },
    { value: 'VARM2.pt', label: 'Variety Male 2 (VARM2)' },
    { value: 'VARM3.pt', label: 'Variety Male 3 (VARM3)' },
    { value: 'VARM4.pt', label: 'Variety Male 4 (VARM4)' },
];

const ACTIVE_STATES = new Set(['installing', 'downloading', 'loading', 'starting']);

function isLocalUrl(value) {
    try {
        const host = new URL(String(value || '')).hostname.toLowerCase();
        return host === '127.0.0.1' || host === 'localhost' || host === '::1';
    } catch {
        return true;
    }
}

function SecretRow({ engine, title, description, placeholder, has, onSaved }) {
    const t = useT();
    const [val, setVal] = useState('');
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState('');

    const save = async (nextVal) => {
        setSaving(true);
        setErr('');
        try {
            const res = await window.api.buddy.setVoiceKey(nextVal, engine);
            if (res?.keyError) setErr(res.keyError);
            else setVal('');
            onSaved(res);
        } finally {
            setSaving(false);
        }
    };

    return (
        <SettingRow className={DIVIDED} title={title} description={description}>
            <div className="space-y-2">
                <div className="flex items-center gap-2">
                    <input
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        value={val}
                        onChange={e => setVal(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter' && val.trim()) save(val); }}
                        placeholder={has ? t('settings.speech.keyReplace') : placeholder}
                        aria-label={title}
                        className={`${FIELD_CLASS} max-w-sm`}
                    />
                    <Button size="sm" variant="secondary" onClick={() => save(val)} disabled={saving || !val.trim()}>
                        {t('settings.speech.keySave')}
                    </Button>
                    {has && (
                        <Button size="sm" variant="secondary" onClick={() => save('')} disabled={saving}>
                            {t('settings.speech.keyRemove')}
                        </Button>
                    )}
                </div>
                {err && <p className="text-xs text-red-600 dark:text-red-400">{err}</p>}
            </div>
        </SettingRow>
    );
}

function stageBadge(state, stage, t) {
    if (state === 'running') {
        return { label: t('settings.personaplex.stateRunning'), dot: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' };
    }
    if (state === 'installing') {
        return { label: t('settings.personaplex.stateInstalling'), dot: 'bg-gray-900 dark:bg-white animate-pulse', text: 'text-gray-900 dark:text-white' };
    }
    if (state === 'downloading') {
        return { label: t('settings.personaplex.stateDownloading'), dot: 'bg-gray-900 dark:bg-white animate-pulse', text: 'text-gray-900 dark:text-white' };
    }
    if (state === 'loading' || state === 'starting') {
        const label = stage === 'warmup'
            ? t('settings.personaplex.stateWarming')
            : t('settings.personaplex.stateLoading');
        return { label, dot: 'bg-amber-500 animate-pulse', text: 'text-amber-600 dark:text-amber-400' };
    }
    if (state === 'error') {
        return { label: t('settings.personaplex.stateError'), dot: 'bg-red-500', text: 'text-red-600 dark:text-red-400' };
    }
    return { label: t('settings.personaplex.stateStopped'), dot: 'bg-gray-400 dark:bg-neutral-500', text: 'text-gray-500 dark:text-gray-400' };
}

/**
 * Full-duplex live voice engine (Kyutai Moshi 8-bit ungated by default, zero API keys,
 * automatic CUDA GPU setup, live download/load progress, and smart auto-start/auto-stop).
 */
export default function PersonaPlexCard({ settings, update }) {
    const t = useT();
    const enabled = settings.buddyPersonaPlexEnabled !== false;
    const liveEngine = settings.buddyLiveEngine === 'skydive' ? 'skydive' : 'personaplex';
    const isSkydive = liveEngine === 'skydive';
    const skydiveProvider = ['gemini-live', 'openai-realtime', 'local-omni'].includes(settings.buddySkydiveProvider)
        ? settings.buddySkydiveProvider
        : 'gemini-live';
    const savedSkydiveModel = settings.buddySkydiveModel || '';
    const savedSkydiveUrl = settings.buddySkydiveUrl || 'ws://127.0.0.1:8999/v1/realtime';
    const skydiveVoiceOptions = skydiveProvider === 'gemini-live' ? SKYDIVE_GEMINI_VOICES : SKYDIVE_OPENAI_VOICES;
    const skydiveVoice = skydiveVoiceOptions.some(v => v.value === settings.buddySkydiveVoice)
        ? settings.buddySkydiveVoice
        : skydiveVoiceOptions[0].value;
    const model = settings.buddyPersonaPlexModel || 'kyutai/moshika-pytorch-q8';
    const isPersonaPlex = model === 'nvidia/personaplex-7b-v1';
    const savedUrl = settings.buddyPersonaPlexUrl || 'ws://127.0.0.1:8998/api/chat';
    const savedPrompt = settings.buddyPersonaPlexPrompt || '';
    const lifecycle = ['auto', 'always', 'manual'].includes(settings.buddyPersonaPlexLifecycle)
        ? settings.buddyPersonaPlexLifecycle
        : 'auto';
    const idleMinutes = String(settings.buddyPersonaPlexIdleMinutes || 10);
    const remote = !isLocalUrl(savedUrl);

    const [url, setUrl] = useState(savedUrl);
    const [skydiveModel, setSkydiveModel] = useState(savedSkydiveModel);
    const [skydiveUrl, setSkydiveUrl] = useState(savedSkydiveUrl);
    const [prompt, setPrompt] = useState(savedPrompt);
    const [status, setStatus] = useState(null);
    const [ppStatus, setPpStatus] = useState(null);
    const [mcStatus, setMcStatus] = useState(null);
    const [probeResult, setProbeResult] = useState(null);
    const [probing, setProbing] = useState(false);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [showLogs, setShowLogs] = useState(false);
    const [showMcLogs, setShowMcLogs] = useState(false);

    useEffect(() => setUrl(savedUrl), [savedUrl]);
    useEffect(() => setSkydiveModel(savedSkydiveModel), [savedSkydiveModel]);
    useEffect(() => setSkydiveUrl(savedSkydiveUrl), [savedSkydiveUrl]);
    useEffect(() => setPrompt(savedPrompt), [savedPrompt]);

    const refresh = useCallback(async () => {
        try {
            const [b, pp, mc] = await Promise.all([
                window.api.buddy?.status?.(),
                window.api.buddy?.personaPlexStatus?.(),
                window.api.buddy?.miniCpmOStatus?.(),
            ]);
            setStatus(b || null);
            setPpStatus(pp || null);
            setMcStatus(mc || null);
        } catch {
            // Ignore transient status failures.
        }
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh, settings.buddyPersonaPlexEnabled, settings.buddyPersonaPlexModel, settings.buddyPersonaPlexUrl]);

    // Subscribe to live 1-second GPU install, download MB/s, loading, and ready events.
    useEffect(() => {
        const unsubPp = window.api.buddy?.onPersonaPlexStatus?.((snap) => {
            if (!snap) return;
            setPpStatus(prev => ({ ...(prev || {}), ...snap }));
            if (snap.state === 'error') setError(snap.message || '');
            else if (snap.state === 'running' || ACTIVE_STATES.has(snap.state)) setError('');
        });
        const unsubMc = window.api.buddy?.onMiniCpmOStatus?.((snap) => {
            if (!snap) return;
            setMcStatus(prev => ({ ...(prev || {}), ...snap }));
        });
        return () => {
            unsubPp?.();
            unsubMc?.();
        };
    }, []);

    const saveUrl = () => {
        const clean = url.trim();
        if (clean && clean !== savedUrl) update({ buddyPersonaPlexUrl: clean });
    };

    const saveSkydiveModel = () => {
        const clean = skydiveModel.trim();
        if (clean !== savedSkydiveModel) update({ buddySkydiveModel: clean });
    };

    const saveSkydiveUrl = () => {
        const clean = skydiveUrl.trim();
        if (clean && clean !== savedSkydiveUrl) update({ buddySkydiveUrl: clean });
    };

    const savePrompt = () => {
        const clean = prompt.replace(/\s+/g, ' ').trim();
        if (clean !== savedPrompt) update({ buddyPersonaPlexPrompt: clean });
    };

    const testServer = async () => {
        setProbing(true);
        setProbeResult(null);
        try {
            const res = await window.api.buddy.probePersonaPlex(url.trim() || savedUrl);
            setProbeResult(res);
        } catch (err) {
            setProbeResult({ reachable: false, error: err?.message || String(err) });
        } finally {
            setProbing(false);
        }
    };

    const startServer = async () => {
        setBusy('start');
        setError('');
        try {
            const res = await window.api.buddy.startPersonaPlex();
            if (res) setPpStatus(prev => ({ ...(prev || {}), ...res }));
        } catch (err) {
            setError(err?.message || String(err));
            await refresh();
        } finally {
            setBusy('');
        }
    };

    const stopServer = async () => {
        setBusy('stop');
        setError('');
        try {
            const res = await window.api.buddy.stopPersonaPlex();
            if (res) setPpStatus(prev => ({ ...(prev || {}), ...res }));
        } catch (err) {
            setError(err?.message || String(err));
            await refresh();
        } finally {
            setBusy('');
        }
    };

    const startMcServer = async () => {
        setBusy('mc-start');
        try {
            const res = await window.api.buddy.startMiniCpmO();
            if (res) setMcStatus(prev => ({ ...(prev || {}), ...res }));
        } catch {
            await refresh();
        } finally {
            setBusy('');
        }
    };

    const stopMcServer = async () => {
        setBusy('mc-stop');
        try {
            const res = await window.api.buddy.stopMiniCpmO();
            if (res) setMcStatus(prev => ({ ...(prev || {}), ...res }));
        } catch {
            await refresh();
        } finally {
            setBusy('');
        }
    };

    const localState = ppStatus?.state || 'stopped';
    const localStage = ppStatus?.stage || '';
    const isWorking = ACTIVE_STATES.has(localState);
    const isRunning = localState === 'running';
    const canStop = isRunning || isWorking;
    const hasCachedHf = Boolean(ppStatus?.hasCachedHfToken);
    const gpu = ppStatus?.gpu;
    const percent = typeof ppStatus?.percent === 'number' ? Math.max(0, Math.min(100, ppStatus.percent)) : null;
    const logs = Array.isArray(ppStatus?.logs) ? ppStatus.logs : [];
    const badge = stageBadge(localState, localStage, t);
    const mcState = mcStatus?.state || 'stopped';
    const mcWorking = ACTIVE_STATES.has(mcState);
    const mcCanStop = mcState === 'running' || mcWorking;
    const mcPercent = typeof mcStatus?.percent === 'number' ? Math.max(0, Math.min(100, mcStatus.percent)) : null;
    const mcLogs = Array.isArray(mcStatus?.logs) ? mcStatus.logs : [];
    const mcGpu = mcStatus?.gpu || gpu;
    const mcBadge = stageBadge(mcState, mcStatus?.stage || '', t);
    const lifecycleDescKey = lifecycle === 'always'
        ? 'settings.personaplex.lifecycleAlwaysDesc'
        : lifecycle === 'manual'
            ? 'settings.personaplex.lifecycleManualDesc'
            : 'settings.personaplex.lifecycleAutoDesc';

    return (
        <SettingCard>
            <SettingRow
                title={t('settings.personaplex.title')}
                description={t('settings.personaplex.desc')}
                align="center"
                control={(
                    <Toggle
                        ariaLabel={t('settings.personaplex.title')}
                        checked={enabled}
                        onChange={(value) => update({ buddyPersonaPlexEnabled: value })}
                    />
                )}
            />

            <Reveal open={enabled}>
                <SettingRow
                    className={DIVIDED}
                    title={t('settings.skydive.engine')}
                    description={t(isSkydive ? 'settings.skydive.engineSkydiveDesc' : 'settings.skydive.engineMoshiDesc')}
                >
                    <SegmentedControl
                        ariaLabel={t('settings.skydive.engine')}
                        segments={[
                            { value: 'skydive', label: t('settings.skydive.engineSkydive') },
                            { value: 'personaplex', label: t('settings.skydive.engineMoshi') },
                        ]}
                        value={liveEngine}
                        onChange={(value) => update({ buddyLiveEngine: value })}
                    />
                </SettingRow>

                {isSkydive && (
                    <>
                        <SettingRow
                            className={DIVIDED}
                            align="center"
                            title={t('settings.skydive.provider')}
                            description={t('settings.skydive.providerDesc')}
                            control={(
                                <div className="w-80 max-w-full">
                                    <Select
                                        value={skydiveProvider}
                                        onChange={(value) => update({ buddySkydiveProvider: value })}
                                        className={FIELD_CLASS}
                                        aria-label={t('settings.skydive.provider')}
                                        options={SKYDIVE_PROVIDERS}
                                    />
                                </div>
                            )}
                        />

                        {skydiveProvider === 'gemini-live' && (
                            <SecretRow
                                engine="gemini"
                                title={t('settings.skydive.geminiKey')}
                                description={status?.geminiKey ? t('settings.skydive.geminiKeySaved') : t('settings.skydive.geminiKeyDesc')}
                                placeholder="AIza..."
                                has={Boolean(status?.geminiKey)}
                                onSaved={setStatus}
                            />
                        )}

                        {skydiveProvider === 'openai-realtime' && (
                            <SecretRow
                                engine="openai-realtime"
                                title={t('settings.skydive.openaiKey')}
                                description={status?.openaiRealtimeKey ? t('settings.skydive.openaiKeySaved') : t('settings.skydive.openaiKeyDesc')}
                                placeholder="sk-..."
                                has={Boolean(status?.openaiRealtimeKey)}
                                onSaved={setStatus}
                            />
                        )}

                        {skydiveProvider === 'local-omni' && (
                            <>
                                {isLocalUrl(savedSkydiveUrl) && (
                                    <SettingRow
                                        className={DIVIDED}
                                        align="center"
                                        title={t('settings.skydive.localServer')}
                                        description={t('settings.skydive.localServerDesc')}
                                        control={mcCanStop ? (
                                            <Button size="sm" variant="secondary" disabled={busy === 'mc-stop'} onClick={stopMcServer}>
                                                {t('settings.personaplex.stop')}
                                            </Button>
                                        ) : (
                                            <Button size="sm" variant="secondary" disabled={busy === 'mc-start'} onClick={startMcServer}>
                                                {mcState === 'error' ? t('settings.personaplex.retry') : t('settings.personaplex.start')}
                                            </Button>
                                        )}
                                    >
                                        <div className="rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-900/50 p-3.5 space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className={`inline-block h-2 w-2 rounded-full shrink-0 ${mcBadge.dot}`} />
                                                    <span className={`text-sm font-medium ${mcBadge.text}`}>{mcBadge.label}</span>
                                                </div>
                                                {mcGpu?.hasNvidia && (
                                                    <span className="inline-flex items-center rounded-md border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-2 py-0.5 text-xs text-gray-700 dark:text-gray-300">
                                                        {mcGpu.name}{mcGpu.vramMb ? ` · ${Math.round(mcGpu.vramMb / 1024)} GB` : ''} · 4-bit CUDA
                                                    </span>
                                                )}
                                            </div>
                                            {mcWorking && (
                                                <div className="space-y-1.5">
                                                    <div className="flex items-center justify-between gap-2 text-xs">
                                                        <span className="text-gray-600 dark:text-gray-300 truncate">
                                                            {mcStatus?.message || mcBadge.label}
                                                        </span>
                                                        {mcPercent !== null && (
                                                            <span className="font-mono text-gray-500 dark:text-gray-400 shrink-0">
                                                                {mcPercent}%
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-neutral-700">
                                                        <div
                                                            className={`h-full rounded-full bg-gray-900 dark:bg-white transition-all duration-300 ${mcPercent === null ? 'w-1/3 animate-pulse' : ''}`}
                                                            style={mcPercent !== null ? { width: `${Math.max(4, mcPercent)}%` } : undefined}
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                            {!mcWorking && mcStatus?.message && (
                                                <p className="text-xs text-gray-500 dark:text-gray-400">{mcStatus.message}</p>
                                            )}
                                            {mcLogs.length > 0 && (
                                                <div className="space-y-1.5 pt-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowMcLogs(v => !v)}
                                                        className="text-xs text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white underline-offset-2 hover:underline"
                                                    >
                                                        {showMcLogs || mcState === 'error'
                                                            ? t('settings.personaplex.hideLogs')
                                                            : t('settings.personaplex.showLogs')}
                                                    </button>
                                                    {(showMcLogs || mcState === 'error') && (
                                                        <pre className="max-h-36 overflow-y-auto rounded-md border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 font-mono text-[11px] leading-relaxed text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-all">
                                                            {mcLogs.slice(-10).join('\n')}
                                                        </pre>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </SettingRow>
                                )}

                                <SettingRow
                                    className={DIVIDED}
                                    title={t('settings.skydive.localUrl')}
                                    description={t('settings.skydive.localUrlDesc')}
                                >
                                    <input
                                        type="text"
                                        spellCheck={false}
                                        value={skydiveUrl}
                                        onChange={e => setSkydiveUrl(e.target.value)}
                                        onBlur={saveSkydiveUrl}
                                        onKeyDown={e => { if (e.key === 'Enter') { saveSkydiveUrl(); e.currentTarget.blur(); } }}
                                        placeholder="ws://127.0.0.1:8999/v1/realtime"
                                        aria-label={t('settings.skydive.localUrl')}
                                        className={`${FIELD_CLASS} w-full max-w-md`}
                                    />
                                </SettingRow>

                                <SecretRow
                                    engine="local-omni"
                                    title={t('settings.skydive.localKey')}
                                    description={status?.localOmniKey ? t('settings.skydive.localKeySaved') : t('settings.skydive.localKeyDesc')}
                                    placeholder="Optional bearer token"
                                    has={Boolean(status?.localOmniKey)}
                                    onSaved={setStatus}
                                />
                            </>
                        )}

                        <SettingRow
                            className={DIVIDED}
                            align="center"
                            title={t('settings.skydive.voice')}
                            description={t('settings.skydive.voiceDesc')}
                            control={(
                                <div className="w-48 max-w-full">
                                    <Select
                                        value={skydiveVoice}
                                        onChange={(value) => update({ buddySkydiveVoice: value })}
                                        className={FIELD_CLASS}
                                        aria-label={t('settings.skydive.voice')}
                                        options={skydiveVoiceOptions}
                                    />
                                </div>
                            )}
                        />

                        <SettingRow
                            className={DIVIDED}
                            title={t('settings.skydive.model')}
                            description={t('settings.skydive.modelDesc')}
                        >
                            <input
                                type="text"
                                spellCheck={false}
                                value={skydiveModel}
                                onChange={e => setSkydiveModel(e.target.value)}
                                onBlur={saveSkydiveModel}
                                onKeyDown={e => { if (e.key === 'Enter') { saveSkydiveModel(); e.currentTarget.blur(); } }}
                                placeholder={skydiveProvider === 'gemini-live'
                                    ? 'gemini-2.5-flash-native-audio-preview-12-2025'
                                    : skydiveProvider === 'openai-realtime'
                                        ? 'gpt-realtime'
                                        : 'openbmb/MiniCPM-o-4_5'}
                                aria-label={t('settings.skydive.model')}
                                className={`${FIELD_CLASS} w-full max-w-md`}
                            />
                        </SettingRow>

                        <SettingRow
                            className={DIVIDED}
                            align="center"
                            title={t('settings.skydive.vision')}
                            description={t('settings.skydive.visionDesc')}
                            control={(
                                <Toggle
                                    ariaLabel={t('settings.skydive.vision')}
                                    checked={settings.buddySkydiveVision !== false}
                                    onChange={(value) => update({ buddySkydiveVision: value })}
                                />
                            )}
                        />

                        <Reveal open={settings.buddySkydiveVision !== false}>
                            <SettingRow
                                className={DIVIDED}
                                align="center"
                                title={t('settings.skydive.fps')}
                                description={t('settings.skydive.fpsDesc')}
                                control={(
                                    <div className="w-56">
                                        <Select
                                            value={String(settings.buddySkydiveFps || 4)}
                                            onChange={(value) => update({ buddySkydiveFps: Number(value) || 4 })}
                                            className={FIELD_CLASS}
                                            aria-label={t('settings.skydive.fps')}
                                            options={SKYDIVE_FPS_OPTIONS}
                                        />
                                    </div>
                                )}
                            />
                        </Reveal>

                        <SettingRow
                            className={DIVIDED}
                            align="center"
                            title={t('settings.skydive.reflexes')}
                            description={t('settings.skydive.reflexesDesc')}
                            control={(
                                <Toggle
                                    ariaLabel={t('settings.skydive.reflexes')}
                                    checked={settings.buddySkydiveReflexes !== false}
                                    onChange={(value) => update({ buddySkydiveReflexes: value })}
                                />
                            )}
                        />

                        <SettingRow
                            className={DIVIDED}
                            align="center"
                            title={t('settings.skydive.recordTraces')}
                            description={t('settings.skydive.recordTracesDesc')}
                            control={(
                                <Toggle
                                    ariaLabel={t('settings.skydive.recordTraces')}
                                    checked={Boolean(settings.buddySkydiveRecordTraces)}
                                    onChange={(value) => update({ buddySkydiveRecordTraces: value })}
                                />
                            )}
                        />
                    </>
                )}

                {!isSkydive && (
                    <>
                <SettingRow
                    className={DIVIDED}
                    align="center"
                    title={t('settings.personaplex.model')}
                    description={isPersonaPlex ? t('settings.personaplex.modelGatedDesc') : t('settings.personaplex.modelOpenDesc')}
                    control={(
                        <div className="w-80 max-w-full">
                            <Select
                                value={model}
                                onChange={(value) => update({ buddyPersonaPlexModel: value })}
                                className={FIELD_CLASS}
                                aria-label={t('settings.personaplex.model')}
                                options={DUPLEX_MODELS}
                            />
                        </div>
                    )}
                />

                {!remote && (
                    <>
                        <SettingRow
                            className={DIVIDED}
                            title={t('settings.personaplex.lifecycle')}
                            description={t(lifecycleDescKey)}
                        >
                            <SegmentedControl
                                ariaLabel={t('settings.personaplex.lifecycle')}
                                segments={[
                                    { value: 'auto', label: t('settings.personaplex.lifecycleAuto') },
                                    { value: 'always', label: t('settings.personaplex.lifecycleAlways') },
                                    { value: 'manual', label: t('settings.personaplex.lifecycleManual') },
                                ]}
                                value={lifecycle}
                                onChange={(value) => update({ buddyPersonaPlexLifecycle: value })}
                            />
                        </SettingRow>

                        <Reveal open={lifecycle === 'auto'}>
                            <SettingRow
                                className={DIVIDED}
                                align="center"
                                title={t('settings.personaplex.idleSleep')}
                                description={t('settings.personaplex.idleSleepDesc')}
                                control={(
                                    <div className="w-40">
                                        <Select
                                            value={idleMinutes}
                                            onChange={(value) => update({ buddyPersonaPlexIdleMinutes: Number(value) || 10 })}
                                            className={FIELD_CLASS}
                                            aria-label={t('settings.personaplex.idleSleep')}
                                            options={IDLE_MINUTES_OPTIONS}
                                        />
                                    </div>
                                )}
                            />
                        </Reveal>

                        <SettingRow
                            className={DIVIDED}
                            align="center"
                            title={t('settings.personaplex.local')}
                            description={t('settings.personaplex.localDesc')}
                            control={canStop ? (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={busy === 'stop'}
                                    onClick={stopServer}
                                >
                                    {t('settings.personaplex.stop')}
                                </Button>
                            ) : (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={busy === 'start'}
                                    onClick={startServer}
                                >
                                    {localState === 'error'
                                        ? t('settings.personaplex.retry')
                                        : t('settings.personaplex.start')}
                                </Button>
                            )}
                        >
                            <div className="rounded-lg border border-gray-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-900/50 p-3.5 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className={`inline-block h-2 w-2 rounded-full shrink-0 ${badge.dot}`} />
                                        <span className={`text-sm font-medium ${badge.text}`}>{badge.label}</span>
                                    </div>
                                    {gpu?.hasNvidia && (
                                        <span className="inline-flex items-center rounded-md border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-2 py-0.5 text-xs text-gray-700 dark:text-gray-300">
                                            {gpu.name}{gpu.vramMb ? ` · ${Math.round(gpu.vramMb / 1024)} GB` : ''} · CUDA
                                        </span>
                                    )}
                                    {gpu?.checked && !gpu?.hasNvidia && (
                                        <span className="inline-flex items-center rounded-md border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">
                                            {t('settings.personaplex.noGpu')}
                                        </span>
                                    )}
                                </div>

                                {isWorking && (
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span className="text-gray-600 dark:text-gray-300 truncate">
                                                {ppStatus?.message || badge.label}
                                            </span>
                                            {percent !== null && (
                                                <span className="font-mono text-gray-500 dark:text-gray-400 shrink-0">
                                                    {percent}%
                                                </span>
                                            )}
                                        </div>
                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-neutral-700">
                                            <div
                                                className={`h-full rounded-full bg-gray-900 dark:bg-white transition-all duration-300 ${percent === null ? 'w-1/3 animate-pulse' : ''}`}
                                                style={percent !== null ? { width: `${Math.max(4, percent)}%` } : undefined}
                                            />
                                        </div>
                                    </div>
                                )}

                                {!isWorking && ppStatus?.message && (
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {ppStatus.message}
                                    </p>
                                )}

                                {logs.length > 0 && (
                                    <div className="space-y-1.5 pt-0.5">
                                        <button
                                            type="button"
                                            onClick={() => setShowLogs(v => !v)}
                                            className="text-xs text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white underline-offset-2 hover:underline"
                                        >
                                            {showLogs || localState === 'error'
                                                ? t('settings.personaplex.hideLogs')
                                                : t('settings.personaplex.showLogs')}
                                        </button>
                                        {(showLogs || localState === 'error') && (
                                            <pre className="max-h-36 overflow-y-auto rounded-md border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 font-mono text-[11px] leading-relaxed text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-all">
                                                {logs.slice(-10).join('\n')}
                                            </pre>
                                        )}
                                    </div>
                                )}

                                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                            </div>
                        </SettingRow>
                    </>
                )}

                {isPersonaPlex && (
                    <>
                        {!remote && (
                            <SettingRow
                                className={DIVIDED}
                                align="center"
                                title={t('settings.personaplex.cpuOffload')}
                                description={t('settings.personaplex.cpuOffloadDesc')}
                                control={(
                                    <Toggle
                                        ariaLabel={t('settings.personaplex.cpuOffload')}
                                        checked={Boolean(settings.buddyPersonaPlexCpuOffload)}
                                        onChange={(value) => update({ buddyPersonaPlexCpuOffload: value })}
                                    />
                                )}
                            />
                        )}

                        <SettingRow
                            className={DIVIDED}
                            align="center"
                            title={t('settings.personaplex.voice')}
                            description={t('settings.personaplex.voiceDesc')}
                            control={(
                                <div className="w-64 max-w-full">
                                    <Select
                                        value={settings.buddyPersonaPlexVoice || 'NATF2.pt'}
                                        onChange={(value) => update({ buddyPersonaPlexVoice: value })}
                                        className={FIELD_CLASS}
                                        aria-label={t('settings.personaplex.voice')}
                                        options={PERSONAPLEX_VOICES}
                                    />
                                </div>
                            )}
                        />

                        <SettingRow
                            className={DIVIDED}
                            title={t('settings.personaplex.prompt')}
                            description={t('settings.personaplex.promptDesc')}
                        >
                            <input
                                type="text"
                                maxLength={1200}
                                value={prompt}
                                onChange={e => setPrompt(e.target.value)}
                                onBlur={savePrompt}
                                onKeyDown={e => { if (e.key === 'Enter') { savePrompt(); e.currentTarget.blur(); } }}
                                placeholder={t('settings.personaplex.promptPlaceholder')}
                                aria-label={t('settings.personaplex.prompt')}
                                className={`${FIELD_CLASS} w-full max-w-lg`}
                            />
                        </SettingRow>

                        {!hasCachedHf && (
                            <SecretRow
                                engine="huggingface"
                                title={t('settings.personaplex.hfToken')}
                                description={status?.huggingfaceKey ? t('settings.personaplex.hfTokenSaved') : t('settings.personaplex.hfTokenDesc')}
                                placeholder="hf_..."
                                has={Boolean(status?.huggingfaceKey)}
                                onSaved={setStatus}
                            />
                        )}
                    </>
                )}

                <SettingRow
                    className={DIVIDED}
                    title={t('settings.personaplex.url')}
                    description={t('settings.personaplex.urlDesc')}
                >
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="text"
                                spellCheck={false}
                                value={url}
                                onChange={e => setUrl(e.target.value)}
                                onBlur={saveUrl}
                                onKeyDown={e => { if (e.key === 'Enter') { saveUrl(); e.currentTarget.blur(); } }}
                                placeholder="ws://127.0.0.1:8998/api/chat"
                                aria-label={t('settings.personaplex.url')}
                                className={`${FIELD_CLASS} min-w-0 flex-1 max-w-md`}
                            />
                            <Button size="sm" variant="secondary" onClick={testServer} disabled={probing}>
                                {probing ? t('settings.personaplex.testing') : t('settings.personaplex.test')}
                            </Button>
                        </div>
                        {probeResult && (
                            <p className={`text-xs ${probeResult.reachable ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                {probeResult.reachable
                                    ? t('settings.personaplex.reachable', { ms: probeResult.latencyMs })
                                    : (probeResult.error || t('settings.personaplex.unreachable'))}
                            </p>
                        )}
                    </div>
                </SettingRow>

                {remote && (
                    <SecretRow
                        engine="personaplex"
                        title={t('settings.personaplex.apiKey')}
                        description={status?.personaplexKey ? t('settings.personaplex.apiKeySaved') : t('settings.personaplex.apiKeyDesc')}
                        placeholder="Optional API key for remote server"
                        has={Boolean(status?.personaplexKey)}
                        onSaved={setStatus}
                    />
                )}
                    </>
                )}
            </Reveal>
        </SettingCard>
    );
}
