# 40. TabLodge keeps no images

Status: accepted, 2026-12-04. Issue #646. Supersedes [ADR 37](0037-image-store.md).

## Context

[ADR 37](0037-image-store.md) kept pictures inside TabLodge: originals on the device, thumbnails in sync, both in a backup. The app is for saving and tracking links. The store is not in v0.3.0 or any earlier release.

## Decision

* **No picture bytes are stored, backed up, or synced.** The image store, the viewer, the thumbnails, the `thumbs` feature, and the `thumb` record kind are removed from every app.
* **Bookmark image to stays.** It saves the image's address as an ordinary bookmark.
* **No migration.** A development build's image keys stay in its storage, unread.
* **Leftover `thumb` records are ignored.** The server answers a pushed one as `superseded` without storing it, and leaves stored ones out of a pull while the cursor moves past them. A client skips pulled ones and drops `thumb` entries from its sync state, so it never pushes them or deletes for them. `PROTOCOL_VERSION` stays 1.

## Consequences

* A picture whose address expires is gone. Its bookmark stays.
* `images.json` and `images/` in a development backup are not read.
* Leftover `thumb` rows still count toward a development server's record limit.
