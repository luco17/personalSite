---
title: Drum, buffer, rope
date: 2026-12-17
description: What happens when the robots get quicker but the welders don't?
---

Read a piece in [Latent Space](https://latent.space/p/aisys/) on how AI has changed software productivity and throughput. It referenced Goldratt's _The Goal_, here's a simple scenario:

Say you've got three types of robots in a factory. Cutters do 100 parts an hour, welders do 50 and painters do 100. Each part goes through all three stages, so you get 50 finished parts an hour.

Upgrading the cutters isn't worth it because you're still bottlenecked by 50 welds/hours [^1]. Running the cutters maxed out gives you 250 more parts in the welding queue!

Goldratt suggests a drum, buffer, rope analogy as a means of dealing with such situations.

| Component | Role | Example |
| --- | --- | --- |
| **Drum** | Sets the pace | I can review 5 PRs a day. |
| **Buffer** | Keeps work ready for the bottleneck | Keep a couple of PRs ready for when I sit down to review them. |
| **Rope** | Controls when new work starts | As I clear a PR, give an agent another bit of work. |

[^1]: (ofc some edge cases where you may be able to upgrade cutters for v cheap so makes sense to lock it in now in anticipation of welder upgrade down the track)
