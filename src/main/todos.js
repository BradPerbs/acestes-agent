/**
 * Each project's to-do list: short lines of text, ticked off or not.
 *
 * Kept per agent (a project in the UI) in one small JSON file of its own
 * beside the app's other stores, read once and written whole on each change
 * (through a temporary file, so a crash mid-write leaves the old list rather
 * than half of one). Deliberately small: text, done, and when it was added.
 */
const fs = require('fs');
const path = require('path');

const MAX_TEXT = 500;
const MAX_ITEMS = 500;

let file = null;
let cache = null;

/** Where the lists live. Set once by main; tests point it at a temp folder. */
function setPath(target) {
    file = target;
    cache = null;
}

function defaultPath() {
    // Required lazily, so the module loads in plain Node for the tests.
    const { app } = require('electron');
    return path.join(app.getPath('userData'), 'todos.json');
}

function load() {
    if (cache) return cache;
    if (!file) file = defaultPath();
    try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        cache = raw && typeof raw === 'object' && raw.lists && typeof raw.lists === 'object' ? raw : { lists: {} };
    } catch {
        cache = { lists: {} };
    }
    return cache;
}

function persist() {
    const data = JSON.stringify(load(), null, 2);
    const temp = `${file}.tmp`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(temp, data, 'utf8');
    fs.renameSync(temp, file);
}

function clean(text) {
    return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

function listOf(agentId) {
    const id = String(agentId || '');
    if (!id) return null;
    const lists = load().lists;
    if (!Array.isArray(lists[id])) lists[id] = [];
    return lists[id];
}

let counter = 0;
function nextId() {
    counter += 1;
    return `todo-${Date.now().toString(36)}-${counter.toString(36)}`;
}

/** One project's items, in the order they were added. */
function list(agentId) {
    const items = listOf(agentId);
    return items ? items.map(item => ({ ...item })) : [];
}

function add(agentId, text) {
    const items = listOf(agentId);
    const body = clean(text);
    if (!items || !body) return list(agentId);
    if (items.length >= MAX_ITEMS) return list(agentId);
    items.push({ id: nextId(), text: body, done: false, createdAt: Date.now() });
    persist();
    return list(agentId);
}

/** Tick, untick, or reword one item. An empty rewording is ignored. */
function update(agentId, id, patch = {}) {
    const items = listOf(agentId);
    const item = items?.find(entry => entry.id === id);
    if (!item) return list(agentId);
    if (typeof patch.done === 'boolean') item.done = patch.done;
    if (patch.text !== undefined) {
        const body = clean(patch.text);
        if (body) item.text = body;
    }
    persist();
    return list(agentId);
}

function remove(agentId, id) {
    const items = listOf(agentId);
    if (!items) return [];
    const at = items.findIndex(entry => entry.id === id);
    if (at >= 0) {
        items.splice(at, 1);
        persist();
    }
    return list(agentId);
}

/** Drop every ticked item. */
function clearDone(agentId) {
    const items = listOf(agentId);
    if (!items) return [];
    const kept = items.filter(item => !item.done);
    if (kept.length !== items.length) {
        load().lists[String(agentId)] = kept;
        persist();
    }
    return list(agentId);
}

/** A project deleted: its list goes with it. */
function forget(agentId) {
    const lists = load().lists;
    if (lists[String(agentId)]) {
        delete lists[String(agentId)];
        persist();
    }
}

module.exports = { setPath, list, add, update, remove, clearDone, forget };
