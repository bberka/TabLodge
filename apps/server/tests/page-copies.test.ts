import assert from 'node:assert/strict';
import {mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, test} from 'vite-plus/test';
import type {PageCopy} from '../../extension/src/shared/copy-format';
import {
	copyId,
	PAGE_COPIES_FEATURE,
	parseStoredCopy,
} from '../../extension/src/shared/sync/page-copies';
import {createApi, DEFAULT_LIMITS, type Limits} from '../src/api';
import {fileCopyStore} from '../src/copy-store';
import {
	createDurableCopyStore,
	type CopyRowStorage,
} from '../src/copy-store-durable';
import {sqlite} from '../src/node-sqlite';
import {fetchPageCopy} from '../src/page-copy-extract';
import {SqlChangeLog} from '../src/sql-change-log';

const TOKEN = 'page-copies-token-0123456789-abcdefghij';
const BASE = 'https://sync.example.test';
const T0 = Date.UTC(2026, 10, 17);
const URL_A = 'https://example.com/reading';
const URL_B = 'https://example.com/other';

const directories: string[] = [];

const temporaryDirectory = () => {
	const directory = mkdtempSync(join(tmpdir(), 'tablodge-copies-'));
	directories.push(directory);
	return directory;
};

afterEach(() => {
	for (const directory of directories.splice(0)) {
		rmSync(directory, {force: true, recursive: true});
	}
});

const copy = (url: string, blocks: PageCopy['blocks'] = []): PageCopy => ({
	v: 1,
	url,
	title: 'Reading',
	savedAt: T0,
	blocks:
		blocks.length > 0 ? blocks : [{type: 'paragraph', text: 'A paragraph.'}],
});

const authorized = (init: RequestInit = {}): RequestInit => ({
	...init,
	headers: {
		Authorization: `Bearer ${TOKEN}`,
		'Content-Type': 'application/json',
	},
});

const nodeStore = (limits: Partial<Limits> = {}) =>
	fileCopyStore(join(temporaryDirectory(), 'copies'), {
		maxCopyBytes: limits.maxCopyBytes ?? DEFAULT_LIMITS.maxCopyBytes,
		maxCopiesBytes: limits.maxCopiesBytes ?? DEFAULT_LIMITS.maxCopiesBytes,
	});

class MapRows implements CopyRowStorage {
	private readonly rows = new Map<string, unknown>();

	async get<T>(key: string): Promise<T | undefined> {
		return this.rows.get(key) as T | undefined;
	}

	async put<T>(key: string, value: T): Promise<void> {
		this.rows.set(key, value);
	}

	async delete(key: string): Promise<boolean> {
		return this.rows.delete(key);
	}

	async list<T>(options: {prefix: string}): Promise<Map<string, T>> {
		const matched: Array<[string, T]> = [];
		for (const [key, value] of this.rows) {
			if (key.startsWith(options.prefix)) {
				matched.push([key, value as T]);
			}
		}

		return new Map(matched);
	}
}

const durableStore = (limits: Partial<Limits> = {}) =>
	createDurableCopyStore(new MapRows(), {
		maxCopyBytes: limits.maxCopyBytes ?? DEFAULT_LIMITS.maxCopyBytes,
		maxCopiesBytes: limits.maxCopiesBytes ?? DEFAULT_LIMITS.maxCopiesBytes,
	});

function api(
	copies: ReturnType<typeof nodeStore>,
	overrides: Partial<Limits> = {},
	fetchCopy?: (url: string) => Promise<PageCopy | undefined>,
) {
	const log = new SqlChangeLog(sqlite(':memory:'));
	const app = createApi({
		token: TOKEN,
		log: () => log,
		copies: () => copies,
		fetchCopy: fetchCopy && (async (url: string) => fetchCopy(url)),
		limits: {...DEFAULT_LIMITS, ...overrides},
		now: () => T0,
	});
	return {
		fetch: async (url: string, init?: RequestInit) => app.request(url, init),
	};
}

test('status advertises page-copies with limits and usage', async () => {
	const {fetch} = api(nodeStore());
	const response = await fetch(`${BASE}/v1/status`, {
		headers: {Authorization: `Bearer ${TOKEN}`},
	});

	assert.equal(response.status, 200);
	const body = (await response.json()) as {
		protocol: number;
		features: string[];
		copies: {maxCopyBytes: number; maxCopiesBytes: number; count: number};
	};
	assert.ok(body.features.includes(PAGE_COPIES_FEATURE));
	assert.equal(body.copies.maxCopyBytes, DEFAULT_LIMITS.maxCopyBytes);
	assert.equal(body.copies.maxCopiesBytes, DEFAULT_LIMITS.maxCopiesBytes);
	assert.equal(body.copies.count, 0);
});

test('status omits page-copies when no store is configured', async () => {
	const log = new SqlChangeLog(sqlite(':memory:'));
	const app = createApi({token: TOKEN, log: () => log, now: () => T0});
	const response = await app.request(`${BASE}/v1/status`, {
		headers: {Authorization: `Bearer ${TOKEN}`},
	});
	const body = (await response.json()) as {
		features: string[];
		copies?: unknown;
	};
	assert.ok(!body.features.includes(PAGE_COPIES_FEATURE));
	assert.equal(body.copies, undefined);
});

test('stores, reads and deletes a copy', async () => {
	const {fetch} = api(nodeStore());

	const saved = await fetch(
		`${BASE}/v1/copies`,
		authorized({method: 'POST', body: JSON.stringify({copy: copy(URL_A)})}),
	);
	assert.equal(saved.status, 201);
	const record = (await saved.json()) as {id: string; url: string};
	assert.equal(record.url, URL_A);
	assert.equal(record.id, copyId(URL_A));

	const single = await fetch(`${BASE}/v1/copies/${record.id}`, authorized());
	assert.equal(single.status, 200);
	assert.deepEqual((await single.json()) as unknown, record);

	const byUrl = await fetch(
		`${BASE}/v1/copies?url=${encodeURIComponent(URL_A)}`,
		authorized(),
	);
	assert.equal(byUrl.status, 200);
	assert.deepEqual((await byUrl.json()) as unknown, record);

	const gone = await fetch(
		`${BASE}/v1/copies/${record.id}`,
		authorized({method: 'DELETE'}),
	);
	assert.equal(gone.status, 200);

	const missing = await fetch(`${BASE}/v1/copies/${record.id}`, authorized());
	assert.equal(missing.status, 404);
});

test('fetches and extracts when no copy is supplied', async () => {
	let asked: string | undefined;
	const {fetch} = api(nodeStore(), {}, async (url) => {
		asked = url;
		return copy(url, [
			{type: 'heading', text: 'Title'},
			{type: 'paragraph', text: 'Body text.'},
		]);
	});

	const response = await fetch(
		`${BASE}/v1/copies`,
		authorized({method: 'POST', body: JSON.stringify({url: URL_A})}),
	);
	assert.equal(response.status, 201);
	assert.equal(asked, URL_A);
});

test('a page the server cannot read is a 404', async () => {
	const {fetch} = api(nodeStore(), {}, async () => undefined);
	const response = await fetch(
		`${BASE}/v1/copies`,
		authorized({method: 'POST', body: JSON.stringify({url: URL_A})}),
	);
	assert.equal(response.status, 404);
	assert.equal(((await response.json()) as {error: string}).error, 'no_page');
});

test('a copy over the per-copy limit is refused with nothing written', async () => {
	const directory = temporaryDirectory();
	const store = fileCopyStore(join(directory, 'copies'), {
		maxCopyBytes: 200,
		maxCopiesBytes: DEFAULT_LIMITS.maxCopiesBytes,
	});
	const {fetch} = api(store, {maxCopyBytes: 200});
	const response = await fetch(
		`${BASE}/v1/copies`,
		authorized({
			method: 'POST',
			body: JSON.stringify({
				copy: copy(URL_A, [{type: 'paragraph', text: 'x'.repeat(400)}]),
			}),
		}),
	);

	assert.equal(response.status, 413);
	const body = (await response.json()) as {error: string; maxBytes: number};
	assert.equal(body.error, 'copy_too_large');
	assert.equal(body.maxBytes, 200);
	assert.deepEqual(readdirSync(join(directory, 'copies')), []);
	assert.equal((await store.usage()).count, 0);
});

test('the total cap is enforced across copies', async () => {
	const text = 'a'.repeat(300);
	const size = new TextEncoder().encode(
		JSON.stringify(copy(URL_A, [{type: 'paragraph', text}])),
	).length;
	const store = nodeStore({
		maxCopyBytes: size + 64,
		maxCopiesBytes: size * 2 + 32,
	});
	const {fetch} = api(store, {
		maxCopyBytes: size + 64,
		maxCopiesBytes: size * 2 + 32,
	});

	const post = (url: string, body: string) =>
		fetch(
			`${BASE}/v1/copies`,
			authorized({
				method: 'POST',
				body: JSON.stringify({
					copy: copy(url, [{type: 'paragraph', text: body}]),
				}),
			}),
		);

	assert.equal((await post(URL_A, text)).status, 201);
	assert.equal((await post(URL_B, text)).status, 201);

	const third = await post('https://example.com/third', text);
	assert.equal(third.status, 507);
	assert.equal(((await third.json()) as {error: string}).error, 'copies_full');
});

test('script content is stripped and unknown block types dropped', async () => {
	const store = nodeStore();
	const saved = await store.save(
		copy(URL_A, [
			{type: 'paragraph', text: 'Keep <script>alert(1)</script> this'},
			{type: 'paragraph', text: 'Plain.'},
		]),
	);
	assert.ok(saved.ok);
	if (!saved.ok) {
		return;
	}

	const stored = (await store.read(saved.record.id)) as PageCopy;
	const text = stored.blocks.map((block) => block.text).join(' ');
	assert.ok(!text.includes('<script>'));
	assert.ok(!text.includes('alert(1)'));
	assert.ok(text.includes('Keep'));

	const unknown = parseStoredCopy({
		...copy('https://example.com/unknown'),
		blocks: [{type: 'iframe', text: 'nope'}],
	});
	assert.deepEqual(unknown?.blocks, []);
});

test('private and loopback URLs are refused by the server fetch', async () => {
	for (const url of [
		'http://127.0.0.1/',
		'http://localhost/',
		'http://10.0.0.5/',
		'http://169.254.169.254/',
	]) {
		const {fetch} = api(nodeStore(), {}, async () => undefined);
		const response = await fetch(
			`${BASE}/v1/copies`,
			authorized({method: 'POST', body: JSON.stringify({url})}),
		);
		assert.equal(response.status, 404, url);
	}
});

test('login-only and unreachable pages report no_page', async () => {
	const {fetch} = api(nodeStore(), {}, async () => undefined);
	const response = await fetch(
		`${BASE}/v1/copies`,
		authorized({
			method: 'POST',
			body: JSON.stringify({url: 'https://example.com/login'}),
		}),
	);
	assert.equal(response.status, 404);
	assert.equal(((await response.json()) as {error: string}).error, 'no_page');
});

test('a malformed payload is refused', async () => {
	const {fetch} = api(nodeStore());

	for (const body of [
		'not json',
		JSON.stringify({}),
		JSON.stringify({url: ''}),
	]) {
		const response = await fetch(
			`${BASE}/v1/copies`,
			authorized({method: 'POST', body}),
		);
		assert.ok(response.status >= 400, body);
	}

	const wrongUrl = await fetch(
		`${BASE}/v1/copies`,
		authorized({
			method: 'POST',
			body: JSON.stringify({url: URL_A, copy: copy(URL_B)}),
		}),
	);
	assert.equal(wrongUrl.status, 400);
});

test('requests need the bearer token', async () => {
	const {fetch} = api(nodeStore());
	assert.equal((await fetch(`${BASE}/v1/copies`)).status, 401);
	assert.equal((await fetch(`${BASE}/v1/status`)).status, 401);
});

test('the Durable Object store chunks and round-trips', async () => {
	const rows = new MapRows();
	const store = createDurableCopyStore(rows, {
		maxCopyBytes: 5_000_000,
		maxCopiesBytes: DEFAULT_LIMITS.maxCopiesBytes,
	});

	const saved = await store.save(
		copy(URL_A, [{type: 'paragraph', text: 'z'.repeat(1_200_000)}]),
	);
	assert.ok(saved.ok);
	if (!saved.ok) {
		return;
	}

	const chunks = [
		...(await rows.list<unknown>({prefix: 'copy:'})).keys(),
	].filter((key) => key.includes(':chunk:'));
	assert.ok(chunks.length > 1);

	const read = await store.read(saved.record.id);
	assert.equal((read as PageCopy).blocks[0]?.text.length, 1_200_000);

	assert.equal(await store.remove(saved.record.id), true);
	assert.equal((await rows.list({prefix: 'copy:'})).size, 0);
});

test('the Durable Object store enforces the per-copy limit', async () => {
	const store = durableStore({maxCopyBytes: 300});
	const result = await store.save(
		copy(URL_A, [{type: 'paragraph', text: 'y'.repeat(600)}]),
	);
	assert.deepEqual(result, {ok: false, reason: 'too-large'});
	assert.equal((await store.usage()).count, 0);
});

test('the Durable Object store serves copies over HTTP', async () => {
	const store = durableStore();
	const {fetch} = api(store);
	const saved = await fetch(
		`${BASE}/v1/copies`,
		authorized({method: 'POST', body: JSON.stringify({copy: copy(URL_A)})}),
	);
	assert.equal(saved.status, 201);
	const record = (await saved.json()) as {id: string};
	const read = await fetch(`${BASE}/v1/copies/${record.id}`, authorized());
	assert.equal(read.status, 200);
	assert.equal(((await read.json()) as {url: string}).url, URL_A);
});

test('per-copy writes are atomic on the file store', async () => {
	const directory = temporaryDirectory();
	const store = fileCopyStore(join(directory, 'copies'), {
		maxCopyBytes: 500,
		maxCopiesBytes: DEFAULT_LIMITS.maxCopiesBytes,
	});

	const kept = await store.save(copy(URL_A));
	assert.ok(kept.ok);
	const before = readdirSync(join(directory, 'copies'));

	const refused = await store.save(
		copy(URL_B, [{type: 'paragraph', text: 'w'.repeat(5000)}]),
	);
	assert.deepEqual(refused, {ok: false, reason: 'too-large'});
	assert.deepEqual(readdirSync(join(directory, 'copies')), before);
});

test('saving the same url replaces the copy and its usage', async () => {
	const store = nodeStore();
	const first = await store.save(copy(URL_A));
	const second = await store.save(
		copy(URL_A, [{type: 'paragraph', text: 'Replaced body.'}]),
	);
	assert.ok(first.ok);
	assert.ok(second.ok);

	const record = await store.read(copyId(URL_A));
	assert.equal(record?.blocks[0]?.text, 'Replaced body.');
	assert.equal((await store.usage()).count, 1);
});

test('extraction reads text blocks from a real page', async () => {
	const html = `<!doctype html><html><head><title>Reading</title></head><body>
		<article><h1>A heading</h1><p>First paragraph.</p><p>Second paragraph.</p>
		<script>alert('nope')</script></article></body></html>`;
	const extracted = await fetchPageCopy('https://example.com/reading', T0, {
		async resolve() {
			return ['93.184.216.34'];
		},
		fetch: async () =>
			new Response(html, {headers: {'content-type': 'text/html'}}),
	});

	assert.ok(extracted);
	assert.equal(extracted.url, 'https://example.com/reading');
	const text = extracted.blocks.map((block) => block.text).join(' ');
	assert.ok(text.includes('First paragraph.'));
	assert.ok(!text.includes('alert'));
});

test('extraction refuses private addresses before fetching', async () => {
	for (const url of [
		'http://127.0.0.1/secret',
		'http://localhost/secret',
		'http://169.254.169.254/latest/meta-data',
		'http://2130706433/',
	]) {
		let called = false;
		const extracted = await fetchPageCopy(url, T0, {
			async resolve() {
				return ['127.0.0.1'];
			},
			async fetch() {
				called = true;
				return new Response('<p>nope</p>', {
					headers: {'content-type': 'text/html'},
				});
			},
		});
		assert.equal(extracted, undefined, url);
		assert.equal(called, false, url);
	}
});

test('extraction refuses a public host that resolves to a private address', async () => {
	let called = false;
	const extracted = await fetchPageCopy('https://rebind.example.com/', T0, {
		async resolve() {
			return ['10.0.0.7'];
		},
		async fetch() {
			called = true;
			return new Response('<p>nope</p>', {
				headers: {'content-type': 'text/html'},
			});
		},
	});
	assert.equal(extracted, undefined);
	assert.equal(called, false);
});
