# 38. TabLodge saves and tracks links, not page content

Status: accepted, 2026-12-04. Issue #648.

## Context

TabLodge's goal is to save and track links: sessions, bookmarks, and the columns they sit in. Earlier work went further and kept the content behind a link on the device, as readable page copies and as saved images with thumbnails. Autonomous agents built both and neither was released, so #646 and #647 remove them.

Scope written nowhere is scope a later contributor proposes again. This record states the boundary once and gives the reasons, so the next proposal for stored content meets a decision instead of a debate.

## Decision

TabLodge keeps links and their metadata. It keeps no page content, pictures, videos, PDFs, or screenshots, on the device or on the server. A link that dies stays dead: **Open in Internet Archive** hands the reader to the archive, and the archive carries the copy.

The sync server is a relay for the library. It holds what a device saves in it so other devices can read it, and nothing else. It is not a content host.

A feature that would store page content, picture or video bytes, or a copy of either on the server is out of scope and gets a `wontfix` verdict without a build.

## Why

* **Encryption.** The private library is sealed on the device before it leaves, and the server reads none of it. Stored content needs the app to hold bytes in the clear and, on the server, a plaintext content store. The encryption boundary is worth more than the cache.
* **Storage and backups.** A full backup travels in one message and stays small enough to send. Page content grows it without limit, and every device pays for what one device saved. The library itself stays small: 10,000 bookmarks fit in a few megabytes ([ADR 25](0025-paged-library-layout.md)).
* **Sync limits.** The server refuses a change over 256 KB and a request over 8 MB. Content has to be cut into records, pushed, pulled, stored, and reassembled on every device, in a change log built for small JSON records ([ADR 1](0001-record-level-sync-protocol.md)).
* **Maintenance across four apps.** Extraction, capture, rendering, retention, and cleanup have to work the same in the extension, the Android app, the server, and the website, and keep working through changes in a browser's reader mode and in Android's WebView.
* **Link rot is already covered.** The Internet Archive keeps snapshots of the public web and answers for one address, for free, without a copy TabLodge has to store, encrypt, back up, or clean up.

## Consequences

* A saved link shows a title, an address, tags, and a note. A reader who wants the page opens it.
* The scope rule lives in the feature triage of [Cross app work](../agents/cross-app.md), so a new spec is checked against it before a build starts.
* The privacy policy states what is not stored, so a reader does not have to infer it from a list of keys.
* Removing a stored-content feature needs no migration and no compatibility path, because nothing released ever wrote that data.
