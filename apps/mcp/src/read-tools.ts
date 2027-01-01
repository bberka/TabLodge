import {
	BOOKMARK_UNFILED_ID,
	sortBookmarks,
} from '../../extension/src/shared/bookmark-rules';
import {
	normalizeTag,
	shownTags,
	tagCounts,
} from '../../extension/src/shared/bookmark-tags';
import {archivedFolderId} from '../../extension/src/shared/session-folders';
import type {BookmarkSort} from '../../extension/src/shared/types';
import type {McpToolDefinition} from './protocol';
import {
	columnNameMap,
	DEFAULT_LIMIT,
	folderNameMap,
	MAX_LIMIT,
	readBoolean,
	readBoundedInt,
	readString,
	searchStore,
	serializeBookmark,
	serializeColumn,
	serializeFolder,
	serializeSessionDetail,
	serializeSessionSummary,
	serializeTrashEntry,
} from './serializers';
import type {McpSyncStore} from './sync-store';

const VALID_BOOKMARK_SORTS = new Set<BookmarkSort>([
	'manual',
	'newest',
	'oldest',
	'title',
	'site',
]);

export function createReadTools(syncStore: McpSyncStore): McpToolDefinition[] {
	return [
		{
			name: 'search_links',
			description:
				'Search saved bookmarks, sessions, and saved tabs by keywords and TabLodge operators (site:, tag:, col:, folder:, in:bookmarks, in:sessions, in:tabs, kind:, from:, after:, before:, "phrase", -exclude). Returns links and metadata only.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {
					query: {
						type: 'string',
						description: 'Search query and optional TabLodge operators.',
					},
					includeArchived: {
						type: 'boolean',
						description:
							'Include archived sessions in results (default false).',
					},
					limit: {
						type: 'integer',
						minimum: 1,
						maximum: MAX_LIMIT,
						description: `Maximum number of results to return (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT}).`,
					},
				},
				required: ['query'],
				additionalProperties: false,
			},
			async handler(args) {
				const query = readString(args, 'query', true)!;
				const includeArchived = readBoolean(args, 'includeArchived', false);
				const limit = readBoundedInt(
					args,
					'limit',
					DEFAULT_LIMIT,
					1,
					MAX_LIMIT,
				);
				const {store} = await syncStore.read();
				return searchStore(store, query, includeArchived, limit);
			},
		},
		{
			name: 'list_columns',
			description:
				'List bookmark columns in the TabLodge library with their bookmark counts.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {},
				additionalProperties: false,
			},
			async handler() {
				const {store} = await syncStore.read();
				const counts = new Map<string, number>();
				for (const bookmark of store.bookmarks) {
					counts.set(
						bookmark.columnId,
						(counts.get(bookmark.columnId) ?? 0) + 1,
					);
				}

				const columns = store.bookmarkColumns.map((column) =>
					serializeColumn(column, counts.get(column.id) ?? 0),
				);
				const unfiledCount = counts.get(BOOKMARK_UNFILED_ID) ?? 0;
				return {
					columns,
					unfiledCount,
					totalBookmarks: store.bookmarks.length,
				};
			},
		},
		{
			name: 'list_bookmarks',
			description:
				'List saved bookmarks with optional column, tag, sort, and pagination filters. Returns links and metadata only.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {
					columnId: {
						type: 'string',
						description: 'Filter bookmarks to a single column id.',
					},
					tag: {
						type: 'string',
						description: 'Filter bookmarks that have a specific tag.',
					},
					sort: {
						type: 'string',
						enum: ['manual', 'newest', 'oldest', 'title', 'site'],
						description: 'Sort order (default manual).',
					},
					limit: {
						type: 'integer',
						minimum: 1,
						maximum: MAX_LIMIT,
						description: `Maximum number of bookmarks to return (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT}).`,
					},
					offset: {
						type: 'integer',
						minimum: 0,
						description: 'Number of matching bookmarks to skip (default 0).',
					},
				},
				additionalProperties: false,
			},
			async handler(args) {
				const columnId = readString(args, 'columnId');
				const rawTag = readString(args, 'tag');
				const sortRaw = readString(args, 'sort') ?? 'manual';
				if (!VALID_BOOKMARK_SORTS.has(sortRaw as BookmarkSort)) {
					throw new Error(
						'Parameter "sort" must be one of manual, newest, oldest, title, site.',
					);
				}

				const limit = readBoundedInt(
					args,
					'limit',
					DEFAULT_LIMIT,
					1,
					MAX_LIMIT,
				);
				const offset = readBoundedInt(
					args,
					'offset',
					0,
					0,
					Number.MAX_SAFE_INTEGER,
				);
				const wantedTag = rawTag ? normalizeTag(rawTag) : undefined;
				const {store} = await syncStore.read();
				const columns = columnNameMap(store.bookmarkColumns);

				let filtered = store.bookmarks;
				if (columnId !== undefined) {
					filtered = filtered.filter(
						(bookmark) => bookmark.columnId === columnId,
					);
				}

				if (wantedTag !== undefined) {
					filtered = filtered.filter((bookmark) =>
						shownTags(bookmark).includes(wantedTag),
					);
				}

				const sorted = sortBookmarks(filtered, sortRaw as BookmarkSort);
				const page = sorted.slice(offset, offset + limit);
				return {
					total: sorted.length,
					offset,
					limit,
					bookmarks: page.map((bookmark) =>
						serializeBookmark(bookmark, columns),
					),
				};
			},
		},
		{
			name: 'get_bookmark',
			description: 'Get link and metadata details for a single bookmark by id.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {
					id: {type: 'string', description: 'Bookmark id.'},
				},
				required: ['id'],
				additionalProperties: false,
			},
			async handler(args) {
				const id = readString(args, 'id', true)!;
				const {store} = await syncStore.read();
				const bookmark = store.bookmarks.find((item) => item.id === id);
				if (!bookmark) {
					throw new Error(`Bookmark not found: ${id}`);
				}

				return serializeBookmark(
					bookmark,
					columnNameMap(store.bookmarkColumns),
				);
			},
		},
		{
			name: 'list_sessions',
			description:
				'List saved tab sessions with optional folder filter and pagination. Returns session metadata only.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {
					folderId: {
						type: 'string',
						description: 'Filter sessions to a single folder id.',
					},
					includeArchived: {
						type: 'boolean',
						description: 'Include archived sessions (default false).',
					},
					limit: {
						type: 'integer',
						minimum: 1,
						maximum: MAX_LIMIT,
						description: `Maximum number of sessions to return (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT}).`,
					},
					offset: {
						type: 'integer',
						minimum: 0,
						description: 'Number of sessions to skip (default 0).',
					},
				},
				additionalProperties: false,
			},
			async handler(args) {
				const folderId = readString(args, 'folderId');
				const includeArchived = readBoolean(args, 'includeArchived', false);
				const limit = readBoundedInt(
					args,
					'limit',
					DEFAULT_LIMIT,
					1,
					MAX_LIMIT,
				);
				const offset = readBoundedInt(
					args,
					'offset',
					0,
					0,
					Number.MAX_SAFE_INTEGER,
				);
				const {store} = await syncStore.read();
				const folders = folderNameMap(store.folders);
				const archivedId = archivedFolderId(store.folders);

				const filtered = store.groups.filter((session) =>
					folderId === undefined
						? includeArchived || session.folderId !== archivedId
						: session.folderId === folderId,
				);
				const page = filtered.slice(offset, offset + limit);
				return {
					total: filtered.length,
					offset,
					limit,
					sessions: page.map((session) =>
						serializeSessionSummary(session, folders),
					),
				};
			},
		},
		{
			name: 'get_session',
			description:
				'Get a saved session and the link metadata of its saved tabs by session id.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {
					id: {type: 'string', description: 'Session id.'},
				},
				required: ['id'],
				additionalProperties: false,
			},
			async handler(args) {
				const id = readString(args, 'id', true)!;
				const {store} = await syncStore.read();
				const session = store.groups.find((item) => item.id === id);
				if (!session) {
					throw new Error(`Session not found: ${id}`);
				}

				return serializeSessionDetail(session, folderNameMap(store.folders));
			},
		},
		{
			name: 'list_tags',
			description:
				'List bookmark tags (automatic link kinds and custom tags) with counts.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {},
				additionalProperties: false,
			},
			async handler() {
				const {store} = await syncStore.read();
				return {tags: tagCounts(store.bookmarks)};
			},
		},
		{
			name: 'list_folders',
			description:
				'List session folders in the TabLodge library with their session counts.',
			annotations: {readOnlyHint: true, openWorldHint: false},
			inputSchema: {
				type: 'object',
				properties: {},
				additionalProperties: false,
			},
			async handler() {
				const {store} = await syncStore.read();
				const counts = new Map<string, number>();
				for (const session of store.groups) {
					counts.set(session.folderId, (counts.get(session.folderId) ?? 0) + 1);
				}

				return {
					folders: store.folders.map((folder) =>
						serializeFolder(folder, counts.get(folder.id) ?? 0),
					),
				};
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
