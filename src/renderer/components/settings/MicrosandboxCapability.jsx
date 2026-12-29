import { useCallback, useEffect, useState } from 'react';
import Toggle from './ui/Toggle';
import Select from '../ui/Select';
import Button from '../ui/Button';
import SegmentedControl from '../ui/SegmentedControl';
import Capability, { Detail } from './Capability';
import { MicrosandboxLogo } from './SandboxLogos';
import { FIELD_CLASS as FIELD } from './useAssistantSettings';
import { useT } from '../../i18n';

/**
 * Microsandbox capability card: unified Local microVM + Microsandbox Cloud
 * configuration, encrypted keychain API key storage, and Test Connection.
 */

const MODES = ['local', 'cloud'];
const TIMEOUT_CHOICES = [15, 30, 60, 120, 300];
const DEFAULT_LOCAL_URL = 'http://127.0.0.1:5555';
const DEFAULT_CLOUD_URL = 'https://api.microsandbox.dev';

const ERROR_CLASS = 'text-xs text-red-600 dark:text-red-400';
const NOTE_CLASS = 'text-xs text-gray-500 dark:text-gray-400';

export default function MicrosandboxCapability({ settings, update, className = '' }) {
    const t = useT();
    const agentId = settings.agentId;
    const mode = settings.microsandboxMode === 'cloud' ? 'cloud' : 'local';

    const [keyStatus, setKeyStatus] = useState({ hasCloudKey: false, hasLocalKey: false });
    const [keyInput, setKeyInput] = useState('');
    const [savingKey, setSavingKey] = useState(false);
    const [keyError, setKeyError] = useState('');

    const [localUrl, setLocalUrl] = useState(settings.microsandboxLocalUrl || DEFAULT_LOCAL_URL);
    const [cloudUrl, setCloudUrl] = useState(settings.microsandboxCloudUrl || DEFAULT_CLOUD_URL);
    const [namespace, setNamespace] = useState(settings.microsandboxNamespace || 'default');
    const [image, setImage] = useState(settings.microsandboxImage || 'microsandbox/python');

    const [checking, setChecking] = useState(false);
    const [checked, setChecked] = useState(null);

    useEffect(() => {
        setLocalUrl(settings.microsandboxLocalUrl || DEFAULT_LOCAL_URL);
    }, [settings.microsandboxLocalUrl]);

    useEffect(() => {
        setCloudUrl(settings.microsandboxCloudUrl || DEFAULT_CLOUD_URL);
    }, [settings.microsandboxCloudUrl]);

    useEffect(() => {
        setNamespace(settings.microsandboxNamespace || 'default');
    }, [settings.microsandboxNamespace]);

    useEffect(() => {
        setImage(settings.microsandboxImage || 'microsandbox/python');
    }, [settings.microsandboxImage]);

    useEffect(() => {
        let live = true;
        window.api.microsandbox?.status(agentId).then((status) => {
            if (live && status) {
                setKeyStatus({
                    hasCloudKey: Boolean(status.hasCloudKey),
                    hasLocalKey: Boolean(status.hasLocalKey),
                });
            }
        }).catch(() => {});
        return () => { live = false; };
    }, [agentId]);

    const hasKey = mode === 'cloud' ? keyStatus.hasCloudKey : keyStatus.hasLocalKey;

    const testConnection = useCallback(async () => {
        setChecking(true);
        setChecked(null);
        try {
            const result = await window.api.microsandbox.check({
                agentId,
                mode,
                localUrl: localUrl.trim() || DEFAULT_LOCAL_URL,
                cloudUrl: cloudUrl.trim() || DEFAULT_CLOUD_URL,
                namespace: namespace.trim() || 'default',
                timeout: settings.microsandboxTimeout ?? 60,
            });
            setChecked(result);
        } catch (err) {
            setChecked({ ok: false, error: err?.message || 'Connection test failed.' });
        } finally {
            setChecking(false);
        }
    }, [agentId, mode, localUrl, cloudUrl, namespace, settings.microsandboxTimeout]);

    const saveKey = async (value) => {
        setSavingKey(true);
        setKeyError('');
        setChecked(null);
        try {
            const next = await window.api.microsandbox.setKey(mode, value, agentId);
            setKeyStatus({
                hasCloudKey: Boolean(next?.hasCloudKey),
                hasLocalKey: Boolean(next?.hasLocalKey),
            });
            if (next?.keyError) {
                setKeyError(next.keyError);
            } else {
                setKeyInput('');
            }
        } finally {
            setSavingKey(false);
        }
    };

    const handleModeChange = (nextMode) => {
        setChecked(null);
        setKeyError('');
        setKeyInput('');
        update({ microsandboxMode: nextMode });
    };

    const commitLocalUrl = () => {
        const trimmed = localUrl.trim() || DEFAULT_LOCAL_URL;
        if (trimmed !== settings.microsandboxLocalUrl) update({ microsandboxLocalUrl: trimmed });
    };

    const commitCloudUrl = () => {
        const trimmed = cloudUrl.trim() || DEFAULT_CLOUD_URL;
        if (trimmed !== settings.microsandboxCloudUrl) update({ microsandboxCloudUrl: trimmed });
    };

    const commitNamespace = () => {
        const trimmed = namespace.trim() || 'default';
        if (trimmed !== settings.microsandboxNamespace) update({ microsandboxNamespace: trimmed });
    };

    const commitImage = () => {
        const trimmed = image.trim() || 'microsandbox/python';
        if (trimmed !== settings.microsandboxImage) update({ microsandboxImage: trimmed });
    };

    const timeout = settings.microsandboxTimeout ?? 60;

    return (
        <Capability
            className={className}
            icon={MicrosandboxLogo}
            title={t('settings.microsandbox.title')}
            description={t('settings.microsandbox.desc')}
            open={Boolean(settings.microsandbox)}
            control={(
                <Toggle
                    ariaLabel={t('settings.microsandbox.title')}
                    checked={Boolean(settings.microsandbox)}
                    onChange={(value) => update({ microsandbox: value })}
                />
            )}
        >
            <div className="space-y-5">
                <p className={NOTE_CLASS}>
                    {mode === 'cloud'
                        ? t('settings.microsandbox.setupCloud')
                        : t('settings.microsandbox.setupLocal')}
                </p>

                <Detail
                    title={t('settings.microsandbox.mode')}
                    description={t(`settings.microsandbox.mode.${mode}.desc`)}
                >
                    <SegmentedControl
                        ariaLabel={t('settings.microsandbox.mode')}
                        segments={MODES.map(value => ({
                            value,
                            label: t(`settings.microsandbox.mode.${value}`),
                        }))}
                        value={mode}
                        onChange={handleModeChange}
                    />
                </Detail>

                {mode === 'local' ? (
                    <>
                        <Detail
                            title={t('settings.microsandbox.localUrl')}
                            description={t('settings.microsandbox.localUrlDesc')}
                        >
                            <input
                                type="url"
                                autoComplete="off"
                                spellCheck={false}
                                value={localUrl}
                                onChange={event => setLocalUrl(event.target.value)}
                                onBlur={commitLocalUrl}
                                onKeyDown={event => { if (event.key === 'Enter') commitLocalUrl(); }}
                                placeholder={DEFAULT_LOCAL_URL}
                                aria-label={t('settings.microsandbox.localUrl')}
                                className={`${FIELD} max-w-sm font-mono text-xs`}
                            />
                        </Detail>

                        <Detail
                            title={t('settings.microsandbox.namespace')}
                            description={t('settings.microsandbox.namespaceDesc')}
                        >
                            <input
                                type="text"
                                autoComplete="off"
                                spellCheck={false}
                                value={namespace}
                                onChange={event => setNamespace(event.target.value)}
                                onBlur={commitNamespace}
                                onKeyDown={event => { if (event.key === 'Enter') commitNamespace(); }}
                                placeholder="default"
                                aria-label={t('settings.microsandbox.namespace')}
                                className={`${FIELD} max-w-[14rem] font-mono text-xs`}
                            />
                        </Detail>
                    </>
                ) : (
                    <Detail
                        title={t('settings.microsandbox.cloudUrl')}
                        description={t('settings.microsandbox.cloudUrlDesc')}
                    >
                        <input
                            type="url"
                            autoComplete="off"
                            spellCheck={false}
                            value={cloudUrl}
                            onChange={event => setCloudUrl(event.target.value)}
                            onBlur={commitCloudUrl}
                            onKeyDown={event => { if (event.key === 'Enter') commitCloudUrl(); }}
                            placeholder={DEFAULT_CLOUD_URL}
                            aria-label={t('settings.microsandbox.cloudUrl')}
                            className={`${FIELD} max-w-sm font-mono text-xs`}
                        />
                    </Detail>
                )}

                <Detail
                    title={mode === 'cloud' ? t('settings.microsandbox.cloudKey') : t('settings.microsandbox.localKey')}
                    description={hasKey
                        ? t(mode === 'cloud' ? 'settings.microsandbox.cloudKeySaved' : 'settings.microsandbox.localKeySaved')
                        : t(mode === 'cloud' ? 'settings.microsandbox.cloudKeyDesc' : 'settings.microsandbox.localKeyDesc')}
                >
                    <div className="space-y-2 w-full">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="password"
                                autoComplete="off"
                                spellCheck={false}
                                value={keyInput}
                                onChange={event => setKeyInput(event.target.value)}
                                onKeyDown={(event) => { if (event.key === 'Enter' && keyInput.trim()) saveKey(keyInput); }}
                                placeholder={hasKey
                                    ? t('settings.microsandbox.keyReplace')
                                    : (mode === 'cloud' ? 'msb_...' : t('settings.microsandbox.localKeyPlaceholder'))}
                                aria-label={mode === 'cloud' ? t('settings.microsandbox.cloudKey') : t('settings.microsandbox.localKey')}
                                className={`${FIELD} max-w-sm`}
                            />
                            <Button size="sm" variant="secondary" onClick={() => saveKey(keyInput)} disabled={savingKey || !keyInput.trim()}>
                                {t('settings.spaceyard.keySave')}
                            </Button>
                            {hasKey && (
                                <Button size="sm" variant="secondary" onClick={() => saveKey('')} disabled={savingKey}>
                                    {t('settings.spaceyard.keyRemove')}
                                </Button>
                            )}
                        </div>
                        {keyError && <p className={ERROR_CLASS}>{keyError}</p>}
                    </div>
                </Detail>

                <Detail
                    title={t('settings.microsandbox.image')}
                    description={t('settings.microsandbox.imageDesc')}
                >
                    <input
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        value={image}
                        onChange={event => setImage(event.target.value)}
                        onBlur={commitImage}
                        onKeyDown={event => { if (event.key === 'Enter') commitImage(); }}
                        placeholder="microsandbox/python"
                        aria-label={t('settings.microsandbox.image')}
                        className={`${FIELD} max-w-sm font-mono text-xs`}
                    />
                </Detail>

                <Detail
                    title={t('settings.microsandbox.timeout')}
                    description={t('settings.microsandbox.timeoutDesc')}
                >
                    <Select
                        value={String(TIMEOUT_CHOICES.includes(timeout) ? timeout : 60)}
                        onChange={(value) => update({ microsandboxTimeout: Number(value) })}
                        className={`${FIELD} max-w-[12rem]`}
                        aria-label={t('settings.microsandbox.timeout')}
                        options={TIMEOUT_CHOICES.map(seconds => ({
                            value: String(seconds),
                            label: t('settings.sandbox.seconds', { count: seconds }),
                        }))}
                    />
                </Detail>

                <div className="space-y-2">
                    <Button size="sm" variant="secondary" onClick={testConnection} disabled={checking}>
                        {checking ? t('settings.sandbox.testing') : t('settings.sandbox.testConnection')}
                    </Button>
                    {checked && !checked.ok && (
                        <p className={ERROR_CLASS}>{checked.error}</p>
                    )}
                    {checked?.ok && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400">
                            {checked.mode === 'cloud'
                                ? (checked.org?.name
                                    ? t('settings.microsandbox.checkedCloudOrg', { org: checked.org.name })
                                    : t('settings.microsandbox.checkedCloudOk'))
                                : t('settings.microsandbox.checkedLocalOk', { running: checked.running ?? 0 })}
                        </p>
                    )}
                </div>
            </div>
        </Capability>
    );
}
