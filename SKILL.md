---
name: hold-up
description: Check plans, ideas and Jira tickets against the assumptions a team wrote down in Confluence specs, and report which assumptions are holding, at risk or broken. Use when the user asks whether something conflicts with what the team assumed, or asks what is at risk in a project.
---

# Hold Up

Hold Up is a Forge app for Jira and Confluence. It extracts the assumptions in Confluence specs (for example "we expect fewer than 10,000 concurrent sessions at peak"), tracks whether each one is holding, at risk or broken, and flags Jira tickets that contradict them.

It exposes two tools through its MCP server. Use them instead of guessing from the spec text.

## Tools

### List tracked assumptions

Returns every assumption Hold Up is tracking, with its status (holding, at risk or broken), the Confluence page it came from, and the Jira tickets that flagged it with a short reason.

Input: an optional status filter (`all`, `broken`, `at_risk` or `holding`). Leave it as `all` unless the user asks about one status.

### Check proposed work against assumptions

Takes a plan, idea or piece of work described in plain language and returns any tracked assumptions it contradicts or puts at risk, with a reason for each. It works before a ticket exists.

Input: the work, described in the user's own words. Do not add details the user did not give.

## When to use which

| The user asks | Use |
| --- | --- |
| What is at risk or broken? What are we assuming? | List tracked assumptions |
| We plan to do X. Does that conflict with anything? | Check proposed work against assumptions |
| Is this ticket safe to build? | Check proposed work, using the ticket summary and description as the input |

## How to report results

1. Only state what the tools return. Never invent assumptions, tickets, pages or statuses.
2. Put the worst first: broken, then at risk, then holding.
3. For each finding give the assumption, the status or verdict, the source page, and the reason.
4. If the check finds nothing, say that none of the tracked assumptions conflict with it. Do not claim the work is safe beyond that.
5. If no assumptions are tracked yet, tell the user to save a Confluence spec first so Hold Up can extract them.
6. Keep answers short.

## Good to know

- Hold Up reads ticket summaries and descriptions. It does not read comments or attachments.
- Assumptions are stored on the Confluence page they came from, so a page must be saved after Hold Up is installed to be tracked.
- A "puts at risk" verdict is a softer warning than "contradicts". Report the difference.
