import { useEffect, useMemo, useState } from 'react';
import Dialog from '../ui/Dialog';
import Button from '../ui/Button';
import Field, { FIELD_CLASS } from '../ui/Field';
import Select from '../ui/Select';
import SegmentedControl from '../ui/SegmentedControl';
import Disclosure from '../ui/Disclosure';
import Toggle from '../settings/ui/Toggle';
import { ScheduleComposer, normalizeApproval } from './RunnerControls';
import { useT } from '../../i18n';
import {
    ALL_DAYS,
    CHIP,
    CHIP_OFF,
    CHIP_ON,
    CRON_PRESETS,
    EVERY_PRESETS,
    WEEKDAYS,
    WEEKEND_DAYS,
    WORK_DAYS,
    buildCronFromDaily,
    buildCronFromMonthly,
    isSameDaySet,
    localDateTime,
    moment,
    parseCronToVisual,
    parseEveryParts,
    tomorrowAt,
} from './schedule';

/**
 * The schedule editor: create a new schedule, edit an existing one, or customize a template.
 *
 * Puts everything the user actually decides front and center:
 *   1. Name & instructions
 *   2. Agent, Model & Effort, and Permissions (one-click visual controls)
 *   3. When it runs (visual Daily/Weekly, Repeating, Monthly, Once, or More triggers)
 *   4. Notifications (Desktop alerts + Paired chat apps)
 * Power options (Device placement, Run limits, Extra outputs, Missed-run policy, Timezone)
 * stay neatly folded in Advanced options.
 */

const MODES = ['daily', 'every', 'monthly', 'at', 'more'];
const MORE_KINDS = ['event', 'webhook', 'heartbeat', 'cron'];
const EVENTS = ['host-offline', 'host-online'];
const EVERY_UNITS = ['m', 'h', 'd'];

const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => {
    const day = i + 1;
    const mod10 = day % 10;
    const suffix = mod10 === 1 && day !== 11 ? 'st' : mod10 === 2 && day !== 12 ? 'nd' : mod10 === 3 && day !== 13 ? 'rd' : 'th';
    return { value: String(day), label: `${day}${suffix}` };
});

const emptyDraft = (defaultAgentId = '') => ({
    agentId: defaultAgentId,
    name: '',
    // Visual schedule mode: 'daily' | 'every' | 'monthly' | 'at' | 'more'
    mode: 'daily',
    time: '09:00',
    days: [...WORK_DAYS],
    monthDay: '1',
    everyValue: '1',
    everyUnit: 'h',
    at: '',
    // Power-user triggers under 'more'
    moreKind: 'event',
    cron: '0 9 * * 1-5',
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    probe: '',
    probeEvery: '5m',
    event: 'host-offline',
    hostId: '',
    // Prompt & runner
    prompt: '',
    provider: '',
    model: '',
    effort: '',
    approvals: 'park',
    tools: '',
    // Limits
    maxToolCalls: '',
    maxCostUsd: '',
    maxMinutes: '',
    // Delivery
    notify: true,
    channel: false,
    webhook: '',
    file: '',
    // Lifecycle
    missed: 'skip',
    keepAfterRun: false,
    template: '',
});

/** Turn a saved schedule or template seed into visual editor state without losing fidelity. */
function draftFrom(job, defaultAgentId = '') {
    const draft = emptyDraft(defaultAgentId);
    if (!job) return draft;
    const schedule = job.schedule || {};
    const kind = schedule.kind || 'every';

    let visual = {};
    if (kind === 'every') {
        const parts = parseEveryParts(schedule.everyMs ?? schedule.every);
        visual = { mode: 'every', everyValue: parts.value, everyUnit: parts.unit };
    } else if (kind === 'cron') {
        const parsed = parseCronToVisual(schedule.expr);
        if (parsed?.mode === 'daily') {
            visual = { mode: 'daily', time: parsed.time, days: parsed.days, cron: schedule.expr || draft.cron };
        } else if (parsed?.mode === 'monthly') {
            visual = { mode: 'monthly', time: parsed.time, monthDay: String(parsed.monthDay), cron: schedule.expr || draft.cron };
        } else {
            visual = { mode: 'more', moreKind: 'cron', cron: schedule.expr || draft.cron };
        }
    } else if (kind === 'at') {
        visual = { mode: 'at', at: schedule.at ? localDateTime(schedule.at) : '' };
    } else if (kind === 'heartbeat') {
        const parts = parseEveryParts(schedule.everyMs ?? schedule.every);
        visual = {
            mode: 'more',
            moreKind: 'heartbeat',
            probe: schedule.probe?.command || '',
            probeEvery: `${parts.value}${parts.unit}`,
        };
    } else if (kind === 'event') {
        visual = {
            mode: 'more',
            moreKind: 'event',
            event: schedule.event || 'host-offline',
            hostId: schedule.hostId || '',
        };
    } else if (kind === 'webhook') {
        visual = { mode: 'more', moreKind: 'webhook' };
    }

    return {
        ...draft,
        ...visual,
        agentId: job.agentId || defaultAgentId,
        name: job.name || '',
        tz: schedule.tz || draft.tz,
        prompt: job.prompt || '',
        provider: job.provider || '',
        model: job.model || '',
        effort: job.effort || '',
        approvals: normalizeApproval(job.policy?.approvals || 'park'),
        tools: (job.policy?.tools || []).join(', '),
        maxToolCalls: job.policy?.budget?.maxToolCalls || '',
        maxCostUsd: job.policy?.budget?.maxCostUsd || '',
        maxMinutes: job.policy?.budget?.maxMinutes || '',
        notify: job.delivery?.notify !== false,
        channel: job.delivery?.channel === true,
        webhook: job.delivery?.webhook || '',
        file: job.delivery?.file || '',
        missed: job.missed || 'skip',
        keepAfterRun: Boolean(job.keepAfterRun),
        template: job.template || '',
    };
}

function scheduleFrom(draft) {
    switch (draft.mode) {
        case 'daily':
            return { kind: 'cron', expr: buildCronFromDaily(draft.time, draft.days), tz: draft.tz };
        case 'monthly':
            return { kind: 'cron', expr: buildCronFromMonthly(draft.monthDay, draft.time), tz: draft.tz };
        case 'every': {
            const count = Math.max(1, Number(draft.everyValue) || 1);
            return { kind: 'every', every: `${count}${draft.everyUnit || 'h'}` };
        }
        case 'at':
            return { kind: 'at', at: draft.at };
        case 'more':
            switch (draft.moreKind) {
                case 'heartbeat':
                    return { kind: 'heartbeat', every: draft.probeEvery || '5m', probe: { command: draft.probe } };
                case 'event':
                    return { kind: 'event', event: draft.event, hostId: draft.hostId };
                case 'webhook':
                    return { kind: 'webhook' };
                case 'cron':
                default:
                    return { kind: 'cron', expr: draft.cron, tz: draft.tz };
            }
        default:
            return { kind: 'cron', expr: buildCronFromDaily(draft.time, draft.days), tz: draft.tz };
    }
}

export function specFrom(draft, fallbackAgentId = '') {
    const number = (value) => (value === '' || value === null ? undefined : Number(value));
    return {
        agentId: draft.agentId || fallbackAgentId,
        name: draft.name,
        schedule: scheduleFrom(draft),
        prompt: draft.prompt,
        policy: {
            approvals: draft.approvals,
            tools: draft.tools.split(',').map(entry => entry.trim()).filter(Boolean),
            budget: {
                maxToolCalls: number(draft.maxToolCalls),
                maxCostUsd: number(draft.maxCostUsd),
                maxMinutes: number(draft.maxMinutes),
            },
        },
        delivery: {
            notify: draft.notify,
            channel: draft.channel,
            webhook: draft.webhook,
            file: draft.file,
        },
        missed: draft.missed,
        keepAfterRun: draft.keepAfterRun,
        template: draft.template,
        provider: draft.model ? draft.provider : '',
        model: draft.model || '',
        effort: draft.effort || '',
    };
}

/** Live schedule preview from the main process parser so the user sees exact next runs. */
function useSchedulePreview(schedule) {
    const [preview, setPreview] = useState(null);
    const key = JSON.stringify(schedule);
    useEffect(() => {
        if (!window.api?.jobs?.preview) return undefined;
        let cancelled = false;
        const timer = setTimeout(() => {
            window.api.jobs.preview(JSON.parse(key), 2)
                .then(found => { if (!cancelled) setPreview(found); })
                .catch(() => {});
        }, 180);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [key]);
    return preview;
}

function SchedulePreview({ preview, scheduleKind, t }) {
    if (scheduleKind === 'event' || scheduleKind === 'webhook') return null;
    if (!preview) return <p className="text-[11px] text-gray-400 min-h-4">&nbsp;</p>;
    if (preview.error) return <p className="text-[11px] font-medium text-red-600 dark:text-red-400">{preview.error}</p>;
    return (
        <div className="pt-2 border-t border-gray-200/70 dark:border-white/[0.06] flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px]">
            <span className="font-medium text-gray-700 dark:text-gray-200 first-letter:uppercase">{preview.text}</span>
            {preview.next?.length > 0 && (
                <span className="text-gray-500 dark:text-gray-400 tabular-nums">
                    {t('jobs.preview.next', { times: preview.next.map(moment).join(' · ') })}
                </span>
            )}
        </div>
    );
}

export default function JobDialog({ job, seed, agentId, agents = [], hosts = [], onClose, onSaved }) {
    const t = useT();
    const [draft, setDraft] = useState(() => draftFrom(job || seed, agentId));
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const set = (key, value) => setDraft(current => ({ ...current, [key]: value }));

    const [devices, setDevices] = useState([]);
    const [runsOn, setRunsOn] = useState('any');
    useEffect(() => {
        let alive = true;
        window.api.fleet?.status?.().then((status) => {
            if (alive && status?.fleet) setDevices(status.devices || []);
        }).catch(() => {});
        if (job?.id) {
            window.api.fleet?.placementOf?.(job.id).then((place) => {
                if (alive && place?.placement) setRunsOn(place.placement);
            }).catch(() => {});
        }
        return () => { alive = false; };
    }, [job?.id]);

    const schedule = useMemo(() => scheduleFrom(draft), [draft]);
    const preview = useSchedulePreview(schedule);

    const agentHosts = useMemo(
        () => hosts.filter(host => !draft.agentId || host.agentId === draft.agentId),
        [hosts, draft.agentId],
    );

    const switchMode = (nextMode) => {
        setDraft((current) => {
            const patch = { mode: nextMode };
            if (nextMode === 'at' && !current.at) {
                patch.at = localDateTime(Date.now() + 3600000);
            }
            if (nextMode === 'more' && current.mode === 'daily') {
                patch.cron = buildCronFromDaily(current.time, current.days);
            } else if (nextMode === 'more' && current.mode === 'monthly') {
                patch.cron = buildCronFromMonthly(current.monthDay, current.time);
            }
            return { ...current, ...patch };
        });
    };

    const toggleDay = (day) => {
        setDraft((current) => {
            const exists = current.days.includes(day);
            if (exists && current.days.length <= 1) return current;
            const days = exists ? current.days.filter(d => d !== day) : [...current.days, day].sort((a, b) => a - b);
            return { ...current, days };
        });
    };

    const submit = async () => {
        if (saving) return;
        setSaving(true);
        setError('');
        try {
            const spec = specFrom(draft, agentId);
            const result = job
                ? await window.api.jobs.update(job.id, spec)
                : await window.api.jobs.create(spec);
            if (result?.error) {
                setError(result.error);
                return;
            }
            if (devices.length > 0 && result?.job?.id) {
                const placed = await window.api.fleet.setPlacement(result.job.id, runsOn);
                if (placed?.error) {
                    setError(placed.error);
                    return;
                }
            }
            onSaved?.(result.job);
            onClose();
        } finally {
            setSaving(false);
        }
    };

    const isHeartbeat = draft.mode === 'more' && draft.moreKind === 'heartbeat';
    const usesCron = schedule.kind === 'cron';
    const canSave = !saving && Boolean(draft.name.trim()) && (Boolean(draft.prompt.trim()) || isHeartbeat);

    const advancedSummary = [
        (draft.maxToolCalls || draft.maxCostUsd || draft.maxMinutes) && [
            draft.maxToolCalls && t('jobs.summary.calls', { count: Number(draft.maxToolCalls) }),
            draft.maxCostUsd && `$${draft.maxCostUsd}`,
            draft.maxMinutes && t('jobs.summary.minutes', { count: Number(draft.maxMinutes) }),
        ].filter(Boolean).join(', '),
        draft.webhook && t('jobs.summary.webhook'),
        draft.file && t('jobs.summary.file'),
        draft.missed === 'catchup' && t('jobs.missed.catchup'),
        devices.length > 1 && runsOn !== 'any' && (devices.find(d => d.id === runsOn)?.name || ''),
    ].filter(Boolean).join(' · ');

    const everyShorthand = `${Math.max(1, Number(draft.everyValue) || 1)}${draft.everyUnit}`;

    return (
        <Dialog
            title={job ? t('jobs.editTitle') : (seed ? t('jobs.fromTemplateTitle') : t('jobs.newTitle'))}
            subtitle={t('jobs.subtitle')}
            onClose={onClose}
            width="40rem"
            footer={(
                <>
                    <Button onClick={onClose}>{t('common.cancel')}</Button>
                    <Button variant="primary" onClick={submit} disabled={!canSave}>
                        {job ? t('common.save') : t('jobs.create')}
                    </Button>
                </>
            )}
        >
            <form onSubmit={(event) => { event.preventDefault(); if (canSave) submit(); }} className="flex flex-col gap-4">
                <Field label={t('jobs.name')}>
                    <input
                        autoFocus
                        type="text"
                        value={draft.name}
                        maxLength={120}
                        onChange={e => set('name', e.target.value)}
                        className={FIELD_CLASS}
                        placeholder={t('jobs.namePlaceholder')}
                    />
                </Field>

                <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{t('jobs.prompt')}</span>
                    <ScheduleComposer
                        agents={agents}
                        agentId={draft.agentId}
                        onAgentChange={(nextAgentId) => setDraft(current => ({ ...current, agentId: nextAgentId, hostId: '' }))}
                        prompt={draft.prompt}
                        onPromptChange={(value) => set('prompt', value)}
                        placeholder={t('jobs.promptPlaceholder')}
                        provider={draft.provider}
                        model={draft.model}
                        effort={draft.effort}
                        onModelChange={({ provider, model, effort }) => setDraft(current => ({ ...current, provider, model, effort }))}
                        approvals={draft.approvals}
                        onApprovalsChange={(value) => set('approvals', value)}
                    />
                    {draft.approvals === 'allowlist' && (
                        <Field label={t('jobs.allowlist')} className="mt-1">
                            <input
                                type="text"
                                value={draft.tools}
                                onChange={e => set('tools', e.target.value)}
                                className={`${FIELD_CLASS} !py-1.5 font-jetbrains text-xs`}
                                placeholder="systemctl restart nginx, apt update"
                            />
                        </Field>
                    )}
                </div>

                <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{t('jobs.when')}</span>
                    <SegmentedControl
                        ariaLabel={t('jobs.when')}
                        value={draft.mode}
                        onChange={switchMode}
                        className="w-full"
                        segments={MODES.map(mode => ({ value: mode, label: t(`jobs.mode.${mode}`) }))}
                    />

                    <div className="rounded-xl border border-gray-200 dark:border-surface-control bg-gray-50/70 dark:bg-black/20 p-3.5 flex flex-col gap-3">
                        {draft.mode === 'daily' && (
                            <>
                                <div className="flex flex-wrap items-center gap-2">
                                    <label className="flex items-center gap-2">
                                        <span className="text-xs font-medium text-gray-600 dark:text-gray-400">{t('jobs.atTime')}</span>
                                        <input
                                            type="time"
                                            value={draft.time}
                                            onChange={e => set('time', e.target.value)}
                                            className={`${FIELD_CLASS} !w-auto !py-1.5 tabular-nums`}
                                        />
                                    </label>
                                    <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
                                        {[
                                            { id: 'everyday', days: ALL_DAYS },
                                            { id: 'weekdays', days: WORK_DAYS },
                                            { id: 'weekends', days: WEEKEND_DAYS },
                                        ].map(preset => {
                                            const active = isSameDaySet(draft.days, preset.days);
                                            return (
                                                <button
                                                    key={preset.id}
                                                    type="button"
                                                    aria-pressed={active}
                                                    onClick={() => set('days', [...preset.days])}
                                                    className={`${CHIP} ${active ? CHIP_ON : CHIP_OFF}`}
                                                >
                                                    {t(`jobs.days.${preset.id}`)}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="grid grid-cols-7 gap-1.5">
                                    {WEEKDAYS.map(day => {
                                        const active = draft.days.includes(day);
                                        return (
                                            <button
                                                key={day}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => toggleDay(day)}
                                                className={`h-8 rounded-lg text-xs font-medium transition-colors outline-none
                                                    focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                                                    ${active ? CHIP_ON : CHIP_OFF}`}
                                            >
                                                {t(`jobs.day.${day}`)}
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}

                        {draft.mode === 'every' && (
                            <>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-medium text-gray-600 dark:text-gray-400 shrink-0">{t('jobs.every')}</span>
                                    <input
                                        type="number"
                                        min="1"
                                        max="999"
                                        value={draft.everyValue}
                                        onChange={e => set('everyValue', e.target.value)}
                                        className={`${FIELD_CLASS} !w-20 !py-1.5 tabular-nums`}
                                    />
                                    <div className="w-32">
                                        <Select
                                            value={draft.everyUnit}
                                            onChange={value => set('everyUnit', value)}
                                            className={`${FIELD_CLASS} !py-1.5`}
                                            aria-label={t('jobs.everyUnit')}
                                            options={EVERY_UNITS.map(unit => ({
                                                value: unit,
                                                label: t(`jobs.unit.${unit}`, { count: Number(draft.everyValue) || 1 }),
                                            }))}
                                        />
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {EVERY_PRESETS.map(span => {
                                        const active = everyShorthand === span;
                                        return (
                                            <button
                                                key={span}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => {
                                                    const parts = parseEveryParts(span);
                                                    setDraft(current => ({ ...current, everyValue: parts.value, everyUnit: parts.unit }));
                                                }}
                                                className={`${CHIP} ${active ? CHIP_ON : CHIP_OFF}`}
                                            >
                                                {t('jobs.preset.every', { span })}
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}

                        {draft.mode === 'monthly' && (
                            <div className="grid grid-cols-2 gap-3">
                                <Field label={t('jobs.monthDay')}>
                                    <Select
                                        value={draft.monthDay}
                                        onChange={value => set('monthDay', value)}
                                        className={`${FIELD_CLASS} !py-1.5`}
                                        aria-label={t('jobs.monthDay')}
                                        options={MONTH_DAYS}
                                    />
                                </Field>
                                <Field label={t('jobs.atTime')}>
                                    <input
                                        type="time"
                                        value={draft.time}
                                        onChange={e => set('time', e.target.value)}
                                        className={`${FIELD_CLASS} !py-1.5 tabular-nums`}
                                    />
                                </Field>
                            </div>
                        )}

                        {draft.mode === 'at' && (
                            <>
                                <input
                                    type="datetime-local"
                                    value={draft.at}
                                    onChange={e => set('at', e.target.value)}
                                    className={`${FIELD_CLASS} !py-1.5 tabular-nums`}
                                />
                                <div className="flex flex-wrap gap-1.5">
                                    {[
                                        { id: 'in15m', value: () => localDateTime(Date.now() + 15 * 60000) },
                                        { id: 'in1h', value: () => localDateTime(Date.now() + 60 * 60000) },
                                        { id: 'tomorrow', value: () => tomorrowAt(9, 0) },
                                    ].map(preset => (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => set('at', preset.value())}
                                            className={`${CHIP} ${CHIP_OFF}`}
                                        >
                                            {t(`jobs.once.${preset.id}`)}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}

                        {draft.mode === 'more' && (
                            <>
                                <Field label={t('jobs.triggerType')}>
                                    <Select
                                        value={draft.moreKind}
                                        onChange={value => set('moreKind', value)}
                                        className={`${FIELD_CLASS} !py-1.5`}
                                        aria-label={t('jobs.triggerType')}
                                        options={MORE_KINDS.map(kind => ({ value: kind, label: t(`jobs.kind.${kind}`) }))}
                                    />
                                </Field>

                                {draft.moreKind === 'event' && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <Field label={t('jobs.event')}>
                                            <Select
                                                value={draft.event}
                                                onChange={value => set('event', value)}
                                                className={`${FIELD_CLASS} !py-1.5`}
                                                aria-label={t('jobs.event')}
                                                options={EVENTS.map(ev => ({ value: ev, label: t(`jobs.event.${ev}`) }))}
                                            />
                                        </Field>
                                        <Field label={t('jobs.host')}>
                                            <Select
                                                value={draft.hostId}
                                                onChange={value => set('hostId', value)}
                                                className={`${FIELD_CLASS} !py-1.5`}
                                                aria-label={t('jobs.host')}
                                                options={[
                                                    { value: '', label: t('jobs.anyHost') },
                                                    ...agentHosts.map(host => ({ value: host.id, label: host.name })),
                                                ]}
                                            />
                                        </Field>
                                    </div>
                                )}

                                {draft.moreKind === 'webhook' && (
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {job?.webhookUrl
                                            ? <span className="font-jetbrains break-all">POST {job.webhookUrl}</span>
                                            : t('jobs.webhookAfterSave')}
                                    </p>
                                )}

                                {draft.moreKind === 'heartbeat' && (
                                    <div className="flex flex-col gap-3">
                                        <Field label={t('jobs.every')}>
                                            <input
                                                type="text"
                                                value={draft.probeEvery}
                                                onChange={e => set('probeEvery', e.target.value)}
                                                className={`${FIELD_CLASS} !py-1.5`}
                                                placeholder="5m, 15m, 1h"
                                            />
                                        </Field>
                                        <Field label={t('jobs.probe')} hint={t('jobs.probeHint')}>
                                            <input
                                                type="text"
                                                value={draft.probe}
                                                onChange={e => set('probe', e.target.value)}
                                                className={`${FIELD_CLASS} !py-1.5 font-jetbrains text-xs`}
                                                placeholder="df -h / | awk 'NR==2 && $5+0 > 90'"
                                            />
                                        </Field>
                                    </div>
                                )}

                                {draft.moreKind === 'cron' && (
                                    <div className="flex flex-col gap-2.5">
                                        <Field label={t('jobs.cron')}>
                                            <input
                                                type="text"
                                                value={draft.cron}
                                                onChange={e => set('cron', e.target.value)}
                                                className={`${FIELD_CLASS} !py-1.5 font-jetbrains`}
                                                placeholder="0 9 * * 1-5"
                                            />
                                        </Field>
                                        <div className="flex flex-wrap gap-1.5">
                                            {CRON_PRESETS.map(preset => (
                                                <button
                                                    key={preset.id}
                                                    type="button"
                                                    aria-pressed={draft.cron === preset.expr}
                                                    onClick={() => set('cron', preset.expr)}
                                                    className={`${CHIP} ${draft.cron === preset.expr ? CHIP_ON : CHIP_OFF}`}
                                                >
                                                    {t(`jobs.preset.${preset.id}`)}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        <SchedulePreview preview={preview} scheduleKind={schedule.kind} t={t} />
                    </div>
                </div>

                <div className="rounded-xl border border-gray-200 dark:border-surface-control px-3.5 py-2.5 flex flex-col gap-2.5">
                    <label className="flex items-center justify-between gap-3 text-sm text-gray-800 dark:text-gray-200 cursor-pointer">
                        <span>{t('jobs.notify')}</span>
                        <Toggle checked={draft.notify} onChange={value => set('notify', value)} />
                    </label>
                    <label className="flex items-center justify-between gap-3 text-sm text-gray-800 dark:text-gray-200 pt-2.5 border-t border-gray-100 dark:border-white/[0.06] cursor-pointer">
                        <span className="min-w-0">
                            {t('jobs.channels')}
                            <span className="block text-[11px] text-gray-500 dark:text-gray-400">{t('jobs.channelsHint')}</span>
                        </span>
                        <Toggle checked={draft.channel} onChange={value => set('channel', value)} />
                    </label>
                </div>

                <Disclosure title={t('jobs.section.advanced')} summary={advancedSummary} defaultOpen={false}>
                    {devices.length > 1 && (
                        <Field label={t('jobs.runsOn')} hint={runsOn === 'any' ? t('jobs.runsOnAny') : t('jobs.runsOnPinned')}>
                            <Select
                                value={runsOn}
                                onChange={setRunsOn}
                                className={FIELD_CLASS}
                                aria-label={t('jobs.runsOn')}
                                options={[
                                    { value: 'any', label: t('jobs.runsOnAnyLabel') },
                                    ...devices.map(device => ({
                                        value: device.id,
                                        label: device.self ? t('jobs.runsOnThis', { name: device.name }) : device.name,
                                    })),
                                ]}
                            />
                        </Field>
                    )}

                    <div className="grid grid-cols-3 gap-3">
                        <Field label={t('jobs.maxCalls')}>
                            <input type="number" min="1" value={draft.maxToolCalls} onChange={e => set('maxToolCalls', e.target.value)} className={FIELD_CLASS} placeholder={t('jobs.noLimit')} />
                        </Field>
                        <Field label={t('jobs.maxCost')}>
                            <input type="number" min="0" step="0.5" value={draft.maxCostUsd} onChange={e => set('maxCostUsd', e.target.value)} className={FIELD_CLASS} placeholder={t('jobs.noLimit')} />
                        </Field>
                        <Field label={t('jobs.maxMinutes')}>
                            <input type="number" min="1" value={draft.maxMinutes} onChange={e => set('maxMinutes', e.target.value)} className={FIELD_CLASS} placeholder={t('jobs.noLimit')} />
                        </Field>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Field label={t('jobs.webhookOut')}>
                            <input type="text" value={draft.webhook} onChange={e => set('webhook', e.target.value)} className={FIELD_CLASS} placeholder="https://" />
                        </Field>
                        <Field label={t('jobs.fileOut')}>
                            <input type="text" value={draft.file} onChange={e => set('file', e.target.value)} className={`${FIELD_CLASS} font-jetbrains`} placeholder="C:\\reports\\nightly.md" />
                        </Field>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Field label={t('jobs.missed')}>
                            <Select
                                value={draft.missed}
                                onChange={(next) => set('missed', next)}
                                className={FIELD_CLASS}
                                aria-label={t('jobs.missed')}
                                options={[
                                    { value: 'skip', label: t('jobs.missed.skip') },
                                    { value: 'catchup', label: t('jobs.missed.catchup') },
                                ]}
                            />
                        </Field>
                        {usesCron && (
                            <Field label={t('jobs.timezone')}>
                                <input type="text" value={draft.tz} onChange={e => set('tz', e.target.value)} className={FIELD_CLASS} placeholder="America/New_York" />
                            </Field>
                        )}
                        {draft.mode === 'at' && (
                            <label className="flex items-center justify-between gap-3 text-sm text-gray-800 dark:text-gray-200 pt-5 cursor-pointer">
                                <span>{t('jobs.keepAfterRun')}</span>
                                <Toggle checked={draft.keepAfterRun} onChange={value => set('keepAfterRun', value)} />
                            </label>
                        )}
                    </div>
                </Disclosure>

                {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
            </form>
        </Dialog>
    );
}
