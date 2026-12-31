---
title: "Brideshead - how I learnt to love the evals"
date: 2026-11-16
description: "Building an eval harness from scratch on Cloudflare to test an agent's knowledge of Brideshead Revisited, and what reading hundreds of its answers taught me."
---

I've read a lot of [Hamel's stuff on evals](https://hamel.dev). Loads of value, and I've [written some for work](/posts/eval-unit-test/). But I wanted to build one end to end myself, to get the *feel* of it: write the questions, run the agent, read every answer, change one thing, run it again.

## Why Brideshead

I needed a topic I have an encyclopaedic knowledge of that's also a bit esoteric. If I can't spot a wrong answer instantly, I can't review hundreds of them.

The details of a relatively obscure book seemed ideal. *Brideshead Revisited* is famous enough that every model has opinions about it, but the details are niche: who said what to whom, in which chapter, where. That gap between "knows of it" and "knows it" is exactly where I expected models to bluff.

The setup:

- **`with-book`**: an agent with the full text as one Markdown file and plain tools over it: `read`, `glob`, `bash` (so `grep`, `sed`).
- **`without-book`**: same model, same instructions, same tools, no text. A fixed reference.

I deliberately went *against* RAG. No embeddings or vector store, just a file and grep. I'd read lots about plain old file + search working well, and it's how coding agents get around a repo anyway.

The evals would then measure performance across a few axes:

- with or without the book
- tweaks to the prompt
- model changes
- tweaks to the available tools

Seventeen questions. Some are simple lookups ("Who is Charles's American friend?"), some need counting across the whole novel ("Return a count of every time we see Charles physically at Brideshead"), and some need a reader's judgement ("List Anthony Blanche's implied lovers").

## The implementation

All Cloudflare, two Workers and some storage.

<figure class="brideshead-fig">
  <link rel="stylesheet" href="/brideshead/diagram.css" />
  <img src="/brideshead/system.svg" width="400" height="520" alt="Diagram of the eval harness, all on Cloudflare. On my laptop, npm run ask calls wrangler workflows trigger, which starts the brideshead-run Workflow inside a private agent Worker with no public route. The Workflow writes a batch row to D1 once a run, then for each attempt runs an ask step and a record step. Ask opens a fresh conversation over a service binding with one of two Flue agents: with-book, which has the whole novel as one Markdown file, and without-book, the reference, which has no text. Both have read, glob and bash tools. Model calls go through AI Gateway, which logs every call for seven days, to OpenRouter models: GPT-6 Luna, Claude Haiku 5.5, DeepSeek V4.1 Flash and Gemini 3.1 Flash Lite. The gateway logs are exported to Basin, which keeps them as Iceberg tables to query later with DuckDB. Record writes the full trace to R2 and the answer and metadata to D1. A review site, built with Astro on a second Worker behind Cloudflare Access, reads both, and I mark each answer pass or fail with an error type and notes." />
  <ol>
    <li><strong>Trigger</strong> On my laptop, <code>npm run ask -- with-book --runs 3</code> calls <code>wrangler workflows trigger</code>. That starts the <code>brideshead-run</code> Workflow inside the agent Worker, which has no public route.</li>
    <li><strong>Batch</strong> The Workflow writes one batch row to D1: the model, the reasoning level, the deployed Worker version and my notes. Then it runs one ask step and one record step per attempt: questions × conditions × repeats.</li>
    <li><strong>Ask</strong> Over a service binding it opens a fresh conversation with one of two Flue agents, each a Durable Object. <code>with-book</code> gets the whole novel as one Markdown file in an in-memory workspace. <code>without-book</code> gets the same tools and instructions but no text. No RAG and no vector store, just a file and grep.</li>
    <li><strong>Model</strong> Every model call goes through AI Gateway to OpenRouter. The gateway logs every request but only keeps them for 7 days, so they're exported to Basin, which writes them out as Iceberg tables I can query later with DuckDB.</li>
    <li><strong>Record</strong> The full trace (messages, tool calls, reply) goes to R2 at <code>attempts/&lt;id&gt;.json</code>. The answer and its metadata go to D1. Results are write-once.</li>
    <li><strong>Review</strong> An Astro site on a second Worker, behind Cloudflare Access so only I can sign in, reads D1 and R2. I read each answer and its trace and mark it pass or fail, with an error type and notes. Those review fields are the only thing that can be edited.</li>
  </ol>
  <figcaption>One Workflow, two agents, a file and grep. Every answer is kept with its trace and marked by hand.</figcaption>
</figure>
<script type="module" src="/brideshead/diagram.js"></script>

- **Review site.** An Astro Worker behind Cloudflare Access, so only I can log in. It lists every run, every answer, and the full trace behind each one. I mark each answer pass or fail, with an error type and notes.
- **Workflows to run the suite.** `npm run ask -- with-book --runs 3` triggers a Cloudflare Workflow inside the agent Worker. One step asks the question in a fresh conversation, the next records the result. Each batch records the deployed Worker version, so I always know which prompt and tools produced which answers.
- **AI Gateway to log everything.** Every model call goes through AI Gateway to OpenRouter. I wanted the full trace next to the answer I was judging, so I could see *where* it went wrong, not just that it did.
- **Basin for old gateway logs.** AI Gateway deletes logs after 7 days. Basin keeps them instead and writes them out as Iceberg tables, which I can pull out with DuckDB whenever I like.
- **D1** stores the questions, run metadata and my pass/fail. Results are write-once; only my review fields can change.
- **R2** stores the trace for each attempt at `attempts/<id>.json`.

R2 and Basin overlap a bit, but they do different jobs. The R2 trace is the agent's view of one attempt (messages, tool calls, reply), keyed to the D1 row and shown on the review page. Basin is the gateway's raw log of every model request across everything, for digging into later.

The runs page. Each row is a batch: model, deployed version, a note on what changed, and the pass rate once I've reviewed it.

![Review site runs page listing batches by model, version, notes and pass rate](../../assets/brideshead-evals/review-runs.webp)

Open a batch and every attempt is there, with repeats grouped together.

![A batch page for DeepSeek V4.1 Flash showing each question, condition, repeat and review outcome](../../assets/brideshead-evals/review-batch.webp)

And a single answer, with my review alongside.

![An answer to the Anthony Blanche lovers question, marked as a fail with the note 'No Munich policeman'](../../assets/brideshead-evals/review-lovers.webp)

## Results

### Without the text, it's so bad

On the first baseline `without-book` passed 0 of 16. It hallucinated even when told explicitly not to in the prompt, and that held across Luna, Haiku and DeepSeek V4.1 Flash.

A favourite: asked what touching thing Collins does for Charles, it said Collins gives him his copy of *The Catholic Encyclopaedia*. Nothing of the kind happens. It's caught one of the novel's themes and invented a scene to fit it.

That made me realise how much these things hallucinate on a non-verifiable topic that's slightly open to interpretation. There's no compiler or test suite to catch it, just a confident paragraph that sounds like the book.

### Anthony Blanche's lovers

The question I've found hardest for models is "List Anthony Blanche's implied lovers, either named or not, by him or other characters."

For a sophisticated human reader it's fairly intuitive. Waugh never uses the word "lover". He writes around it: a boy he turns up with in a Constantinople bar, a policeman in Munich he has "formed an attachment to", the young men around him at the Blue Grotto. You pick up the implications as you read.

It never passed. Not once, in any configuration, with or without the book. With the book, the models found the duchess Anthony boasts about and usually one more, then stopped. The answer above is typical: two partners, carefully hedged, and the confident line "the only male partner the novel associates with Anthony". The Munich policeman is in a scene Anthony isn't even in, reported by Sebastian, and no keyword for love matches it.

Is this something models struggle with compared to verifiable domains like maths? It feels like it. There's no single right answer to grep for. You have to read, infer and then decide what counts.

### All the mentions of France

"List every town or village in France that the novel mentions as a place" was another good test. Would it name places, or products too (Burgundy is a wine here, not a region)? And why did it consistently miss towns?

The traces showed why. Rather than reading for places, it looked up things it already associated with France from its weights. Here's Luna grepping for a list of thirty-odd French cities it thought of, from Dijon to Dieppe:

![A failed France answer with its trace open, showing a grep for a long list of French city names](../../assets/brideshead-evals/review-france-trace.webp)

If a town isn't in the model's head, it's never searched for. Barbizon (spelt "Barbison" in the novel) was missed again and again. Luna went 0 for 6 and Haiku 0 for 3.

It did better when I gave it a tool that checks words against every town in France. BUT SLOW.

### Three runs per question is essential

Responses varied so much that one run per question tells you almost nothing. Same model, same prompt, same deployed version, three attempts:

- "Who is Charles's American friend?" pass, pass, fail
- "How many times do Charles and Anthony Blanche directly talk?" pass, fail, fail
- "Where do Rex and Julia first meet?" fail, fail, pass

I hadn't appreciated quite how bad this was. I use these models daily for all sorts of work: coding, business ops, admin, financial analysis, data retrieval. You see one answer and move on. Run it three times and you see the spread.

<figure class="brideshead-fig">
  <img src="/brideshead/outcomes.svg" width="400" height="420" alt="Grid of pass and fail marks for every with-book attempt: 17 questions down the side, five runs across, three repeats each. Filled squares are passes, hollow squares are fails. Passed: GPT-6 Luna low baseline 28 of 48; Luna low with the search tool 19 of 48; Luna medium with the search tool 28 of 43; DeepSeek V4.1 Flash low with the search tool 40 of 47; Claude Haiku 5.5 low on a later minimal prompt 31 of 51. Cara, priest and theme pass every time, and lovers fails every time. In between, many questions pass on some repeats and fail on others within the same run." />
  <figcaption>Each square is one attempt: filled is a pass, hollow a fail. Three repeats per question, per run. "+ search" adds the find-every-mention instruction and a search tool. The Haiku run uses a later, minimal prompt, so it isn't a like-for-like comparison.</figcaption>
  <details>
    <summary>The same results as a table</summary>
    <table>
      <thead>
        <tr><th scope="col">Question</th><th scope="col">Luna low, baseline</th><th scope="col">Luna low, + search</th><th scope="col">Luna medium, + search</th><th scope="col">DeepSeek low, + search</th><th scope="col">Haiku low, new prompt</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">cara</th><td>PPP</td><td>PPP</td><td>PPP</td><td>PPP</td><td>PPP</td></tr>
        <tr><th scope="row">priest</th><td>PPP</td><td>PPP</td><td>PPP</td><td>PPP</td><td>PPP</td></tr>
        <tr><th scope="row">theme</th><td>PPP</td><td>PPP</td><td>PPP</td><td>PPP</td><td>PPP</td></tr>
        <tr><th scope="row">club</th><td>PPP</td><td>PPF</td><td>PPP</td><td>PPP</td><td>PPP</td></tr>
        <tr><th scope="row">collins</th><td>PPP</td><td>PPF</td><td>PPP</td><td>PPP</td><td>PPP</td></tr>
        <tr><th scope="row">stunt</th><td>PPP</td><td>PFF</td><td>PPP</td><td>PPP</td><td>PPP</td></tr>
        <tr><th scope="row">rex</th><td>PPP</td><td>PPP</td><td>PPP</td><td>PPP</td><td>FFF</td></tr>
        <tr><th scope="row">anthony</th><td>PFF</td><td>PFF</td><td>PPP</td><td>PPP</td><td>PPP</td></tr>
        <tr><th scope="row">american</th><td>PPF</td><td>PFF</td><td>FFF</td><td>PPP</td><td>PPP</td></tr>
        <tr><th scope="row">priests</th><td>PPP</td><td>FFF</td><td>PPF</td><td>FPF</td><td>FFF</td></tr>
        <tr><th scope="row">rexjulia</th><td>FFP</td><td>FFF</td><td>FFF</td><td>PPP</td><td>PFP</td></tr>
        <tr><th scope="row">marchmain</th><td>FFF</td><td>FFF</td><td>FPF</td><td>PPP</td><td>FFP</td></tr>
        <tr><th scope="row">france</th><td>FFF</td><td>FFF</td><td>not run</td><td>PPP</td><td>FFF</td></tr>
        <tr><th scope="row">mulcaster</th><td>FFF</td><td>FFF</td><td>F (one attempt)</td><td>FPP</td><td>FPF</td></tr>
        <tr><th scope="row">visits</th><td>FFF</td><td>FFF</td><td>FFP</td><td>-PF</td><td>FFF</td></tr>
        <tr><th scope="row">lovers</th><td>FFF</td><td>FFF</td><td>FFF</td><td>FFF</td><td>FFF</td></tr>
        <tr><th scope="row">kurt</th><td>not run</td><td>not run</td><td>not run</td><td>not run</td><td>PPP</td></tr>
        <tr><th scope="row">Passed</th><td>28/48</td><td>19/48</td><td>28/43</td><td>40/47</td><td>31/51</td></tr>
      </tbody>
    </table>
    <p>P is a pass, F a fail and - an attempt left unreviewed, in the order the repeats ran.</p>
  </details>
</figure>

### Confidence, with a catch

A good eval suite really does build my confidence in the system. When a change helps, I can see it, and I can open the trace to see why.

The catch is that a change isn't good or bad in itself, only good or bad *for a model*. I added an instruction to find every mention of a subject before counting, and swapped in a paginated search tool. On Luna (low reasoning) the batch fell from 28/48 to 19/48. With the same harness, Luna on medium reasoning got 28/43, and DeepSeek V4.1 Flash got 40/47.

So tweak the prompt or tooling for one model and another model may react the opposite way and regress. My takeaway: pick your model and financial budget, optimise the harness around that, and accept that the harness, prompts and tools will need re-engineering when the model updates.
