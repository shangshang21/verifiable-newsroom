# The Verifiable Newsroom
**Human-governed editorial work. Evidence that can travel.**

An independent two-site prototype for the Open Agentic Web Challenge.
An editor links claims to quoted evidence, handles open questions, and explicitly
approves a version before exporting it. A separate reader desk can consent to
a read of the fixed public sample and verify or privately inspect a portable evidence package.

- [Newsroom](https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site/)
- [Independent Reader Desk](https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site/)

## Try it without a key
1. Open the newsroom and start the guided review. Resolve the disputed claim
   with a human verdict, exact source evidence where available and a rationale, then approve and export the reviewed edition.
   Open the Reader’s local file checker and select that downloaded JSON to inspect the claims and human judgments.
2. Open the reader, request the public sample, and explicitly consent to the
   cross-site read. Inspect a cited passage and download the receipt.
3. Re-import the receipt locally to check structure and SHA-256 integrity.

The fixed public sample is fictional and read-only. Local cases never become
the public sample automatically. A checksum is not a signature, evidence of
a network event, proof of publisher identity, or proof that claims are true.
A separate, explicitly historical Artemis I exercise is included in this
candidate. It uses attributed dated NASA excerpts, prelinks two exact claims
and blocks release until the editor resolves two misleading proposed angles,
records a rationale, approves the new revision and exports it. The exercise
requires no model; it does not change the public fictional wire or constitute
current reporting. Guide cards state their initial fixture counts separately
from the actual filed working copy. Starter routes refuse unfinished input
or an ongoing agent turn rather than mixing it with a new fixture.

## Verify an evidence package offline
The browser's exact validation rules are also available as a dependency-free
Node 22+ CLI for editors, reviewers and CI:

```sh
node scripts/verify-evidence.mjs entry/tests/fixtures/portable-edition-valid.json
node --test scripts/tests/verify-evidence.test.mjs
```

A successful local check does not authenticate the publisher or establish
factual truth. See [the packet format, limits and exit codes](docs/packet-format.md).

## Rebuild the exact candidate source
Requirements: Python 3.10+, Git, Node 22+. No API key is needed for the build.
The reference runtime is not vendored; build.py clones the pinned organizer
source into .reference or accepts an existing checkout with --reference.
All copied public site bytes are verified against release-manifest.json, and
the two self-contained Worker modules are generated into dist/.

```sh
python3 scripts/build.py
node --test dist/test/entry/tests/*.test.mjs dist/test/reader/tests/*.test.mjs
```

You can instead create a local copy of the two complete static directories at
dist/newsroom/public and dist/reader/public. To serve them, use the Worker
modules at dist/{newsroom,reader}/worker.mjs, which set the required CSP and
CORS headers. The published peer origins are deliberately fixed; independent
hosting requires reviewing and updating the paired origin allowlists and
regenerating the manifest rather than pretending local peers are the public ones.

## Privacy and evaluation
An optional [bounded browser bridge test](https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site/live-bridge-test.html) can run with a visitor's own dedicated DeepSeek key, only after explicit paid-test consent. It limits requests, input bytes, output tokens, destinations and peer authorization; the key is kept in page memory for that run, not persisted or exported. The route and guard have passed local and independent keyless browser regressions, not a real hosted browser model test yet. The normal keyless desk is unchanged.

The deterministic guided review and public reader do not require a model key.
The separate free evaluation page uses an explicit fixed free-model lane with no
paid fallback; its provider key is held in page memory. The general organizer
BYOK runtime is separate and may use browser session/local storage or cookies
for authorized provider profiles; requests are sent to the selected model
provider. Use only keys you control and clear the provider profile on shared
devices. This repository contains no keys.

**Status:** Newsroom v10 and Reader v8 are deployed on the same two public sites. Newsroom preserves unsubmitted judgments and opened source disclosures during same-case in-page refreshes, and restores keyboard focus; full browser reload or case switch does not persist unsubmitted draft content. A separate browser regression completed the two-issue workflow, preserving the second judgment through first-issue submission and source addition, then verified that reloading discarded it. Current v10/v8 returned official **PASS** in the [eighth January 1 no-key run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53121272789) (26 pass and 2 info per site; actual model request skipped). Reader preserves the fixed-consent v7 policy and only permits a fixed 83-character public sample request, displayed in full and authorized once per visitor turn; all other requests fail closed. The receipt record distinguishes actual evidence return from model prose and does not claim fact or semantic verification. 108 local regression tests and an independent browser UI regression passed; the prior v9/v7 pair returned official **PASS** in the [sixth January 1 no-key run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53110627899) (26 pass and 2 info per site; real-model request skipped with no key set). Previous v9/v8 also returned official **PASS** in the [seventh January 1 no-key run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53112259991) (26 pass + 2 info per site; actual model request skipped). Previous v9/v6 passed the [fifth January 1 official no-key run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53107849725). Real DeepSeek Flash tests passed a pinned Node public-read projection and both consent-decline/consent-allow cases using the fixed-consent Reader candidate, actual live publisher public assets, and a controlled Node bridge adapter. [Evaluation scope and results](evaluation/real-model-evidence-20270101.md). This does not establish the real-model browser iframe path or official real-model conformance.

Previous deployed release: structured editorial judgments and local-only reviewed edition inspection on the same two public sites. That release passed local tests, real browser review and local-file inspection, plus live consented public reading. Both previous public site versions returned official **PASS** in the [fourth January 1 no-key conformance run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53103529085); each site had 26 pass and 2 informational checks. Actual model invocation was skipped (no-key-set). The previous hardened guide and Reader returned **PASS** from the pinned official Stage 1 checker in the [third January 1 no-key run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53095718301). The real model request remains skipped (`no-key-set`). Both previous historical review site versions returned
**PASS** from the pinned organizer Stage 1 checker in the [updated January 1 no-key GitHub Actions run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53089318032). The prior [baseline run](https://github.com/shangshang21/verifiable-newsroom/actions/runs/53082632547) remains available. The real model request was explicitly
skipped (`no-key-set`). Full hosted-browser model interoperability, formal entrant qualification, and human-efficiency evidence have not yet been established.
See [license](LICENSE) and [third-party notice](THIRD_PARTY.md).

