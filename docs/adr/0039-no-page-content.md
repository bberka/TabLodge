# 39. TabLodge keeps links, not page content

Status: accepted, 2026-12-04. Issue #647. Supersedes [ADR 7](0007-readable-page-copies.md).

## Context

[ADR 7](0007-readable-page-copies.md) added readable page copies (#278, PR #324): the text of a page kept on the device, in a backup, and fetched on the phone through the sync server. The feature never shipped in a release. It added a reader view, a storage budget, a second sweep, and a server route, all to keep something TabLodge was never meant to hold.

## Decision

* **TabLodge keeps links and what a person writes about them.** It does not store the text or HTML of a page. The image store ([ADR 37](0037-image-store.md)) is removed by [ADR 40](0040-no-image-store.md).
* **Page copies are removed from both apps.** The code, the `tablodge.copies` and `tablodge.copy.<hash>` keys, the reader view, and `copies.json` in the full backup are gone.
* **No migration.** No release stored a copy, so no library, backup, or device holds one.
* **`/v1/page-source` is removed.** Only page copies used it, so the server no longer lists the `page-source` feature.
* **Copies on the server (#284) are not planned.**

## Consequences

* Extensions and apps that find `copies.json` in an old development backup ignore it.
* A link that rots stays a link. Notes and tags are what TabLodge keeps beside it.
