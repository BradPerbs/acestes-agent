---
title: "Securing AI Agents on Real Machines: Approval Modes, Command Blocklists, and Encrypted Keychains"
seoTitle: "Securing Autonomous AI Agents on Real Machines | Acestes"
description: "Practical defense-in-depth for AI agents running on laptops and SSH servers: zero-exposure keychain secrets, granular approval modes, and unbypassable blocklists."
pubDate: 2026-12-20
updatedDate: 2026-12-29
category: "security"
tags:
  - "Security"
  - "Keychain"
  - "SSH"
  - "Permissions"
author: "Acestes Team"
authorRole: "Security Engineering"
featured: false
coverImage: "/blog/securing-autonomous-ai-agents-real-machines.jpg"
ogImage: "/blog/securing-autonomous-ai-agents-real-machines.jpg"
coverAlt: "Machined brushed titanium security vault housing a luminous emerald core inside glass rings representing encrypted keychains and command blocklists"
keywords:
  - "AI agent security"
  - "secure autonomous AI agents"
  - "AI agent secret management"
  - "command blocklist AI"
  - "safe SSH AI client"
tldr:
  - "Never paste API keys or server passwords into prompts; store them in an encrypted keychain and pass opaque references like {{secret:stripe}}."
  - "Command blocklists must be enforced by the host runtime before execution, not merely suggested in a system prompt."
  - "Match autonomy to blast radius: read-only for triage, ask-before-writes for production servers, and full access only in scoped dev folders or sandboxes."
  - "Every server action should run inside a visible terminal or audit trail using the exact user permissions already granted on that host."
faq:
  - q: "Does the AI model ever see my SSH keys or API tokens in Acestes?"
    a: "No. Secrets live encrypted in your local keychain. The model only sees a placeholder reference such as {{secret:github}}, which the runtime injects at the moment of execution and masks from transcripts."
  - q: "Can a prompt injection bypass Acestes command blocklists?"
    a: "No. Blocked commands like rm -rf are enforced deterministically by the application layer before a command reaches the shell or SSH session."
  - q: "How do approval modes work across multiple agents?"
    a: "Each agent, conversation, and scheduled job can carry its own permission level: read-only, always ask, ask on writes, or full access."
relatedSlugs:
  - "open-source-grok-bot-desktop-guide"
  - "computer-use-ai-agents-architecture"
  - "mcp-connectors-ai-agent-integrations"
---

When an AI agent only answers questions in a chat box, a bad output is merely annoying. When an AI agent holds an open SSH session to your production server or write access to your laptop, security cannot be an afterthought bolted onto a system prompt.

Real machines have no magical undo button. A stopped database is down for real customers, and an API token printed into a log file is effectively leaked. Here is the defense-in-depth model we built into [Acestes Security](/security) so you can delegate real work with confidence.

## Principle 1: Never let a secret pass through the model

The most common security mistake in DIY agent setups is pasting `.env` files, SSH passwords, or bearer tokens directly into chat or configuration prompts. Once a secret enters a prompt, it can leak into model provider logs, chat histories, error traces, or unintended tool arguments.

### How keychain secret references work

In Acestes, credentials live encrypted in **Inventory > Keychain > Secrets** (backed by your OS keychain on Desktop and encrypted vault storage on Cloud). The agent never receives the plaintext value. Instead, it receives an opaque reference:

```json
{
  "command": "curl -sH \"Authorization: Bearer $STRIPE_KEY\" https://api.stripe.com/v1/balance",
  "env": {
    "STRIPE_KEY": "{{secret:stripe_readonly}}"
  }
}
```

At execution time, the host runtime resolves `{{secret:stripe_readonly}}` directly into the subprocess environment variable, executes the command, and scrubs any accidental reflection from logs and transcripts. The same mechanism powers saved SSH hosts, proxies, and [MCP connectors](/connectors).

## Principle 2: Enforce blocklists in code, not in prose

Telling a model "please never run `rm -rf`" in a system prompt is polite, not secure. Models can be tricked by indirect prompt injection inside a malicious GitHub issue, webpage, or log file.

Acestes evaluates every shell and SSH command against your configured **blocked command rules** in the runtime layer before the command ever hits a terminal or network socket. Even if a model attempts to reformat or wrap a blocked pattern, the runtime rejects the call outright and reports the block clearly.

## Principle 3: Scope permissions to match blast radius

Security breaks down when users are forced to choose between two extremes: clicking "Approve" 40 times in a row (which causes approval fatigue) or turning off every guardrail everywhere.

Acestes gives you five clear permission tiers that can be assigned per agent, per conversation, and per scheduled job:

- **`read-only`**: Inspect files, read logs, check metrics, and search code without modifying anything.
- **`writes`**: Read freely and pause for confirmation only before editing files, installing packages, or mutating state.
- **`always`**: Require explicit approval before every tool call.
- **`never` / `full`**: Run end-to-end without prompts inside explicitly granted folders or isolated [Acestes Cloud sandboxes](/cloud).

### Why scheduled jobs default to safe mode

An unattended cron job running at 3:00 AM has no human watching the terminal. By default, scheduled routines investigate, collect metrics, and prepare a summary or draft fix, pausing for your approval before applying destructive changes unless you explicitly authorize autonomous remediation for that specific job.

## Principle 4: Least-privilege folder grants and visible terminals

On your own computer, local file tools operate inside the specific folders you grant to each agent. A coding bot working on `~/projects/web-app` has no reason to touch `~/Documents/Taxes`.

On remote servers, Acestes connects using your existing SSH user account and inherits the exact Linux or Windows permissions that user already has. By default, commands type straight into the live terminal pane you can watch in real time, keeping every action transparent and auditable in your scrollback.

## A practical security checklist for your first week

1. Store every API token and SSH key in the encrypted keychain instead of `.env` prompts.
2. Start new server bots in `read-only` or `writes` mode until you trust their playbooks.
3. Add organization-specific destructive commands (for example `terraform destroy` or `DROP DATABASE`) to your global blocklist.
4. Keep experimental package installs and untrusted repos inside an isolated cloud sandbox rather than your daily workstation.
5. Audit your [agent templates](/templates) once a month so standing rules reflect your current infrastructure.
