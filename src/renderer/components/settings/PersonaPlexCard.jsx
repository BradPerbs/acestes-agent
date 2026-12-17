import { useCallback, useEffect, useState } from 'react';
import SettingCard from './ui/SettingCard';
import SettingRow, { DIVIDED } from './ui/SettingRow';
import Toggle from './ui/Toggle';
import Select from '../ui/Select';
import Button from '../ui/Button';
import Reveal from '../ui/Reveal';
import { FIELD_CLASS } from './useAssistantSettings';
import { useT } from '../../i18n';

const DUPLEX_MODELS = [
    { value: 'kyutai/moshika-pytorch-bf16', label: 'Moshika (Female, no key needed)' },
    { value: 'kyutai/moshiko-pytorch-bf16', label: 'Moshiko (Male, no key needed)' },
    { value: 'nvidia/personaplex-7b-v1', label: 'NVIDIA PersonaPlex 7B (18 voices, HF token)' },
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

/**
 * Full-duplex live voice engine (Kyutai Moshi ungated by default, zero API keys,
 * plus optional NVIDIA PersonaPlex 7B with 18 voices and custom role prompts).
 */
export default function PersonaPlexCard({ settings, update }) {
    const t = useT();
    const enabled = settings.buddyPersonaPlexEnabled !== false;
    const model = settings.buddyPersonaPlexModel || 'kyutai/moshika-pytorch-bf16';
    const isPersonaPlex = model === 'nvidia/personaplex-7b-v1';
    const savedUrl = settings.buddyPersonaPlexUrl || 'wss://127.0.0.1:8998/api/chat';
    const savedPrompt = settings.buddyPersonaPlexPrompt || '';
    const remote = !isLocalUrl(savedUrl);

    const [url, setUrl] = useState(savedUrl);
    const [prompt, setPrompt] = useState(savedPrompt);
    const [status, setStatus] = useState(null);
    const [ppStatus, setPpStatus] = useState(null);
    const [probeResult, setProbeResult] = useState(null);
    const [probing, setProbing] = useState(false);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');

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

    const runAction = async (kind, fn) => {
        setBusy(kind);
        setError('');
        try {
            const res = await fn();
            setPpStatus(res || null);
            await refresh();
        } catch (err) {
            setError(err?.message || String(err));
            await refresh();
        } finally {
            setBusy('');
        }
    };

    const localState = ppStatus?.state || 'stopped';
    const running = localState === 'running' || localState === 'starting';
    const hasCachedHf = Boolean(ppStatus?.hasCachedHfToken);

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
                    <div className="w-80 max-w-full">
                        <Select
                            value={model}
                            onChange={(value) => update({ buddyPersonaPlexModel: value })}
                            className={FIELD_CLASS}
                            aria-label={t('settings.personaplex.model')}
                            options={DUPLEX_MODELS}
                        />
                    </div>
                </SettingRow>

                <SettingRow
                    className={DIVIDED}
                    title={t('settings.personaplex.local')}
                    description={ppStatus?.message || t('settings.personaplex.localDesc')}
                >
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                            {!running && (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={Boolean(busy) || localState === 'installing'}
                                    onClick={() => runAction('start', () => window.api.buddy.startPersonaPlex())}
                                >
                                    {busy === 'start' || localState === 'installing'
                                        ? t('settings.personaplex.starting')
                                        : t('settings.personaplex.start')}
                                </Button>
                            )}
                            {running && (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={Boolean(busy)}
                                    onClick={() => runAction('stop', () => window.api.buddy.stopPersonaPlex())}
                                >
                                    {t('settings.personaplex.stop')}
                                </Button>
                            )}
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                {localState === 'running'
                                    ? t('settings.personaplex.stateRunning')
                                    : localState === 'starting'
                                        ? t('settings.personaplex.stateStarting')
                                        : localState === 'installing'
                                            ? t('settings.personaplex.stateInstalling')
                                            : ppStatus?.installed
                                                ? t('settings.personaplex.stateInstalled')
                                                : t('settings.personaplex.stateReadyOneClick')}
                            </span>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={Boolean(settings.buddyPersonaPlexCpuOffload)}
                                onChange={e => update({ buddyPersonaPlexCpuOffload: e.target.checked })}
                            />
                            {t('settings.personaplex.cpuOffload')}
                        </label>
                        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                    </div>
                </SettingRow>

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
                                placeholder="wss://127.0.0.1:8998/api/chat"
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
