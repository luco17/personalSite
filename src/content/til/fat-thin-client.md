---
title: Fat-thin client
date: 2026-12-31
description: Turning an M5 Pro MacBook into a thin client for an M2 Mac Studio.
---

I closely follow the work of the Earendil guys and Mitchell Hashimoto. Their work on open source projects like Flask and Terraform puts them in that category Al Pacino sums up in *Ocean's Thirteen*: "Some guys that I take seriously say that you're a serious guy, so I'm listening."

So when I read about Roam and Rex, I wanted to check both out. Instantly impressed with both in different ways, though I didn't fully get the remote bits at first. Cue an evening of tinkering and my MacBook Pro can now be a fat-thin client for my slightly less powerful Mac Studio... The Studio is always on though and these tools offer cool ways to decouple where my agents work from where I'm working. 

## Pi Roam

[Pi Roam](https://pi.dev/roam) is an experimental, open-source agentic OS—persistent, self-hosted and accessible across devices.

It supports Cloudflare Tunnels and Tailscale natively, and also offers its own option called Radius (currently free so I tried it).

It handles multiple models, projects, sessions, granular permissions and programmable plugins. The bit that really caught my eye was [Mario Zechner](https://x.com/badlogicgames/status/2135065132535292303) building his five-year-old son a voice-controlled game-making app on the same instance he uses for dev: the kid's agent has no machine access, just game-management tools. The idea of gradually building bespoke software through conversation inside the environment itself is very appealing.

## Rex

[Rex](https://www.superlogical.com/rex) is a cool multiplexer that's client–server even locally: the server owns the sessions, processes, layouts and scrollback. A session is composed of blocks—a terminal, tunnels, file transfer windows, and in the future who knows what else (browser window would be cool 👌).

It's more Tailscale-centric (embedding `tsnet` so Rex gets its own tailnet identity, alongside Unix sockets and SSH). I added the Rex server to my tailnet, jiggled about with the Mac Studio to make it always on—and checked I wasn't exposing too much crazy stuff—and we were off to the races.

One wrinkle: it needed an HTTPS certificate, which puts my obfuscated tailnet name on a public Certificate Transparency log. Low risk, methinks.

## Big lab cloud environments

Codex Cloud, Antigravity and Claude already solve this 'decouple' idea to a large extent and I use these a lot. The fact that they sandbox to specific project folders is great. Still, there's appeal to keeping my own machine, tools, infrastructure and choice of models, plus it's fun to tinker.

## Links

- [Flavio Copes on Rex](https://flaviocopes.com/rex/)
- [Rex](https://www.superlogical.com/rex)
- [Pi Roam](https://pi.dev/roam)
- [Pi Roam architecture](https://github.com/earendil-works/pi/blob/main/apps/roam/docs/pi-roam.md)
- [Mario's game-making demo](https://x.com/badlogicgames/status/2135065132535292303)
- [Armin Ronacher's plugin walkthrough](https://www.youtube.com/watch?v=_4m0BP7sQRQ)
