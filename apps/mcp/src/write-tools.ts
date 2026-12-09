import {
	BOOKMARK_UNFILED_ID,
	insertNewBookmarks,
	landingColumnId,
} from '../../extension/src/shared/bookmark-rules';
import {
	bookmarkTags,
	withTagEdits,
} from '../../extension/src/shared/bookmark-tags';
import {
	bookmarkNotes,
	cleanBookmarkTitle,
	makeId,
	normalizeUrl,
} from '../../extension/src/shared/library-normalize';
import type {Bookmark, Store} from '../../extension/src/shared/types';
import type {McpToolDefinition} from './protocol';
import {
	columnNameMap,
	createBookmarkTrashEntry,
	DEFAULT_LIMIT,
	MAX_LIMIT,
	readBoundedInt,
	readString,
	readStringArray,
	restoreBookmarkFromTrash,
	serializeBookmark,
	serializeTrashEntry,
} from './serializers';
import type {McpSyncStore} from './sync-store';

export function createWriteTools(
	syncStore: McpSyncStore,
	now: () => number,
): McpToolDefinition[] {
	return [
		{
			name: 'add_bookmark',
			description:
				'Add a new bookmark link with optional title, column, tags, and note, then sync it.',
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
			inputSchema: {
				type: 'object',
				properties: {
					url: {type: 'string', description: 'HTTP or HTTPS link URL.'},
					title: {type: 'string', description: 'Optional bookmark title.'},
					columnId: {
						type: 'string',
						description: 'Optional target bookmark column id.',
					},
					tags: {
						type: 'array',
						items: {type: 'string'},
						description: 'Optional custom tags.',
					},
					notes: {
						type: 'string',
						description: 'Optional bookmark note.',
					},
				},
				required: ['url'],
				additionalProperties: false,
			},
			async handler(args) {
				const rawUrl = readString(args, 'url', true)!;
				const url = normalizeUrl(rawUrl);
				if (!url) {
					throw new Error(
						'Bookmark URL must be a valid http:// or https:// address.',
					);
				}

				const rawTitle = readString(args, 'title');
				const wantedColumnId = readString(args, 'columnId');
				const rawTags = readStringArray(args, 'tags');
				const rawNotes = readString(args, 'notes');

				return syncStore.mutate(({store, trash}) => {
					const timestamp = now();
					const columnId = landingColumnId(
						store.bookmarkColumns,
						wantedColumnId,
						{allowUnfiled: true},
					);
					const tags = rawTags ? bookmarkTags(rawTags) : undefined;
					const notes = rawNotes ? bookmarkNotes(rawNotes) : undefined;
					const bookmark: Bookmark = {
						id: makeId(),
						title: cleanBookmarkTitle(rawTitle, url),
						url,
						columnId,
						...(notes !== undefined && {notes}),
						...(tags !== undefined && {tags}),
						createdAt: timestamp,
						updatedAt: timestamp,
					};
					const nextStore: Store = {
						...store,
						bookmarks: insertNewBookmarks(
							store.bookmarks,
							[bookmark],
							store.settings.newBookmarkPosition,
						),
						updatedAt: timestamp,
					};
					return {
						store: nextStore,
						trash,
						result: serializeBookmark(
							bookmark,
							columnNameMap(nextStore.bookmarkColumns),
						),
					};
				});
			},
		},
		{
			name: 'update_bookmark',
			description:
				'Update a bookmark title, note, custom tags, or move it to another column, then sync.',
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
			inputSchema: {
				type: 'object',
				properties: {
					id: {type: 'string', description: 'Bookmark id to update.'},
					title: {type: 'string', description: 'New bookmark title.'},
					notes: {
						type: 'string',
						description: 'New note text (empty string removes the note).',
					},
					tags: {
						type: 'array',
						items: {type: 'string'},
						description: 'Replacement list of custom tags.',
					},
					columnId: {
						type: 'string',
						description: 'Target bookmark column id to move the bookmark into.',
					},
				},
				required: ['id'],
				additionalProperties: false,
			},
			async handler(args) {
				const id = readString(args, 'id', true)!;
				const rawTitle = readString(args, 'title');
				const rawNotes = readString(args, 'notes');
				const rawTags = readStringArray(args, 'tags');
				const rawColumnId = readString(args, 'columnId');

				return syncStore.mutate(({store, trash}) => {
					const index = store.bookmarks.findIndex((item) => item.id === id);
					if (index === -1) {
						throw new Error(`Bookmark not found: ${id}`);
					}

					const existing = store.bookmarks[index];
					if (
						rawColumnId !== undefined &&
						rawColumnId !== BOOKMARK_UNFILED_ID &&
						store.bookmarkColumns.every((column) => column.id !== rawColumnId)
					) {
						throw new Error(`Bookmark column not found: ${rawColumnId}`);
					}

					const timestamp = now();
					const {notes: _previousNotes, ...withoutNotes} = existing;
					const nextNotes =
						rawNotes === undefined ? existing.notes : bookmarkNotes(rawNotes);
					const base: Bookmark = {
						...withoutNotes,
						title:
							rawTitle === undefined
								? existing.title
								: cleanBookmarkTitle(rawTitle, existing.url),
						columnId: rawColumnId ?? existing.columnId,
						...(nextNotes !== undefined && {notes: nextNotes}),
						updatedAt: timestamp,
					};
					const updated =
						rawTags === undefined ? base : withTagEdits(base, {tags: rawTags});
					const bookmarks = [...store.bookmarks];
					bookmarks[index] = updated;
					const nextStore: Store = {
						...store,
						bookmarks,
						updatedAt: timestamp,
					};
					return {
						store: nextStore,
						trash,
						result: serializeBookmark(
							updated,
							columnNameMap(nextStore.bookmarkColumns),
						),
					};
				});
			},
		},
		{
			name: 'delete_bookmark',
			description:
				'Move a bookmark to the synced Trash bin (never permanently deletes). Use restore_from_trash to undo.',
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				openWorldHint: false,
			},
			inputSchema: {
				type: 'object',
				properties: {
					id: {type: 'string', description: 'Bookmark id to move to Trash.'},
				},
				required: ['id'],
				additionalProperties: false,
			},
			async handler(args) {
				const id = readString(args, 'id', true)!;
				return syncStore.mutate(({store, trash}) => {
					const bookmark = store.bookmarks.find((item) => item.id === id);
					if (!bookmark) {
						throw new Error(`Bookmark not found: ${id}`);
					}

					const timestamp = now();
					const entry = createBookmarkTrashEntry(store, bookmark, timestamp);
					const nextStore: Store = {
						...store,
						bookmarks: store.bookmarks.filter((item) => item.id !== id),
						updatedAt: timestamp,
					};
					const nextTrash = [entry, ...trash];
					return {
						store: nextStore,
						trash: nextTrash,
						result: {
							deleted: true,
							bookmarkId: bookmark.id,
							trashId: entry.id,
						},
					};
				});
			},
		},
		{
			name: 'restore_from_trash',
			description:
				'Restore a deleted bookmark from the synced Trash bin (Undo). Omit trashId to restore the most recently deleted bookmark.',
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
			inputSchema: {
				type: 'object',
				properties: {
					trashId: {
						type: 'string',
						description:
							'Optional Trash entry id. When omitted, restores the most recently deleted bookmark.',
					},
				},
				additionalProperties: false,
			},
			async handler(args) {
				const trashId = readString(args, 'trashId');
				return syncStore.mutate(({store, trash}) => {
					const entry = trashId
						? trash.find((item) => item.id === trashId)
						: trash.find((item) => item.kind === 'bookmark');
					if (!entry) {
						throw new Error(
							trashId
								? `Trash entry not found: ${trashId}`
								: 'No deleted bookmark found in Trash.',
						);
					}

					const timestamp = now();
					const restored = restoreBookmarkFromTrash(store, entry, timestamp);
					const nextTrash = trash.filter((item) => item.id !== entry.id);
					return {
						store: restored.store,
						trash: nextTrash,
						result: {
							restored: true,
							trashId: entry.id,
							bookmark: serializeBookmark(
								restored.bookmark,
								columnNameMap(restored.store.bookmarkColumns),
							),
						},
					};
				});
			},
		},
		{
			name: 'list_trash',
			description: 'List deleted items currently in the synced Trash bin.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {
					limit: {
						type: 'integer',
						minimum: 1,
						maximum: MAX_LIMIT,
						description: `Maximum number of Trash entries to return (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT}).`,
					},
				},
				additionalProperties: false,
			},
			async handler(args) {
				const limit = readBoundedInt(
					args,
					'limit',
					DEFAULT_LIMIT,
					1,
					MAX_LIMIT,
				);
				const {trash} = await syncStore.read();
				return {
					total: trash.length,
					items: trash
						.slice(0, limit)
						.map((entry) => serializeTrashEntry(entry)),
				};
			},
		},
	];
}
