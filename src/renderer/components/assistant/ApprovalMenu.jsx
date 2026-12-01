import { ArrowDown01Icon, FlashIcon, FolderUnlockedIcon, SecurityCheckIcon, Shield01Icon } from 'hugeicons-react';
import PanelMenu from './PanelMenu';
import { useT } from '../../i18n';

/**
 * What the assistant will do before asking, as a chip in the composer. It is
 * the conversation's, like the model: a pick moves this tab only, and is the
 * mode the next conversation starts in (see main's start-model.js).
 *
 * This is the setting people reach for mid-conversation more than any other:
 * loosen it because the approvals are getting in the way of an investigation,
 * tighten it because the box being worked on turned out to matter. Sending
 * someone to a settings page for that costs them the thread they were pulling
 * on, so the whole choice is here and the settings page keeps the long
 * explanation.
 *
 * Icon only. It is a standing state rather than an action, and the composer row
 * has one label on it already; two competing bits of small text is what makes
 * that row look like a toolbar.
 */

const APPROVALS = [
    {
        value: 'always',
        labelKey: 'assistant.approvalAlways',
        hintKey: 'assistant.approvalAlwaysHint',
        icon: <SecurityCheckIcon size={14} strokeWidth={1.5} />,
    },
    {
        value: 'writes',
        labelKey: 'assistant.approvalWrites',
        hintKey: 'assistant.approvalWritesHint',
        icon: <Shield01Icon size={14} strokeWidth={1.5} />,
    },
    {
        value: 'never',
        labelKey: 'assistant.approvalNever',
        hintKey: 'assistant.approvalNeverHint',
        icon: <FlashIcon size={14} strokeWidth={1.5} />,
    },
    // One step past Yolo: the folder fence and the runtimes' own sandboxes
    // come off too. Only the blocked list still refuses.
    {
        value: 'full',
        labelKey: 'assistant.approvalFull',
        hintKey: 'assistant.approvalFullHint',
        icon: <FolderUnlockedIcon size={14} strokeWidth={1.5} />,
    },
];

export default function ApprovalMenu({ settings, onChange, runPolicy }) {
    const t = useT();

    const options = APPROVALS.map(option => ({
        ...option,
        label: t(option.labelKey),
        hint: t(option.hintKey),
    }));

    // A run policy overrides the conversation's mode (see effectiveSettings in
    // main): the menu would be a control that changes nothing, so the chip
    // shows the effective state instead and stays shut while it is set.
    if (runPolicy && runPolicy !== 'inherit') {
        const effective = runPolicy === 'unrestricted'
            ? options[3]
            : (runPolicy === 'full' || runPolicy === 'never')
                ? options[2]
                : runPolicy === 'always'
                    ? options[0]
                    : runPolicy === 'read-only'
                        ? {
                            value: 'read-only',
                            label: t('assistant.approvalReadOnlyRun'),
                            hint: t('assistant.approvalReadOnlyRunHint'),
                            icon: <Shield01Icon size={14} strokeWidth={1.5} />,
                        }
                        : options[1];
        const loud = runPolicy === 'full' || runPolicy === 'never' || runPolicy === 'unrestricted';
        return (
            <span
                role="img"
                aria-label={t('assistant.approvalsLabel', { mode: effective.label })}
                title={`${t('assistant.approvalsLabel', { mode: effective.label })}: ${effective.hint}`}
                className={`h-7 pl-1.5 pr-1.5 rounded-xl flex items-center gap-0.5
                    ${loud
                        ? 'text-amber-500 dark:text-amber-400'
                        : 'text-gray-400 dark:text-gray-600'}`}
            >
                {effective.icon}
            </span>
        );
    }

    const current = options.find(option => option.value === settings.approval) || options[1];

    // The one state worth colouring. Somebody who has turned approvals off and
    // then forgotten deserves to notice before the next destructive command,
    // and the chip is the only place in the panel that can tell them.
    const loud = current.value === 'never' || current.value === 'full';

    return (
        <PanelMenu
            direction="up"
            menuClassName="w-56"
            sections={[
                {
                    value: settings.approval,
                    onChange: (value) => onChange({ approval: value }),
                    options,
                },
            ]}
            trigger={({ open, toggle }) => (
                <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={open}
                    aria-label={t('assistant.approvalsLabel', { mode: current.label })}
                    onClick={toggle}
                    title={t('assistant.approvalsLabel', { mode: current.label })}
                    className={`h-7 pl-1.5 pr-1 rounded-xl flex items-center gap-0.5 transition-colors
                        outline-none focus-visible:ring-2
                        focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25
                        ${loud
                            ? 'text-amber-500 dark:text-amber-400 hover:bg-amber-500/10'
                            : open
                                ? 'bg-gray-100 dark:bg-white/[0.08] text-gray-700 dark:text-gray-200'
                                : 'text-gray-400 dark:text-gray-600 hover:bg-gray-100 dark:hover:bg-white/[0.06] '
                                    + 'hover:text-gray-600 dark:hover:text-gray-400'}`}
                >
                    {current.icon}
                    <ArrowDown01Icon
                        size={11}
                        strokeWidth={2}
                        className={`shrink-0 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`}
                    />
                </button>
            )}
        />
    );
}
