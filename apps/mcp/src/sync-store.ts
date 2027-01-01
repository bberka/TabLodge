import {SCHEMA_VERSION} from '../../extension/src/shared/library-index';
import {DEFAULT_SETTINGS} from '../../extension/src/shared/library-normalize';
import {isRecord} from '../../extension/src/shared/library-values';
import {
	fromBase64,
	importDataKey,
	isSealed,
	openValue,
	sealValue,
} from '../../extension/src/shared/private-lock';
import {
	joinSyncKey,
	parseServerKey,
} from '../../extension/src/shared/private-sync';
import {
	recordKey,
	type SyncChange,
} from '../../extension/src/shared/sync/changes';
import {
	createSyncClient,
	SYNC_SETTINGS_KEY,
	SyncError,
	type SyncCodec,
	type SyncHost,
} from '../../extension/src/shared/sync/client';
import type {TrashEntry} from '../../extension/src/shared/trash';
import type {Store} from '../../extension/src/shared/types';
import {assertRegularLibraryUrl, type McpConfig} from './config';

export type McpLibrarySnapshot = {
	store: Store;
	trash: TrashEntry[];
};

export type McpSyncStoreDeps = {
	fetch?: SyncHost['fetch'];
	now?: () => number;
	randomId?: () => string;
};

export type McpSyncStore = {
	readonly allowWrites: boolean;
	read(): Promise<McpLibrarySnapshot>;
	mutate<T>(
		work: (snapshot: McpLibrarySnapshot) => {
			store: Store;
			trash: TrashEntry[];
			result: T;
		},
	): Promise<T>;
	stop(): void;
};

function emptyStore(now: number): Store {
	return {
		schemaVersion: SCHEMA_VERSION,
		groups: [],
		folders: [],
		bookmarkColumns: [],
		bookmarks: [],
		settings: {...DEFAULT_SETTINGS},
		updatedAt: now,
	};
}

export function createLocalCodec(encryptionKey: string | undefined): SyncCodec {
	let activeKey: CryptoKey | undefined;
	let cached: {id: string; wrapped: string; cryptoKey: CryptoKey} | undefined;

	return {
		async prepare(call) {
			const body = await call('/v1/key');
			const stored = isRecord(body) ? body.key : undefined;
			if (stored === null || stored === undefined) {
				activeKey = undefined;
				cached = undefined;
				return;
			}

			const serverKey = parseServerKey(stored);
			if (!serverKey) {
				throw new SyncError(
					'server',
					'The sync server returned an unreadable encryption key.',
				);
			}

			if (encryptionKey === undefined) {
				throw new SyncError(
					'key',
					'This library is encrypted. Set TABLODGE_ENCRYPTION_KEY locally to unlock it.',
				);
			}

			if (cached?.id === serverKey.id && cached.wrapped === serverKey.wrapped) {
				activeKey = cached.cryptoKey;
				return;
			}

			let raw: string;
			try {
				raw = (await joinSyncKey(serverKey, encryptionKey)).raw;
			} catch {
				throw new SyncError(
					'key',
					'The encryption key could not unlock this library.',
				);
			}

			const cryptoKey = await importDataKey(fromBase64(raw));
			cached = {id: serverKey.id, wrapped: serverKey.wrapped, cryptoKey};
			activeKey = cryptoKey;
		},

		async seal(change: SyncChange) {
			return activeKey && !change.deleted
				? {
						...change,
						value: await sealValue(activeKey, recordKey(change), change.value),
					}
				: change;
		},

		async open(change: SyncChange) {
			if (!isSealed(change.value)) {
				return {change, reseal: false};
			}

			if (!activeKey) {
				throw new SyncError(
					'key',
					'This library contains encrypted records. Set TABLODGE_ENCRYPTION_KEY locally to unlock it.',
				);
			}

			try {
				const value = await openValue(
					activeKey,
					recordKey(change),
					change.value,
				);
				return {change: {...change, value}, reseal: false};
			} catch {
				throw new SyncError(
					'key',
					'Some records on the sync server could not be decrypted with the provided encryption key.',
				);
			}
		},
	};
}

export function createMcpSyncStore(
	config: McpConfig,
	deps: McpSyncStoreDeps = {},
): McpSyncStore {
	const safeUrl = assertRegularLibraryUrl(config.url);
	const now = deps.now ?? Date.now;
	const randomId = deps.randomId ?? (() => crypto.randomUUID());
	const fetchImpl: SyncHost['fetch'] =
		deps.fetch ?? ((url, init) => globalThis.fetch(url, init));

	const kv = new Map<string, unknown>([[SYNC_SETTINGS_KEY, false]]);
	let store = emptyStore(now());
	let trash: TrashEntry[] = [];
	let connected = false;
	let queue: Promise<unknown> = Promise.resolve();

	const serialize = <T>(work: () => Promise<T>): Promise<T> => {
		const next = queue.then(work, work);
		queue = next.catch(() => undefined);
		return next;
	};

	const host: SyncHost = {
		async get(key) {
			return kv.get(key);
		},
		async set(key, value) {
			kv.set(key, value);
		},
		async remove(keys) {
			for (const key of keys) {
				kv.delete(key);
			}
		},
		fetch: fetchImpl,
		mutate: serialize,
		async readLibrary() {
			return store;
		},
		async writeLibrary(next) {
			store = next;
		},
		async backup() {},
		trash: {
			async read() {
				return trash;
			},
			async apply(put, remove) {
				const removed = new Set(remove);
				const byId = new Map(
					trash
						.filter((entry) => !removed.has(entry.id))
						.map((entry) => [entry.id, entry]),
				);
				for (const entry of put) {
					byId.set(entry.id, entry);
				}

				trash = [...byId.values()].toSorted(
					(a, b) => b.deletedAt - a.deletedAt,
				);
			},
		},
		codec: createLocalCodec(config.encryptionKey),
		readOnly: !config.allowWrites,
		randomId,
		now,
	};

	const client = createSyncClient(host);

	async function syncAndVerify() {
		let status;
		if (connected) {
			await client.syncNow();
			status = await client.status();
		} else {
			status = await client.connect(safeUrl, config.token);
		}

		if (status.phase === 'error' || status.phase === 'offline') {
			const kind = status.needsKey
				? 'key'
				: status.phase === 'offline'
					? 'offline'
					: status.incompatible
						? 'incompatible'
						: 'server';
			throw new SyncError(kind, status.error ?? 'Sync failed.');
		}

		connected = true;
	}

	return {
		allowWrites: config.allowWrites,

		async read() {
			await syncAndVerify();
			return {store, trash};
		},

		async mutate(work) {
			if (!config.allowWrites) {
				throw new SyncError(
					'config',
					'Write tools are disabled. Start the MCP server with TABLODGE_MCP_ALLOW_WRITES=1 or --allow-writes to enable writes.',
				);
			}

			await syncAndVerify();
			const before = {store, trash};
			const updated = work({store, trash});
			store = updated.store;
			trash = updated.trash;
			try {
				await syncAndVerify();
			} catch (error) {
				store = before.store;
				trash = before.trash;
				throw error;
			}

			return updated.result;
		},

		stop() {
			client.stop();
		},
	};
}
