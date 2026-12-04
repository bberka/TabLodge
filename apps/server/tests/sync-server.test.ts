import assert from 'node:assert/strict';
import {test} from 'vite-plus/test';
import serverPackage from '../package.json';
import {createApi, DEFAULT_LIMITS, type Limits} from '../src/api';
import {isAuthMessage, sameToken} from '../src/live';
import {sqlite} from '../src/node-sqlite';
import {SqlChangeLog} from '../src/sql-change-log';
import {EXPORT_FORMAT, exportLibrary, importLibrary} from '../src/transfer';
import {
	recordKey,
	type SyncChange,
} from '../../extension/src/shared/sync/changes';
import {startClock, tick} from '../../extension/src/shared/sync/clock';
import {
	generateDataKey,
	importDataKey,
	sealValue,
} from '../../extension/src/shared/private-lock';
import {
	syncedTrash,
	TRASH_SYNC_MAX_BYTES,
} from '../../extension/src/shared/trash';

const TOKEN = 'test-token-0123456789-abcdefghijklmnop';
const T0 = Date.UTC(2026, 10, 1);

function server(limits?: Partial<Limits>) {
	const applied: number[] = [];
	const log = new SqlChangeLog(sqlite(':memory:'));
	const app = createApi({
		token: TOKEN,
		log: () => log,
		limits,
		now: () => T0,
		onApplied(cursor) {
			applied.push(cursor);
		},
	});
	const call = async (path: string, init: RequestInit = {}, token = TOKEN) => {
		const response = await app.request(path, {
			...init,
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': 'application/json',
			},
		});
		return {
			status: response.status,
			body: (await response.json()) as Record<string, unknown>,
		};
	};

	const push = (changes: unknown[]) =>
		call('/v1/changes', {method: 'POST', body: JSON.stringify({changes})});
	return {app, applied, call, log, push};
}

const folder = (id: string, offset = 0, value: unknown = id): SyncChange => ({
	kind: 'folder',
	id,
	h: tick(startClock(), T0 + offset).h,
	d: 'device-a',
	value,
});

test('the API refuses a missing or wrong token but answers health checks', async () => {
	const {app, call} = server();
	assert.equal((await app.request('/health')).status, 200);
	assert.equal((await app.request('/v1/status')).status, 401);
	assert.equal((await call('/v1/status', {}, 'wrong')).status, 401);
	assert.equal((await call('/v1/status')).status, 200);
});

test('a pushed change comes back from a pull, and only real changes notify devices', async () => {
	const {applied, call, push} = server();
	const change = folder('f1');
	assert.deepEqual((await push([change])).body, {
		results: ['applied'],
		cursor: 1,
	});
	assert.deepEqual((await push([change])).body, {
		results: ['superseded'],
		cursor: 1,
	});
	assert.deepEqual(applied, [1]);

	assert.deepEqual((await call('/v1/changes?cursor=0')).body, {
		resync: false,
		changes: [change],
		cursor: 1,
		more: false,
		purged: 0,
	});
	assert.deepEqual((await call('/v1/status')).body, {
		protocol: 1,
		version: serverPackage.version,
		cursor: 1,
		records: 1,
		limits: DEFAULT_LIMITS,
		features: [
			'private',
			'key',
			'preview',
			'trash',
			'notes',
			'tags',
			'sources',
			'settings',
		],
	});
});

test('a trash entry is kept and handed back like any record, and its delete is a tombstone', async () => {
	const {call, push} = server();
	const entry = {
		kind: 'trash',
		id: 'gone-1',
		h: tick(startClock(), T0).h,
		d: 'device-a',
		value: {id: 'gone-1', kind: 'bookmark', data: {}},
	} as SyncChange;
	assert.equal((await push([entry])).status, 200);
	const pulled = (await call('/v1/changes?cursor=0')).body.changes as Array<{
		kind: string;
		id: string;
	}>;
	assert.deepEqual(
		pulled.map((change) => [change.kind, change.id]),
		[['trash', 'gone-1']],
	);
	const {value: _value, ...rest} = entry;
	const deleted = {...rest, h: tick(startClock(), T0 + 1).h, deleted: true};
	assert.equal((await push([deleted])).status, 200);
	const after = (await call('/v1/changes?cursor=0')).body.changes as Array<{
		deleted?: boolean;
	}>;
	assert.equal(after[0].deleted, true);
});

test('a leftover thumb change is answered without being stored, and does not refuse its batch', async () => {
	const {call, push} = server();
	const thumb = {...folder('old'), kind: 'thumb'};
	const response = await push([thumb, folder('kept')]);
	assert.equal(response.status, 200);
	assert.deepEqual(response.body.results, ['superseded', 'applied']);
	const pulled = (await call('/v1/changes?cursor=0')).body.changes as Array<{
		id: string;
	}>;
	assert.deepEqual(
		pulled.map((change) => change.id),
		['kept'],
	);
});

test('a stored thumb record is left out of a pull and the cursor moves past it', async () => {
	const {call, log, push} = server();
	log.push([{...folder('old'), kind: 'thumb'} as unknown as SyncChange], T0);
	await push([folder('kept', 1)]);
	const first = (await call('/v1/changes?cursor=0&limit=1')).body;
	assert.deepEqual(first.changes, []);
	assert.deepEqual([first.cursor, first.more], [1, true]);
	const rest = (await call('/v1/changes?cursor=1&limit=1')).body;
	assert.equal((rest.changes as unknown[]).length, 1);
	assert.deepEqual([rest.cursor, rest.more], [2, false]);
});

test('a push with a malformed change is refused whole', async () => {
	const {call, push} = server();
	const response = await push([folder('ok'), {kind: 'folder', id: 'bad'}]);
	assert.deepEqual(response, {
		status: 400,
		body: {error: 'bad_change', index: 1},
	});
	assert.equal((await call('/v1/status')).body.cursor, 0);

	assert.equal(
		(await push(Array.from({length: 501}, (_, index) => folder(`f${index}`))))
			.status,
		400,
	);
	assert.equal(
		(await call('/v1/changes', {method: 'POST', body: '{not json'})).body.error,
		'bad_json',
	);
	assert.equal(
		(await push([folder('big', 0, 'x'.repeat(300 * 1024))])).status,
		413,
	);
	assert.equal((await call('/v1/changes?cursor=-1')).status, 400);
	assert.equal((await call('/v1/changes?limit=5000')).status, 400);
});

test('the largest trash entry apps send is accepted, sealed or not', async () => {
	const {push} = server();
	const entry = {
		id: 'i'.repeat(100),
		kind: 'bookmark' as const,
		deletedAt: T0,
		label: '',
		origin: '',
		count: 1,
		data: {text: ''},
	};
	const room =
		TRASH_SYNC_MAX_BYTES -
		new TextEncoder().encode(JSON.stringify(entry)).length;
	const key = await importDataKey(generateDataKey());
	for (const [index, unit] of ['x', '€', '"'].entries()) {
		const width = new TextEncoder().encode(JSON.stringify(unit)).length - 2;
		const text =
			unit.repeat(Math.floor(room / width)) + 'x'.repeat(room % width);
		const value = syncedTrash({...entry, data: {text}});
		assert.ok(value);
		assert.equal(
			new TextEncoder().encode(JSON.stringify(value)).length,
			TRASH_SYNC_MAX_BYTES,
		);
		const change = {
			kind: 'trash' as const,
			id: entry.id,
			h: tick(startClock(), T0 + index * 2).h,
			d: '"'.repeat(64),
			value,
		};
		const plain = await push([change]);
		assert.deepEqual(plain.body.results, ['applied']);
		const sealed = await push([
			{
				...change,
				h: tick(startClock(), T0 + index * 2 + 1).h,
				value: await sealValue(key, recordKey(change), value),
			},
		]);
		assert.deepEqual(sealed.body.results, ['applied']);
	}
});

test('a full library refuses new records but still takes deletes', async () => {
	const {push} = server({maxRecords: 2});
	await push([folder('a'), folder('b')]);
	assert.deepEqual((await push([folder('c')])).body, {
		error: 'quota',
		maxRecords: 2,
	});
	const remove = {...folder('a', 5), deleted: true};
	delete remove.value;
	assert.deepEqual((await push([remove])).body, {
		results: ['applied'],
		cursor: 3,
	});
});

test('the live channel needs the token in its first message', () => {
	assert.ok(isAuthMessage(JSON.stringify({type: 'auth', token: TOKEN}), TOKEN));
	assert.ok(
		!isAuthMessage(JSON.stringify({type: 'auth', token: `${TOKEN}x`}), TOKEN),
	);
	assert.ok(!isAuthMessage(JSON.stringify({type: 'auth'}), TOKEN));
	assert.ok(!isAuthMessage('ping', TOKEN));
	assert.ok(sameToken(TOKEN, TOKEN));
	assert.ok(!sameToken('', TOKEN));
	assert.ok(!sameToken(TOKEN.slice(0, -1), TOKEN));
});

test('the extension can call the server across origins without a host permission', async () => {
	const {app} = server();
	const preflight = await app.request('/v1/changes', {
		method: 'OPTIONS',
		headers: {
			Origin: 'chrome-extension://abc',
			'Access-Control-Request-Method': 'POST',
			'Access-Control-Request-Headers': 'authorization, content-type',
		},
	});
	assert.equal(preflight.status, 204);
	assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), '*');
	assert.match(
		preflight.headers.get('Access-Control-Allow-Headers') ?? '',
		/Authorization/,
	);
	const refused = await app.request('/v1/status', {
		headers: {Origin: 'chrome-extension://abc'},
	});
	assert.equal(refused.headers.get('Access-Control-Allow-Origin'), '*');
});

test('a runaway client is slowed down, and the next minute is open again', async () => {
	let time = T0;
	const app = createApi({
		token: TOKEN,
		log: (() => {
			const log = new SqlChangeLog(sqlite(':memory:'));
			return () => log;
		})(),
		limits: {requestsPerMinute: 2},
		now: () => time,
	});
	const status = async () =>
		app.request('/v1/status', {headers: {Authorization: `Bearer ${TOKEN}`}});
	assert.equal((await status()).status, 200);
	assert.equal((await status()).status, 200);
	time += 20_000;
	const limited = await status();
	assert.equal(limited.status, 429);
	assert.equal(limited.headers.get('Retry-After'), '40');
	assert.equal((await app.request('/health')).status, 200);
	time += 40_000;
	assert.equal((await status()).status, 200);
});

test('the Docker server gzips its answers', async () => {
	const app = createApi({
		token: TOKEN,
		log: (() => {
			const log = new SqlChangeLog(sqlite(':memory:'));
			return () => log;
		})(),
		compress: true,
		now: () => T0,
	});
	const headers = {
		Authorization: `Bearer ${TOKEN}`,
		'Content-Type': 'application/json',
		'Accept-Encoding': 'gzip',
	};
	await app.request('/v1/changes', {
		method: 'POST',
		headers,
		body: JSON.stringify({
			changes: Array.from({length: 50}, (_, index) => folder(`f${index}`)),
		}),
	});
	const pulled = await app.request('/v1/changes?cursor=0', {headers});
	assert.equal(pulled.headers.get('Content-Encoding'), 'gzip');
	const text = await new Response(
		pulled.body!.pipeThrough(new DecompressionStream('gzip')),
	).text();
	assert.equal((JSON.parse(text) as {changes: unknown[]}).changes.length, 50);
});

test('a library exported from one server and imported into another is the same library', async () => {
	const from = server();
	const to = server();
	const deleted = {...folder('gone', 5), deleted: true};
	delete deleted.value;
	await from.push([folder('a'), folder('b'), deleted]);
	await from.call('/v1/key', {
		method: 'POST',
		body: JSON.stringify({key: 'wrapped key', previous: null}),
	});
	const target = (app: ReturnType<typeof createApi>) => ({
		url: 'https://sync.example.test',
		token: TOKEN,
		fetch: async (url: string, init: RequestInit) => app.request(url, init),
	});

	const lines: string[] = [];
	assert.equal(
		await exportLibrary(target(from.app), (line) => {
			lines.push(line);
		}),
		3,
	);
	assert.equal(
		(JSON.parse(lines[0]) as {format: string}).format,
		EXPORT_FORMAT,
	);

	const read = async function* () {
		yield* lines;
	};

	assert.deepEqual(await importLibrary(target(to.app), read()), {
		applied: 3,
		superseded: 0,
		stale: 0,
		clock: 0,
	});
	assert.deepEqual((await to.call('/v1/key')).body, {key: 'wrapped key'});
	const pull = async (app: ReturnType<typeof createApi>) =>
		(await (
			await app.request('/v1/changes?cursor=0', {
				headers: {Authorization: `Bearer ${TOKEN}`},
			})
		).json()) as {
			changes: unknown[];
		};
	assert.deepEqual(
		(await pull(to.app)).changes,
		(await pull(from.app)).changes,
	);
	assert.deepEqual(await importLibrary(target(to.app), read()), {
		applied: 0,
		superseded: 3,
		stale: 0,
		clock: 0,
	});

	const notAnExport = async function* () {
		yield '{"format":"something-else"}';
	};

	await assert.rejects(
		importLibrary(target(to.app), notAnExport()),
		/not a TabLodge sync export/,
	);
});

test('the server keeps one wrapped key per library and never lets a device overwrite another device’s key', async () => {
	const {call} = server();
	assert.deepEqual((await call('/v1/key')).body, {key: null});
	const set = (key: string, previous: string | null) =>
		call('/v1/key', {method: 'POST', body: JSON.stringify({key, previous})});

	assert.equal((await set('first', null)).status, 200);
	const raced = await set('second', null);
	assert.equal(raced.status, 409);
	assert.equal(raced.body.key, 'first');
	assert.equal((await set('rewrapped', 'first')).status, 200);
	assert.deepEqual((await call('/v1/key')).body, {key: 'rewrapped'});
	assert.equal((await set('', 'rewrapped')).status, 400);
	assert.equal(
		(await call('/v1/key', {method: 'POST', body: '{'})).status,
		400,
	);
});

test('the wrapped key survives a restart of the server', () => {
	const database = sqlite(':memory:');
	const first = new SqlChangeLog(database);
	assert.equal(first.replaceKey('wrapped', null), true);
	assert.equal(new SqlChangeLog(database).key, 'wrapped');
});
