import { useEffect, useMemo, useState } from 'react';
import Dialog from '../ui/Dialog';
import Button from '../ui/Button';
import Field, { FIELD_CLASS } from '../ui/Field';
import SegmentedControl from '../ui/SegmentedControl';
import { ScheduleComposer } from '../jobs/RunnerControls';
import { CHIP, CHIP_OFF, CHIP_ON, localDateTime, tomorrowAt } from '../jobs/schedule';
import { useT } from '../../i18n';

const WHEN_MODES = ['now', 'later', 'after', 'repeating'];

function parseLabelsText(text) {
    const out = {};
    for (const part of String(text || '').split(',')) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const eq = trimmed.indexOf('=');
        if (eq > 0) {
            const key = trimmed.slice(0, eq).trim();
            const val = trimmed.slice(eq + 1).trim();
            if (key && val) out[key] = val;
        } else {
            out[trimmed] = 'true';
        }
    }
    return out;
}

export default function TaskDialog({
    agentId = '',
    agents = [],
    existingTasks = [],
    onClose,
    onSaved,
    onSwitchToSchedule,
}) {
    const t = useT();
    const [targetAgentId, setTargetAgentId] = useState(agentId || agents[0]?.id || '');
    const [title, setTitle] = useState('');
    const [brief, setBrief] = useState('');
    const [whenMode, setWhenMode] = useState('now');
    const [runAtInput, setRunAtInput] = useState('');
    const [needs, setNeeds] = useState([]);
    const [labelsText, setLabelsText] = useState('');
    const [provider, setProvider] = useState('');
    const [model, setModel] = useState('');
    const [effort, setEffort] = useState('');
    const [approvals, setApprovals] = useState('park');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (whenMode === 'later' && !runAtInput) {
            setRunAtInput(tomorrowAt(9, 0));
        }
    }, [whenMode, runAtInput]);

    const openCandidates = useMemo(
        () => (existingTasks || []).filter(entry => ['waiting', 'ready', 'running', 'blocked'].includes(entry.status)),
        [existingTasks],
    );

    const toggleNeed = (id) => {
        setNeeds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
    };

    const setQuickDelay = (minutes) => {
        setRunAtInput(localDateTime(Date.now() + minutes * 60000));
    };

    const handleModeChange = (nextMode) => {
        if (nextMode === 'repeating' && typeof onSwitchToSchedule === 'function') {
            onSwitchToSchedule({
                agentId: targetAgentId,
                name: title.trim(),
                prompt: brief.trim(),
                provider,
                model,
                effort,
                policy: { approvals },
            });
            return;
        }
        setWhenMode(nextMode);
    };

    const handleSave = async () => {
        setError('');
        const cleanBrief = brief.trim();
        const cleanTitle = title.trim() || cleanBrief.split('\n')[0].slice(0, 90);
        if (!cleanTitle) {
            setError(t('tasks.error.titleRequired'));
            return;
        }
        let runAt = null;
        if (whenMode === 'later') {
            if (!runAtInput) {
                setError(t('tasks.error.runAtRequired'));
                return;
            }
            const parsed = Date.parse(runAtInput);
            if (!Number.isFinite(parsed) || parsed <= Date.now()) {
                setError(t('tasks.error.runAtFuture'));
                return;
            }
            runAt = parsed;
        }
        if (whenMode === 'after' && needs.length === 0) {
            setError(t('tasks.error.needsRequired'));
            return;
        }

        setSaving(true);
        try {
            const result = await window.api.tasks.create({
                agentId: targetAgentId || agentId,
                title: cleanTitle,
                brief: cleanBrief || cleanTitle,
                runAt,
                needs: whenMode === 'after' ? needs : [],
                labels: parseLabelsText(labelsText),
                provider,
                model,
                effort,
                policy: { approvals },
                delivery: { reportToFront: true, notify: true },
            });
            if (result?.error) {
                setError(result.error);
                return;
            }
            onSaved?.(result?.task || null);
            onClose?.();
        } catch (err) {
            setError(err?.message || 'Could not create task.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            title={t('tasks.newTitle')}
            subtitle={t('tasks.newSubtitle')}
            onClose={onClose}
            width="40rem"
            footer={(
                <div className="flex items-center justify-end gap-2">
                    <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
                    <Button variant="primary" onClick={handleSave} disabled={saving}>
                        {saving ? t('common.saving') : t('tasks.create')}
                    </Button>
                </div>
            )}
        >
            <div className="flex flex-col gap-4">
                {error && (
                    <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                        {error}
                    </div>
                )}

                <Field label={t('tasks.field.title')}>
                    <input
                        type="text"
                        value={title}
                        onChange={e => setTitle(e.target.value)}
                        placeholder={t('tasks.field.titlePlaceholder')}
                        className={FIELD_CLASS}
                        autoFocus
                    />
                </Field>

                <Field label={t('tasks.field.brief')}>
                    <ScheduleComposer
                        agents={agents}
                        agentId={targetAgentId}
                        onAgentChange={setTargetAgentId}
                        prompt={brief}
                        onPromptChange={setBrief}
                        placeholder={t('tasks.field.briefPlaceholder')}
                        provider={provider}
                        model={model}
                        effort={effort}
                        onModelChange={(patch) => {
                            if (patch.provider !== undefined) setProvider(patch.provider);
                            if (patch.model !== undefined) setModel(patch.model);
                            if (patch.effort !== undefined) setEffort(patch.effort);
                        }}
                        approvals={approvals}
                        onApprovalsChange={setApprovals}
                    />
                </Field>

                <Field label={t('tasks.field.when')}>
                    <SegmentedControl
                        value={whenMode}
                        onChange={handleModeChange}
                        ariaLabel={t('tasks.field.when')}
                        segments={WHEN_MODES.map(mode => ({
                            value: mode,
                            label: t(`tasks.when.${mode}`),
                        }))}
                    />
                </Field>

                {whenMode === 'later' && (
                    <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-gray-50/70 dark:bg-white/[0.025] p-3 flex flex-col gap-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button type="button" onClick={() => setQuickDelay(15)} className={`${CHIP} ${CHIP_OFF}`}>In 15m</button>
                            <button type="button" onClick={() => setQuickDelay(60)} className={`${CHIP} ${CHIP_OFF}`}>In 1h</button>
                            <button type="button" onClick={() => setQuickDelay(180)} className={`${CHIP} ${CHIP_OFF}`}>In 3h</button>
                            <button type="button" onClick={() => setRunAtInput(tomorrowAt(9, 0))} className={`${CHIP} ${CHIP_OFF}`}>Tomorrow 09:00</button>
                        </div>
                        <input
                            type="datetime-local"
                            value={runAtInput}
                            onChange={e => setRunAtInput(e.target.value)}
                            className={FIELD_CLASS}
                        />
                    </div>
                )}

                {whenMode === 'after' && (
                    <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-gray-50/70 dark:bg-white/[0.025] p-3 flex flex-col gap-2">
                        {openCandidates.length === 0 ? (
                            <p className="text-xs text-gray-500 dark:text-gray-400">{t('tasks.noDependenciesAvailable')}</p>
                        ) : (
                            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                                {openCandidates.map(candidate => {
                                    const picked = needs.includes(candidate.id);
                                    return (
                                        <button
                                            key={candidate.id}
                                            type="button"
                                            aria-pressed={picked}
                                            onClick={() => toggleNeed(candidate.id)}
                                            className={`${CHIP} ${picked ? CHIP_ON : CHIP_OFF} max-w-[16rem] truncate`}
                                        >
                                            {candidate.title}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                <Field label={t('tasks.field.labels')} hint={t('tasks.field.labelsHint')}>
                    <input
                        type="text"
                        value={labelsText}
                        onChange={e => setLabelsText(e.target.value)}
                        placeholder="step=review, host=web1"
                        className={FIELD_CLASS}
                    />
                </Field>
            </div>
        </Dialog>
    );
}
