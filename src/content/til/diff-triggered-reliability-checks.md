---
title: Diff-triggered reliability checks
date: 2026-12-02
description: Part of investigating agentic code review patterns
---

From the Claude Code team's post on [how they think about verification](https://claude.dev/blog/how-the-claude-code-team-thinks-about-verification/): they keep a 39-item reliability checklist built from past outages and PRs.

Each entry on the list has three things: a trigger (i.e. if this bit of the code changes, investigate); a check (verify `<thing>`); history (context on why this rule exists).

When reviewing a PR, the agent reads the diff and only runs entries that have been affected.

## Real-life scenario

Static Astro page bar one interactive widget in an island. 

One of the team asks Claude for better SEO so it decides to flip the whole page to SSR. Unit tests pass, page looks fine. No unit test for *"don't switch this page from an island to full SSR."* Capture this instead in a Diff-triggered checklist. 

- **Trigger:** `prerender = false` is added to a page, or an Astro island (`client:*` / `server:defer`) is removed or replaced.
- **Check:** Confirm the page actually needs SSR and isn't regressing load time for the sake of one component.
- **History:** We stick to islands here because flipping the whole page to SSR drops static prerendering, blocks the entire HTML response on upstream data fetches, and on Cloudflare forces page views through a Worker invocation instead of serving the static shell straight from the edge CDN cache.

The next time someone touches that page, the review agent sees the diff, pulls up just this rule, and flags the trade-off before it ships.

## Why not just put these in `CLAUDE.md`?

- **Bloat** `CLAUDE.md` loads every turn. Too much stuffing burns tokens and worsens compliance. Firing on matching review checks keeps attention sharp.
- **Writing vs reviewing.** Rules in `CLAUDE.md` can be ignored. Another pass over the finished diff forces a check.
- **Side effects.** Prompts unrelated to Astro islands can end up touching them; acting on diffs catches this.
- **Clarity** `CLAUDE.md` stays lean while the checklist can grow as needed. 
