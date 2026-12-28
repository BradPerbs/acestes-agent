import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowRight01Icon,
    ArrowTurnBackwardIcon,
    Cancel01Icon,
    Image01Icon,
    LinkSquare02Icon,
    Loading03Icon,
    Mic01Icon,
} from 'hugeicons-react';
import Button from '../ui/Button';
import AgentMark from './AgentMark';
import { PROVIDER_NAMES } from '../../lib/ai-catalog';
import Markdown from '../../lib/markdown';
import ToolCall, { SUBAGENT_TOOLS } from './ToolCall';
import SubagentGroup from './SubagentGroup';
import ToolGroup, { Thought } from './ToolGroup';
import { groupRows } from '../../lib/group-rows';
import ApprovalRequest from './ApprovalRequest';
import QuestionRequest from './QuestionRequest';
import LiveMetric from './LiveMetric';
import AppPreviewCard from './AppPreviewCard';
import { TurnActions, TurnChanges } from './TurnFooter';
import useEnter, { useEnterOn } from '../../hooks/useEnter';
import { useT } from '../../i18n';
import { channelLabel } from '../../lib/channels';

/**
 * The conversation so far, as rows.
 *
 * A long conversation is thousands of rows: every message, every tool call
 * and its output, every diff. It used to be drawn in one pass inside the
 * panel, which meant each streamed word, each keystroke in the composer and
 * each tool result drew all of it again. On a day-long session that was a
 * fifth of a second per key. Four things keep it flat now, and none of them
 * takes anything away: every row is still in the page, selectable, copyable
 * and findable.
 *
 *   one row, one memo   a row is drawn again only when its own item changes.
 *                       The reducer keeps every other item the same object
 *                       (see useAssistant), so a new tool result redraws one
 *                       row, not two thousand. Rows are grouped in fixed runs
 *                       of fifty that check their own items by identity, so
 *                       even looking at the rows that did not change costs a
 *                       comparison per item rather than an element per row.
 *   its own component   the composer, the menus and the streaming draft live
 *                       beside this, not inside it, so typing and streaming
 *                       do not reach it at all.
 *   off-screen rows     are left out of layout and paint by the browser
 *                       (`content-visibility`), with their last size kept so
 *                       the scrollbar does not jump. They are still in the
 *                       document: selection, copy and find work across them.
 *   newest first        a long conversation opens on its last rows, and the
 *                       older ones are added above in the background, a few
 *                       hundred at a time, where they would have been anyway.
 */

/** Rows drawn straight away when a conversation opens: enough to fill a few screens. */
const FIRST_ROWS = 40;
/** Tighter initial window in Bots mode where every row is a full chat bubble. */
const BOT_FIRST_ROWS = 30;
/** Rows prepended on demand when scrolling toward the top or during Ctrl+F. */
const CHUNK = 40;
/** Mounted row ceiling before trimming old off-screen rows while pinned at bottom. */
const MAX_LIVE_ROWS = 80;
const BOT_MAX_LIVE_ROWS = 60;
/** How long the user sits at the bottom before trimming excess older rows from DOM. */
const AUTO_TRIM_MS = 2500;
/** How long an off-screen tab keeps expanded older rows before trimming back to FIRST_ROWS. */
const TRIM_AFTER_MS = 30 * 1000;
/** Distance from the top of the scroller that triggers loading the next older chunk. */
const TOP_LOAD_PX = 400;
/**
 * Rows per segment. Segments start at fixed multiples of this from the
 * first item, so bringing older rows in never moves a boundary.
 */
const SEGMENT = 50;

/** Decode a base64 string into an object URL (stored outside the JS heap). */
function base64ToObjectUrl(base64, mediaType) {
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
    return URL.createObjectURL(new Blob([bytes], { type: mediaType || 'application/octet-stream' }));
}

/**
 * A picture attached to a message. Freshly sent pictures carry `image.data`;
 * historical ones carry `image.file` and load their bytes on demand only when
 * scrolled near view, releasing their object URL on unmount.
 */
function HistoryImage({ image }) {
    const t = useT();
    const holderRef = useRef(null);
    const [src, setSrc] = useState('');
    const [missing, setMissing] = useState(false);

    useEffect(() => {
        if (image.data || !image.file || !window.api?.ai?.historyImage) return undefined;
        let cancelled = false;
        let objectUrl = '';
        let started = false;

        const load = () => {
            if (started || cancelled) return;
            started = true;
            window.api.ai.historyImage(image.file).then((result) => {
                if (cancelled) return;
                if (!result?.data) {
                    setMissing(true);
                    return;
                }
                objectUrl = base64ToObjectUrl(result.data, result.mediaType || image.mediaType);
                setSrc(objectUrl);
            }).catch(() => {
                if (!cancelled) setMissing(true);
            });
        };

        const node = holderRef.current;
        if (node && typeof IntersectionObserver === 'function') {
            const observer = new IntersectionObserver((entries) => {
                if (entries.some(entry => entry.isIntersecting)) {
                    observer.disconnect();
                    load();
                }
            }, { rootMargin: '240px' });
            observer.observe(node);
            return () => {
                cancelled = true;
                observer.disconnect();
                if (objectUrl) URL.revokeObjectURL(objectUrl);
            };
        }

        load();
        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [image.data, image.file, image.mediaType]);

    if (image.data) {
        return (
            <img
                src={`data:${image.mediaType};base64,${image.data}`}
                alt={image.name}
                loading="lazy"
                decoding="async"
                className="max-h-40 max-w-full rounded-lg object-contain"
            />
        );
    }

    if (src) {
        return (
            <img
                src={src}
                alt={image.name}
                loading="lazy"
                decoding="async"
                className="max-h-40 max-w-full rounded-lg object-contain"
            />
        );
    }

    return (
        <span
            ref={holderRef}
            title={image.name}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md
                text-xs bg-white/15 dark:bg-black/10"
        >
            <Image01Icon size={12} strokeWidth={2} />
            {missing ? (image.name || t('assistant.image')) : (image.name || t('assistant.image'))}
        </span>
    );
}

/**
 * Off-screen rows skip layout and paint. The height is a guess for a row the
 * browser has never drawn; `auto` makes it remember the real one after.
 */
const ROW_STYLE = { contentVisibility: 'auto', containIntrinsicHeight: 'auto 72px' };

/**
 * Sign a runtime in from the chat, where its "not signed in" turned up.
 *
 * The same sign-in as the button on Settings > Accounts, for the account the
 * conversation runs on: the runtime opens the browser itself, and the page's
 * address is offered too in case it did not. Followed through the same
 * progress events, so a sign-in started on the settings page shows here too.
 * Once it is done the next message starts the runtime again (main replaces
 * the query that found no login), which is why it says to send again.
 */
function SignInAction({ provider, accountId }) {
    const t = useT();
    const [state, setState] = useState({ phase: '', url: '', asking: false, message: '' });
    const [pasteCode, setPasteCode] = useState('');
    const [submittingCode, setSubmittingCode] = useState(false);

    useEffect(() => {
        const off = window.api?.ai?.accounts?.onLogin?.((event) => {
            if (event.provider !== provider) return;
            if (accountId && event.accountId && event.accountId !== accountId) return;
            if (event.phase === 'done' || event.phase === 'failed') {
                setPasteCode('');
                setSubmittingCode(false);
            }
            setState(current => ({
                phase: event.phase,
                url: event.url || (event.phase === 'waiting' ? current.url : ''),
                asking: event.phase === 'waiting' ? Boolean(event.asking ?? current.asking) : false,
                message: event.message || '',
            }));
        });
        return () => off?.();
    }, [provider, accountId]);

    const start = async () => {
        setState({ phase: 'started', url: '', asking: false, message: '' });
        const result = await window.api.ai.accounts.login(provider, accountId || undefined)
            .catch(error => ({ error: error.message }));
        if (result?.error) setState({ phase: 'failed', url: '', asking: false, message: result.error });
    };
    const submit = async (event) => {
        event.preventDefault();
        if (!pasteCode.trim() || submittingCode) return;
        setSubmittingCode(true);
        const result = await window.api.ai.accounts.submitLogin(provider, accountId || undefined, pasteCode.trim())
            .catch(error => ({ error: error.message }));
        if (result?.error || !result?.submitted) {
            setSubmittingCode(false);
            if (result?.error) setState(current => ({ ...current, message: result.error }));
        }
    };
    const cancel = () => window.api.ai.accounts.cancelLogin(provider, accountId || undefined);

    const name = PROVIDER_NAMES[provider] || provider;
    const waiting = state.phase === 'started' || state.phase === 'waiting';

    if (state.phase === 'done') {
        return <p className="mt-2 text-gray-700 dark:text-gray-200">{t('assistant.signIn.done', { name })}</p>;
    }

    return (
        <div className="mt-2 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                {waiting ? (
                    <>
                        <Loading03Icon size={13} className="animate-spin shrink-0" />
                        <span>{t('settings.accounts.waiting', { name })}</span>
                        {state.url && (
                            <Button
                                size="sm"
                                variant="ghost"
                                icon={<LinkSquare02Icon size={13} strokeWidth={2} />}
                                onClick={() => window.api.links.open(state.url)}
                            >
                                {t('settings.accounts.openPage')}
                            </Button>
                        )}
                        <Button size="sm" variant="ghost" icon={<Cancel01Icon size={13} strokeWidth={2} />} onClick={cancel}>
                            {t('common.cancel')}
                        </Button>
                    </>
                ) : (
                    <>
                        <Button size="sm" variant="primary" onClick={start}>
                            {t('assistant.signIn.button', { name })}
                        </Button>
                        {state.phase === 'failed' && state.message && state.message !== 'Cancelled.' && (
                            <span>{t('assistant.signIn.failed', { message: state.message })}</span>
                        )}
                    </>
                )}
            </div>
            {waiting && state.asking && (
                <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
                    <input
                        autoFocus
                        aria-label={t('settings.accounts.pasteCode')}
                        placeholder={t('settings.accounts.pasteCodePlaceholder')}
                        autoComplete="off"
                        spellCheck={false}
                        className="flex-1 min-w-[12rem] px-2.5 py-1 rounded-lg text-[11px] font-jetbrains bg-white dark:bg-neutral-800
                            border border-gray-300 dark:border-neutral-700 text-gray-900 dark:text-gray-100 outline-none
                            focus-visible:ring-2 focus-visible:ring-gray-900/20 dark:focus-visible:ring-white/25"
                        value={pasteCode}
                        onChange={(event) => setPasteCode(event.target.value)}
                    />
                    <Button size="sm" variant="primary" type="submit" disabled={!pasteCode.trim() || submittingCode}>
                        {submittingCode ? t('settings.accounts.submittingCode') : t('settings.accounts.submitCode')}
                    </Button>
                </form>
            )}
        </div>
    );
}

export function Notice({ item, onDismiss = null }) {
    const t = useT();
    const isError = item.tone === 'error';
    const tone = isError
        ? 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300'
        : item.tone === 'warn'
            ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'
            : 'bg-gray-50 dark:bg-white/[0.035] text-gray-500 dark:text-gray-400';

    return (
        <div className={`relative rounded-lg px-2.5 py-2 text-[11px] leading-relaxed ${isError && onDismiss ? 'pr-8' : ''} ${tone}`}>
            <div className="break-words">{item.text}</div>
            {item.signIn?.provider && <SignInAction provider={item.signIn.provider} accountId={item.signIn.accountId} />}
            {isError && onDismiss && (
                <button
                    type="button"
                    data-find-skip=""
                    aria-label={t('assistant.dismissError')}
                    title={t('assistant.dismissError')}
                    onClick={() => onDismiss(item)}
                    className="absolute top-1.5 right-1.5 w-5 h-5 flex items-center justify-center rounded-md select-none
                        text-red-500/75 dark:text-red-300/75
                        hover:text-red-800 dark:hover:text-red-100
                        hover:bg-red-500/10 dark:hover:bg-red-400/15 transition-colors"
                >
                    <Cancel01Icon size={11} strokeWidth={2.25} />
                </button>
            )}
        </div>
    );
}


/** Compact single-block preview of a quoted message for reply cards. */
function compactQuoteText(raw) {
    return String(raw || '')
        .replace(/```[\s\S]*?```/g, '[code]')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * The agent's reply as a left-aligned message bubble, mirroring the user's
 * bubble on the right. Shared with live streaming text so there is no jump
 * when a streamed reply settles into the transcript.
 */
export function AssistantBubble({ children, innerRef = null, onReply = null, highlighted = false, speaker = null }) {
    const t = useT();
    return (
        <div ref={innerRef} className="group/msg flex flex-col items-start max-w-full">
            {speaker && (
                <div className="mb-1 ml-1 inline-flex items-center gap-1.5 select-none">
                    {speaker.look && <AgentMark size={18} look={speaker.look} />}
                    <span className="text-[11.5px] font-semibold text-gray-700 dark:text-gray-300">
                        {speaker.name}
                    </span>
                </div>
            )}
            <div className="flex items-end gap-1.5 max-w-full">
                <div
                    className={`max-w-[90%] min-w-0 px-3.5 py-2 rounded-[20px] rounded-bl-md
                        bg-gray-100/85 dark:bg-white/[0.055] transition-shadow duration-300
                        ${highlighted ? 'ring-2 ring-violet-500/50 dark:ring-violet-400/50' : ''}`}
                >
                    {children}
                </div>
                {onReply && (
                    <button
                        type="button"
                        data-find-skip=""
                        aria-label={t('assistant.reply')}
                        title={t('assistant.reply')}
                        onClick={onReply}
                        className="mb-0.5 w-7 h-7 shrink-0 flex items-center justify-center rounded-full select-none
                            text-gray-400 dark:text-neutral-500
                            hover:bg-gray-100 hover:text-gray-900
                            dark:hover:bg-white/[0.08] dark:hover:text-white
                            opacity-0 group-hover/msg:opacity-100 focus-visible:opacity-100 transition-all"
                    >
                        <ArrowTurnBackwardIcon size={14} strokeWidth={1.85} />
                    </button>
                )}
            </div>
        </div>
    );
}

/** What one item draws as, or null for one that is shown elsewhere. */
function RowContent({
    item,
    conversationId,
    botMode = false,
    isGroup = false,
    agentById = null,
    agentName = '',
    highlighted = false,
    onReply,
    onJumpToMessage,
    onDismissNotice,
    onRespond,
    onAnswer,
    onRevert,
    onOpenConversation,
    onOpenPreview,
}) {
    const t = useT();
    if (item.kind === 'user') {
        const canReply = Boolean(onReply && String(item.text || '').trim());
        return (
            <div key={item.id} className="flex flex-col items-end">
                <div className="group/msg flex items-end justify-end gap-1.5 max-w-full">
                    {canReply && (
                        <button
                            type="button"
                            data-find-skip=""
                            aria-label={t('assistant.reply')}
                            title={t('assistant.reply')}
                            onClick={() => onReply({ id: String(item.id), role: 'user', text: String(item.text || '') })}
                            className="mb-0.5 w-7 h-7 shrink-0 flex items-center justify-center rounded-full select-none
                                text-gray-400 dark:text-neutral-500
                                hover:bg-gray-100 hover:text-gray-900
                                dark:hover:bg-white/[0.08] dark:hover:text-white
                                opacity-0 group-hover/msg:opacity-100 focus-visible:opacity-100 transition-all"
                        >
                            <ArrowTurnBackwardIcon size={14} strokeWidth={1.85} />
                        </button>
                    )}
                    <div className={`assistant-bubble max-w-[88%] px-3 py-2 rounded-2xl rounded-br-md
                        bg-gray-900 dark:bg-white text-white dark:text-black
                        text-[13px] leading-relaxed whitespace-pre-wrap break-words transition-shadow duration-300
                        ${highlighted ? 'ring-2 ring-violet-500/60 dark:ring-violet-400/60' : ''}`}>
                        {item.replyTo?.text && (
                            <button
                                type="button"
                                data-find-skip=""
                                title={t('assistant.jumpToReply')}
                                onClick={() => onJumpToMessage?.(item.replyTo)}
                                className="w-full text-left mb-1.5 px-2.5 py-1.5 rounded-xl border-l-2 transition-colors select-none cursor-pointer
                                    bg-white/10 hover:bg-white/15 border-white/60 text-white/85
                                    dark:bg-black/[0.07] dark:hover:bg-black/[0.12] dark:border-black/40 dark:text-black/75"
                            >
                                <div className="flex items-center gap-1 text-[10.5px] font-medium opacity-80 leading-tight">
                                    <ArrowTurnBackwardIcon size={11} strokeWidth={2} className="shrink-0" />
                                    <span className="truncate">
                                        {item.replyTo.role === 'user'
                                            ? t('assistant.replyYou')
                                            : (item.replyTo.agentName || agentName || t('assistant.replyAgent'))}
                                    </span>
                                </div>
                                <div className="mt-0.5 text-[11.5px] leading-snug opacity-85 line-clamp-2 break-words whitespace-normal">
                                    {compactQuoteText(item.replyTo.text)}
                                </div>
                            </button>
                        )}
                        {/* The pictures, or a chip naming each one for a
                            message read back from disk, which keeps the
                            name and not the bytes. */}
                        {/* What the message tagged, by name. The
                            records are in the inventory, and a
                            bubble holding a runbook would be the
                            whole panel. */}
                        {item.files?.length > 0 && (
                            <div className={`flex flex-wrap gap-1.5 ${item.text || item.images?.length || item.mentions?.length ? 'mb-1.5' : ''}`}>
                                {item.files.map((file, index) => (
                                    <span
                                        key={file.name || index}
                                        title={file.name}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md
                                            text-xs bg-white/15 dark:bg-black/10"
                                    >
                                        {file.name}
                                    </span>
                                ))}
                            </div>
                        )}
                        {item.mentions?.length > 0 && (
                            <div className={`flex flex-wrap gap-1.5 ${item.text || item.images?.length ? 'mb-1.5' : ''}`}>
                                {item.mentions.map((entry, index) => (
                                    <span
                                        key={`${entry.kind}:${entry.id}` || index}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md
                                            text-xs bg-white/15 dark:bg-black/10"
                                    >
                                        {entry.kind === 'skill' ? `/${entry.name}` : `@${entry.name}`}
                                    </span>
                                ))}
                            </div>
                        )}
                        {item.images?.length > 0 && (
                            <div className={`flex flex-wrap gap-1.5 ${item.text ? 'mb-1.5' : ''}`}>
                                {item.images.map((image, index) => (
                                    <HistoryImage key={image.file || index} image={image} />
                                ))}
                            </div>
                        )}
                        {item.text}
                    </div>
                </div>
                {/* Sent from a chat app: said under the bubble, so a turn that
                    ran while nobody was at the desk reads as what it was. */}
                {channelLabel(item.channel) && (
                    <span className="mt-1 mr-1 text-[10px] text-gray-400 dark:text-gray-500">
                        {t('assistant.fromChannel', { channel: channelLabel(item.channel) })}
                    </span>
                )}
                {item.spoken && !item.channel && (
                    <span className="mt-1 mr-1 inline-flex items-center gap-1 text-[10px] text-gray-400 dark:text-gray-500">
                        <Mic01Icon size={10} strokeWidth={2} />
                        {t('assistant.spoken')}
                    </span>
                )}
            </div>
        );
    }
    if (item.kind === 'steer') {
        // Said to the buddy while the agent worked, and handed to it
        // mid-turn: a lighter bubble than a message, since it did not start
        // a turn of its own, with what it was under it.
        return (
            <div key={item.id} className="flex flex-col items-end">
                <div className="max-w-[88%] px-3 py-1.5 rounded-2xl rounded-br-md
                    bg-gray-100 dark:bg-white/[0.07] text-gray-800 dark:text-gray-100
                    text-[12.5px] leading-relaxed whitespace-pre-wrap break-words"
                >
                    {item.text}
                </div>
                <span className="mt-1 mr-1 inline-flex items-center gap-1 text-[10px] text-gray-400 dark:text-gray-500">
                    <Mic01Icon size={10} strokeWidth={2} />
                    {t('assistant.saidWhileWorking')}
                </span>
            </div>
        );
    }
    if (item.kind === 'assistant') {
        const speakerAgent = item.agentId && agentById ? agentById.get(item.agentId) : null;
        const speakerName = speakerAgent?.name || item.agentName || '';
        const speaker = isGroup && speakerName ? { name: speakerName, look: speakerAgent || null } : null;
        const replyAction = onReply && String(item.text || '').trim()
            ? () => onReply({
                id: String(item.id),
                role: 'assistant',
                text: String(item.text || ''),
                ...(item.agentId ? { agentId: item.agentId } : {}),
                ...(speakerName ? { agentName: speakerName } : {}),
            })
            : null;
        if (botMode) {
            return String(item.text || '').trim() ? (
                <AssistantBubble key={item.id} onReply={replyAction} highlighted={highlighted} speaker={speaker}>
                    <Markdown text={item.text} onOpenPreview={onOpenPreview} />
                </AssistantBubble>
            ) : null;
        }
        // The thinking as an open thought row, the words under it inside an
        // assistant message bubble. Thinking with no words is the thought alone.
        const thinking = String(item.thinking || '').trim();
        if (!String(item.text || '').trim()) {
            return thinking ? <Thought key={item.id} item={item} /> : (
                <AssistantBubble key={item.id} onReply={replyAction} highlighted={highlighted} speaker={speaker}>
                    <Markdown text={item.text} onOpenPreview={onOpenPreview} />
                </AssistantBubble>
            );
        }
        if (!thinking) {
            return (
                <AssistantBubble key={item.id} onReply={replyAction} highlighted={highlighted} speaker={speaker}>
                    <Markdown text={item.text} onOpenPreview={onOpenPreview} />
                </AssistantBubble>
            );
        }
        return (
            <div key={item.id} className="space-y-1.5">
                <Thought item={{ id: item.id, thinking: item.thinking }} />
                <AssistantBubble onReply={replyAction} highlighted={highlighted} speaker={speaker}>
                    <Markdown text={item.text} onOpenPreview={onOpenPreview} />
                </AssistantBubble>
            </div>
        );
    }
    if (item.kind === 'handoff') {
        const fromLook = item.agentId && agentById ? agentById.get(item.agentId) : null;
        const toLook = item.toAgentId && agentById ? agentById.get(item.toAgentId) : null;
        const fromName = fromLook?.name || item.agentName || 'Bot';
        const toName = toLook?.name || item.toAgentName || 'Bot';
        return (
            <div key={item.id} className="flex flex-col items-start">
                <div className="max-w-[90%] rounded-xl px-3 py-2 text-[12px]
                    border border-gray-200/80 dark:border-white/[0.08]
                    bg-gray-50/90 dark:bg-white/[0.03] text-gray-700 dark:text-gray-300">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 dark:text-neutral-400">
                        {fromLook && <AgentMark size={15} look={fromLook} />}
                        <span className="text-gray-800 dark:text-gray-200">{fromName}</span>
                        <ArrowRight01Icon size={12} strokeWidth={2} className="shrink-0" />
                        {toLook && <AgentMark size={15} look={toLook} />}
                        <span className="text-gray-800 dark:text-gray-200">{toName}</span>
                    </div>
                    {item.text && (
                        <p className="mt-1 text-[12.5px] leading-snug whitespace-pre-wrap break-words text-gray-700 dark:text-gray-300">
                            {item.text}
                        </p>
                    )}
                </div>
            </div>
        );
    }
    if (item.kind === 'tool') {
        // A call waiting on an answer is not here at all: it
        // is the card pinned above the composer, and drawing
        // the row as well would put the same command on
        // screen twice. It takes its place in the transcript
        // the moment it is answered.
        if (item.approval?.status === 'pending') return null;
        return <ToolCall key={item.id} item={item} conversationId={conversationId} onOpenConversation={onOpenConversation} />;
    }
    if (item.kind === 'subagents') {
        return <SubagentGroup group={item} conversationId={conversationId} onOpenConversation={onOpenConversation} />;
    }
    if (item.kind === 'tools') {
        return <ToolGroup group={item} conversationId={conversationId} onOpenConversation={onOpenConversation} />;
    }
    if (item.kind === 'approval') {
        if (item.status === 'pending') return null;
        return (
            <ApprovalRequest
                key={item.id}
                group={{ key: item.id, items: [item], queued: [] }}
                onRespond={onRespond}
            />
        );
    }
    if (item.kind === 'question') {
        // Pinned above the composer while it stands, like an
        // approval; here once answered, with the answer on it.
        if (item.status === 'pending') return null;
        return <QuestionRequest key={item.id} item={item} onAnswer={onAnswer} />;
    }
    if (item.kind === 'changes') {
        return (
            <TurnChanges
                key={item.id}
                item={item}
                conversationId={conversationId}
                onRevert={onRevert}
            />
        );
    }
    if (item.kind === 'divider') return <Divider key={item.id} item={item} />;
    if (item.kind === 'metric') return <LiveMetric key={item.id} item={item} />;
    if (item.kind === 'preview') return <AppPreviewCard key={item.id} item={item} onOpenPreview={onOpenPreview} />;
    return <Notice key={item.id} item={item} onDismiss={onDismissNotice} />;
}

/** A thin rule with a few words on it: the chat moved to another model, effort or account. */
function Divider({ item }) {
    return (
        <div className="flex items-center gap-2 py-0.5 text-[10.5px] text-gray-400 dark:text-neutral-500 select-none" role="separator">
            <span className="h-px flex-1 bg-gray-200 dark:bg-white/[0.08]" />
            <span className="shrink-0 max-w-[80%] truncate" title={item.text}>{item.text}</span>
            <span className="h-px flex-1 bg-gray-200 dark:bg-white/[0.08]" />
        </div>
    );
}

/** Which entrance animation a newly arriving transcript row uses. */
function enterKindFor(item) {
    if (item.kind === 'user' || item.kind === 'steer') return 'messageUser';
    if ((item.kind === 'assistant' && String(item.text || '').trim()) || item.kind === 'changes' || item.kind === 'preview') return 'messageAgent';
    if (item.kind === 'tool' || item.kind === 'tools' || item.kind === 'subagents' || item.kind === 'assistant') {
        return 'messageStep';
    }
    return 'fade';
}

/**
 * One item, and under it the row a finished turn ends on. Its props are all
 * values or stable callbacks, so it is drawn again only when its own item,
 * or the turn ending on it, changes.
 */
const Row = memo(function Row({
    item,
    enter = null,
    endTurnId,
    endItemId = '',
    endText,
    highlighted = false,
    conversationId,
    botMode = false,
    agentName = '',
    onReply,
    onJumpToMessage,
    onDismissNotice,
    onRespond,
    onAnswer,
    onRevert,
    onBranch,
    onOpenConversation,
    onOpenPreview,
}) {
    // Capture the entrance once on mount so rapid follow-up messages never cut
    // short a bubble's arrival mid-flight.
    const [enterKind] = useState(() => enter);
    const rowRef = useEnter(enterKind);

    // Fade the Copy/Branch row in when a live turn settles, without replaying
    // it on historical turns loaded from disk.
    const ends = endTurnId !== undefined;
    const initiallyEnded = useRef(ends);
    const endRef = useRef(null);
    useEnterOn(endRef, ends && !initiallyEnded.current ? 'fade' : null);

    // A question standing is drawn in the dock above the composer instead,
    // and a row with nothing in it would still take a gap in the column.
    const waiting = (item.kind === 'tool' && item.approval?.status === 'pending')
        || ((item.kind === 'approval' || item.kind === 'question') && item.status === 'pending');
    if (waiting && !ends) return null;

    const minimalStep = item.kind === 'tool' || item.kind === 'tools' || item.kind === 'subagents';
    const hasMsgId = item.kind === 'user' || item.kind === 'assistant';

    return (
        // Never squeezed by the column it sits in: a flex column would
        // otherwise shrink its rows to fit rather than scroll.
        <div
            ref={rowRef}
            className={`shrink-0 ${minimalStep ? '-mt-1.5' : ''}`}
            style={ROW_STYLE}
            data-turn-id={item.kind === 'user' ? String(item.id) : undefined}
            data-msg-id={hasMsgId ? String(item.id) : undefined}
        >
            {!waiting && (
                <RowContent
                    item={item}
                    conversationId={conversationId}
                    botMode={botMode}
                    agentName={agentName}
                    highlighted={highlighted}
                    onReply={onReply}
                    onJumpToMessage={onJumpToMessage}
                    onDismissNotice={onDismissNotice}
                    onRespond={onRespond}
                    onAnswer={onAnswer}
                    onRevert={onRevert}
                    onOpenConversation={onOpenConversation}
                    onOpenPreview={onOpenPreview}
                />
            )}
            {ends && (
                <div ref={endRef} className="mt-1.5 pl-1">
                    <TurnActions
                        text={endText}
                        onReply={onReply && endText ? () => onReply({ id: String(endItemId || endTurnId), role: 'assistant', text: endText }) : null}
                        onBranch={onBranch ? () => onBranch(endTurnId) : null}
                    />
                </div>
            )}
        </div>
    );
});

/**
 * Where each finished turn ends, by the index of its last item, with the
 * turn's id (its message's) and its reply. The row under
 * a turn goes there. The turn still running has none until it is over.
 */
function findTurnEnds(items, busy) {
    const ends = new Map();
    let turn = null;
    const close = () => {
        if (turn && turn.last >= 0 && turn.worked) ends.set(turn.last, turn);
    };
    items.forEach((item, index) => {
        if (item.kind === 'user') {
            close();
            turn = { turnId: item.id, itemId: '', text: '', last: index, worked: false };
            return;
        }
        if (!turn) return;
        // A divider is between turns, not the end of one: the turn's row
        // stays above it.
        if (item.kind === 'divider') return;
        if (item.kind === 'assistant' && item.text) {
            turn.text = item.text;
            turn.itemId = String(item.id);
        }
        if (item.kind !== 'notice') turn.worked = true;
        turn.last = index;
    });
    if (!busy) close();
    return ends;
}

/**
 * The rows as drawn: back-to-back tool calls folded into one group, with the
 * thoughts between them left standing outside (see lib/group-rows).
 */
function useGrouped(items, enabled = true) {
    const cache = useRef(new Map());
    return useMemo(() => {
        const { rows, kept } = groupRows(items, {
            enabled,
            subagentTools: SUBAGENT_TOOLS,
            previous: cache.current,
        });
        cache.current = kept;
        return rows;
    }, [items, enabled]);
}

/**
 * A row's key: the item's own id, made unique if two items share one. Two
 * events stamped in the same millisecond can, and React would then hand
 * one row's state to the other.
 */
function rowKeys(items) {
    const keys = new Array(items.length);
    const seen = new Set();
    for (let index = 0; index < items.length; index += 1) {
        let key = String(items[index].id);
        if (seen.has(key)) key = `${key}~${index}`;
        seen.add(key);
        keys[index] = key;
    }
    return keys;
}

/**
 * A fixed run of rows. Skipped outright when every item in it is the same
 * object as last time and no turn has started or stopped ending in it, which
 * is every segment but the last while a turn is streaming in.
 */
const Segment = memo(function Segment({ items, keys, ends, entering, from, to, highlightMsgId, rowProps }) {
    const rows = [];
    for (let index = from; index < to; index += 1) {
        const end = ends.get(index);
        const item = items[index];
        rows.push(
            <Row
                key={keys[index]}
                item={item}
                enter={entering.get(keys[index]) || null}
                endTurnId={end ? end.turnId : undefined}
                endItemId={end ? end.itemId : ''}
                endText={end ? end.text : ''}
                highlighted={Boolean(highlightMsgId && String(item.id) === String(highlightMsgId))}
                {...rowProps}
            />,
        );
    }
    return rows;
}, (previous, next) => {
    if (
        previous.from !== next.from
        || previous.to !== next.to
        || previous.rowProps !== next.rowProps
        || previous.highlightMsgId !== next.highlightMsgId
    ) return false;
    for (let index = next.from; index < next.to; index += 1) {
        if (previous.items[index] !== next.items[index] || previous.keys[index] !== next.keys[index]) return false;
        const before = previous.ends.get(index);
        const after = next.ends.get(index);
        if (before?.turnId !== after?.turnId || before?.itemId !== after?.itemId || before?.text !== after?.text) return false;
    }
    return true;
});

/** Filter out tool steps, diffs, approvals and thinking-only blocks in Bots mode. */
export function filterBotItems(items) {
    return (items || []).filter((item) => {
        if (!item) return false;
        if (item.kind === 'tool' || item.kind === 'tools' || item.kind === 'subagents'
            || item.kind === 'approval' || item.kind === 'changes') {
            return false;
        }
        if (item.kind === 'assistant') {
            return Boolean(String(item.text || '').trim());
        }
        return true;
    });
}

function Transcript({
    items: allItems,
    busy,
    conversationId,
    scrollRef = null,
    visible = true,
    expandAll = false,
    agentName = '',
    isGroup = false,
    agents = [],
    onReply = null,
    onJumpToMessage = null,
    onDismissNotice = null,
    onRespond,
    onAnswer,
    onRevert,
    onBranch,
    /** Open a conversation by id in a tab: one a tool call started. */
    onOpenConversation,
    /** Open an inline app preview in the full-size docked preview panel. */
    onOpenPreview = null,
    /** Told after every change to what is drawn, so the panel can follow the bottom. */
    onLayout,
    /** Fold consecutive tool calls into one summary row. On unless switched off in settings. */
    groupTools = true,
    /** Bots mode: show only conversation messages, hiding tool steps and thoughts. */
    botMode = false,
    /** Whether earlier turns exist on the backend beyond what is currently loaded. */
    hasMoreHistory = false,
    /** Whether an older history page is currently being fetched from the backend. */
    loadingOlder = false,
    /** Fetch and prepend the next older page of turns (Telegram-style scrollback). */
    onLoadOlder = null,
    /** Ensure a specific user turn id is mounted immediately (for jumping from the rail). */
    revealTurnId = '',
    /** Ensure a specific quoted message id is mounted immediately (for jumping from a reply quote). */
    revealMsgId = '',
    /** Briefly highlight a jumped-to message bubble. */
    highlightMsgId = '',
    /** Ref holding text that already animated in via StreamingText, to skip re-animating on settle. */
    streamedTextRef = null,
}) {
    const t = useT();
    const initialRows = botMode ? BOT_FIRST_ROWS : FIRST_ROWS;
    const maxLiveRows = botMode ? BOT_MAX_LIVE_ROWS : MAX_LIVE_ROWS;
    const shownItems = useMemo(
        () => (botMode ? filterBotItems(allItems) : allItems),
        [allItems, botMode],
    );
    const items = useGrouped(shownItems, !botMode && groupTools);
    const ends = useMemo(() => findTurnEnds(items, busy), [items, busy]);

    // Windowed newest-first: only the last initialRows mount on open. Earlier
    // rows load on demand when scrolling near the top, jumping via the turn
    // rail, clicking the banner, or opening Ctrl+F.
    const [from, setFrom] = useState(() => Math.max(0, items.length - initialRows));
    const prevLengthRef = useRef(items.length);
    const scrollAnchorRef = useRef(null);

    // When a suspended tab rehydrates (items jumps from 0 to a full page),
    // start from the newest window rather than mounting everything at once.
    useLayoutEffect(() => {
        const previous = prevLengthRef.current;
        prevLengthRef.current = items.length;
        if (previous === 0 && items.length > initialRows) {
            setFrom(Math.max(0, items.length - initialRows));
        }
    }, [items.length, initialRows]);

    const loadMore = useCallback(() => {
        const scroller = scrollRef?.current;
        if (from > 0) {
            if (scroller && !scrollAnchorRef.current) {
                scrollAnchorRef.current = {
                    mode: 'top',
                    scrollHeight: scroller.scrollHeight,
                    scrollTop: scroller.scrollTop,
                };
            }
            startTransition(() => setFrom(current => Math.max(0, current - CHUNK)));
            return;
        }
        if (hasMoreHistory && !loadingOlder && onLoadOlder) {
            if (scroller) {
                scrollAnchorRef.current = {
                    mode: 'remote',
                    scrollHeight: scroller.scrollHeight,
                    scrollTop: scroller.scrollTop,
                    itemsLength: items.length,
                };
            }
            onLoadOlder();
        }
    }, [scrollRef, from, hasMoreHistory, loadingOlder, onLoadOlder, items.length]);

    useEffect(() => {
        if (!revealTurnId || from <= 0) return;
        const targetIndex = items.findIndex(item => item.kind === 'user' && String(item.id) === String(revealTurnId));
        if (targetIndex >= 0 && targetIndex < from) {
            setFrom(targetIndex);
        }
    }, [revealTurnId, items, from]);

    useEffect(() => {
        if (!revealMsgId || from <= 0) return;
        const targetIndex = items.findIndex(item => String(item.id) === String(revealMsgId));
        if (targetIndex >= 0 && targetIndex < from) {
            setFrom(targetIndex);
        }
    }, [revealMsgId, items, from]);

    // Pull in older rows seamlessly when the user scrolls near the top
    // (both locally windowed rows and older backend pages, like Telegram).
    const canLoadMore = from > 0 || (hasMoreHistory && Boolean(onLoadOlder));
    useEffect(() => {
        const scroller = scrollRef?.current;
        if (!scroller || !visible || !canLoadMore) return undefined;
        let triggered = false;
        const onScroll = () => {
            // Keep remote scroll anchor synced if the user keeps scrolling while fetching.
            if (scrollAnchorRef.current?.mode === 'remote') {
                scrollAnchorRef.current.scrollTop = scroller.scrollTop;
                scrollAnchorRef.current.scrollHeight = scroller.scrollHeight;
            }
            if (triggered || loadingOlder) return;
            if (scroller.scrollTop < TOP_LOAD_PX) {
                triggered = true;
                loadMore();
            }
        };
        // Handle short threads that fit inside the viewport without a scrollbar:
        // wheeling up at the top still loads earlier history.
        const onWheel = (event) => {
            if (triggered || loadingOlder || event.deltaY >= 0) return;
            if (scroller.scrollTop <= 2) {
                triggered = true;
                loadMore();
            }
        };
        scroller.addEventListener('scroll', onScroll, { passive: true });
        scroller.addEventListener('wheel', onWheel, { passive: true });
        return () => {
            scroller.removeEventListener('scroll', onScroll);
            scroller.removeEventListener('wheel', onWheel);
        };
    }, [scrollRef, visible, canLoadMore, loadingOlder, loadMore]);

    // When Ctrl+F is open, progressively bring earlier already-loaded rows in
    // so in-page find searches them without blocking the frame.
    useEffect(() => {
        if (!expandAll || from <= 0) return undefined;
        const idle = window.requestIdleCallback
            ? callback => window.requestIdleCallback(callback, { timeout: 300 })
            : callback => setTimeout(callback, 30);
        const cancel = window.cancelIdleCallback || clearTimeout;
        const handle = idle(() => {
            loadMore();
        });
        return () => cancel(handle);
    }, [expandAll, from, loadMore]);

    // Keep mounted DOM rows bounded during long live sessions: once the user
    // is back at the bottom and idle, trim excess older rows from the top while
    // keeping the bottom pixel-pinned so nothing jumps.
    useEffect(() => {
        const scroller = scrollRef?.current;
        if (!scroller || !visible || expandAll) return undefined;
        if (items.length - from <= maxLiveRows) return undefined;

        let timer = 0;
        const schedule = () => {
            clearTimeout(timer);
            const gap = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
            if (gap > 24) return;
            timer = setTimeout(() => {
                if (!scroller.isConnected) return;
                const liveGap = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
                if (liveGap > 24) return;
                const sel = window.getSelection?.();
                if (sel && !sel.isCollapsed && sel.anchorNode && scroller.contains(sel.anchorNode)) return;
                const tailStart = Math.max(0, items.length - initialRows);
                if (tailStart <= from) return;
                scrollAnchorRef.current = {
                    mode: 'bottom',
                    distFromBottom: scroller.scrollHeight - scroller.scrollTop,
                };
                setFrom(current => Math.max(current, tailStart));
            }, AUTO_TRIM_MS);
        };

        schedule();
        scroller.addEventListener('scroll', schedule, { passive: true });
        return () => {
            clearTimeout(timer);
            scroller.removeEventListener('scroll', schedule);
        };
    }, [scrollRef, visible, expandAll, items.length, from, maxLiveRows, initialRows]);

    // Release expanded older DOM rows after a tab has been off-screen for a while.
    useEffect(() => {
        if (visible || expandAll) return undefined;
        const tailStart = Math.max(0, items.length - initialRows);
        if (from >= tailStart) return undefined;
        const timer = setTimeout(() => {
            setFrom(current => Math.max(current, tailStart));
        }, TRIM_AFTER_MS);
        return () => clearTimeout(timer);
    }, [visible, expandAll, from, items.length, initialRows]);

    useLayoutEffect(() => {
        const anchor = scrollAnchorRef.current;
        const scroller = scrollRef?.current;
        if (anchor && scroller) {
            if (anchor.mode === 'remote') {
                // Wait until the older page actually lands or loading stops.
                if (loadingOlder && items.length === anchor.itemsLength) {
                    onLayout?.();
                    return;
                }
                scrollAnchorRef.current = null;
                const delta = scroller.scrollHeight - anchor.scrollHeight;
                if (delta > 0) scroller.scrollTop = anchor.scrollTop + delta;
            } else if (anchor.mode === 'bottom') {
                scrollAnchorRef.current = null;
                scroller.scrollTop = Math.max(0, scroller.scrollHeight - anchor.distFromBottom);
            } else {
                scrollAnchorRef.current = null;
                const delta = scroller.scrollHeight - anchor.scrollHeight;
                if (delta > 0) scroller.scrollTop = anchor.scrollTop + delta;
            }
        }
        onLayout?.();
    }, [items, from, ends, loadingOlder, onLayout, scrollRef]);

    const keys = useMemo(() => rowKeys(items), [items]);

    // Distinguish newly arriving live messages from historical rows loaded from
    // disk or prepended on scroll-up so only live arrivals animate in (and settled
    // streamed replies hand off seamlessly without re-playing the bubble entrance).
    const knownKeysRef = useRef(null);
    const entering = new Map();
    if (knownKeysRef.current === null) {
        if (keys.length > 0) {
            const firstLiveSend = items.length === 1 && items[0].kind === 'user';
            if (firstLiveSend || !conversationId) {
                knownKeysRef.current = new Set();
                for (let index = 0; index < keys.length; index += 1) {
                    entering.set(keys[index], enterKindFor(items[index]));
                }
            } else {
                knownKeysRef.current = new Set(keys);
            }
        }
    } else {
        let lastKnownIndex = -1;
        for (let index = keys.length - 1; index >= 0; index -= 1) {
            if (knownKeysRef.current.has(keys[index])) {
                lastKnownIndex = index;
                break;
            }
        }
        for (let index = lastKnownIndex + 1; index < keys.length; index += 1) {
            const key = keys[index];
            if (knownKeysRef.current.has(key)) continue;
            const item = items[index];
            const streamed = streamedTextRef?.current || '';
            const trimmed = item.kind === 'assistant' ? String(item.text || '').trim() : '';
            if (streamed && trimmed && (trimmed.startsWith(streamed) || streamed.startsWith(trimmed))) {
                streamedTextRef.current = '';
                continue;
            }
            entering.set(key, enterKindFor(item));
        }
    }

    useEffect(() => {
        if (keys.length === 0) return;
        if (knownKeysRef.current === null) knownKeysRef.current = new Set();
        for (const key of keys) knownKeysRef.current.add(key);
    }, [keys]);

    const agentById = useMemo(() => new Map((agents || []).map(a => [a.id, a])), [agents]);

    // One object for the props every row shares, so a segment can tell they
    // have not changed with one comparison.
    const rowProps = useMemo(
        () => ({
            conversationId,
            botMode,
            isGroup,
            agentById,
            agentName,
            onReply,
            onJumpToMessage,
            onDismissNotice,
            onRespond,
            onAnswer,
            onRevert,
            onBranch,
            onOpenConversation,
            onOpenPreview,
        }),
        [conversationId, botMode, isGroup, agentById, agentName, onReply, onJumpToMessage, onDismissNotice, onRespond, onAnswer, onRevert, onBranch, onOpenConversation, onOpenPreview],
    );

    const start = Math.min(from, items.length);
    const segments = [];
    for (let first = Math.floor(start / SEGMENT) * SEGMENT; first < items.length; first += SEGMENT) {
        const segmentFrom = Math.max(first, start);
        const segmentTo = Math.min(first + SEGMENT, items.length);
        segments.push(
            <Segment
                key={first}
                items={items}
                keys={keys}
                ends={ends}
                entering={entering}
                from={segmentFrom}
                to={segmentTo}
                highlightMsgId={highlightMsgId}
                rowProps={rowProps}
            />,
        );
    }

    const showLoadTop = start > 0 || hasMoreHistory || loadingOlder;

    return (
        <>
            {showLoadTop && (
                <button
                    type="button"
                    data-find-skip=""
                    disabled={loadingOlder}
                    onClick={loadMore}
                    className="h-8 w-full flex items-center justify-center gap-1.5 text-[11px] select-none
                    text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300
                    disabled:cursor-default transition-colors cursor-pointer"
                >
                    {loadingOlder ? (
                        <>
                            <Loading03Icon size={12} className="animate-spin shrink-0" />
                            <span>{t('assistant.loadingOlder')}</span>
                        </>
                    ) : start > 0 ? (
                        t('assistant.loadingEarlier', { count: start })
                    ) : (
                        t('assistant.loadEarlier')
                    )}
                </button>
            )}
            {segments}
        </>
    );
}

export default memo(Transcript);
