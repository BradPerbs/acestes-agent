const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const { GROUP_MEMBER_MIN, GROUP_MEMBER_MAX } = require('./ai/group-chat');

/**
 * Multi-bot group chats, persisted in userData/groups.json.
 *
 * Each group holds an ordered list of member agent ids (member #1 is the
 * default lead when an unaddressed message fits nobody specifically) and a
 * pinned conversationId for its ongoing shared thread.
 */

const VERSION = 1;
const MAX_GROUPS = 100;
const MAX_NAME = 80;

const filePath = () => path.join(app.getPath('userData'), 'groups.json');

let state = null;
let notify = () => {};
let lastWritten = '';
let counter = 0;

function setNotifier(fn) {
    notify = typeof fn === 'function' ? fn : () => {};
}

const clean = (value, max = MAX_NAME) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function nextId(prefix = 'grp') {
    counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

function normalizeMemberIds(raw) {
    const seen = new Set();
    const out = [];
    for (const entry of Array.isArray(raw) ? raw : []) {
        const id = clean(entry, 80);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push(id);
        if (out.length >= GROUP_MEMBER_MAX) break;
    }
    return out;
}

function normalizeGroup(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = clean(raw.id, 80);
    if (!id) return null;
    const memberAgentIds = normalizeMemberIds(raw.memberAgentIds);
    if (memberAgentIds.length < GROUP_MEMBER_MIN) return null;
    const now = Date.now();
    return {
        id,
        name: clean(raw.name) || 'Group chat',
        memberAgentIds,
        conversationId: clean(raw.conversationId, 120),
        createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : now,
        updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
    };
}

function load() {
    if (state) return state;
    try {
        const raw = fs.readFileSync(filePath(), 'utf8');
        lastWritten = raw;
        const parsed = JSON.parse(raw);
        const groups = Array.isArray(parsed?.groups)
            ? parsed.groups.map(normalizeGroup).filter(Boolean)
            : [];
        state = { version: VERSION, groups };
    } catch {
        state = { version: VERSION, groups: [] };
    }
    return state;
}

function persist() {
    const current = load();
    const json = JSON.stringify(current, null, 2);
    lastWritten = json;
    try {
        fs.mkdirSync(path.dirname(filePath()), { recursive: true });
        fs.writeFileSync(filePath(), json, 'utf8');
    } catch (error) {
        console.error('Could not save groups:', error.message);
    }
}

function snapshot() {
    const current = load();
    return {
        groups: current.groups.map(group => ({
            ...group,
            memberAgentIds: group.memberAgentIds.slice(),
        })),
    };
}

function emitChange() {
    notify('groups-changed', snapshot());
}

function watch() {
    let timer = null;
    const settle = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            let text = '';
            try {
                text = fs.readFileSync(filePath(), 'utf8');
            } catch {
                return;
            }
            if (text === lastWritten) return;
            state = null;
            load();
            emitChange();
        }, 300);
    };
    try {
        fs.mkdirSync(path.dirname(filePath()), { recursive: true });
        const watcher = fs.watch(path.dirname(filePath()), (event, file) => {
            if (file && file !== path.basename(filePath())) return;
            settle();
        });
        watcher.on('error', () => {});
        return () => watcher.close();
    } catch {
        return () => {};
    }
}

function list() {
    return snapshot().groups;
}

function get(id) {
    const needle = clean(id, 80);
    if (!needle) return null;
    const found = load().groups.find(group => group.id === needle);
    return found ? { ...found, memberAgentIds: found.memberAgentIds.slice() } : null;
}

function create({ name = '', memberAgentIds = [], conversationId = '' } = {}, validAgentIds = null) {
    const current = load();
    if (current.groups.length >= MAX_GROUPS) {
        return { error: `You can keep up to ${MAX_GROUPS} group chats.` };
    }
    let members = normalizeMemberIds(memberAgentIds);
    if (validAgentIds instanceof Set) {
        members = members.filter(id => validAgentIds.has(id));
    }
    if (members.length < GROUP_MEMBER_MIN) {
        return { error: `Pick at least ${GROUP_MEMBER_MIN} bots for a group chat.` };
    }
    const now = Date.now();
    const record = {
        id: nextId('grp'),
        name: clean(name) || 'Group chat',
        memberAgentIds: members,
        conversationId: clean(conversationId, 120),
        createdAt: now,
        updatedAt: now,
    };
    current.groups.unshift(record);
    persist();
    emitChange();
    return { group: { ...record, memberAgentIds: record.memberAgentIds.slice() }, ...snapshot() };
}

function update({ id = '', name, memberAgentIds, conversationId } = {}, validAgentIds = null) {
    const current = load();
    const index = current.groups.findIndex(group => group.id === clean(id, 80));
    if (index < 0) return { error: 'Group not found.' };

    const existing = current.groups[index];
    let nextMembers = existing.memberAgentIds;
    if (memberAgentIds !== undefined) {
        nextMembers = normalizeMemberIds(memberAgentIds);
        if (validAgentIds instanceof Set) {
            nextMembers = nextMembers.filter(aid => validAgentIds.has(aid));
        }
        if (nextMembers.length < GROUP_MEMBER_MIN) {
            return { error: `Keep at least ${GROUP_MEMBER_MIN} bots in a group chat.` };
        }
    }

    const updated = {
        ...existing,
        name: name !== undefined ? (clean(name) || existing.name) : existing.name,
        memberAgentIds: nextMembers,
        conversationId: conversationId !== undefined ? clean(conversationId, 120) : existing.conversationId,
        updatedAt: Date.now(),
    };
    current.groups[index] = updated;
    persist();
    emitChange();
    return { group: { ...updated, memberAgentIds: updated.memberAgentIds.slice() }, ...snapshot() };
}

function remove(id) {
    const current = load();
    const needle = clean(id, 80);
    const index = current.groups.findIndex(group => group.id === needle);
    if (index < 0) return { removed: false, ...snapshot() };
    const [gone] = current.groups.splice(index, 1);
    persist();
    emitChange();
    return { removed: true, group: gone, ...snapshot() };
}

function pruneAgent(agentId) {
    const current = load();
    const needle = clean(agentId, 80);
    if (!needle) return false;
    let changed = false;
    const kept = [];
    for (const group of current.groups) {
        if (!group.memberAgentIds.includes(needle)) {
            kept.push(group);
            continue;
        }
        changed = true;
        const remaining = group.memberAgentIds.filter(id => id !== needle);
        if (remaining.length >= GROUP_MEMBER_MIN) {
            kept.push({ ...group, memberAgentIds: remaining, updatedAt: Date.now() });
        }
    }
    if (changed) {
        current.groups = kept;
        persist();
        emitChange();
    }
    return changed;
}

function resetForTests() {
    state = null;
    lastWritten = '';
}

module.exports = {
    setNotifier,
    watch,
    snapshot,
    list,
    get,
    create,
    update,
    remove,
    pruneAgent,
    resetForTests,
};
