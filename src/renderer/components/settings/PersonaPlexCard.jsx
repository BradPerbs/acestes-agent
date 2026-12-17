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
    if (state === 'running') return { label: t('settings.personaplex.stateRunning'), dot: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' };
    if (state === 'installing') return { label: t('settings.personaplex.stateInstalling'), dot: 'bg-violet-500 animate-pulse', text: 'text-violet-600 dark:text-violet-400' };
    if (state === 'downloading') return { label: t('settings.personaplex.stateDownloading'), dot: 'bg-sky-500 animate-pulse', text: 'text-sky-600 dark:text-sky-400' };
    if (state === 'loading' || state === 'starting') {
        const label = stage === 'warmup'
            ? t('settings.personaplex.stateWarming')
            : t('settings.personaplex.stateLoading');
        return { label, dot: 'bg-amber-500 animate-pulse', text: 'text-amber-600 dark:text-amber-400' };
    }
    if (state === 'error') return { label: t('settings.personaplex.stateError'), dot: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' };
    return { label: t('settings.personaplex.stateStopped'), dot: 'bg-gray-400 dark:bg-gray-500', text: 'text-gray-500 dark:text-gray-400' };
}

/**
 * Full-duplex live voice engine (Kyutai Moshi 8-bit ungated by default, zero API keys,
 * automatic CUDA GPU setup, live download/load progress, and smart auto-start/auto-stop).
 */
export default function PersonaPlexCard({ settings, update }) {
    const t = useT();
    const enabled = settings.buddyPersonaPlexEnabled !== false;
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
    const [prompt, setPrompt] = useState(savedPrompt);
    const [status, setStatus] = useState(null);
    const [ppStatus, setPpStatus] = useState(null);
    const [probeResult, setProbeResult] = useState(null);
    const [probing, setProbing] = useState(false);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [showLogs, setShowLogs] = useState(false);

    useEffect(() => setUrl(savedUrl), [savedUrl]);
    useEffect(() => setPrompt(savedPrompt), [savedPrompt]);

    const refresh = useCallback(async () => {
        try {
            const [b, pp] = await Promise.all([
                window.api.buddy?.status?.(),
                window.api.buddy?.personaPlexStatus?.(),
            ]);
            setStatus(b || null);
            setPpStatus(pp || null);
        } catch {
            // Ignore transient status failures.
        }
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh, settings.buddyPersonaPlexEnabled, settings.buddyPersonaPlexModel, settings.buddyPersonaPlexUrl]);

    // Subscribe to live 1-second GPU install, download MB/s, loading, and ready events.
    useEffect(() => {
        const unsub = window.api.buddy?.onPersonaPlexStatus?.((snap) => {
            if (!snap) return;
            setPpStatus(prev => ({ ...(prev || {}), ...snap }));
            if (snap.state === 'error') setError(snap.message || '');
            else if (snap.state === 'running' || ACTIVE_STATES.has(snap.state)) setError('');
        });
        return () => { unsub?.(); };
    }, []);

    const saveUrl = () => {
        const clean = url.trim();
        if (clean && clean !== savedUrl) update({ buddyPersonaPlexUrl: clean });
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
                    title={t('settings.personaplex.model')}
                    description={isPersonaPlex ? t('settings.personaplex.modelGatedDesc') : t('settings.personaplex.modelOpenDesc')}
                >
                    <div className="w-96 max-w-full">
                        <Select
                            value={model}
                            onChange={(value) => update({ buddyPersonaPlexModel: value })}
                            className={FIELD_CLASS}
                            aria-label={t('settings.personaplex.model')}
                            options={DUPLEX_MODELS}
                        />
                    </div>
                </SettingRow>

                {!remote && (
                    <>
                        <SettingRow
                            className={DIVIDED}
                            title={t('settings.personaplex.lifecycle')}
                            description={t(lifecycleDescKey)}
                        >
                            <div className="space-y-3">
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
                                {lifecycle === 'auto' && (
                                    <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                                        <span>{t('settings.personaplex.idleSleep')}</span>
                                        <div className="w-32">
                                            <Select
                                                value={idleMinutes}
                                                onChange={(value) => update({ buddyPersonaPlexIdleMinutes: Number(value) || 10 })}
                                                className={FIELD_CLASS}
                                                aria-label={t('settings.personaplex.idleSleep')}
                                                options={IDLE_MINUTES_OPTIONS}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </SettingRow>

                        <SettingRow
                            className={DIVIDED}
                            title={t('settings.personaplex.local')}
                            description={t('settings.personaplex.localDesc')}
                        >
                            <div className="space-y-3">
                                {/* Status header + GPU badge + Start/Stop action */}
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200/80 dark:border-white/10 bg-gray-50/70 dark:bg-white/[0.03] px-3 py-2.5">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`inline-block h-2 w-2 rounded-full shrink-0 ${badge.dot}`} />
                                            <span className={`text-xs font-medium ${badge.text}`}>{badge.label}</span>
                                            {gpu?.hasNvidia && (
                                                <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                                    {gpu.name}{gpu.vramMb ? ` · ${Math.round(gpu.vramMb / 1024)} GB` : ''} · CUDA
                                                </span>
                                            )}
                                            {gpu?.checked && !gpu?.hasNvidia && (
                                                <span className="inline-flex items-center rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                                    {t('settings.personaplex.noGpu')}
                                                </span>
                                            )}
                                        </div>
                                        {ppStatus?.message && !isWorking && (
                                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-md">
                                                {ppStatus.message}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        {canStop ? (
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
                                    </div>
                                </div>

                                {/* Real-time progress bar during setup, download, and GPU loading */}
                                {isWorking && (
                                    <div className="space-y-1.5 rounded-lg border border-gray-200/70 dark:border-white/10 bg-white/60 dark:bg-white/[0.02] px-3 py-2.5">
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span className="text-gray-700 dark:text-gray-200 truncate">
                                                {ppStatus?.message || badge.label}
                                            </span>
                                            {percent !== null && (
                                                <span className="font-mono text-[11px] text-gray-500 dark:text-gray-400 shrink-0">
                                                    {percent}%
                                                </span>
                                            )}
                                        </div>
                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-white/10">
                                            <div
                                                className={`h-full rounded-full transition-all duration-300 ${
                                                    localState === 'downloading'
                                                        ? 'bg-sky-500'
                                                        : localState === 'installing'
                                                            ? 'bg-violet-500'
                                                            : 'bg-amber-500'
                                                } ${percent === null ? 'w-1/3 animate-pulse' : ''}`}
                                                style={percent !== null ? { width: `${Math.max(4, percent)}%` } : undefined}
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* Collapsible live server output log */}
                                {logs.length > 0 && (
                                    <div className="space-y-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setShowLogs(v => !v)}
                                            className="text-[11px] text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 underline-offset-2 hover:underline"
                                        >
                                            {showLogs || localState === 'error'
                                                ? t('settings.personaplex.hideLogs')
                                                : t('settings.personaplex.showLogs')}
                                        </button>
                                        {(showLogs || localState === 'error') && (
                                            <pre className="max-h-32 overflow-y-auto rounded-md bg-gray-950/90 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-gray-300 whitespace-pre-wrap break-all">
                                                {logs.slice(-10).join('\n')}
                                            </pre>
                                        )}
                                    </div>
                                )}

                                {isPersonaPlex && (
                                    <label className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(settings.buddyPersonaPlexCpuOffload)}
                                            onChange={e => update({ buddyPersonaPlexCpuOffload: e.target.checked })}
                                        />
                                        {t('settings.personaplex.cpuOffload')}
                                    </label>
                                )}

                                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                            </div>
                        </SettingRow>
                    </>
                )}

                {isPersonaPlex && (
                    <>
                        <SettingRow
                            className={DIVIDED}
                            title={t('settings.personaplex.voice')}
                            description={t('settings.personaplex.voiceDesc')}
                        >
                            <div className="w-72 max-w-full">
                                <Select
                                    value={settings.buddyPersonaPlexVoice || 'NATF2.pt'}
                                    onChange={(value) => update({ buddyPersonaPlexVoice: value })}
                                    className={FIELD_CLASS}
                                    aria-label={t('settings.personaplex.voice')}
                                    options={PERSONAPLEX_VOICES}
                                />
                            </div>
                        </SettingRow>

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
            </Reveal>
        </SettingCard>
    );
}
