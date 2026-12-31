import { useCallback, useEffect, useState } from 'react';
import Toggle from './ui/Toggle';
import Select from '../ui/Select';
import Button from '../ui/Button';
import SegmentedControl from '../ui/SegmentedControl';
import Capability, { Detail } from './Capability';
import { WasmerLogo } from './SandboxLogos';
import { FIELD_CLASS as FIELD } from './useAssistantSettings';
import { useT } from '../../i18n';

/**
 * Wasmer capability card: portable WebAssembly/WASIX sandboxes via the
 * embedded @wasmer/sdk runtime (zero setup) or local `wasmer` CLI, with
 * composable Wasmer Registry packages, network isolation toggle, optional
 * encrypted personal access token, and Test Connection.
 */

const MODES = ['sdk', 'cli'];
const NETWORK_MODES = ['disabled', 'host'];
const TIMEOUT_CHOICES = [15, 30, 60, 120, 300];
const DEFAULT_PACKAGES = 'python/python';
const DEFAULT_REGISTRY_URL = 'https://registry.wasmer.io/graphql';

const ERROR_CLASS = 'text-xs text-red-600 dark:text-red-400';
const NOTE_CLASS = 'text-xs text-gray-500 dark:text-gray-400';

export default function WasmerCapability({ settings, update, className = '' }) {
    const t = useT();
    const agentId = settings.agentId;
    const mode = settings.wasmerMode === 'cli' ? 'cli' : 'sdk';
    const network = settings.wasmerNetwork === 'host' ? 'host' : 'disabled';

    const [hasToken, setHasToken] = useState(false);
    const [tokenInput, setTokenInput] = useState('');
    const [savingKey, setSavingKey] = useState(false);
    const [keyError, setKeyError] = useState('');

    const [packages, setPackages] = useState(settings.wasmerPackages || DEFAULT_PACKAGES);
    const [registryUrl, setRegistryUrl] = useState(settings.wasmerRegistryUrl || DEFAULT_REGISTRY_URL);

    const [checking, setChecking] = useState(false);
    const [checked, setChecked] = useState(null);

    useEffect(() => {
        setPackages(settings.wasmerPackages || DEFAULT_PACKAGES);
    }, [settings.wasmerPackages]);

    useEffect(() => {
        setRegistryUrl(settings.wasmerRegistryUrl || DEFAULT_REGISTRY_URL);
    }, [settings.wasmerRegistryUrl]);

    useEffect(() => {
        let live = true;
        window.api.wasmer?.status(agentId).then((status) => {
            if (live && status) {
                setHasToken(Boolean(status.hasToken));
            }
        }).catch(() => {});
        return () => { live = false; };
    }, [agentId]);

    const timeout = settings.wasmerTimeout ?? 60;

    const saveToken = async (value) => {
        setSavingKey(true);
        setKeyError('');
        setChecked(null);
        try {
            const next = await window.api.wasmer.setKey(value, agentId);
            setHasToken(Boolean(next?.hasToken));
            if (next?.keyError) {
                setKeyError(next.keyError);
            } else {
                setTokenInput('');
            }
        } finally {
            setSavingKey(false);
        }
    };

    const testConnection = useCallback(async () => {
        setChecking(true);
        setChecked(null);
        try {
            const result = await window.api.wasmer.check({
                agentId,
                mode,
                registryUrl: registryUrl.trim() || DEFAULT_REGISTRY_URL,
                timeout,
            });
            setChecked(result);
        } catch (err) {
            setChecked({ ok: false, error: err?.message || 'Connection test failed.' });
        } finally {
            setChecking(false);
        }
    }, [agentId, mode, registryUrl, timeout]);

    const handleModeChange = (nextMode) => {
        setChecked(null);
        setKeyError('');
        update({ wasmerMode: nextMode });
    };

    const commitPackages = () => {
        const trimmed = packages.trim() || DEFAULT_PACKAGES;
        if (trimmed !== settings.wasmerPackages) update({ wasmerPackages: trimmed });
    };

    const commitRegistryUrl = () => {
        const trimmed = registryUrl.trim() || DEFAULT_REGISTRY_URL;
        if (trimmed !== settings.wasmerRegistryUrl) update({ wasmerRegistryUrl: trimmed });
    };

    return (
        <Capability
            className={className}
            icon={WasmerLogo}
            title={t('settings.wasmer.title')}
            description={t('settings.wasmer.desc')}
            open={Boolean(settings.wasmer)}
            control={(
                <Toggle
                    ariaLabel={t('settings.wasmer.title')}
                    checked={Boolean(settings.wasmer)}
                    onChange={(value) => update({ wasmer: value })}
                />
            )}
        >
            <div className="space-y-5">
                <p className={NOTE_CLASS}>
                    {mode === 'cli'
                        ? t('settings.wasmer.setupCli')
                        : t('settings.wasmer.setupSdk')}
                </p>

                <Detail
                    title={t('settings.wasmer.mode')}
                    description={t(`settings.wasmer.mode.${mode}.desc`)}
                >
                    <SegmentedControl
                        ariaLabel={t('settings.wasmer.mode')}
                        segments={MODES.map(value => ({
                            value,
                            label: t(`settings.wasmer.mode.${value}`),
                        }))}
                        value={mode}
                        onChange={handleModeChange}
                    />
                </Detail>

                <Detail
                    title={t('settings.wasmer.packages')}
                    description={t('settings.wasmer.packagesDesc')}
                >
                    <input
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        value={packages}
                        onChange={event => setPackages(event.target.value)}
                        onBlur={commitPackages}
                        onKeyDown={event => { if (event.key === 'Enter') commitPackages(); }}
                        placeholder="python/python"
                        aria-label={t('settings.wasmer.packages')}
                        className={`${FIELD} max-w-sm font-mono text-xs`}
                    />
                </Detail>

                <Detail
                    title={t('settings.wasmer.network')}
                    description={t(`settings.wasmer.network.${network}.desc`)}
                >
                    <SegmentedControl
                        ariaLabel={t('settings.wasmer.network')}
                        segments={NETWORK_MODES.map(value => ({
                            value,
                            label: t(`settings.wasmer.network.${value}`),
                        }))}
                        value={network}
                        onChange={(value) => update({ wasmerNetwork: value })}
                    />
                </Detail>

                {mode === 'cli' && (
                    <Detail
                        title={t('settings.wasmer.registryUrl')}
                        description={t('settings.wasmer.registryUrlDesc')}
                    >
                        <input
                            type="url"
                            autoComplete="off"
                            spellCheck={false}
                            value={registryUrl}
                            onChange={event => setRegistryUrl(event.target.value)}
                            onBlur={commitRegistryUrl}
                            onKeyDown={event => { if (event.key === 'Enter') commitRegistryUrl(); }}
                            placeholder={DEFAULT_REGISTRY_URL}
                            aria-label={t('settings.wasmer.registryUrl')}
                            className={`${FIELD} max-w-sm font-mono text-xs`}
                        />
                    </Detail>
                )}

                <Detail
                    title={t('settings.wasmer.token')}
                    description={hasToken ? t('settings.wasmer.tokenSaved') : t('settings.wasmer.tokenDesc')}
                >
                    <div className="space-y-2 w-full">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="password"
                                autoComplete="off"
                                spellCheck={false}
                                value={tokenInput}
                                onChange={event => setTokenInput(event.target.value)}
                                onKeyDown={event => { if (event.key === 'Enter' && tokenInput.trim()) saveToken(tokenInput); }}
                                placeholder={hasToken ? t('settings.microsandbox.keyReplace') : t('settings.wasmer.tokenPlaceholder')}
                                aria-label={t('settings.wasmer.token')}
                                className={`${FIELD} max-w-sm`}
                            />
                            <Button size="sm" variant="secondary" onClick={() => saveToken(tokenInput)} disabled={savingKey || !tokenInput.trim()}>
                                {t('settings.spaceyard.keySave')}
                            </Button>
                            {hasToken && (
                                <Button size="sm" variant="secondary" onClick={() => saveToken('')} disabled={savingKey}>
                                    {t('settings.spaceyard.keyRemove')}
                                </Button>
                            )}
                        </div>
                        {keyError && <p className={ERROR_CLASS}>{keyError}</p>}
                    </div>
                </Detail>

                <Detail
                    title={t('settings.wasmer.timeout')}
                    description={t('settings.wasmer.timeoutDesc')}
                >
                    <Select
                        value={String(TIMEOUT_CHOICES.includes(timeout) ? timeout : 60)}
                        onChange={(value) => update({ wasmerTimeout: Number(value) })}
                        className={`${FIELD} max-w-[12rem]`}
                        aria-label={t('settings.wasmer.timeout')}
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
                            {checked.mode === 'cli'
                                ? (checked.username
                                    ? t('settings.wasmer.checkedCliUser', { version: checked.version, user: checked.username })
                                    : t('settings.wasmer.checkedCliOk', { version: checked.version }))
                                : (checked.username
                                    ? t('settings.wasmer.checkedSdkUser', { user: checked.username })
                                    : t('settings.wasmer.checkedSdkOk'))}
                        </p>
                    )}
                </div>
            </div>
        </Capability>
    );
}
