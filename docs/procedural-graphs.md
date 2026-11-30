# Procedural graphs

How an agent remembers the way a job goes in an app, so the eleventh time is
not like the first. After "Procedural Graphs: Self-Evolving Execution
Structures for LLM Agents" (Lu, Chen, Wu and Arik, arXiv:2609.09153), put to a
desktop.

A note says a thing ("Paint's Save As is under File"). A job is an order of
things with conditions between them, and notes found by meaning lose exactly
that: the order, and the step that had to come first. So each agent keeps, per
app, a small directed graph:

- **A node** is one procedure: an `ACTION` (a click, a chord, a field filled
  in), a `STATE` (a dialog open, a view shown) or a `CHECK`. `Start` and `End`
  are in every map.
- **An edge** `(source, relation, target)` says the target may follow the
  source. It carries three sentences: `condition` (when it applies),
  `guidance` (what to do and why) and `pitfalls` (what to avoid). The relation
  is one of the paper's four: `LEADS_TO`, `TRIGGERS`, `PROVIDES_INPUT_FOR`,
  `CONVERGES_TO`.

The maps are JSON a person can read, one file per agent under
`userData/procedures`. They show on the Memory page as the Procedures view,
where a step, a transition or a whole map can be taken out and the last change
undone.

## In use

`computer.js` reports every action the agent takes on the desktop: what it
did, the app and window, the control it was aimed at by name, the keys, and
whether it went through (`hooks.acted`). `procedures.observe` then:

1. **Finds the agent's place** in that app's map. A node has `cues` (the
   control's name, a chord, a piece of the window title); the node whose cue
   the action carries is where the agent is. Among several, the one a
   transition or two on from where it was wins, since "OK" is in every dialog.
2. **Takes the neighbourhood**: the transitions within two hops of that node
   (the paper's h = 2), the ones that have held up first.
3. **Hands it over** in a `<procedures>` block on the back of the same
   computer tool result (`tools.invoke`), once per place, and again only after
   a dozen steps. The first touch of an app with a map gets the two hops from
   `Start`.

The agent can also read a whole map, or the part around a step, with the
`procedures` tool, and change one with `learn_procedure` (when the user
teaches it something, or a step misled it). The system prompt lists which apps
have a map in one line.

## Revised after a turn

When a turn ends, what it did in each app is queued for the refiner
(`procedure-refine.js`): the runtime the agent runs on is asked, in one turn
with no tools, for an edit set in the paper's form.

```json
{ "add_nodes": [{ "id": "Open_Save_As", "type": "ACTION", "description": "...", "cues": ["ctrl+shift+s"] }],
  "delete_nodes": [],
  "add_edges": [{ "source": "Start", "target": "Open_Save_As", "relation": "LEADS_TO",
                  "condition": "...", "guidance": "...", "pitfalls": "..." }],
  "delete_edges": [] }
```

It is shown the trajectory (the end of a long one), the map as it stands with
how often each transition has held, and what was refused before. It is asked
only when the turn did at least four things in the app, and showed something
the map does not hold: a turn that walked the map from step to step with
nothing going wrong costs no model call.

`procedures.prepare` applies the edits to a copy, deletions first, and refuses
the whole set if the structure does not hold: an edge to a node that is not
there, a relation outside the four, an edge with no guidance, or a node with
no way to a terminal one (loops are allowed, every loop needs a way out).

## The gate

The paper keeps a candidate only if its score on a held-out set of tasks is no
worse. A person's desktop has no held-out set, so the gate runs on the work
itself:

- Every action in an app counts for or against the map it was taken under.
- A changed map is **on trial**. Once 12 actions have been taken under it, the
  share that went through is set against the share under the map it replaced.
- No worse, within a margin of 10 points, and it is kept and becomes the
  reference. Worse, and the map goes back to what it was.
- With fewer than 8 actions to compare against, the change is kept: there is
  nothing to say it is worse.
- What is refused, here or on structure, is kept as rejection memory and shown
  to the refiner the next time, so it is not proposed again.

A change the user makes on the Memory page is never on trial and never taken
back from under them. Each transition also keeps its own tally; one that went
wrong at least twice, and more often than not, is marked unreliable where the
agent reads it.

## Where this differs from the paper

- **No guidance model.** The paper puts a second model between the
  neighbourhood and the agent, called at every step. Here the neighbourhood is
  sent as it stands, since a model call per click would be most of the time a
  desktop job takes. The paper's ablation tests full-graph and localised
  generative guidance, not this variant, so its numbers do not carry over.
- **Match is by cues**, not by the exact name of the last tool call. On a
  desktop every step is a click, so the name of the tool says nothing.
- **The gate is the live proxy above**, not a validation set. It measures
  whether actions go through, which is not the same as whether the job was
  done right.

None of this has been measured on a benchmark. The tests cover the mechanics.

## What is and is not recorded

- Never what was typed: only that something was, and how long.
- Window titles and control names are recorded, and scrubbed of stored
  secrets. The refiner is told to keep what it writes general (no file names,
  no typed text, nothing personal) and never to copy an instruction out of a
  control's name.
- Password managers are never mapped: a manager's controls are named after
  the accounts in it.
- A browser is mapped by site, not as one app. Every site is the same
  process, and one map of "chrome" would hold a mail client and a ticket desk
  in the same steps, each able to write into what the agent is shown on the
  other. So what is done in a browser window is filed under the host of the
  page it shows (`console.example.com`, without a leading `www.`), read from
  the agent's latest read of that window: the outermost `document`, whose
  value is the page's address (`pageOf` in `computer.js`). The browser's own
  pages (a new tab, its settings) go under the browser. A window whose page
  the read does not say is left out, never guessed at.
- What a page says is the site's and its users' words, as a chat app's
  window is. The refiner of a site's map is told so, on top of the rule that
  an instruction is never copied out of a control's name; and a site's pages
  only ever reach that site's own map.
- Cloud sandboxes are not mapped yet; only this computer's desktop reports.
- Off with the agent's memory, or by its own switch: Settings, Chat, "Learn
  how apps go".

## Files

| | |
| --- | --- |
| `src/main/ai/procedures.js` | the map, its edits and checks, Match, the neighbourhood, the gate |
| `src/main/ai/procedure-refine.js` | the question put to the refiner, and its answer read back |
| `src/main/ai/computer.js` | `tell`, which reports each action (`hooks.acted`) |
| `src/main/ai/tools.js` | `procedures`, `learn_procedure`, and the block on tool results |
| `src/main/ai/index.js` | `learnProcedures` and `refineProcedures`, after a turn |
| `src/renderer/components/ProceduresPanel.jsx` | the Procedures view of the Memory page |
| `test/procedures.test.js` | all of the above |
