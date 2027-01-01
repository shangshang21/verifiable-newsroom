# Verification record and limitations

This index distinguishes four types of evidence. It is not an official score,
factual certification, entrant qualification, or a claim of submission.

## 1. Public product behavior (no model key)

- The current public pair is [Newsroom v10](https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site/) and [Reader v8](https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site/).
- The review challenge uses authored fictional source excerpts. The separate
  Artemis I historical exercise uses attributed, dated NASA excerpts, prelinks
  two exact claims and blocks release until the editor resolves two disputed
  proposed angles, records a rationale and approves the new revision.
  Neither is a generated report, a live feed, or a blind model benchmark.
  Guide cards distinguish initial fixture counts from the actual working copy;
  starter routes refuse unfinished input or an ongoing model turn.
- The historical guide and release gate were exercised in a real browser.
  A later independent desktop browser regression separately filled two issues,
  submitted the first, verified the second's entered fields and opened source
  disclosures survived that in-page refresh and source addition, and observed
  that reloading discarded the unsubmitted fields. The filed revision remained.
  Same-case focus restoration and keyboard navigation were also checked.
  These observations are software QA, not a study of independent editors.
- The manual reader's cancel and allow paths were independently exercised in
  a browser against the fixed public fictional wire. The allowed path returned
  the sample's evidence; cancellation contacted no peer. The manual path is a
  deterministic read-only action, not a model-driven cross-origin iframe.
- A reviewed JSON can be inspected locally. The receipt and edition digest
  checks establish only supported structure and content integrity.
  See [the exact packet format](../docs/packet-format.md). No private draft,
  local archive, or visitor credential is included in the public wire.
  The current model-mediated Reader permits only the fixed 83-character
  public question, displayed in full and authorized once per turn.
  Other requests fail closed. Its evidence status distinguishes a confirmed
  same-turn tool return from model prose, never answer accuracy.

## 2. Official Stage 1 no-key conformance

The organizer's pinned checker ran through GitHub Actions with no API key.
Current Newsroom v10 / Reader v8: [eighth run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53121272789)
returned **PASS** for both sites, each with 26 pass and 2 info. The real-model
invocation was skipped (`made: false`, `fault: no-key-set`).

Earlier checks are retained for traceability, not counted as fresh proof
of a real-model integration:

| Run | Tested release |
| --- | --- |
| [7](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53112259991) | Newsroom v9 / Reader v8 |
| [6](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53110627899) | Newsroom v9 / Reader v7 |
| [5](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53107849725) | Newsroom v9 / Reader v6 |
| [4](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53103529085) | Structured editorial judgments and local reviewed-edition inspection |
| [3](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53095718301) | Hardened guide and Reader |
| [2](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53089318032) | Historical review release |
| [Baseline](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53082632547) | Earlier public release |

The above prior runs passed without a real model request. Documentation and the
offline verifier did not change either deployed Worker; no new official check
was claimed for those source-only changes.

## 3. Genuine model in a controlled environment

[Real model evidence — January 1](real-model-evidence-20270101.md) records
genuine DeepSeek Flash calls in a pinned organizer runtime, including a public
read projection, two failed oversized-request cases, and fixed-consent
allow/decline runs with actual live publisher assets. An allow run returned an
actual public evidence action; a decline did not contact the peer. The adapter
was a controlled Node implementation of the browser-only action bridge.
The browser separately passed keyless or synthetic tests; it has not
completed the real-model cross-origin iframe path.

An optional [bounded browser bridge test](https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site/live-bridge-test.html)
is prepared for a visitor's own dedicated DeepSeek key, with explicit paid-test
consent. It limits calls, input bytes, output tokens, destinations and peer
authorization. The key is held in page memory, not persisted or exported by
that route. The regular keyless desk is unchanged. No test key is needed
to evaluate the four steps in the README.

## 4. Reproducible local tests and source

The current source passed **112** local regression tests (108 site/runtime
and 4 CLI tests, including rejection and link-invocation cases). That establishes
the specific program behaviors exercised, not end-to-end real-model
performance, human-efficiency gains, or semantic truth.

Requirements and commands are in the [README](../README.md). The reference
runtime is not vendored; the pinned commit is
`9211d76cf2d532b027127bc1aca3ef78b112964b`.
`scripts/build.py` clones it into `.reference` or accepts an existing checkout
with `--reference`. All copied site bytes are checked against
[release-manifest.json](../release-manifest.json); the build creates self-contained
Worker modules under `dist/`.

You can instead use the two generated static directories,
`dist/newsroom/public` and `dist/reader/public`. To serve them with the necessary
CSP and CORS headers, use `dist/{newsroom,reader}/worker.mjs`. Independent
hosting requires explicit paired-origin allowlist changes and a regenerated
manifest, not pretending local peers are the deployed public ones.

The separate free evaluation page uses a fixed free-model lane without paid
fallback and holds its provider key in page memory. The general organizer BYOK
runtime is separate and may use browser session/local storage or cookies for
authorized provider profiles. Requests go to the chosen provider; use only
keys you control and clear provider profiles on shared devices. This repository
contains no API keys.

**Open evidence gaps:** a hosted browser model run, official real-model
conformance, independent end-user evaluation and formal entrant qualification
remain unestablished. Do not interpret the manual demo, fixture checks or a
matching digest as a substitute for those outcomes.
