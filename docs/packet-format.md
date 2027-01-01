# Portable evidence packages: offline verifier

Node.js 22+; no dependencies, API key, runtime download, server, upload, or network
request. From a checkout of this repository:

```sh
node scripts/verify-evidence.mjs entry/tests/fixtures/portable-edition-valid.json
node scripts/verify-evidence.mjs entry/tests/fixtures/portable-edition-tampered.json
node --test scripts/tests/verify-evidence.test.mjs
```

For a downloaded edition or receipt, replace the fixture path with the local
JSON filename. The CLI reads only one nonempty regular local file, rejecting
symlinks, devices, directories, and files over 256 KiB. It does not fetch source
URLs or persist a copy. For a correctly invoked check, stdout is one JSON
result; exit codes are:

- **0:** supported envelope structure and canonical SHA-256 match.
- **1:** invalid, unsupported, oversized, or inconsistent evidence package.
- **2:** usage or local file I/O error.

A positive result names the package kind and digest, reports
`scope: "structure-and-integrity-only"` and `authenticated: false`.
For a verified public receipt it also reports the recorded source and claim
counts. Failure reports a bounded reason; file paths and raw package contents
are not printed. `--help` displays usage.

## Two deliberately narrow formats

The browser and CLI call the same `reader/file-verify.mjs` validator; neither
accepts a general-purpose agentic-web event log.

- `verifiable-newsroom.edition.v1`: reviewed-edition envelope with exactly
  `topic`, `claims`, `sources`, `issues`, `approval`, and `integrity`.
  Quoted passages must occur in their linked excerpts. Issues must record
  resolutions; structured verdicts, when present, require valid evidence links
  under the edition policy. See `reader/edition-integrity.mjs`.
- `verifiable-newsroom.public-read-receipt.v1`: exactly `packet`,
  `request`, and `integrity`. The public packet is explicitly fictional; the
  recorded action is `read_public_edition`, with empty arguments and a
  normalized HTTPS or localhost origin. Its source URLs are empty and quote
  links must match its own included excerpts. See `reader/public-receipt.mjs`.

Both have an integrity record of `schema`, `algorithm: "SHA-256"`, and
`digest` (64 lowercase hexadecimal characters). The digest covers the
canonical payload excluding the integrity record, limited to 65,536 UTF-8
bytes. The v1 canonical profile sorts object keys by UTF-16 code units,
retains array order, uses ECMAScript JSON string and finite-number encodings,
and encodes UTF-8 without Unicode normalization. It is not a claim of full
RFC 8785 compliance. The file parser rejects malformed UTF-8/JSON, duplicate
keys (including escaped equivalents), unsafe keys, and excessive nesting.
Reordering keys or changing whitespace alone does not change the digest.

## What this cannot establish

A checksum is not a signature. Anyone who changes an otherwise valid payload
and recomputes its digest can obtain a positive structural result. Neither
tool authenticates the publisher, the source, the human's recorded approval,
a real network request, or the truth of any claim. The local verdict must not
be represented as a fact-check or proof of an actual read. Preserve the
original file and establish provenance separately.
