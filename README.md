# Hold Up

Catches the work that quietly breaks what your team assumed.

Hold Up is a Forge app for Jira and Confluence, built for Atlassian Codegeist 2026.

## The problem

Every spec has a few sentences the whole plan leans on. "We expect fewer than 10,000 users at peak." "The old API stays available until September." Everyone nods, the page gets saved, and nobody looks at those sentences again. Months later someone files a ticket that quietly breaks one of them, and the team finds out when something fails.

## What it does

- **Reads specs.** When a Confluence page is saved, Hold Up extracts the assumptions the plan depends on and tracks each one.
- **Checks tickets.** When a Jira issue is created or edited, it is checked against every tracked assumption. If it contradicts one or puts it at risk, Hold Up comments on the ticket, quotes the part that causes the problem, and names the spec the assumption came from.
- **Shows status.** A Hold Up panel on the Confluence page lists each assumption as holding, at risk or broken, with the ticket that flagged it and why.
- **Clears flags.** When the ticket is fixed, the flag clears and the assumption goes back to holding. The ticket gets a short comment saying so.
- **Answers questions.** A Rovo agent answers "which assumptions are at risk?" and can check an idea before any ticket exists.
- **Works with other agents.** The same two abilities are exposed as MCP tools through the `rovo:mcp` module. See [SKILL.md](SKILL.md).

## How it works

| Piece | What it uses |
| --- | --- |
| Reading specs | Confluence page created and updated triggers, Forge LLMs (smaller model for extraction) |
| Checking tickets | Jira issue triggers, Forge LLMs (larger model for judging) |
| Storing assumptions | A content property on the Confluence page. Forge storage is not shared between Jira and Confluence, so the page itself holds the data and both sides read it through the Confluence API |
| Status panel | `confluence:contentBylineItem` with a UI Kit frontend |
| Chat agent | `rovo:agent` with two `rovo:action` modules |
| Other agents | `rovo:mcp` exposing the same two actions as tools |

The checker is deliberately strict. A ticket is only flagged when its own text gives the evidence. Hard contradictions need a higher confidence than "worth a look" warnings, and a ticket that agrees with an assumption is left alone.

## Project structure

```
manifest.yml            Forge modules, scopes and permissions
src/index.ts            Trigger handlers (Confluence pages, Jira issues)
src/rovo.ts             Rovo actions, also exposed as MCP tools
src/confluence.ts       Confluence API helpers and assumption storage
src/jira.ts             Jira API helpers
src/llm.ts              Forge LLM calls and JSON parsing
src/prompts.ts          Extraction and judging prompts
src/status.ts           Status derived from evidence
src/config.ts           Confidence thresholds
src/text.ts             Text cleanup and matching helpers
src/frontend/index.tsx  Status panel (UI Kit)
seed/demo-spec.md       Sample spec for trying it out
SKILL.md                How other agents should use the MCP tools
PRIVACY.md              Privacy policy
```

## Install

Use the installation link in the Codegeist submission. You need to be an admin of an Atlassian Cloud site that has both Jira and Confluence. Rovo is needed for the chat agent and the MCP tools, but the panel and the Jira comments work without it.

The step by step test script for judges is in the submission.

## Develop locally

```
npm install
forge login
forge register
forge lint
forge deploy
forge install
```

Run `forge install` once for Confluence and once for Jira, on the same site. Use `forge logs` to watch the triggers run. After a scope change, run `forge install --upgrade`.

## Known limits

- Every ticket is checked against all tracked specs on the site. A real rollout would scope this by project or space.
- Only ticket summaries and descriptions are read, not comments or attachments.
- Closing a ticket does not clear its flag. Fixing or deleting it does.
- If you edit the spec itself, an assumption keeps its old wording and status until a ticket is checked again.
- Forge LLM usage is billed to the app owner.

## Privacy

See [PRIVACY.md](PRIVACY.md).
