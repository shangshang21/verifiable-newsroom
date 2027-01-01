# The Verifiable Newsroom

**Agents can investigate. Editors decide what is ready. Evidence can travel.**

An independent two-site prototype for the Open Agentic Web Challenge. Newsroom
agents can retrieve excerpts, link exact quotations to claims, and organize a
draft. The editor must resolve open review issues and approve the exact revision
before exporting it. A separate Reader Desk can request a fixed public wire
after explicit consent, and inspect a reviewed edition locally without sending
it to an agent.

[**Open the Newsroom ↗**](https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site/) ·
[**Open the Reader Desk ↗**](https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site/)

## Try it without a key

1. **Stop a story before release.** On the [Newsroom review challenge](https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site/#walkthrough),
   click **Start the review challenge**. Inspect the linked excerpts and go to
   Review. Export is blocked by an unresolved issue: is this a temporary
   library trial or a permanent change?
2. **Make the human decision.** Record a verdict, exact evidence and rationale.
   Under Release, choose **Approve exact revision** and **Export reviewed JSON**.
   The draft is exported locally, not published. Later edits require fresh approval.
3. **Inspect the portable edition.** At the [Reader file checker](https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site/#package-check),
   choose your downloaded JSON to verify the digest. If valid, inspect citations
   and recorded decisions. Clear the file to remove the local view.
4. **Try the public boundary.** At [Read the public wire](https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site/#public-read),
   select **Review public read request**, first Cancel, then request again and
   **Allow this read**. Expand a cited passage and download its receipt. The
   allowed read returns only the fixed fictional sample (3 excerpts, 2 links),
   never the local case. Re-import its receipt at the file checker.

Want a real-source exercise? **Review Artemis I** uses three attributed,
dated NASA excerpts and two disputed angles (not live news or a model test).
Both exercises are deterministic. Save or finish existing local work before
starting a new case.

## Why two desks?

The publisher and reader occupy separate public origins. A narrow consented
read, explicit human verdicts, a revision release gate and locally inspectable
quotations let readers examine evidence rather than trust model prose. The
potential benefit is less opaque editorial review, not yet a measured
productivity improvement.

## What has actually been verified?

| Evidence | Result | Boundary |
| --- | --- | --- |
| Live keyless two-site workflow and local review | Browser checks passed; cancellation, allowed read, exact quote context, local file and review gate | Deterministic actions, not a live LLM |
| Official Stage 1 protocol check | [Newsroom v10 and Reader v8 both PASS](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53121272789) (26 pass + 2 info each) | Model request skipped: `no-key-set` |
| Genuine DeepSeek model and tool use | [Controlled Node tests](evaluation/real-model-evidence-20270101.md): one returned cross-site action on allow, none on decline; negative runs retained | Live model, actual publisher assets, controlled Node adapter for the browser-only action bridge; not a true hosted-browser model run |
| Reproducible local source | 112 passing regression tests, including offline evidence verification | Tests establish specified behavior, not human productivity or factual accuracy |

**Not yet demonstrated:** genuine hosted-browser model interoperability,
official real-model conformance, or a human-efficiency study. No formal
entrant qualification or submission is claimed. See the
[verification record and limitations](evaluation/verification-index.md) for the
specific evidence, release history and test scope.

## Reproduce and reuse

Node 22+ verifies an exported package without the site or runtime:

```sh
node scripts/verify-evidence.mjs entry/tests/fixtures/portable-edition-valid.json
node --test scripts/tests/verify-evidence.test.mjs
```

For the full candidate (Python 3.10+, Git and Node 22+):

```sh
python3 scripts/build.py
node --test dist/test/entry/tests/*.test.mjs dist/test/reader/tests/*.test.mjs scripts/tests/*.test.mjs
```

The build pins the organizer runtime and verifies public asset bytes against
[release-manifest.json](release-manifest.json). See the
[packet format, limits and exit codes](docs/packet-format.md) and
[rebuild, hosting and privacy notes](evaluation/verification-index.md).

**A checksum is not a signature.** It checks the packet's structure and
integrity, not publisher identity, a network event, the truth of its claims,
or whether a recorded human approval actually occurred. Local drafts do not
become the public wire. Model calls are optional and require a visitor's own
authorized provider configuration.

[MIT license](LICENSE) · [Third-party and original attribution](THIRD_PARTY.md)
