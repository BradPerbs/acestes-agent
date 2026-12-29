import { useCallback, useEffect, useState } from 'react';
import Toggle from './ui/Toggle';
import Select from '../ui/Select';
import Button from '../ui/Button';
import SegmentedControl from '../ui/SegmentedControl';
import Capability, { Detail } from './Capability';
import { Judge0Logo } from './SandboxLogos';
import { FIELD_CLASS as FIELD } from './useAssistantSettings';
import { useT } from '../../i18n';

/**
 * Judge0 capability card: bring-your-own-key setup supporting both self-hosted
 * Judge0 CE/Extra endpoints (optional X-Auth-Token / X-Auth-User) and RapidAPI
 * Judge0 CE / Extra CE (X-RapidAPI-Key + X-RapidAPI-Host), with Test Connection.
 */

const MODES = ['self-hosted', 'rapidapi'];
const RAPIDAPI_HOSTS = [
    { value: 'judge0-ce.p.rapidapi.com', label: 'Judge0 CE (judge0-ce.p.rapidapi.com)' },
    { value: 'judge0-extra-ce.p.rapidapi.com', label: 'Judge0 Extra CE (judge0-extra-ce.p.rapidapi.com)' },
];
const TIMEOUT_CHOICES = [10, 15, 30, 60, 120];
const DEFAULT_BASE_URL = 'http://localhost:2358';

const ERROR_CLASS = 'text-xs text-red-600 dark:text-red-400';
const NOTE_CLASS = 'text-xs text-gray-500 dark:text-gray-400';

export default function Judge0Capability({ settings, update, className = '' }) {
    const t = useT();
    const agentId = settings.agentId;
    const mode = settings.judge0Mode === 'rapidapi' ? 'rapidapi' : 'self-hosted';

    const [keyStatus, setKeyStatus] = useState({ hasToken: false, hasUser: false, hasRapidApiKey: false });
    const [tokenInput, setTokenInput] = useState('');
    const [userInput, setUserInput] = useState('');
    const [rapidKeyInput, setRapidKeyInput] = useState('');
    const [savingKey, setSavingKey] = useState(false);
    const [keyError, setKeyError] = useState('');

    const [baseUrl, setBaseUrl] = useState(settings.judge0BaseUrl || DEFAULT_BASE_URL);
    const [checking, setChecking] = useState(false);
    const [checked, setChecked] = useState(null);

    useEffect(() => {
        setBaseUrl(settings.judge0BaseUrl || DEFAULT_BASE_URL);
    }, [settings.judge0BaseUrl]);

    useEffect(() => {
        let live = true;
        window.api.judge0?.status(agentId).then((status) => {
            if (live && status) {
                setKeyStatus({
                    hasToken: Boolean(status.hasToken),
                    hasUser: Boolean(status.hasUser),
                    hasRapidApiKey: Boolean(status.hasRapidApiKey),
                });
            }
        }).catch(() => {});
        return () => { live = false; };
    }, [agentId]);

    const rapidApiHost = settings.judge0RapidApiHost || RAPIDAPI_HOSTS[0].value;
    const timeout = settings.judge0Timeout ?? 30;

    const saveSecret = async (kind, value) => {
        setSavingKey(true);
        setKeyError('');
        setChecked(null);
        try {
            const next = await window.api.judge0.setKey(kind, value, agentId);
            setKeyStatus({
                hasToken: Boolean(next?.hasToken),
                hasUser: Boolean(next?.hasUser),
                hasRapidApiKey: Boolean(next?.hasRapidApiKey),
            });
            if (next?.keyError) {
                setKeyError(next.keyError);
            } else {
                if (kind === 'token') setTokenInput('');
                if (kind === 'user') setUserInput('');
                if (kind === 'rapidapi') setRapidKeyInput('');
            }
        } finally {
            setSavingKey(false);
        }
    };

    const testConnection = useCallback(async () => {
        setChecking(true);
        setChecked(null);
        try {
            const result = await window.api.judge0.check({
                agentId,
                mode,
                baseUrl: baseUrl.trim() || DEFAULT_BASE_URL,
                rapidApiHost,
                timeout,
            });
            setChecked(result);
        } catch (err) {
            setChecked({ ok: false, error: err?.message || 'Connection test failed.' });
        } finally {
            setChecking(false);
        }
    }, [agentId, mode, baseUrl, rapidApiHost, timeout]);

    const commitBaseUrl = () => {
        const trimmed = baseUrl.trim() || DEFAULT_BASE_URL;
        if (trimmed !== settings.judge0BaseUrl) update({ judge0BaseUrl: trimmed });
    };

    const handleModeChange = (nextMode) => {
        setChecked(null);
        setKeyError('');
        update({ judge0Mode: nextMode });
    };

    return (
        <Capability
            className={className}
            icon={Judge0Logo}
            title={t('settings.judge0.title')}
            description={t('settings.judge0.desc')}
            open={Boolean(settings.judge0)}
            control={(
                <Toggle
                    ariaLabel={t('settings.judge0.title')}
                    checked={Boolean(settings.judge0)}
                    onChange={(value) => update({ judge0: value })}
                />
            )}
        >
            <div className="space-y-5">
                <p className={NOTE_CLASS}>
                    {mode === 'rapidapi'
                        ? t('settings.judge0.setupRapidApi')
                        : t('settings.judge0.setupSelfHosted')}
                </p>

                <Detail
                    title={t('settings.judge0.mode')}
                    description={t(`settings.judge0.mode.${mode}.desc`)}
                >
                    <SegmentedControl
                        ariaLabel={t('settings.judge0.mode')}
                        segments={MODES.map(value => ({
                            value,
                            label: t(`settings.judge0.mode.${value}`),
                        }))}
                        value={mode}
                        onChange={handleModeChange}
                    />
                </Detail>

                {mode === 'self-hosted' ? (
                    <>
                        <Detail
                            title={t('settings.judge0.baseUrl')}
                            description={t('settings.judge0.baseUrlDesc')}
                        >
                            <input
                                type="url"
                                autoComplete="off"
                                spellCheck={false}
                                value={baseUrl}
                                onChange={event => setBaseUrl(event.target.value)}
                                onBlur={commitBaseUrl}
                                onKeyDown={event => { if (event.key === 'Enter') commitBaseUrl(); }}
                                placeholder={DEFAULT_BASE_URL}
                                aria-label={t('settings.judge0.baseUrl')}
                                className={`${FIELD} max-w-sm font-mono text-xs`}
                            />
                        </Detail>

                        <Detail
                            title={t('settings.judge0.authToken')}
                            description={keyStatus.hasToken ? t('settings.judge0.authTokenSaved') : t('settings.judge0.authTokenDesc')}
                        >
                            <div className="flex flex-wrap items-center gap-2 w-full">
                                <input
                                    type="password"
                                    autoComplete="off"
                                    spellCheck={false}
                                    value={tokenInput}
                                    onChange={event => setTokenInput(event.target.value)}
                                    onKeyDown={event => { if (event.key === 'Enter' && tokenInput.trim()) saveSecret('token', tokenInput); }}
                                    placeholder={keyStatus.hasToken ? t('settings.microsandbox.keyReplace') : t('settings.judge0.optionalPlaceholder')}
                                    aria-label={t('settings.judge0.authToken')}
                                    className={`${FIELD} max-w-sm`}
                                />
                                <Button size="sm" variant="secondary" onClick={() => saveSecret('token', tokenInput)} disabled={savingKey || !tokenInput.trim()}>
                                    {t('settings.spaceyard.keySave')}
                                </Button>
                                {keyStatus.hasToken && (
                                    <Button size="sm" variant="secondary" onClick={() => saveSecret('token', '')} disabled={savingKey}>
                                        {t('settings.spaceyard.keyRemove')}
                                    </Button>
                                )}
                            </div>
                        </Detail>

                        <Detail
                            title={t('settings.judge0.authUser')}
                            description={keyStatus.hasUser ? t('settings.judge0.authUserSaved') : t('settings.judge0.authUserDesc')}
                        >
                            <div className="flex flex-wrap items-center gap-2 w-full">
                                <input
                                    type="password"
                                    autoComplete="off"
                                    spellCheck={false}
                                    value={userInput}
                                    onChange={event => setUserInput(event.target.value)}
                                    onKeyDown={event => { if (event.key === 'Enter' && userInput.trim()) saveSecret('user', userInput); }}
                                    placeholder={keyStatus.hasUser ? t('settings.microsandbox.keyReplace') : t('settings.judge0.optionalPlaceholder')}
                                    aria-label={t('settings.judge0.authUser')}
                                    className={`${FIELD} max-w-sm`}
                                />
                                <Button size="sm" variant="secondary" onClick={() => saveSecret('user', userInput)} disabled={savingKey || !userInput.trim()}>
                                    {t('settings.spaceyard.keySave')}
                                </Button>
                                {keyStatus.hasUser && (
                                    <Button size="sm" variant="secondary" onClick={() => saveSecret('user', '')} disabled={savingKey}>
                                        {t('settings.spaceyard.keyRemove')}
                                    </Button>
                                )}
                            </div>
                        </Detail>
                    </>
                ) : (
                    <>
                        <Detail
                            title={t('settings.judge0.rapidApiHost')}
                            description={t('settings.judge0.rapidApiHostDesc')}
                        >
                            <Select
                                value={RAPIDAPI_HOSTS.some(h => h.value === rapidApiHost) ? rapidApiHost : RAPIDAPI_HOSTS[0].value}
                                onChange={(value) => { setChecked(null); update({ judge0RapidApiHost: value }); }}
                                className={`${FIELD} max-w-sm`}
                                aria-label={t('settings.judge0.rapidApiHost')}
                                options={RAPIDAPI_HOSTS}
                            />
                        </Detail>

                        <Detail
                            title={t('settings.judge0.rapidApiKey')}
                            description={keyStatus.hasRapidApiKey ? t('settings.judge0.rapidApiKeySaved') : t('settings.judge0.rapidApiKeyDesc')}
                        >
                            <div className="flex flex-wrap items-center gap-2 w-full">
                                <input
                                    type="password"
                                    autoComplete="off"
                                    spellCheck={false}
                                    value={rapidKeyInput}
                                    onChange={event => setRapidKeyInput(event.target.value)}
                                    onKeyDown={event => { if (event.key === 'Enter' && rapidKeyInput.trim()) saveSecret('rapidapi', rapidKeyInput); }}
                                    placeholder={keyStatus.hasRapidApiKey ? t('settings.microsandbox.keyReplace') : t('settings.judge0.rapidApiKeyPlaceholder')}
                                    aria-label={t('settings.judge0.rapidApiKey')}
                                    className={`${FIELD} max-w-sm`}
                                />
                                <Button size="sm" variant="secondary" onClick={() => saveSecret('rapidapi', rapidKeyInput)} disabled={savingKey || !rapidKeyInput.trim()}>
                                    {t('settings.spaceyard.keySave')}
                                </Button>
                                {keyStatus.hasRapidApiKey && (
                                    <Button size="sm" variant="secondary" onClick={() => saveSecret('rapidapi', '')} disabled={savingKey}>
                                        {t('settings.spaceyard.keyRemove')}
                                    </Button>
                                )}
                            </div>
                        </Detail>
                    </>
                )}

                {keyError && <p className={ERROR_CLASS}>{keyError}</p>}

                <Detail
                    title={t('settings.judge0.timeout')}
                    description={t('settings.judge0.timeoutDesc')}
                >
                    <Select
                        value={String(TIMEOUT_CHOICES.includes(timeout) ? timeout : 30)}
                        onChange={(value) => update({ judge0Timeout: Number(value) })}
                        className={`${FIELD} max-w-[12rem]`}
                        aria-label={t('settings.judge0.timeout')}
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
                            {checked.version
                                ? t('settings.judge0.checkedOkVersion', { version: checked.version, count: checked.languageCount ?? 0 })
                                : t('settings.judge0.checkedOk', { count: checked.languageCount ?? 0 })}
                        </p>
                    )}
                </div>
            </div>
        </Capability>
    );
}
