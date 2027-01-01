import {type Buffer} from 'node:buffer';
import {PassThrough} from 'node:stream';
import {describe, expect, it} from 'vite-plus/test';
import {
	createSyncKey,
	serverKeyText,
} from '../../extension/src/shared/private-sync';
import {
	fromBase64,
	importDataKey,
	isSealed,
	sealValue,
} from '../../extension/src/shared/private-lock';
import {ChangeLog} from '../../extension/src/shared/sync/change-log';
import {
	recordKey,
	type SyncChange,
} from '../../extension/src/shared/sync/changes';
import {startClock, tick} from '../../extension/src/shared/sync/clock';
import {
	ARCHIVED_FOLDER_ID,
	DEFAULT_FOLDER,
	DEFAULT_FOLDER_ID,
} from '../../extension/src/shared/library-normalize';
import {
	DEFAULT_BOOKMARK_COLUMN_ID,
	DEFAULT_BOOKMARK_COLUMN_NAME,
} from '../../extension/src/shared/bookmark-rules';
import {createApi} from '../../server/src/api';
import {parseMcpConfig} from '../src/config';
import {
	createMcpServer,
	serveStdio,
	type JsonRpcResponse,
} from '../src/protocol';
import {createMcpSyncStore} from '../src/sync-store';
import {createMcpTools} from '../src/tools';

const SERVER_URL = 'https://sync.example.com';
const VALID_TOKEN = 'a'.repeat(40);
const WRONG_TOKEN = 'b'.repeat(40);
const ENCRYPTION_PASSWORD = 'correct horse battery staple';

type RecordedRequest = {
	method: string;
	url: string;
	headers: Record<string, string>;
	body: string;
};

function makeSeedChanges(now = 1_700_000_000_000): SyncChange[] {
	let clock = startClock();
	const nextStamp = () => {
		const ticked = tick(clock, now);
		clock = ticked.clock;
		return ticked.h;
	};

	const device = 'seed-device';
	return [
		{
			kind: 'column',
			id: DEFAULT_BOOKMARK_COLUMN_ID,
			h: nextStamp(),
			d: device,
			o: 'a0',
			value: {
				id: DEFAULT_BOOKMARK_COLUMN_ID,
				name: DEFAULT_BOOKMARK_COLUMN_NAME,
				createdAt: now - 10_000,
				isDefault: true,
			},
		},
		{
			kind: 'column',
			id: 'col-work',
			h: nextStamp(),
			d: device,
			o: 'a1',
			value: {
				id: 'col-work',
				name: 'Work',
				color: 'blue',
				createdAt: now - 9000,
				isDefault: false,
			},
		},
		{
			kind: 'bookmark',
			id: 'bm-1',
			h: nextStamp(),
			d: device,
			o: 'a0',
			value: {
				id: 'bm-1',
				title: 'TabLodge Repository',
				url: 'https://github.com/bberka/TabLodge',
				columnId: 'col-work',
				deviceName: 'Work laptop',
				deviceKind: 'desktop',
				createdAt: now - 8000,
				updatedAt: now - 7000,
			},
		},
		{
			kind: 'note',
			id: 'bm-1',
			h: nextStamp(),
			d: device,
			value: {notes: 'Local-first tab and bookmark manager'},
		},
		{
			kind: 'tag',
			id: 'bm-1',
			h: nextStamp(),
			d: device,
			value: {tags: ['project', 'open source']},
		},
		{
			kind: 'bookmark',
			id: 'bm-2',
			h: nextStamp(),
			d: device,
			o: 'a1',
			value: {
				id: 'bm-2',
				title: 'TypeScript Handbook',
				url: 'https://www.typescriptlang.org/docs/handbook/intro.html',
				columnId: DEFAULT_BOOKMARK_COLUMN_ID,
				deviceName: 'Pixel',
				deviceKind: 'mobile',
				createdAt: now - 6000,
				updatedAt: now - 5000,
			},
		},
		{
			kind: 'tag',
			id: 'bm-2',
			h: nextStamp(),
			d: device,
			value: {tags: ['docs']},
		},
		{
			kind: 'folder',
			id: DEFAULT_FOLDER_ID,
			h: nextStamp(),
			d: device,
			o: 'a0',
			value: {...DEFAULT_FOLDER},
		},
		{
			kind: 'folder',
			id: ARCHIVED_FOLDER_ID,
			h: nextStamp(),
			d: device,
			o: 'a1',
			value: {
				id: ARCHIVED_FOLDER_ID,
				name: 'Archived',
				createdAt: now - 10_000,
				isDefault: false,
			},
		},
		{
			kind: 'session',
			id: 'sess-1',
			h: nextStamp(),
			d: device,
			o: 'a0',
			value: {
				id: 'sess-1',
				name: 'MCP Research',
				folderId: DEFAULT_FOLDER_ID,
				description: 'Protocol docs and examples',
				createdAt: now - 4000,
				updatedAt: now - 3000,
				sourceWindowName: 'Main',
				deviceName: 'Work laptop',
				deviceKind: 'desktop',
			},
		},
		{
			kind: 'tab',
			id: 'tab-1',
			parentId: 'sess-1',
			h: nextStamp(),
			d: device,
			o: 'a0',
			value: {
				id: 'tab-1',
				title: 'Model Context Protocol Specification',
				url: 'https://modelcontextprotocol.io/specification',
				notes: 'Transport and tools spec',
				pinned: true,
				nativeGroup: null,
				savedAt: now - 4000,
				originalIndex: 0,
			},
		},
		{
			kind: 'session',
			id: 'sess-archived',
			h: nextStamp(),
			d: device,
			o: 'a1',
			value: {
				id: 'sess-archived',
				name: 'Old Archived Tabs',
				folderId: ARCHIVED_FOLDER_ID,
				description: 'Archived work',
				createdAt: now - 20_000,
				updatedAt: now - 20_000,
				sourceWindowName: 'Old',
			},
		},
		{
			kind: 'tab',
			id: 'tab-archived',
			parentId: 'sess-archived',
			h: nextStamp(),
			d: device,
			o: 'a0',
			value: {
				id: 'tab-archived',
				title: 'Archived Link',
				url: 'https://archive.example.com/item',
				notes: '',
				pinned: false,
				nativeGroup: null,
				savedAt: now - 20_000,
				originalIndex: 0,
			},
		},
	];
}

function createHarness(
	options: {
		token?: string;
		log?: ChangeLog;
		now?: number;
	} = {},
) {
	const now = options.now ?? 1_700_000_000_000;
	const log = options.log ?? new ChangeLog();
	const api = createApi({
		token: options.token ?? VALID_TOKEN,
		log: () => log,
		now: () => now,
	});
	const requests: RecordedRequest[] = [];
	const fetchImpl = async (
		url: string,
		init: RequestInit,
	): Promise<Response> => {
		const headers: Record<string, string> = {};
		if (Array.isArray(init.headers)) {
			for (const [key, value] of init.headers) {
				headers[key] = value;
			}
		} else if (init.headers && typeof init.headers === 'object') {
			for (const [key, value] of Object.entries(init.headers)) {
				headers[key] = String(value);
			}
		}

		const body = typeof init.body === 'string' ? init.body : '';
		requests.push({
			method: init.method ?? 'GET',
			url,
			headers,
			body,
		});
		return api.fetch(new Request(url, init));
	};

	return {log, requests, fetch: fetchImpl, now};
}

async function seedEncryptedLog(password: string, now = 1_700_000_000_000) {
	const log = new ChangeLog();
	const syncKey = await createSyncKey({value: password});
	log.replaceKey(serverKeyText(syncKey), null);
	const cryptoKey = await importDataKey(fromBase64(syncKey.raw));
	const sealed = await Promise.all(
		makeSeedChanges(now).map(async (change) => ({
			...change,
			value: await sealValue(cryptoKey, recordKey(change), change.value),
		})),
	);
	log.push(sealed, now);
	return {log, syncKey};
}

async function callTool(
	server: ReturnType<typeof createMcpServer>,
	name: string,
	args: Record<string, unknown> = {},
) {
	const response = await server.handleMessage({
		jsonrpc: '2.0',
		id: 1,
		method: 'tools/call',
		params: {name, arguments: args},
	});
	expect(response).toBeDefined();
	return response as Extract<JsonRpcResponse, {result: unknown}>;
}

describe('parseMcpConfig', () => {
	it('rejects missing URL, missing or short token, and private library URLs', () => {
		expect(() => parseMcpConfig({})).toThrow(/TABLODGE_SYNC_URL/);
		expect(() => parseMcpConfig({TABLODGE_SYNC_URL: SERVER_URL})).toThrow(
			/TABLODGE_SYNC_TOKEN/,
		);
		expect(() =>
			parseMcpConfig({
				TABLODGE_SYNC_URL: SERVER_URL,
				TABLODGE_SYNC_TOKEN: 'short',
			}),
		).toThrow(/at least 32 characters/);

		for (const privateUrl of [
			'https://sync.example.com/private',
			'https://sync.example.com/private/',
			'https://sync.example.com/PRIVATE',
			'https://sync.example.com/prefix/private/v1',
			'http://localhost:8787/private',
		]) {
			expect(() =>
				parseMcpConfig({
					TABLODGE_SYNC_URL: privateUrl,
					TABLODGE_SYNC_TOKEN: VALID_TOKEN,
				}),
			).toThrow(/private library/i);
		}
	});

	it('defaults to read-only and enables writes via env or CLI flag', () => {
		const readOnly = parseMcpConfig({
			TABLODGE_SYNC_URL: SERVER_URL,
			TABLODGE_SYNC_TOKEN: VALID_TOKEN,
		});
		expect(readOnly.allowWrites).toBe(false);
		expect(readOnly.encryptionKey).toBeUndefined();

		const viaEnv = parseMcpConfig({
			TABLODGE_SYNC_URL: SERVER_URL,
			TABLODGE_SYNC_TOKEN: VALID_TOKEN,
			TABLODGE_MCP_ALLOW_WRITES: '1',
			TABLODGE_ENCRYPTION_KEY: ENCRYPTION_PASSWORD,
		});
		expect(viaEnv.allowWrites).toBe(true);
		expect(viaEnv.encryptionKey).toBe(ENCRYPTION_PASSWORD);

		const viaFlag = parseMcpConfig(
			{
				TABLODGE_SYNC_URL: SERVER_URL,
				TABLODGE_SYNC_TOKEN: VALID_TOKEN,
			},
			['--allow-writes'],
		);
		expect(viaFlag.allowWrites).toBe(true);
	});
});

describe('TabLodge MCP read tools and scope boundaries', () => {
	it('lists only read tools by default and returns links and metadata only', async () => {
		const harness = createHarness();
		harness.log.push(makeSeedChanges(harness.now), harness.now);
		const syncStore = createMcpSyncStore(
			{url: SERVER_URL, token: VALID_TOKEN, allowWrites: false},
			{fetch: harness.fetch, now: () => harness.now},
		);
		const server = createMcpServer({
			name: 'tablodge-mcp',
			version: '0.1.0',
			tools: createMcpTools(syncStore, () => harness.now),
		});

		const listResponse = (await server.handleMessage({
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/list',
		})) as {result: {tools: Array<{name: string}>}};
		const toolNames = listResponse.result.tools.map((tool) => tool.name);
		expect(toolNames).toEqual([
			'search_links',
			'list_columns',
			'list_bookmarks',
			'get_bookmark',
			'list_sessions',
			'get_session',
			'list_tags',
			'list_folders',
			'list_trash',
		]);

		const columns = (await callTool(server, 'list_columns')).result as {
			structuredContent: {
				columns: Array<{id: string; name: string; bookmarkCount: number}>;
				totalBookmarks: number;
			};
		};
		expect(columns.structuredContent.totalBookmarks).toBe(2);
		expect(
			columns.structuredContent.columns.find(
				(column) => column.id === 'col-work',
			)?.bookmarkCount,
		).toBe(1);

		const bookmark = (await callTool(server, 'get_bookmark', {id: 'bm-1'}))
			.result as {
			structuredContent: Record<string, unknown>;
		};
		expect(bookmark.structuredContent).toMatchObject({
			id: 'bm-1',
			title: 'TabLodge Repository',
			url: 'https://github.com/bberka/TabLodge',
			columnId: 'col-work',
			columnName: 'Work',
			notes: 'Local-first tab and bookmark manager',
			tags: ['repo', 'project', 'open source'],
		});
		for (const forbidden of [
			'html',
			'content',
			'body',
			'image',
			'preview',
			'screenshot',
		]) {
			expect(bookmark.structuredContent).not.toHaveProperty(forbidden);
		}

		const sessions = (await callTool(server, 'list_sessions')).result as {
			structuredContent: {total: number; sessions: Array<{id: string}>};
		};
		expect(sessions.structuredContent.total).toBe(1);
		expect(sessions.structuredContent.sessions[0]?.id).toBe('sess-1');

		const allSessions = (
			await callTool(server, 'list_sessions', {includeArchived: true})
		).result as {
			structuredContent: {total: number};
		};
		expect(allSessions.structuredContent.total).toBe(2);

		const sessionDetail = (
			await callTool(server, 'get_session', {id: 'sess-1'})
		).result as {
			structuredContent: {
				id: string;
				tabs: Array<{title: string; url: string; pinned: boolean}>;
			};
		};
		expect(sessionDetail.structuredContent.tabs).toHaveLength(1);
		expect(sessionDetail.structuredContent.tabs[0]).toMatchObject({
			title: 'Model Context Protocol Specification',
			url: 'https://modelcontextprotocol.io/specification',
			pinned: true,
		});

		const searchBySite = (
			await callTool(server, 'search_links', {
				query: 'site:github.com tag:project',
			})
		).result as {
			structuredContent: {total: number; results: Array<{id: string}>};
		};
		expect(searchBySite.structuredContent.total).toBe(1);
		expect(searchBySite.structuredContent.results[0]?.id).toBe('bm-1');

		const searchTabs = (
			await callTool(server, 'search_links', {query: 'in:tabs specification'})
		).result as {
			structuredContent: {
				total: number;
				results: Array<{kind: string; id: string}>;
			};
		};
		expect(searchTabs.structuredContent.total).toBe(1);
		expect(searchTabs.structuredContent.results[0]).toMatchObject({
			kind: 'saved-tab',
			id: 'tab-1',
		});

		const tags = (await callTool(server, 'list_tags')).result as {
			structuredContent: {tags: Array<{tag: string; count: number}>};
		};
		expect(tags.structuredContent.tags).toEqual(
			expect.arrayContaining([
				{tag: 'repo', count: 1},
				{tag: 'project', count: 1},
				{tag: 'docs', count: 1},
			]),
		);

		const writeAttempt = await server.handleMessage({
			jsonrpc: '2.0',
			id: 2,
			method: 'tools/call',
			params: {name: 'add_bookmark', arguments: {url: 'https://example.com'}},
		});
		expect(writeAttempt).toMatchObject({
			error: {code: -32_602, message: 'Unknown tool: add_bookmark'},
		});

		const trashList = (await callTool(server, 'list_trash')).result as {
			structuredContent: {total: number; items: unknown[]};
		};
		expect(trashList.structuredContent).toEqual({total: 0, items: []});

		for (const request of harness.requests) {
			expect(request.url).not.toContain('/private');
			expect(request.url).not.toContain('/v1/preview');
			expect(request.url).not.toContain('/v1/icon');
			expect(request.url).not.toContain('/v1/pages');
		}

		syncStore.stop();
	});

	it('returns an error and no data when the sync token is wrong', async () => {
		const harness = createHarness({token: VALID_TOKEN});
		harness.log.push(makeSeedChanges(harness.now), harness.now);
		const syncStore = createMcpSyncStore(
			{url: SERVER_URL, token: WRONG_TOKEN, allowWrites: false},
			{fetch: harness.fetch, now: () => harness.now},
		);
		const server = createMcpServer({
			name: 'tablodge-mcp',
			version: '0.1.0',
			tools: createMcpTools(syncStore, () => harness.now),
		});

		const response = await callTool(server, 'list_bookmarks');
		expect(response.result).toMatchObject({isError: true});
		expect(response.result).not.toHaveProperty('structuredContent');
		syncStore.stop();
	});
});

describe('TabLodge MCP encrypted library support', () => {
	it('refuses access without key or with wrong key, and decrypts locally without transmitting key', async () => {
		const now = 1_700_000_000_000;
		const {log} = await seedEncryptedLog(ENCRYPTION_PASSWORD, now);

		const withoutKeyHarness = createHarness({log, now});
		const withoutKeyStore = createMcpSyncStore(
			{url: SERVER_URL, token: VALID_TOKEN, allowWrites: false},
			{fetch: withoutKeyHarness.fetch, now: () => now},
		);
		const withoutKeyServer = createMcpServer({
			name: 'tablodge-mcp',
			version: '0.1.0',
			tools: createMcpTools(withoutKeyStore, () => now),
		});
		const missingKeyResult = await callTool(withoutKeyServer, 'list_bookmarks');
		expect(missingKeyResult.result).toMatchObject({isError: true});
		expect(missingKeyResult.result).not.toHaveProperty('structuredContent');
		withoutKeyStore.stop();

		const wrongKeyHarness = createHarness({log, now});
		const wrongKeyStore = createMcpSyncStore(
			{
				url: SERVER_URL,
				token: VALID_TOKEN,
				encryptionKey: 'wrong password value',
				allowWrites: false,
			},
			{fetch: wrongKeyHarness.fetch, now: () => now},
		);
		const wrongKeyServer = createMcpServer({
			name: 'tablodge-mcp',
			version: '0.1.0',
			tools: createMcpTools(wrongKeyStore, () => now),
		});
		const wrongKeyResult = await callTool(wrongKeyServer, 'list_bookmarks');
		expect(wrongKeyResult.result).toMatchObject({isError: true});
		expect(wrongKeyResult.result).not.toHaveProperty('structuredContent');
		wrongKeyStore.stop();

		const validKeyHarness = createHarness({log, now});
		const validKeyStore = createMcpSyncStore(
			{
				url: SERVER_URL,
				token: VALID_TOKEN,
				encryptionKey: ENCRYPTION_PASSWORD,
				allowWrites: true,
			},
			{fetch: validKeyHarness.fetch, now: () => now},
		);
		const validKeyServer = createMcpServer({
			name: 'tablodge-mcp',
			version: '0.1.0',
			tools: createMcpTools(validKeyStore, () => now),
		});

		const listResult = (await callTool(validKeyServer, 'list_bookmarks'))
			.result as {
			structuredContent: {total: number; bookmarks: Array<{id: string}>};
		};
		expect(listResult.structuredContent.total).toBe(2);

		const added = (
			await callTool(validKeyServer, 'add_bookmark', {
				url: 'https://encrypted.example.com/secret',
				title: 'Encrypted Secret Link',
				columnId: 'col-work',
			})
		).result as {structuredContent: {id: string}};
		expect(added.structuredContent.id).toBeTruthy();

		const pulled = log.pull(0, 500);
		expect(pulled.resync).toBe(false);
		if (!pulled.resync) {
			const pushedBookmark = pulled.changes.find(
				(change) =>
					change.kind === 'bookmark' &&
					change.id === added.structuredContent.id,
			);
			expect(pushedBookmark).toBeDefined();
			expect(isSealed(pushedBookmark?.value)).toBe(true);
		}

		for (const request of validKeyHarness.requests) {
			expect(request.url).not.toContain(ENCRYPTION_PASSWORD);
			expect(request.body).not.toContain(ENCRYPTION_PASSWORD);
			expect(JSON.stringify(request.headers)).not.toContain(
				ENCRYPTION_PASSWORD,
			);
		}

		validKeyStore.stop();
	});
});

describe('TabLodge MCP write tools, Trash, and Undo', () => {
	it('adds, updates, moves, deletes to synced Trash, and restores with Undo', async () => {
		const harness = createHarness();
		harness.log.push(makeSeedChanges(harness.now), harness.now);
		const syncStore = createMcpSyncStore(
			{url: SERVER_URL, token: VALID_TOKEN, allowWrites: true},
			{fetch: harness.fetch, now: () => harness.now},
		);
		const server = createMcpServer({
			name: 'tablodge-mcp',
			version: '0.1.0',
			tools: createMcpTools(syncStore, () => harness.now),
		});

		const added = (
			await callTool(server, 'add_bookmark', {
				url: 'https://example.com/guide',
				title: 'MCP Guide',
				columnId: 'col-work',
				tags: ['mcp', 'ai'],
				notes: 'Setup instructions',
			})
		).result as {
			structuredContent: {
				id: string;
				columnId: string;
				tags: string[];
				notes: string;
			};
		};
		const createdId = added.structuredContent.id;
		expect(added.structuredContent).toMatchObject({
			columnId: 'col-work',
			tags: ['mcp', 'ai'],
			notes: 'Setup instructions',
		});

		const updated = (
			await callTool(server, 'update_bookmark', {
				id: createdId,
				title: 'Updated MCP Guide',
				columnId: DEFAULT_BOOKMARK_COLUMN_ID,
				tags: ['mcp'],
				notes: 'Revised note',
			})
		).result as {
			structuredContent: {
				title: string;
				columnId: string;
				tags: string[];
				notes: string;
			};
		};
		expect(updated.structuredContent).toMatchObject({
			title: 'Updated MCP Guide',
			columnId: DEFAULT_BOOKMARK_COLUMN_ID,
			tags: ['mcp'],
			notes: 'Revised note',
		});

		const deleted = (await callTool(server, 'delete_bookmark', {id: createdId}))
			.result as {
			structuredContent: {
				deleted: boolean;
				bookmarkId: string;
				trashId: string;
			};
		};
		expect(deleted.structuredContent.deleted).toBe(true);
		expect(deleted.structuredContent.bookmarkId).toBe(createdId);
		expect(deleted.structuredContent.trashId).toBeTruthy();

		const afterDelete = await callTool(server, 'get_bookmark', {id: createdId});
		expect(afterDelete.result).toMatchObject({isError: true});

		const trashList = (await callTool(server, 'list_trash')).result as {
			structuredContent: {
				total: number;
				items: Array<{id: string; kind: string; label: string}>;
			};
		};
		expect(trashList.structuredContent.total).toBe(1);
		expect(trashList.structuredContent.items[0]).toMatchObject({
			id: deleted.structuredContent.trashId,
			kind: 'bookmark',
			label: 'Updated MCP Guide',
		});

		const restored = (await callTool(server, 'restore_from_trash')).result as {
			structuredContent: {
				restored: boolean;
				trashId: string;
				bookmark: {id: string; title: string; columnId: string};
			};
		};
		expect(restored.structuredContent).toMatchObject({
			restored: true,
			trashId: deleted.structuredContent.trashId,
			bookmark: {
				id: createdId,
				title: 'Updated MCP Guide',
				columnId: DEFAULT_BOOKMARK_COLUMN_ID,
			},
		});

		const afterRestore = (
			await callTool(server, 'get_bookmark', {id: createdId})
		).result as {structuredContent: {id: string; title: string}};
		expect(afterRestore.structuredContent.title).toBe('Updated MCP Guide');

		const emptyTrash = (await callTool(server, 'list_trash')).result as {
			structuredContent: {total: number};
		};
		expect(emptyTrash.structuredContent.total).toBe(0);

		const badUrl = await callTool(server, 'add_bookmark', {
			url: 'javascript:alert(1)',
		});
		expect(badUrl.result).toMatchObject({isError: true});

		syncStore.stop();
	});

	it('rolls back a mutation when the sync after it fails and does not duplicate on retry', async () => {
		const harness = createHarness();
		harness.log.push(makeSeedChanges(harness.now), harness.now);
		let failNextPush = false;
		const fetchImpl = async (
			url: string,
			init: RequestInit,
		): Promise<Response> => {
			if (
				failNextPush &&
				init.method === 'POST' &&
				url.endsWith('/v1/changes')
			) {
				failNextPush = false;
				return Response.json(
					{error: 'temporary failure'},
					{
						status: 500,
						headers: {'content-type': 'application/json'},
					},
				);
			}

			return harness.fetch(url, init);
		};

		const syncStore = createMcpSyncStore(
			{url: SERVER_URL, token: VALID_TOKEN, allowWrites: true},
			{fetch: fetchImpl, now: () => harness.now},
		);
		const server = createMcpServer({
			name: 'tablodge-mcp',
			version: '0.1.0',
			tools: createMcpTools(syncStore, () => harness.now),
		});

		const before = (await callTool(server, 'list_bookmarks')).result as {
			structuredContent: {total: number};
		};
		expect(before.structuredContent.total).toBe(2);

		failNextPush = true;
		const failed = await callTool(server, 'add_bookmark', {
			url: 'https://example.com/rollback',
			title: 'Rollback Candidate',
		});
		expect(failed.result).toMatchObject({isError: true});

		const afterFailure = (await callTool(server, 'list_bookmarks')).result as {
			structuredContent: {total: number};
		};
		expect(afterFailure.structuredContent.total).toBe(2);

		const retried = await callTool(server, 'add_bookmark', {
			url: 'https://example.com/rollback',
			title: 'Rollback Candidate',
		});
		expect(retried.result).toHaveProperty('structuredContent');

		const afterRetry = (await callTool(server, 'list_bookmarks')).result as {
			structuredContent: {
				total: number;
				bookmarks: Array<{url: string}>;
			};
		};
		expect(afterRetry.structuredContent.total).toBe(3);
		expect(
			afterRetry.structuredContent.bookmarks.filter(
				(bookmark) => bookmark.url === 'https://example.com/rollback',
			),
		).toHaveLength(1);

		syncStore.stop();
	});
});

describe('TabLodge MCP stdio transport', () => {
	it('handles initialize, notifications, ping, tools/list, and parse errors over stdio', async () => {
		const harness = createHarness();
		harness.log.push(makeSeedChanges(harness.now), harness.now);
		const syncStore = createMcpSyncStore(
			{url: SERVER_URL, token: VALID_TOKEN, allowWrites: false},
			{fetch: harness.fetch, now: () => harness.now},
		);
		const server = createMcpServer({
			name: 'tablodge-mcp',
			version: '0.1.0',
			tools: createMcpTools(syncStore, () => harness.now),
		});

		const input = new PassThrough();
		const output = new PassThrough();
		const chunks: string[] = [];
		output.on('data', (chunk: Buffer) => {
			chunks.push(chunk.toString('utf8'));
		});

		const loop = serveStdio(server, input, output);
		input.write(
			`${JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'initialize',
				params: {protocolVersion: '2025-03-26'},
			})}\n`,
		);
		input.write(
			`${JSON.stringify({
				jsonrpc: '2.0',
				method: 'notifications/initialized',
			})}\n`,
		);
		input.write(`${JSON.stringify({jsonrpc: '2.0', id: 2, method: 'ping'})}\n`);
		input.write('not valid json\n');
		input.end();
		await loop;

		const messages = chunks
			.join('')
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line) as JsonRpcResponse);
		expect(messages).toHaveLength(3);
		expect(messages[0]).toMatchObject({
			id: 1,
			result: {
				protocolVersion: '2025-03-26',
				serverInfo: {name: 'tablodge-mcp', version: '0.1.0'},
			},
		});
		expect(messages[1]).toEqual({jsonrpc: '2.0', id: 2, result: {}});
		expect(messages[2]).toMatchObject({error: {code: -32_700}});

		syncStore.stop();
	});
});
