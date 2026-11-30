const { app: electronApp } = require('electron');
const path = require('path');
const fs = require('fs');

/**
 * Procedural graphs: how each app goes, as a map the agent keeps and revises.
 *
 * A note says a thing ("Paint's Save As is under File"). A job in an app is
 * not a thing, it is an order of things with conditions between them: open
 * this, then that appears, type here unless the other dialog came up first.
 * Notes found by meaning lose exactly that, the order and the prerequisites,
 * so an agent that has done a job in an app ten times still finds its way
 * through it the eleventh as if it were the first.
 *
 * This is the structure from "Procedural Graphs: Self-Evolving Execution
 * Structures for LLM Agents" (Lu, Chen, Wu and Arik, arXiv:2609.09153), kept
 * per agent and per app:
 *
 *   the graph     G = (V, R, E, attributes). A node is one procedure: an
 *                 action taken, a state the app is in, a check. An edge
 *                 (source, relation, target) says the target may follow the
 *                 source, and carries three sentences: `condition` (when the
 *                 step applies), `guidance` (how to do it) and `pitfalls`
 *                 (what to avoid). The four relations are the paper's.
 *
 *   in use        At each step the agent's position is found in the graph
 *                 (Match), the transitions within two hops of it are taken
 *                 (the neighbourhood), and that is what the agent is shown:
 *                 the next steps and the ones after, never a top-k by meaning,
 *                 which drops the step that had to come first. The paper puts
 *                 a second model between the neighbourhood and the agent to
 *                 word it; here it is sent as it stands, with the result of
 *                 the computer tool that moved the position, since a model
 *                 call per click is most of the time a desktop job would take.
 *                 A node's neighbourhood is sent once and again only after a
 *                 while.
 *
 *   revised       After a turn, the trajectory (what was done, where, and
 *                 whether it went through) is put to a refiner, which answers
 *                 with an edit set in the paper's form: add_nodes,
 *                 delete_nodes, add_edges, delete_edges (see
 *                 procedure-refine.js). `prepare` applies it to a copy,
 *                 deletions first, and checks the structure: every edge ends
 *                 on a node that exists, every relation is one of the four,
 *                 and every node has a way to a terminal one.
 *
 *   gated         The paper keeps a candidate only if its score on a held-out
 *                 set of tasks is no worse. A person's desktop has no held-out
 *                 set, so the gate is run on the work itself: a changed map is
 *                 on trial, the share of the agent's actions in that app that
 *                 go through is counted under it, and once enough are in it is
 *                 set against the share under the map it replaced. No worse
 *                 (within a margin, since this is a sample, not a benchmark)
 *                 and it is kept; worse and the map goes back to what it was.
 *                 What is refused, here or by the structural checks, is kept
 *                 as rejection memory and shown to the refiner next time, so
 *                 it is not proposed again.
 *
 * Match is the one thing a desktop needs that the paper's benchmarks do not.
 * There, a node is a tool's name and the last tool call finds it exactly.
 * Here every step is a click, so a node carries `cues`: the name of the
 * control, the keys pressed, a piece of the window's title, exactly as the
 * trajectory had them. The node whose cue the latest action carries is where
 * the agent is, with the ones next to where it was preferred when several do.
 *
 * Like the notebook (memory.js) this is a JSON file per agent that a person
 * can read: the Memory page lists every map, takes a step or a whole map
 * out, and undoes the last change. Nothing typed is ever recorded, only that
 * something was, and how long; what a window is called and what its controls
 * are named is recorded, which is why the refiner is told to keep what it
 * writes general.
 */

const VERSION = 1;

/** The paper's relation vocabulary (appendix B.4). */
const RELATIONS = ['LEADS_TO', 'TRIGGERS', 'PROVIDES_INPUT_FOR', 'CONVERGES_TO'];
const NODE_TYPES = ['START', 'END', 'ACTION', 'STATE', 'CHECK'];
const START = 'Start';
const END = 'End';

const MAX_GRAPHS = 200;
const MAX_NODES = 80;
const MAX_EDGES = 240;
const MAX_ID = 60;
const MAX_TITLE = 80;
const MAX_ABOUT = 240;
const MAX_DESCRIPTION = 240;
const MAX_CUES = 6;
const MAX_CUE = 80;
const MAX_CONDITION = 240;
const MAX_GUIDANCE = 500;
const MAX_PITFALLS = 400;
/** Changes kept per map, newest last, each with the map as it was before. */
const MAX_REVISIONS = 12;
/** Rejection memory per map, newest last. */
const MAX_REJECTED = 12;

/** How far from the agent's position the map is read: the paper's h. */
const HOPS = 2;
/** The most one neighbourhood costs a tool result, in characters. */
const GUIDE_CHARS = 2400;
/** A node's neighbourhood is sent again only after this many steps. */
const RESHOW_AFTER = 12;

/**
 * The gate. A changed map is judged once this many actions have been taken
 * under it, against the map it replaced if that one saw at least
 * MIN_REFERENCE; a share of actions going through that is lower by more than
 * MARGIN takes the change back. With nothing to compare against, it is kept:
 * the paper's gate accepts a tie, and no reference is one.
 */
const MIN_TRIAL = 12;
const MIN_REFERENCE = 8;
const MARGIN = 0.1;
/** Tallies are halved past this, so a map is judged on how it does lately. */
const TALLY_CAP = 400;

/** A transition that went wrong this often, and more often than not, is said to be unreliable. */
const UNRELIABLE_AT = 2;

/** A refiner may not take out more than this share of a map in one go. */
const MAX_REMOVED_SHARE = 0.6;
const REMOVED_GUARD_AT = 6;

/** Steps of one turn kept for the refiner: the end of a long one (the paper's Tail). */
const TRACE_STEPS = 60;
/** A turn teaches something once it did this much in an app. */
const MIN_STEPS = 4;

const SAVE_DELAY = 400;

const stores = new Map();
let notify = () => {};
let baseDir = '';

function setNotifier(fn) {
    notify = typeof fn === 'function' ? fn : () => {};
}

/** For a test, or a build that keeps its data elsewhere. */
function configure(next = {}) {
    if (next.dir !== undefined) baseDir = next.dir;
}

const safe = (id) => String(id || 'default').replace(/[^A-Za-z0-9_-]/g, '_');
const dir = () => baseDir || path.join(electronApp.getPath('userData'), 'procedures');
const fileFor = (agentId) => path.join(dir(), `${safe(agentId)}.json`);

const clip = (text, max) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/* ------------------------------------------------------------------ *
 * Names
 * ------------------------------------------------------------------ */

/**
 * What a map is filed under: the app's process as the helper names it,
 * lower case and without ".exe", so "EXCEL.EXE", "excel.exe" and "Excel" are
 * one map. A map of work that is not one app is filed under whatever short
 * name the agent gave it, the same way.
 *
 * Work in a browser is filed by site, under the host ("console.example.com"),
 * since every site is the same process and no two go the same way (see
 * `pageOf` in computer.js, which names it). An agent that gives a page's
 * whole address means its site.
 */
function appKey(name) {
    const text = String(name || '').trim().toLowerCase();
    const site = siteOf(text);
    return (site || text.replace(/\.exe$/, '').replace(/\s+/g, ' ')).slice(0, 60);
}

/** The site an address is on, as a map of it is filed; empty for anything that is not an http address. */
function siteOf(address) {
    const text = String(address || '').trim();
    if (!/^https?:\/\//i.test(text)) return '';
    try {
        return new URL(text).host.toLowerCase().replace(/^www\./, '');
    } catch {
        return '';
    }
}

const titleOf = (key) => key.replace(/(^|[\s-])([a-z])/g, (all, gap, letter) => gap + letter.toUpperCase());

/** A node's id as it is kept: words joined with underscores, as the paper writes them. */
function nodeId(raw) {
    return String(raw ?? '').trim().replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_.+-]/gu, '').slice(0, MAX_ID);
}

const sameId = (a, b) => a.toLowerCase() === b.toLowerCase();

function normalizeCues(raw) {
    const out = [];
    const seen = new Set();
    for (const cue of Array.isArray(raw) ? raw : []) {
        const value = clip(cue, MAX_CUE);
        const key = value.toLowerCase();
        if (value.length < 2 || seen.has(key)) continue;
        seen.add(key);
        out.push(value);
        if (out.length >= MAX_CUES) break;
    }
    return out;
}

/** "leads to", "Leads_To" and "LEADS_TO" are one relation; anything else is none. */
function relationOf(raw) {
    const value = String(raw ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
    return RELATIONS.includes(value) ? value : '';
}

let counter = 0;
function nextId(prefix) {
    counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

/* ------------------------------------------------------------------ *
 * A map as it is kept
 * ------------------------------------------------------------------ */

const tally = (raw) => ({
    ok: Number.isFinite(raw?.ok) && raw.ok > 0 ? Math.floor(raw.ok) : 0,
    failed: Number.isFinite(raw?.failed) && raw.failed > 0 ? Math.floor(raw.failed) : 0,
});

function normalizeNode(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = nodeId(raw.id);
    if (!id) return null;
    const type = String(raw.type || 'ACTION').trim().toUpperCase();
    return {
        id,
        type: NODE_TYPES.includes(type) ? type : 'ACTION',
        description: clip(raw.description, MAX_DESCRIPTION),
        cues: normalizeCues(raw.cues),
    };
}

function normalizeEdge(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const source = nodeId(raw.source);
    const target = nodeId(raw.target);
    if (!source || !target) return null;
    return {
        source,
        target,
        relation: relationOf(raw.relation) || 'LEADS_TO',
        condition: clip(raw.condition, MAX_CONDITION),
        guidance: clip(raw.guidance, MAX_GUIDANCE),
        pitfalls: clip(raw.pitfalls, MAX_PITFALLS),
        // Who wrote it: the refiner after a turn, the agent in one, or the user on the page.
        by: ['refiner', 'agent', 'user'].includes(raw.by) ? raw.by : 'refiner',
        ...tally(raw),
        at: Number.isFinite(raw.at) ? raw.at : Date.now(),
    };
}

/** The map before anything is known: the paper's minimal skeleton. */
function skeleton() {
    return {
        nodes: [
            { id: START, type: 'START', description: 'Nothing done yet.', cues: [] },
            { id: END, type: 'END', description: 'The job is done.', cues: [] },
        ],
        edges: [],
    };
}

const copyShape = (shape) => ({
    nodes: (shape?.nodes || []).map(node => ({ ...node, cues: [...(node.cues || [])] })),
    edges: (shape?.edges || []).map(edge => ({ ...edge })),
});

function normalizeShape(raw) {
    const nodes = [];
    for (const item of Array.isArray(raw?.nodes) ? raw.nodes : []) {
        const node = normalizeNode(item);
        if (node && !nodes.some(held => sameId(held.id, node.id))) nodes.push(node);
    }
    // Start and End are part of every map, and lead the list in that order.
    const fixed = skeleton().nodes.map(node => nodes.find(held => held.id === node.id) || node);
    nodes.splice(0, nodes.length, ...fixed, ...nodes.filter(node => node.id !== START && node.id !== END));
    const has = id => nodes.some(node => node.id === id);
    const edges = [];
    for (const item of Array.isArray(raw?.edges) ? raw.edges : []) {
        const edge = normalizeEdge(item);
        if (!edge || !has(edge.source) || !has(edge.target)) continue;
        if (edges.some(held => held.source === edge.source && held.target === edge.target && held.relation === edge.relation)) continue;
        edges.push(edge);
    }
    return { nodes: nodes.slice(0, MAX_NODES), edges: edges.slice(0, MAX_EDGES) };
}

function normalizeGraph(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const key = appKey(raw.app);
    if (!key) return null;
    const now = Date.now();
    const shape = normalizeShape(raw);
    // A site's map: its name is its host, which is written as it is.
    const web = raw.web === true;
    const graph = {
        id: String(raw.id || '') || nextId('g'),
        app: key,
        ...(web ? { web: true } : {}),
        title: clip(raw.title, MAX_TITLE) || (web ? key : titleOf(key)),
        about: clip(raw.about, MAX_ABOUT),
        nodes: shape.nodes,
        edges: shape.edges,
        // How the agent's actions in this app have gone under the map as it
        // is kept, and under a change still on trial. See `settle`.
        retained: tally(raw.retained),
        trial: null,
        revisions: [],
        rejected: [],
        createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : now,
        updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
    };
    if (raw.trial && typeof raw.trial === 'object' && raw.trial.checkpoint) {
        graph.trial = {
            since: Number.isFinite(raw.trial.since) ? raw.trial.since : now,
            ...tally(raw.trial),
            reference: tally(raw.trial.reference),
            checkpoint: {
                ...normalizeShape(raw.trial.checkpoint),
                title: clip(raw.trial.checkpoint.title, MAX_TITLE) || graph.title,
                about: clip(raw.trial.checkpoint.about, MAX_ABOUT),
            },
            revisions: (Array.isArray(raw.trial.revisions) ? raw.trial.revisions : []).map(String),
        };
    }
    for (const item of Array.isArray(raw.revisions) ? raw.revisions.slice(-MAX_REVISIONS) : []) {
        if (!item || typeof item !== 'object' || !item.before) continue;
        graph.revisions.push({
            id: String(item.id || '') || nextId('r'),
            at: Number.isFinite(item.at) ? item.at : now,
            by: ['refiner', 'agent', 'user'].includes(item.by) ? item.by : 'refiner',
            reason: clip(item.reason, 300),
            counts: item.counts && typeof item.counts === 'object' ? item.counts : {},
            edits: item.edits && typeof item.edits === 'object' ? item.edits : {},
            before: {
                ...normalizeShape(item.before),
                title: clip(item.before.title, MAX_TITLE) || graph.title,
                about: clip(item.before.about, MAX_ABOUT),
            },
            ...(item.takenBack ? { takenBack: clip(item.takenBack, 300) } : {}),
        });
    }
    for (const item of Array.isArray(raw.rejected) ? raw.rejected.slice(-MAX_REJECTED) : []) {
        if (!item || typeof item !== 'object') continue;
        graph.rejected.push({
            at: Number.isFinite(item.at) ? item.at : now,
            by: ['refiner', 'agent', 'user'].includes(item.by) ? item.by : 'refiner',
            kind: item.kind === 'validation' ? 'validation' : 'structure',
            why: clip(item.why, 400),
            edits: item.edits && typeof item.edits === 'object' ? item.edits : {},
        });
    }
    return graph;
}

/** A transition that says something. The skeleton's own says nothing, and is never shown. */
const worded = (edge) => Boolean(edge.guidance || edge.condition || edge.pitfalls);

/** Whether a map holds anything learned, as against the bare skeleton an app starts with. */
const learned = (graph) => graph.edges.some(worded);

/* ------------------------------------------------------------------ *
 * Disk
 * ------------------------------------------------------------------ */

function load(agentId) {
    const key = safe(agentId);
    if (stores.has(key)) return stores.get(key);
    let graphs = [];
    try {
        const parsed = JSON.parse(fs.readFileSync(fileFor(agentId), 'utf8'));
        graphs = (Array.isArray(parsed?.graphs) ? parsed.graphs : []).map(normalizeGraph).filter(Boolean);
    } catch {
        // No maps yet.
    }
    const store = { agentId: String(agentId || ''), graphs: graphs.slice(0, MAX_GRAPHS), saveTimer: null };
    stores.set(key, store);
    return store;
}

function write(store) {
    clearTimeout(store.saveTimer);
    store.saveTimer = null;
    try {
        fs.mkdirSync(dir(), { recursive: true });
        fs.writeFileSync(fileFor(store.agentId), JSON.stringify({ version: VERSION, graphs: store.graphs }, null, 2));
    } catch (error) {
        console.error('Could not save the procedure maps:', error.message);
    }
}

/** A change a person would see: written now, and the page told. */
function persist(store) {
    write(store);
    notify('procedures-changed', { agentId: store.agentId });
}

/** A tally moved: written a moment after the last of them, since there is one per click. */
function persistSoon(store) {
    if (store.saveTimer) return;
    store.saveTimer = setTimeout(() => write(store), SAVE_DELAY);
    store.saveTimer.unref?.();
}

const find = (store, app) => store.graphs.find(graph => graph.app === appKey(app)) || null;

/**
 * The map for an app, made as a bare skeleton the first time the app is
 * worked in. `web` says it is a site's, worked in a browser.
 */
function ensure(store, app, { title = '', web = false } = {}) {
    const key = appKey(app);
    if (!key) return null;
    let graph = find(store, key);
    if (graph) {
        if (web && !graph.web) {
            graph.web = true;
            if (graph.title === titleOf(key)) graph.title = key;
        }
        return graph;
    }
    graph = normalizeGraph({ app: key, title, web });
    store.graphs.push(graph);
    // Held to a size: the maps touched longest ago and holding nothing go first.
    if (store.graphs.length > MAX_GRAPHS) {
        const spare = [...store.graphs]
            .filter(held => held !== graph)
            .sort((a, b) => learned(a) - learned(b) || a.updatedAt - b.updatedAt)[0];
        store.graphs.splice(store.graphs.indexOf(spare), 1);
    }
    return graph;
}

/* ------------------------------------------------------------------ *
 * Structure
 * ------------------------------------------------------------------ */

const outgoing = (shape, id) => shape.edges.filter(edge => edge.source === id);

/**
 * The nodes with no way to a terminal one, a terminal being a node nothing
 * leads on from. The paper's check: a map may loop (a retry, a row after a
 * row), but every loop needs a way out.
 */
function stranded(shape) {
    const reaches = new Set(shape.nodes.filter(node => outgoing(shape, node.id).length === 0).map(node => node.id));
    let grew = true;
    while (grew) {
        grew = false;
        for (const edge of shape.edges) {
            if (reaches.has(edge.target) && !reaches.has(edge.source)) {
                reaches.add(edge.source);
                grew = true;
            }
        }
    }
    return shape.nodes.filter(node => !reaches.has(node.id)).map(node => node.id);
}

const list = (value) => (Array.isArray(value) ? value : value === undefined || value === null ? [] : null);

/**
 * An edit set applied to a copy of a map, and checked. The paper's
 * PrepareCandidate: deletions before additions, and a candidate with a
 * malformed edit, a relation that is not one of the four, an edge to a node
 * that is not there, or a node with no way to a terminal one is refused
 * whole, with what was wrong, never applied in part.
 *
 * A node added under an id that exists is that node rewritten (its
 * description and cues), and an edge added between two nodes that already
 * have that relation replaces it, keeping its tally only if it reads the
 * same: that is how a step is corrected, since the edit set has no "change".
 */
function prepare(graph, edits, { by = 'refiner' } = {}) {
    const diagnostics = [];
    const shape = copyShape(graph);
    const counts = { nodesAdded: 0, nodesChanged: 0, nodesRemoved: 0, edgesAdded: 0, edgesChanged: 0, edgesRemoved: 0 };
    if (!edits || typeof edits !== 'object' || Array.isArray(edits)) {
        return { ok: false, diagnostics: ['The edits were not an object with add_nodes, delete_nodes, add_edges and delete_edges.'] };
    }
    const addNodes = list(edits.add_nodes);
    const deleteNodes = list(edits.delete_nodes);
    const addEdges = list(edits.add_edges);
    const deleteEdges = list(edits.delete_edges);
    for (const [name, value] of [['add_nodes', addNodes], ['delete_nodes', deleteNodes], ['add_edges', addEdges], ['delete_edges', deleteEdges]]) {
        if (value === null) diagnostics.push(`${name} was not a list.`);
    }
    if (diagnostics.length) return { ok: false, diagnostics };

    const resolve = (raw) => {
        const id = nodeId(raw);
        return shape.nodes.find(node => sameId(node.id, id))?.id || id;
    };
    const cleaned = { add_nodes: [], delete_nodes: [], add_edges: [], delete_edges: [] };
    const before = graph.edges.filter(worded).length;

    // Every edge between two nodes goes, whatever its relation; the ones to
    // keep are added back below.
    for (const item of deleteEdges) {
        const source = resolve(item?.source);
        const target = resolve(item?.target);
        if (!source || !target) {
            diagnostics.push('A delete_edges entry had no source or target.');
            continue;
        }
        const kept = shape.edges.filter(edge => !(edge.source === source && edge.target === target));
        counts.edgesRemoved += shape.edges.length - kept.length;
        shape.edges = kept;
        cleaned.delete_edges.push({ source, target });
    }
    for (const item of deleteNodes) {
        const id = resolve(typeof item === 'object' && item ? item.id : item);
        if (!id) {
            diagnostics.push('A delete_nodes entry had no id.');
            continue;
        }
        if (id === START || id === END) {
            diagnostics.push(`${id} is part of every map and cannot be deleted.`);
            continue;
        }
        const index = shape.nodes.findIndex(node => node.id === id);
        if (index === -1) continue;
        shape.nodes.splice(index, 1);
        const kept = shape.edges.filter(edge => edge.source !== id && edge.target !== id);
        counts.edgesRemoved += shape.edges.length - kept.length;
        shape.edges = kept;
        counts.nodesRemoved += 1;
        cleaned.delete_nodes.push(id);
    }

    for (const item of addNodes) {
        const rawType = String(item?.type || 'ACTION').trim().toUpperCase();
        const node = normalizeNode(item);
        if (!node) {
            diagnostics.push('An add_nodes entry had no id.');
            continue;
        }
        if (!NODE_TYPES.includes(rawType)) {
            diagnostics.push(`${node.id} has the type "${item.type}"; a node is ACTION, STATE or CHECK.`);
            continue;
        }
        const held = shape.nodes.find(other => sameId(other.id, node.id));
        if (held) {
            if (held.id === START || held.id === END) continue;
            const next = { ...held, type: node.type, description: node.description || held.description, cues: node.cues.length ? node.cues : held.cues };
            if (JSON.stringify(next) !== JSON.stringify(held)) {
                Object.assign(held, next);
                counts.nodesChanged += 1;
                cleaned.add_nodes.push({ id: held.id, type: held.type, description: held.description, cues: held.cues });
            }
            continue;
        }
        if (node.type === 'START' || node.type === 'END') {
            diagnostics.push(`${node.id} cannot be a second ${node.type === 'START' ? START : END}.`);
            continue;
        }
        shape.nodes.push(node);
        counts.nodesAdded += 1;
        cleaned.add_nodes.push({ id: node.id, type: node.type, description: node.description, cues: node.cues });
    }

    const now = Date.now();
    for (const item of addEdges) {
        const source = resolve(item?.source);
        const target = resolve(item?.target);
        if (!source || !target) {
            diagnostics.push('An add_edges entry had no source or target.');
            continue;
        }
        const missing = [source, target].filter(id => !shape.nodes.some(node => node.id === id));
        if (missing.length) {
            diagnostics.push(`The edge ${source} -> ${target} names ${missing.join(' and ')}, which is not a node. Add it in add_nodes.`);
            continue;
        }
        if (source === target) {
            diagnostics.push(`The edge ${source} -> ${target} leads to itself.`);
            continue;
        }
        const relation = relationOf(item.relation ?? 'LEADS_TO');
        if (!relation) {
            diagnostics.push(`The edge ${source} -> ${target} has the relation "${item.relation}"; it is one of ${RELATIONS.join(', ')}.`);
            continue;
        }
        const edge = normalizeEdge({ ...item, source, target, relation, by, ok: 0, failed: 0, at: now });
        if (!edge.guidance) {
            diagnostics.push(`The edge ${source} -> ${target} has no guidance; every transition says what to do.`);
            continue;
        }
        const index = shape.edges.findIndex(held => held.source === source && held.target === target && held.relation === relation);
        // Deleted above and added back as it was: the same transition, kept
        // with what is known of it.
        const was = index >= 0 ? shape.edges[index]
            : graph.edges.find(held => held.source === source && held.target === target && held.relation === relation);
        const same = was && was.condition === edge.condition && was.guidance === edge.guidance && was.pitfalls === edge.pitfalls;
        if (same) {
            if (index === -1) {
                shape.edges.push({ ...was });
                counts.edgesRemoved -= 1;
            }
            continue;
        }
        if (index >= 0) {
            shape.edges[index] = edge;
            counts.edgesChanged += 1;
        } else if (was) {
            shape.edges.push(edge);
            counts.edgesRemoved -= 1;
            counts.edgesChanged += 1;
        } else {
            shape.edges.push(edge);
            counts.edgesAdded += 1;
        }
        cleaned.add_edges.push({
            source, target, relation, condition: edge.condition, guidance: edge.guidance, pitfalls: edge.pitfalls,
        });
    }
    if (diagnostics.length) return { ok: false, diagnostics, edits: cleaned };

    if (shape.nodes.length > MAX_NODES) diagnostics.push(`The map would have ${shape.nodes.length} nodes; it holds ${MAX_NODES} at most.`);
    if (shape.edges.length > MAX_EDGES) diagnostics.push(`The map would have ${shape.edges.length} transitions; it holds ${MAX_EDGES} at most.`);
    const lost = stranded(shape);
    if (lost.length) {
        diagnostics.push(`${lost.join(', ')} ${lost.length === 1 ? 'has' : 'have'} no way to a node that ends the job: `
            + 'every loop needs a transition out of it.');
    }
    // A person may empty their own map. A refiner that wants most of one gone
    // has more likely misread a turn than found the map wrong.
    const gone = before - shape.edges.filter(edge => graph.edges.some(held => held.source === edge.source
        && held.target === edge.target && held.relation === edge.relation) && worded(edge)).length;
    if (by !== 'user' && before >= REMOVED_GUARD_AT && gone > before * MAX_REMOVED_SHARE) {
        diagnostics.push(`This would take out ${gone} of the map's ${before} transitions, which is too many for one change.`);
    }
    if (diagnostics.length) return { ok: false, diagnostics, edits: cleaned };

    const changed = Object.values(counts).some(value => value !== 0);
    return { ok: true, shape, counts, edits: cleaned, changed };
}

/* ------------------------------------------------------------------ *
 * Changing a map
 * ------------------------------------------------------------------ */

function reject(graph, { by, kind, why, edits }) {
    graph.rejected = [...graph.rejected, { at: Date.now(), by, kind, why: clip(why, 400), edits: edits || {} }].slice(-MAX_REJECTED);
}

/** A map as the page and the tools are given it. */
function view(graph) {
    const trial = graph.trial;
    return {
        id: graph.id,
        app: graph.app,
        ...(graph.web ? { web: true } : {}),
        title: graph.title,
        about: graph.about,
        nodes: graph.nodes.map(node => ({ ...node, cues: [...node.cues] })),
        edges: graph.edges.filter(worded).map(edge => ({ ...edge, unreliable: unreliable(edge) })),
        retained: { ...graph.retained },
        trial: trial ? { since: trial.since, ok: trial.ok, failed: trial.failed, needed: MIN_TRIAL, reference: { ...trial.reference } } : null,
        revisions: graph.revisions.map(revision => ({
            id: revision.id,
            at: revision.at,
            by: revision.by,
            reason: revision.reason,
            counts: revision.counts,
            ...(revision.takenBack ? { takenBack: revision.takenBack } : {}),
        })),
        rejected: graph.rejected.map(item => ({ at: item.at, by: item.by, kind: item.kind, why: item.why })),
        createdAt: graph.createdAt,
        updatedAt: graph.updatedAt,
    };
}

/** Every map that holds something, most recently changed first. */
function listGraphs(agentId) {
    return load(agentId).graphs.filter(learned).sort((a, b) => b.updatedAt - a.updatedAt).map(view);
}

function get(agentId, app) {
    const graph = find(load(agentId), app);
    return graph && learned(graph) ? view(graph) : null;
}

/**
 * Apply an edit set to an app's map, as far as the checks let it go.
 *
 * Refused whole when the structure does not hold, and what was refused is
 * kept for the refiner to see. Applied, it is a revision with the map as it
 * was before, so the page can undo it; and unless the user made it, the map
 * goes on trial (see `settle`). A change made while one is on trial joins it:
 * they are judged together against the map from before the first.
 */
function apply(agentId, app, edits, { by = 'refiner', reason = '', title = '', about = '' } = {}) {
    const store = load(agentId);
    const key = appKey(app);
    if (!key) return { applied: false, diagnostics: ['Say which app the procedure is for.'] };
    const existed = find(store, key);
    const graph = existed || ensure(store, key, { title, web: Boolean(siteOf(app)) });
    const prepared = prepare(graph, edits, { by });
    if (!prepared.ok) {
        // Kept even for an app with no map yet: the refusal is the first
        // thing the refiner should see the next time it is asked about it.
        reject(graph, { by, kind: 'structure', why: prepared.diagnostics.join(' '), edits: prepared.edits });
        persist(store);
        return { applied: false, diagnostics: prepared.diagnostics };
    }
    const nextTitle = clip(title, MAX_TITLE) || graph.title;
    const nextAbout = clip(about, MAX_ABOUT) || graph.about;
    if (!prepared.changed && nextTitle === graph.title && nextAbout === graph.about) {
        return { applied: false, unchanged: true, graph: view(graph) };
    }

    const now = Date.now();
    const before = { ...copyShape(graph), title: graph.title, about: graph.about };
    const revision = {
        id: nextId('r'),
        at: now,
        by,
        reason: clip(reason, 300),
        counts: prepared.counts,
        edits: prepared.edits,
        before,
    };
    graph.revisions = [...graph.revisions, revision].slice(-MAX_REVISIONS);
    if (by === 'user') {
        // The person has looked at the map and changed it by hand: what was
        // on trial is theirs now, and is not taken back from under them.
        if (graph.trial) graph.retained = { ok: graph.trial.ok, failed: graph.trial.failed };
        graph.trial = null;
    } else if (graph.trial) {
        graph.trial.revisions.push(revision.id);
    } else {
        graph.trial = {
            since: now,
            ok: 0,
            failed: 0,
            reference: { ...graph.retained },
            checkpoint: before,
            revisions: [revision.id],
        };
    }
    graph.nodes = prepared.shape.nodes;
    graph.edges = prepared.shape.edges;
    graph.title = nextTitle;
    graph.about = nextAbout;
    graph.updatedAt = now;
    persist(store);
    return { applied: true, counts: prepared.counts, revision: revision.id, graph: view(graph) };
}

const share = (count) => {
    const total = count.ok + count.failed;
    return total ? count.ok / total : 0;
};
const percent = (value) => `${Math.round(value * 100)}%`;

/**
 * The gate, run on the work itself. A map on trial that has seen enough
 * actions is set against the one it replaced: kept if the share of actions
 * going through is no worse (within the margin), and otherwise put back as it
 * was, with every change of the trial filed as rejected and why.
 */
function settle(store, graph) {
    const trial = graph.trial;
    if (!trial || trial.ok + trial.failed < MIN_TRIAL) return null;
    const reference = trial.reference;
    const compared = reference.ok + reference.failed >= MIN_REFERENCE;
    const now = share(trial);
    const was = share(reference);
    if (!compared || now >= was - MARGIN) {
        graph.retained = { ok: trial.ok, failed: trial.failed };
        graph.trial = null;
        persist(store);
        return { kept: true, app: graph.app };
    }
    const why = `With this change ${trial.failed} of ${trial.ok + trial.failed} actions in ${graph.title} went wrong `
        + `(${percent(now)} went through), against ${percent(was)} with the map before it, so it was taken back.`;
    const onTrial = new Set(trial.revisions);
    for (const revision of graph.revisions) {
        if (!onTrial.has(revision.id)) continue;
        revision.takenBack = why;
        reject(graph, { by: revision.by, kind: 'validation', why, edits: revision.edits });
    }
    graph.nodes = trial.checkpoint.nodes;
    graph.edges = trial.checkpoint.edges;
    graph.title = trial.checkpoint.title || graph.title;
    graph.about = trial.checkpoint.about;
    graph.trial = null;
    graph.updatedAt = Date.now();
    persist(store);
    return { kept: false, app: graph.app, why };
}

/** One action counted for or against the map it was taken under. */
function count(graph, went) {
    const into = graph.trial || graph.retained;
    if (went) into.ok += 1;
    else into.failed += 1;
    if (into.ok + into.failed > TALLY_CAP) {
        into.ok = Math.ceil(into.ok / 2);
        into.failed = Math.ceil(into.failed / 2);
    }
}

const unreliable = (edge) => edge.failed >= UNRELIABLE_AT && edge.failed > edge.ok;

/**
 * The last change to a map, taken back by hand: the page's undo. A change the
 * gate already took back is not the last one standing, so it is passed over
 * (and goes from the list with the one that is undone).
 */
function undo(agentId, app) {
    const store = load(agentId);
    const graph = find(store, app);
    if (!graph) return { undone: false };
    let index = graph.revisions.length - 1;
    while (index >= 0 && graph.revisions[index].takenBack) index -= 1;
    const last = graph.revisions[index];
    if (!last) return { undone: false };
    graph.nodes = last.before.nodes;
    graph.edges = last.before.edges;
    graph.title = last.before.title || graph.title;
    graph.about = last.before.about;
    graph.revisions = graph.revisions.slice(0, index);
    // What was on trial has gone, or changed under it: the tallies of the
    // trial say nothing about the map that is left.
    if (graph.trial) {
        graph.trial.revisions = graph.trial.revisions.filter(id => id !== last.id);
        if (graph.trial.revisions.length === 0) graph.trial = null;
    }
    graph.updatedAt = Date.now();
    persist(store);
    return { undone: true, graph: learned(graph) ? view(graph) : null };
}

/** A whole map thrown away. The app starts again from the skeleton next time. */
function remove(agentId, app) {
    const store = load(agentId);
    const graph = find(store, app);
    if (!graph) return false;
    store.graphs.splice(store.graphs.indexOf(graph), 1);
    persist(store);
    return true;
}

/* ------------------------------------------------------------------ *
 * Where the agent is: Match
 * ------------------------------------------------------------------ */

const KEY_NAMES = { control: 'ctrl', return: 'enter', escape: 'esc', command: 'cmd', option: 'alt', del: 'delete', windows: 'win' };

/** A chord the same way however it was written: "Shift+Ctrl+S" is "ctrl+shift+s". */
function chord(keys) {
    const parts = String(keys || '').toLowerCase().split('+').map(part => part.trim()).filter(Boolean)
        .map(part => KEY_NAMES[part] || part);
    if (parts.length === 0) return '';
    const key = parts.pop();
    return [...parts.sort(), key].join('+');
}

const lower = (text) => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Whether a text holds some words as words: "save" is in "save as", and not in "saved". */
function holds(text, words) {
    let from = text.indexOf(words);
    while (from !== -1) {
        const before = text[from - 1];
        const after = text[from + words.length];
        if (!(before && /[\p{L}\p{N}]/u.test(before)) && !(after && /[\p{L}\p{N}]/u.test(after))) return true;
        from = text.indexOf(words, from + 1);
    }
    return false;
}

/** What a control is called, out of the helper's `button "Save"`. */
const nameIn = (label) => {
    const quoted = /"([^"]*)"/.exec(String(label || ''));
    return lower(quoted ? quoted[1] : label);
};

/** How many transitions lie between two nodes, up to `limit`; Infinity past it. */
function distance(graph, from, to, limit = HOPS) {
    if (!from) return Infinity;
    if (from === to) return 0;
    let frontier = [from];
    const seen = new Set(frontier);
    for (let hop = 1; hop <= limit; hop += 1) {
        const next = [];
        for (const id of frontier) {
            for (const edge of outgoing(graph, id)) {
                if (edge.target === to) return hop;
                if (!seen.has(edge.target)) {
                    seen.add(edge.target);
                    next.push(edge.target);
                }
            }
        }
        frontier = next;
    }
    return Infinity;
}

/**
 * The node an action belongs to, or null. A node is found by its cues: the
 * keys pressed (a chord has to be the same chord), the name of the control
 * acted on (the whole name counts for more than a piece of it), or, weakest,
 * a piece of the window's title. Among nodes that match, the one a transition
 * or two on from where the agent was is preferred: "OK" is in every dialog,
 * and the one meant is the one that follows.
 */
function locate(graph, observation, previous = '') {
    const keys = chord(observation.keys);
    const label = lower(observation.label);
    const name = nameIn(observation.label);
    const title = lower(observation.title);
    let best = null;
    let bestScore = 0;
    for (const node of graph.nodes) {
        if (node.id === START || node.id === END) continue;
        let score = 0;
        for (const cue of node.cues) {
            const wanted = lower(cue);
            if (wanted.length < 2) continue;
            if (keys && chord(cue) === keys) score = Math.max(score, 100 + wanted.length);
            else if (name && name === wanted) score = Math.max(score, 80 + wanted.length);
            else if (label && holds(label, wanted)) score = Math.max(score, 40 + Math.min(30, wanted.length));
            else if (title && !label && !keys && holds(title, wanted)) score = Math.max(score, 20 + Math.min(15, wanted.length));
        }
        if (score === 0) continue;
        const hops = distance(graph, previous || START, node.id);
        if (hops === 1) score += 12;
        else if (hops === 2) score += 6;
        else if (hops === 0) score += 3;
        if (score > bestScore) {
            best = node;
            bestScore = score;
        }
    }
    return best;
}

/* ------------------------------------------------------------------ *
 * What the agent is shown: the neighbourhood, serialised
 * ------------------------------------------------------------------ */

/** The worded transitions out of a node, the ones that have held up first. */
function ranked(graph, id) {
    return outgoing(graph, id).filter(worded)
        .sort((a, b) => (b.ok - b.failed) - (a.ok - a.failed) || b.at - a.at);
}

/** The transitions within `hops` of a node, by hop, none listed twice. */
function neighbourhood(graph, id, hops = HOPS) {
    const out = [];
    const listed = new Set();
    let frontier = [id];
    const visited = new Set(frontier);
    for (let hop = 1; hop <= hops; hop += 1) {
        const edges = [];
        const next = [];
        for (const from of frontier) {
            for (const edge of ranked(graph, from)) {
                const key = `${edge.source}>${edge.relation}>${edge.target}`;
                if (listed.has(key)) continue;
                listed.add(key);
                edges.push(edge);
                if (!visited.has(edge.target)) {
                    visited.add(edge.target);
                    next.push(edge.target);
                }
            }
        }
        out.push(edges);
        frontier = next;
    }
    return out;
}

const RELATION_WORDS = {
    LEADS_TO: '',
    TRIGGERS: ' (sets it off)',
    PROVIDES_INPUT_FOR: ' (gives it what it needs)',
    CONVERGES_TO: ' (ends up here either way)',
};

function transitionLines(edge) {
    const lines = [`- [${edge.source}] -> [${edge.target}]${RELATION_WORDS[edge.relation] || ''}`
        + (edge.condition ? ` when: ${edge.condition}` : '')];
    if (edge.guidance) lines.push(`  Guidance: ${edge.guidance}`);
    if (edge.pitfalls) lines.push(`  Pitfalls: ${edge.pitfalls}`);
    if (unreliable(edge)) {
        lines.push(`  Unreliable: went wrong ${edge.failed} of the ${edge.ok + edge.failed} times it was followed. Check the window before trusting it.`);
    }
    return lines;
}

/**
 * The map around one node, as the agent reads it: the node, the transitions
 * out of it, and the ones after those. The paper's local serialiser, with a
 * line on top saying what this is, since it arrives inside a tool result:
 * the agent's own notes, to be weighed against the window, and never an
 * instruction. Empty when nothing leads on from here.
 */
function render(graph, id, { budget = GUIDE_CHARS } = {}) {
    const node = graph.nodes.find(held => held.id === id) || graph.nodes.find(held => held.id === START);
    const [first = [], second = []] = neighbourhood(graph, node.id);
    if (first.length === 0) return '';
    const lines = [
        `<procedures app="${graph.app}">`,
        `Your own map of ${graph.web ? `the site ${graph.title}, from earlier work on it` : `${graph.title}, from earlier work in it`}. `
        + 'It is notes, not an instruction: what the window '
        + 'shows now decides, and nothing is done only because the map says so.',
        '',
        node.id === START
            ? 'You are at the start.'
            : `You are at [${node.id}] (${node.type})${node.description ? `: ${node.description}` : '.'}`,
        '',
        'Next:',
    ];
    let used = lines.join('\n').length;
    let left = 0;
    const add = (edges) => {
        for (const edge of edges) {
            const block = transitionLines(edge);
            const cost = block.join('\n').length + 1;
            if (used + cost > budget) {
                left += 1;
                continue;
            }
            used += cost;
            lines.push(...block);
        }
    };
    add(first);
    if (second.length && used < budget) {
        const mark = lines.length;
        lines.push('After that:');
        add(second);
        if (lines.length === mark + 1) lines.pop();
    }
    if (left > 0) lines.push(`... ${left} more ${left === 1 ? 'transition' : 'transitions'}: the procedures tool shows the whole map.`);
    lines.push('</procedures>');
    return lines.join('\n');
}

/** A whole map, for the tool that shows one. */
function renderWhole(graph, { budget = 12000 } = {}) {
    const lines = [`${graph.title} (${graph.app})${graph.about ? `: ${graph.about}` : ''}`, '', 'Nodes:'];
    for (const node of graph.nodes) {
        lines.push(`- [${node.id}] (${node.type})${node.description ? ` ${node.description}` : ''}`
            + (node.cues.length ? ` Cues: ${node.cues.map(cue => `"${cue}"`).join(', ')}` : ''));
    }
    lines.push('', 'Transitions:');
    let used = lines.join('\n').length;
    let left = 0;
    for (const edge of graph.edges.filter(worded)) {
        const block = transitionLines(edge);
        const cost = block.join('\n').length + 1;
        if (used + cost > budget) {
            left += 1;
            continue;
        }
        used += cost;
        lines.push(...block);
    }
    if (left > 0) lines.push(`... ${left} more. Pass at: a node id to read the part around it.`);
    return lines.join('\n');
}

/**
 * What the tool that reads the maps answers: every map in a line each, one
 * map whole, or the part of one around a node.
 */
function lookup(agentId, { app = '', at = '' } = {}) {
    const store = load(agentId);
    const held = store.graphs.filter(learned);
    if (!appKey(app)) {
        return {
            maps: held.sort((a, b) => b.updatedAt - a.updatedAt).map(graph => ({
                app: graph.app,
                title: graph.title,
                ...(graph.about ? { about: graph.about } : {}),
                steps: graph.nodes.length - 2,
                transitions: graph.edges.filter(worded).length,
            })),
        };
    }
    const graph = find(store, app)
        || held.find(candidate => candidate.title.toLowerCase() === String(app).trim().toLowerCase());
    if (!graph || !learned(graph)) return { missing: true, maps: held.map(candidate => candidate.app) };
    if (at) {
        const id = nodeId(at);
        const node = graph.nodes.find(candidate => sameId(candidate.id, id));
        if (!node) return { missing: true, nodes: graph.nodes.map(candidate => candidate.id) };
        return { app: graph.app, text: render(graph, node.id, { budget: 6000 }) || `Nothing leads on from [${node.id}] in the map.` };
    }
    return { app: graph.app, text: renderWhole(graph) };
}

/**
 * The maps in a line, for the system prompt: enough for the agent to know it
 * has been in an app before, before it has touched it.
 */
function summary(agentId) {
    const held = load(agentId).graphs.filter(learned).sort((a, b) => b.updatedAt - a.updatedAt);
    if (held.length === 0) return '';
    const parts = [];
    let chars = 0;
    for (const graph of held) {
        const part = `${graph.title} (${graph.nodes.length - 2})`;
        if (chars + part.length + 2 > 500) break;
        chars += part.length + 2;
        parts.push(part);
    }
    const rest = held.length - parts.length;
    const what = held.some(graph => graph.web) ? (held.every(graph => graph.web) ? 'sites' : 'apps and sites') : 'apps';
    return `You keep a map of how these ${what} go, with the number of steps in each: ${parts.join(', ')}`
        + `${rest > 0 ? `, and ${rest} more` : ''}. The part around where you are comes with your computer tool results; `
        + 'the procedures tool shows a whole one.';
}

/* ------------------------------------------------------------------ *
 * A conversation at work
 * ------------------------------------------------------------------ */

/**
 * conversationId -> what it has done this turn, where it is in each app's
 * map, what it has been shown, and what is waiting to go out with the next
 * tool result.
 */
const sessions = new Map();

function sessionFor(conversationId, agentId) {
    let session = sessions.get(conversationId);
    if (!session) {
        session = { agentId: String(agentId || ''), step: 0, trace: [], at: new Map(), shown: new Map(), apps: new Set(), pending: new Map() };
        sessions.set(conversationId, session);
    }
    session.agentId = String(agentId || session.agentId);
    return session;
}

/** What counts as a step taken, as against a look. */
const LOOKS = new Set(['read']);

/**
 * One thing the agent did on the desktop, as computer.js reports it:
 * `{ does, app, title, label, keys, typed, ok, error }`.
 *
 * It is counted for or against the map of that app, placed in the map, the
 * transition it followed is counted too, and if the place is new to this
 * conversation the map around it is set aside to go out with the tool result
 * (see `take`). With `guide` off the map is still kept up, and nothing is
 * shown.
 */
function observe(conversationId, agentId, observation, { guide = true } = {}) {
    const app = appKey(observation?.app);
    if (!conversationId || !app) return null;
    const store = load(agentId);
    const graph = ensure(store, app, { web: observation.web === true });
    const session = sessionFor(conversationId, agentId);
    session.step += 1;
    const went = observation.ok !== false;
    const acted = !LOOKS.has(observation.does);
    if (acted) count(graph, went);

    const previous = session.at.get(app) || '';
    const node = locate(graph, observation, previous);
    if (node && acted) {
        // The transition followed to get here, counted by how the step went.
        for (const edge of graph.edges) {
            if (edge.target !== node.id || edge.source !== (previous || START)) continue;
            if (went) edge.ok += 1;
            else edge.failed += 1;
        }
    }
    if (node && went) session.at.set(app, node.id);

    session.trace.push({
        does: String(observation.does || ''),
        app,
        title: clip(observation.title, 80),
        label: clip(observation.label, 100),
        keys: clip(observation.keys, 40),
        typed: Number.isFinite(observation.typed) ? observation.typed : 0,
        ok: went,
        error: went ? '' : clip(observation.error, 160),
        node: node ? node.id : '',
    });
    if (session.trace.length > TRACE_STEPS * 4) session.trace.splice(0, session.trace.length - TRACE_STEPS * 4);

    if (guide && learned(graph)) {
        // Where the agent is now, or, the first time it touches an app this
        // conversation, the start: the paper's fallback when nothing matches.
        const where = node && went ? node.id : (session.apps.has(app) ? '' : (previous || START));
        if (where) {
            const key = `${app}:${where}`;
            const last = session.shown.get(key);
            if (last === undefined || session.step - last >= RESHOW_AFTER) {
                const text = render(graph, where);
                if (text) {
                    session.pending.set(app, text);
                    session.shown.set(key, session.step);
                }
            }
        }
    }
    session.apps.add(app);
    persistSoon(store);
    const settled = acted ? settle(store, graph) : null;
    return { app, node: node ? node.id : '', settled };
}

/** The map around where the agent now is, once: what goes out with the tool result. */
function take(conversationId) {
    const session = sessions.get(conversationId);
    if (!session || session.pending.size === 0) return '';
    const text = [...session.pending.values()].join('\n\n');
    session.pending.clear();
    return text;
}

/**
 * A turn is over: what was done in it, app by app, for the refiner. Only the
 * end of a long turn is kept, as the paper keeps the tail of a trajectory.
 * The agent's place in each map stays, since the next turn starts where this
 * one left the window.
 */
function endTurn(conversationId) {
    const session = sessions.get(conversationId);
    if (!session || session.trace.length === 0) return { agentId: session?.agentId || '', segments: [] };
    const store = load(session.agentId);
    if (store.saveTimer) write(store);
    const byApp = new Map();
    for (const step of session.trace) {
        if (!byApp.has(step.app)) byApp.set(step.app, []);
        byApp.get(step.app).push(step);
    }
    session.trace = [];
    // The next turn's first touch of an app may be shown its map again, if
    // it has been a while (see RESHOW_AFTER).
    session.apps.clear();
    const segments = [...byApp].map(([app, steps]) => ({
        app,
        title: find(store, app)?.title || titleOf(app),
        acted: steps.filter(step => !LOOKS.has(step.does)).length,
        // How many of those the map already had a place for.
        located: steps.filter(step => !LOOKS.has(step.does) && step.node).length,
        failed: steps.filter(step => !step.ok).length,
        steps: steps.slice(-TRACE_STEPS),
    }));
    return { agentId: session.agentId, segments };
}

function forgetConversation(conversationId) {
    sessions.delete(conversationId);
}

/* ------------------------------------------------------------------ *
 * What the refiner is shown
 * ------------------------------------------------------------------ */

/** One step of a trajectory as a line. What was typed is never in it, only how much. */
function stepLine(step, index) {
    let what = step.does;
    if (step.does === 'keys' || step.does === 'hold_key') what = `press ${step.keys}`;
    else if (step.does === 'type') what = `type ${step.typed} characters${step.label ? ` into ${step.label}` : ''}`;
    else if (step.does === 'wait_for') what = `wait for ${step.label}`;
    else if (step.label) what = `${step.does} ${step.label}`;
    const where = step.title ? ` in "${step.title}"` : '';
    const how = step.ok ? 'ok' : `FAILED: ${step.error || 'it did not go through'}`;
    return `${index + 1}. ${what}${where} -> ${how}${step.node ? ` [at ${step.node}]` : ''}`;
}

/**
 * Everything one refinement is asked with: the map as it stands (with how
 * often each transition has held), the trajectory, and what was refused
 * before. See procedure-refine.js for the question.
 */
function refineInput(agentId, app, steps) {
    const store = load(agentId);
    const graph = ensure(store, app);
    return {
        app: graph.app,
        web: Boolean(graph.web),
        title: graph.title,
        about: graph.about,
        empty: !learned(graph),
        graph: {
            nodes: graph.nodes.map(node => ({ id: node.id, type: node.type, description: node.description, cues: node.cues })),
            edges: graph.edges.filter(worded).map(edge => ({
                source: edge.source,
                target: edge.target,
                relation: edge.relation,
                condition: edge.condition || null,
                guidance: edge.guidance,
                pitfalls: edge.pitfalls || null,
                ...(edge.ok + edge.failed > 0 ? { followed: { ok: edge.ok, failed: edge.failed } } : {}),
            })),
        },
        trajectory: (steps || []).slice(-TRACE_STEPS).map(stepLine).join('\n'),
        rejected: graph.rejected.slice(-5).map(item => ({ why: item.why, edits: item.edits })),
    };
}

/* ------------------------------------------------------------------ *
 * Moving and backing up
 * ------------------------------------------------------------------ */

/** Hand a deleted agent's maps to another: an app the other has no map of takes this one. */
function moveAll(fromAgentId, toAgentId) {
    const from = load(fromAgentId);
    if (from.graphs.length === 0) return 0;
    const to = load(toAgentId);
    let moved = 0;
    for (const graph of from.graphs) {
        const held = find(to, graph.app);
        if (held && learned(held)) continue;
        if (held) to.graphs.splice(to.graphs.indexOf(held), 1);
        to.graphs.push(graph);
        moved += 1;
    }
    from.graphs = [];
    persist(from);
    persist(to);
    return moved;
}

/** Every agent's maps, for a backup: what was learned, without the trials and logs. */
function exportAll() {
    const out = {};
    let files = [];
    try {
        files = fs.readdirSync(dir());
    } catch {
        return out;
    }
    for (const file of files) {
        if (!file.endsWith('.json')) continue;
        const key = file.slice(0, -'.json'.length);
        const graphs = load(key).graphs.filter(learned).map(graph => ({
            app: graph.app,
            ...(graph.web ? { web: true } : {}),
            title: graph.title,
            about: graph.about,
            nodes: graph.nodes,
            edges: graph.edges,
            createdAt: graph.createdAt,
            updatedAt: graph.updatedAt,
        }));
        if (graphs.length) out[key] = graphs;
    }
    return out;
}

/** Maps from a backup. An app that already has one keeps it unless told to overwrite. */
function importAll(payload, { overwrite = false } = {}) {
    const result = { added: 0, replaced: 0, skipped: 0 };
    const incoming = payload && typeof payload === 'object' ? payload : {};
    for (const [key, rawGraphs] of Object.entries(incoming)) {
        if (!Array.isArray(rawGraphs)) continue;
        const store = load(key);
        let changed = false;
        for (const raw of rawGraphs) {
            const graph = normalizeGraph(raw);
            if (!graph || !learned(graph)) {
                result.skipped += 1;
                continue;
            }
            const held = find(store, graph.app);
            if (held && learned(held) && !overwrite) {
                result.skipped += 1;
                continue;
            }
            if (held) {
                store.graphs.splice(store.graphs.indexOf(held), 1);
                if (learned(held)) result.replaced += 1;
                else result.added += 1;
            } else {
                result.added += 1;
            }
            store.graphs.push(graph);
            changed = true;
        }
        if (changed) persist(store);
    }
    return result;
}

module.exports = {
    RELATIONS,
    NODE_TYPES,
    START,
    END,
    MIN_STEPS,
    setNotifier,
    configure,
    appKey,
    list: listGraphs,
    get,
    apply,
    undo,
    remove,
    observe,
    take,
    endTurn,
    forgetConversation,
    lookup,
    summary,
    refineInput,
    moveAll,
    exportAll,
    importAll,
    _test: {
        prepare,
        locate,
        render,
        neighbourhood,
        stranded,
        chord,
        settle,
        MIN_TRIAL,
        MIN_REFERENCE,
        RESHOW_AFTER,
        reset: () => {
            for (const store of stores.values()) clearTimeout(store.saveTimer);
            stores.clear();
            sessions.clear();
        },
    },
};
