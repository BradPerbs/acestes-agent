import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
    BotIcon,
    CloudIcon,
    LinkSquare02Icon,
    Loading03Icon,
    Logout01Icon,
    Refresh01Icon,
    SparklesIcon,
} from 'hugeicons-react';
import SettingsPage from '../ui/SettingsPage';
import SettingCard from '../ui/SettingCard';
import SettingRow, { DIVIDED } from '../ui/SettingRow';
import Toggle from '../ui/Toggle';
import Button from '../../ui/Button';
import Reveal from '../../ui/Reveal';
import useCloud from '../../../hooks/useCloud';
import useAssistantSettings, { FIELD_CLASS } from '../useAssistantSettings';
import { agentColor } from '../../../lib/agent-colors';
import { formatRelativeTime } from '../../../lib/format';
import { toastOptions } from '../../../lib/toast';
import { useT } from '../../../i18n';

function PlanBadge({ planName, isFree }) {
    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
            isFree
                ? 'bg-violet-500/12 text-violet-700 dark:text-violet-300'
                : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
        }`}>
            {planName}
        </span>
    );
}

export default function CloudPage() {
    const t = useT();
    const { cloud, login, cancelLogin, sync, logout, setConfig, bridgeSync, open } = useCloud();
    const { settings, update } = useAssistantSettings();
    const [cloudUrl, setCloudUrl] = useState(cloud.cloudUrl || 'https://cloud.tryacestes.com');
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [busyAction, setBusyAction] = useState('');
    const autoSyncedRef = useRef(false);

    useEffect(() => {
        if (cloud.cloudUrl) setCloudUrl(cloud.cloudUrl);
    }, [cloud.cloudUrl]);

    // Quietly refresh profile, beta flags, and plan usage when opening Cloud settings.
    useEffect(() => {
        if (!cloud.signedIn || cloud.sessionExpired || autoSyncedRef.current) return;
        autoSyncedRef.current = true;
        sync({ enableProvider: false, importAgents: false }).catch(() => {});
    }, [cloud.signedIn, cloud.sessionExpired, sync]);

    const providerEnabled = Boolean(settings?.providers?.includes('acestes-cloud'));

    const handleSignIn = async () => {
        setBusyAction('login');
        try {
            const cleanUrl = cloudUrl.trim();
            const res = await login(cleanUrl ? { cloudUrl: cleanUrl } : {});
            if (!res?.started) {
                toast.error(t('settings.cloud.loginStartFailed'), toastOptions());
            }
        } catch (error) {
            toast.error(error?.message || t('settings.cloud.loginStartFailed'), toastOptions());
        } finally {
            setBusyAction('');
        }
    };

    const handleSync = async ({ importAgents = true } = {}) => {
        setBusyAction('sync');
        try {
            const res = await sync({ importAgents });
            if (res?.ok) {
                toast.success(t('settings.cloud.synced'), toastOptions());
            } else {
                toast.error(res?.error || t('settings.cloud.syncFailed'), toastOptions());
            }
        } catch (error) {
            toast.error(error?.message || t('settings.cloud.syncFailed'), toastOptions());
        } finally {
            setBusyAction('');
        }
    };

    const handleSignOut = async () => {
        setBusyAction('logout');
        try {
            await logout();
            toast.success(t('settings.cloud.signedOut'), toastOptions());
        } catch (error) {
            toast.error(error?.message || t('settings.cloud.signOutFailed'), toastOptions());
        } finally {
            setBusyAction('');
        }
    };

    const handleSaveUrl = async () => {
        const next = await setConfig({ cloudUrl: cloudUrl.trim() });
        if (next?.cloudUrl) {
            setCloudUrl(next.cloudUrl);
            toast.success(t('settings.cloud.urlSaved'), toastOptions());
        }
    };

    const toggleCloudProvider = async (checked) => {
        if (!settings) return;
        const current = Array.isArray(settings.providers) ? settings.providers : [];
        if (checked) {
            if (!current.includes('acestes-cloud')) {
                await update({ providers: ['acestes-cloud', ...current] });
            }
        } else {
            await update({ providers: current.filter(p => p !== 'acestes-cloud') });
        }
    };

    const user = cloud.user;
    const plan = cloud.plan;
    const remainingPct = user?.usageRemainingPct ?? 100;
    const usedPct = user?.usageUsedPct ?? 0;
    const extraPct = user?.extraUsagePct ?? 0;
    const isExhausted = Boolean(user?.isExhausted);
    const isLow = Boolean(user?.isLowUsage || isExhausted);
    const renewalDate = user?.currentPeriodEnd
        ? new Date(user.currentPeriodEnd).toLocaleDateString()
        : '';

    const managedModels = (cloud.models || []).filter(m => !m.isCustomApi);
    const customModels = (cloud.models || []).filter(m => m.isCustomApi);
    const bridge = cloud.bridge || null;
    const bridgeBetaEnabled = Boolean(user?.desktopHarnessesBetaEnabled || bridge?.betaEnabled);

    const toggleBridge = async (checked) => {
        setBusyAction('bridge');
        try {
            await setConfig({ bridgeEnabled: checked });
            toast.success(
                checked ? 'Sharing local harnesses with Acestes Cloud.' : 'Stopped sharing local harnesses.',
                toastOptions(),
            );
        } catch (error) {
            toast.error(error?.message || 'Could not update harness bridge.', toastOptions());
        } finally {
            setBusyAction('');
        }
    };

    const toggleBridgeRuntime = async (runtimeId) => {
        if (!bridge) return;
        const current = Array.isArray(bridge.sharedRuntimes) ? bridge.sharedRuntimes : [];
        const next = current.includes(runtimeId)
            ? current.filter(id => id !== runtimeId)
            : [...current, runtimeId];
        await setConfig({ bridgeRuntimes: next });
    };

    const handleBridgeSync = async () => {
        setBusyAction('bridge-sync');
        try {
            const res = await bridgeSync();
            if (res?.ok) {
                toast.success(`Synced ${res.modelCount || 0} harness models to Acestes Cloud.`, toastOptions());
            } else {
                toast.error(res?.error || 'Could not sync harnesses.', toastOptions());
            }
        } catch (error) {
            toast.error(error?.message || 'Could not sync harnesses.', toastOptions());
        } finally {
            setBusyAction('');
        }
    };

    return (
        <SettingsPage
            title={t('settings.cloud.title')}
            description={t('settings.cloud.desc')}
        >
            {!cloud.signedIn ? (
                <>
                    <SettingCard>
                        <div className="p-5 space-y-4">
                            <div className="flex items-start gap-3.5">
                                <div className="w-10 h-10 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                                    <CloudIcon size={20} strokeWidth={1.75} />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1">
                                    <h3 className="text-[15px] font-semibold text-gray-900 dark:text-white">
                                        {cloud.sessionExpired
                                            ? t('settings.cloud.expiredTitle')
                                            : t('settings.cloud.connectTitle')}
                                    </h3>
                                    <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                                        {cloud.sessionExpired
                                            ? t('settings.cloud.expiredDesc')
                                            : t('settings.cloud.connectDesc')}
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                                <div className="rounded-xl border border-gray-200/80 dark:border-white/[0.07] bg-gray-50/70 dark:bg-white/[0.02] p-3">
                                    <div className="text-xs font-medium text-gray-900 dark:text-white">
                                        {t('settings.cloud.perkModelsTitle')}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                                        {t('settings.cloud.perkModelsDesc')}
                                    </div>
                                </div>
                                <div className="rounded-xl border border-gray-200/80 dark:border-white/[0.07] bg-gray-50/70 dark:bg-white/[0.02] p-3">
                                    <div className="text-xs font-medium text-gray-900 dark:text-white">
                                        {t('settings.cloud.perkAgentsTitle')}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                                        {t('settings.cloud.perkAgentsDesc')}
                                    </div>
                                </div>
                                <div className="rounded-xl border border-gray-200/80 dark:border-white/[0.07] bg-gray-50/70 dark:bg-white/[0.02] p-3">
                                    <div className="text-xs font-medium text-gray-900 dark:text-white">
                                        {t('settings.cloud.perkUsageTitle')}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                                        {t('settings.cloud.perkUsageDesc')}
                                    </div>
                                </div>
                            </div>

                            {cloud.lastError && (
                                <p className="text-xs text-amber-600 dark:text-amber-400">
                                    {cloud.lastError}
                                </p>
                            )}

                            {cloud.signingIn ? (
                                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                    <div className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-200">
                                        <Loading03Icon size={14} className="animate-spin text-violet-500" />
                                        <span>{t('settings.cloud.waitingBrowser')}</span>
                                    </div>
                                    <div className="flex items-center gap-2 ml-auto">
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            onClick={handleSignIn}
                                        >
                                            {t('settings.cloud.reopenBrowser')}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => cancelLogin()}
                                        >
                                            {t('common.cancel')}
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                    <Button
                                        size="md"
                                        variant="primary"
                                        disabled={busyAction === 'login'}
                                        onClick={handleSignIn}
                                    >
                                        <CloudIcon size={15} strokeWidth={1.8} />
                                        <span>{t('settings.cloud.signIn')}</span>
                                    </Button>
                                    <Button
                                        size="md"
                                        variant="ghost"
                                        onClick={() => open('')}
                                    >
                                        <span>{t('settings.cloud.openWeb')}</span>
                                        <LinkSquare02Icon size={13} strokeWidth={1.8} />
                                    </Button>
                                    <button
                                        type="button"
                                        onClick={() => setShowAdvanced(v => !v)}
                                        className="ml-auto text-xs text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                                    >
                                        {showAdvanced ? t('settings.cloud.hideServer') : t('settings.cloud.customServer')}
                                    </button>
                                </div>
                            )}
                        </div>

                        <Reveal open={showAdvanced}>
                            <SettingRow
                                className={DIVIDED}
                                title={t('settings.cloud.serverUrl')}
                                description={t('settings.cloud.serverUrlDesc')}
                            >
                                <div className="flex gap-2.5">
                                    <input
                                        type="text"
                                        aria-label={t('settings.cloud.serverUrl')}
                                        autoComplete="off"
                                        spellCheck={false}
                                        placeholder="https://cloud.tryacestes.com"
                                        className={`${FIELD_CLASS} flex-1 font-jetbrains text-xs`}
                                        value={cloudUrl}
                                        onChange={(e) => setCloudUrl(e.target.value)}
                                    />
                                    <Button size="md" variant="secondary" onClick={handleSaveUrl}>
                                        {t('common.save')}
                                    </Button>
                                </div>
                            </SettingRow>
                        </Reveal>
                    </SettingCard>
                </>
            ) : (
                <>
                    {/* Connected account summary */}
                    <SettingCard>
                        <div className="p-5 space-y-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-10 h-10 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0 font-semibold text-sm">
                                        {(user?.displayName || user?.email || 'A').charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="text-[15px] font-semibold text-gray-900 dark:text-white truncate">
                                                {user?.displayName || user?.username}
                                            </span>
                                            {user?.planName && (
                                                <PlanBadge planName={user.planName} isFree={user.isFreePlan} />
                                            )}
                                        </div>
                                        <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                            {user?.email || user?.username}
                                            {cloud.syncedAt > 0 && (
                                                <span className="text-gray-400 dark:text-neutral-500">
                                                    {' · '}{t('settings.cloud.syncedAgo', { when: formatRelativeTime(cloud.syncedAt) })}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        disabled={cloud.syncing || busyAction === 'sync'}
                                        onClick={() => handleSync({ importAgents: true })}
                                    >
                                        {cloud.syncing || busyAction === 'sync'
                                            ? <Loading03Icon size={13} className="animate-spin" />
                                            : <Refresh01Icon size={13} strokeWidth={2} />}
                                        <span>{t('settings.cloud.syncNow')}</span>
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => open('')}
                                    >
                                        <span>{t('settings.cloud.openWeb')}</span>
                                        <LinkSquare02Icon size={13} strokeWidth={1.8} />
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        disabled={busyAction === 'logout'}
                                        onClick={handleSignOut}
                                    >
                                        <Logout01Icon size={13} strokeWidth={1.8} />
                                        <span>{t('settings.cloud.signOut')}</span>
                                    </Button>
                                </div>
                            </div>

                            {cloud.lastError && (
                                <p className="text-xs text-amber-600 dark:text-amber-400">
                                    {cloud.lastError}
                                </p>
                            )}
                        </div>

                        {/* Plan usage meter */}
                        <SettingRow
                            className={DIVIDED}
                            title={t('settings.cloud.planUsageTitle')}
                            description={plan?.usageSummary || t('settings.cloud.planUsageDesc')}
                            control={
                                <Button size="sm" variant="secondary" onClick={() => open('')}>
                                    <span>{user?.isFreePlan ? t('settings.cloud.upgradePlan') : t('settings.cloud.managePlan')}</span>
                                    <LinkSquare02Icon size={12} strokeWidth={1.8} />
                                </Button>
                            }
                        >
                            <div className="space-y-2.5">
                                <div className="flex items-baseline justify-between gap-3">
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-2xl font-bold tracking-tight tabular-nums text-gray-900 dark:text-white">
                                            {remainingPct}%
                                        </span>
                                        <span className="text-xs text-gray-500 dark:text-gray-400">
                                            {t('settings.cloud.remaining')}
                                        </span>
                                        {extraPct > 0 && (
                                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-violet-500/12 text-violet-700 dark:text-violet-300 tabular-nums">
                                                +{extraPct}% {t('settings.cloud.boost')}
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-xs tabular-nums text-gray-500 dark:text-gray-400">
                                        {t('settings.cloud.usedPct', { pct: usedPct })}
                                        {renewalDate ? ` · ${t('settings.cloud.resetsOn', { date: renewalDate })}` : ''}
                                    </span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-gray-100 dark:bg-white/[0.07] overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-[width] duration-500 ${
                                            isExhausted
                                                ? 'bg-red-500'
                                                : isLow
                                                    ? 'bg-amber-500'
                                                    : 'bg-violet-500'
                                        }`}
                                        style={{ width: `${Math.max(remainingPct > 0 ? 4 : 0, remainingPct)}%` }}
                                    />
                                </div>
                                {cloud.usage && (
                                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                                        <span>
                                            {t('settings.cloud.runsLast14d', { count: cloud.usage.runsLast14d || 0 })}
                                        </span>
                                        <span>
                                            {t('settings.cloud.sandboxesStat', {
                                                active: cloud.usage.activeSandboxes || 0,
                                                max: cloud.usage.maxConcurrentSandboxes || 1,
                                            })}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </SettingRow>
                    </SettingCard>

                    {/* Local harnesses bridged to Acestes Cloud (Beta) */}
                    {bridgeBetaEnabled && (
                        <SettingCard>
                            <SettingRow
                                align="center"
                                title={
                                    <span className="inline-flex items-center gap-2">
                                        <span>Share local harnesses with Acestes Cloud</span>
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-violet-500/12 text-violet-700 dark:text-violet-300">
                                            Beta
                                        </span>
                                    </span>
                                }
                                description="Let your Acestes Cloud bots run on your local harnesses (Claude Code, Antigravity, Codex, Cursor, OpenCode, etc.) using your desktop logins. Bots use only their Cloud tools and never touch local files. This computer must stay on."
                                control={
                                    <Toggle
                                        ariaLabel="Share local harnesses with Acestes Cloud"
                                        checked={Boolean(bridge?.enabled)}
                                        disabled={busyAction === 'bridge'}
                                        onChange={toggleBridge}
                                    />
                                }
                            />

                            {bridge?.enabled && (
                                <SettingRow
                                    className={DIVIDED}
                                    title="Bridge status & harnesses"
                                    description={
                                        bridge.connected
                                            ? `Connected as ${bridge.deviceName} · ${bridge.modelCount || 0} models shared${bridge.activeRuns > 0 ? ` · ${bridge.activeRuns} active run` : ''}`
                                            : (bridge.lastError || 'Connecting to Acestes Cloud...')
                                    }
                                    control={
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={busyAction === 'bridge-sync'}
                                            onClick={handleBridgeSync}
                                        >
                                            {busyAction === 'bridge-sync'
                                                ? <Loading03Icon size={13} className="animate-spin" />
                                                : <Refresh01Icon size={13} strokeWidth={2} />}
                                            <span>Sync models</span>
                                        </Button>
                                    }
                                >
                                    <div className="space-y-2.5">
                                        <div className="flex items-center gap-2 text-xs">
                                            <span
                                                className={`h-2 w-2 rounded-full ${
                                                    bridge.connected
                                                        ? 'bg-emerald-500'
                                                        : 'bg-amber-400'
                                                }`}
                                            />
                                            <span className="text-gray-700 dark:text-gray-300">
                                                {bridge.connected ? 'Online in Acestes Cloud' : 'Connecting...'}
                                            </span>
                                            {bridge.lastSyncAt > 0 && (
                                                <span className="text-gray-400 dark:text-neutral-500">
                                                    · synced {formatRelativeTime(bridge.lastSyncAt)}
                                                </span>
                                            )}
                                        </div>

                                        {(bridge.availableRuntimes || []).length > 0 ? (
                                            <div className="flex flex-wrap gap-1.5">
                                                {bridge.availableRuntimes.map((rt) => {
                                                    const active = (bridge.sharedRuntimes || []).includes(rt.id);
                                                    return (
                                                        <button
                                                            key={rt.id}
                                                            type="button"
                                                            onClick={() => toggleBridgeRuntime(rt.id)}
                                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                                                                active
                                                                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium'
                                                                    : 'border-gray-200/80 dark:border-white/[0.08] bg-gray-50/70 dark:bg-white/[0.02] text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`h-1.5 w-1.5 rounded-full ${
                                                                    active ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-neutral-600'
                                                                }`}
                                                            />
                                                            <span>{rt.label}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                Enable at least one local harness under Settings &rarr; AI Agent to share it with Acestes Cloud.
                                            </p>
                                        )}
                                    </div>
                                </SettingRow>
                            )}
                        </SettingCard>
                    )}

                    {/* Providers & models from Cloud */}
                    <SettingCard>
                        <SettingRow
                            align="center"
                            title={t('settings.cloud.useCloudModels')}
                            description={t('settings.cloud.useCloudModelsDesc', {
                                managed: managedModels.length,
                                custom: customModels.length,
                            })}
                            control={
                                <Toggle
                                    ariaLabel={t('settings.cloud.useCloudModels')}
                                    checked={providerEnabled}
                                    onChange={toggleCloudProvider}
                                />
                            }
                        />

                        {(managedModels.length > 0 || (cloud.customApis || []).length > 0) && (
                            <SettingRow
                                className={DIVIDED}
                                title={t('settings.cloud.syncedCatalog')}
                                description={t('settings.cloud.syncedCatalogDesc')}
                            >
                                <div className="space-y-3">
                                    {managedModels.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {managedModels.slice(0, 12).map((model) => (
                                                <span
                                                    key={model.value}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs
                                                        border border-gray-200/80 dark:border-white/[0.08]
                                                        bg-gray-50/80 dark:bg-white/[0.03]
                                                        text-gray-800 dark:text-gray-200"
                                                >
                                                    <SparklesIcon size={11} className="text-violet-500 shrink-0" />
                                                    <span>{model.label || model.short}</span>
                                                </span>
                                            ))}
                                            {managedModels.length > 12 && (
                                                <span className="inline-flex items-center px-2 py-1 text-xs text-gray-500 dark:text-gray-400">
                                                    +{managedModels.length - 12}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {(cloud.customApis || []).length > 0 && (
                                        <div className="space-y-1.5">
                                            <div className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                                                {t('settings.cloud.customApisHeading')}
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                {cloud.customApis.map((conn) => (
                                                    <div
                                                        key={conn.id}
                                                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-gray-200/80 dark:border-white/[0.08] bg-gray-50/50 dark:bg-white/[0.02]"
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="text-xs font-medium text-gray-900 dark:text-white truncate">
                                                                {conn.name}
                                                            </div>
                                                            <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                                                {conn.models?.length || 0} {conn.models?.length === 1 ? 'model' : 'models'}
                                                                {conn.keyHint ? ` · ${conn.keyHint}` : ''}
                                                            </div>
                                                        </div>
                                                        <span className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                                                            conn.enabled
                                                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                                                : 'bg-gray-200/80 dark:bg-white/[0.06] text-gray-500 dark:text-gray-400'
                                                        }`}>
                                                            {conn.enabled ? t('settings.cloud.active') : t('settings.cloud.disabled')}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </SettingRow>
                        )}
                    </SettingCard>

                    {/* Cloud Agents */}
                    <SettingCard>
                        <SettingRow
                            align="center"
                            title={t('settings.cloud.autoSyncAgents')}
                            description={t('settings.cloud.autoSyncAgentsDesc')}
                            control={
                                <Toggle
                                    ariaLabel={t('settings.cloud.autoSyncAgents')}
                                    checked={cloud.autoSyncAgents}
                                    onChange={(checked) => setConfig({ autoSyncAgents: checked })}
                                />
                            }
                        />

                        {(cloud.agents || []).length > 0 && (
                            <SettingRow
                                className={DIVIDED}
                                title={t('settings.cloud.syncedAgentsTitle', { count: cloud.agents.length })}
                                description={t('settings.cloud.syncedAgentsDesc')}
                            >
                                <div className="space-y-2">
                                    {cloud.agents.map((agent) => {
                                        const swatch = agentColor(agent.color)?.from || '#8B5CF6';
                                        return (
                                            <div
                                                key={agent.id}
                                                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-gray-200/80 dark:border-white/[0.08] bg-gray-50/50 dark:bg-white/[0.02]"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                                        style={{ background: swatch }}
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                                                            {agent.name}
                                                        </div>
                                                        <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                                            {agent.defaultModel || t('settings.cloud.defaultModel')}
                                                            {agent.description ? ` · ${agent.description}` : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                                <span className="shrink-0 inline-flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                                                    <BotIcon size={12} />
                                                    <span className="capitalize">{agent.approvalMode || 'never'}</span>
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </SettingRow>
                        )}
                    </SettingCard>

                    {/* Server URL */}
                    <SettingCard>
                        <SettingRow
                            title={t('settings.cloud.serverUrl')}
                            description={t('settings.cloud.serverUrlDesc')}
                        >
                            <div className="flex gap-2.5">
                                <input
                                    type="text"
                                    aria-label={t('settings.cloud.serverUrl')}
                                    autoComplete="off"
                                    spellCheck={false}
                                    className={`${FIELD_CLASS} flex-1 font-jetbrains text-xs`}
                                    value={cloudUrl}
                                    onChange={(e) => setCloudUrl(e.target.value)}
                                />
                                <Button size="md" variant="secondary" onClick={handleSaveUrl}>
                                    {t('common.save')}
                                </Button>
                            </div>
                        </SettingRow>
                    </SettingCard>
                </>
            )}
        </SettingsPage>
    );
}
