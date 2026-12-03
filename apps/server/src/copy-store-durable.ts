import type {PageCopy} from '../../extension/src/shared/copy-format';
import {
	createCopyStore,
	isCopyId,
	type CopyLimits,
	type CopyStorage,
	type CopyStore,
} from '../../extension/src/shared/sync/page-copies';

const CHUNK_CHARS = 400_000;
const META_PREFIX = 'copy:';
const META_SUFFIX = ':meta';
const CHUNK_SUFFIX = ':chunk:';

export type CopyRowStorage = {
	get<T>(key: string): Promise<T | undefined>;
	put<T>(key: string, value: T): Promise<void>;
	delete(key: string): Promise<boolean>;
	list<T>(options: {prefix: string}): Promise<Map<string, T>>;
};

type CopyMeta = {v: 1; size: number; chunks: number};

const isMeta = (value: unknown): value is CopyMeta =>
	typeof value === 'object' &&
	value !== null &&
	(value as CopyMeta).v === 1 &&
	Number.isSafeInteger((value as CopyMeta).size) &&
	Number.isSafeInteger((value as CopyMeta).chunks) &&
	(value as CopyMeta).chunks >= 1;

export class DurableObjectCopyStorage implements CopyStorage {
	constructor(private readonly rows: CopyRowStorage) {}

	private metaKey(id: string) {
		return `${META_PREFIX}${id}${META_SUFFIX}`;
	}

	private chunkKey(id: string, index: number) {
		return `${META_PREFIX}${id}${CHUNK_SUFFIX}${index}`;
	}

	async usage() {
		const metas = await this.rows.list<CopyMeta>({prefix: META_PREFIX});
		let count = 0;
		let bytes = 0;
		for (const [key, meta] of metas) {
			if (!key.endsWith(META_SUFFIX) || !isMeta(meta)) {
				continue;
			}

			count += 1;
			bytes += meta.size;
		}

		return {count, bytes};
	}

	async read(id: string): Promise<unknown> {
		if (!isCopyId(id)) {
			return undefined;
		}

		const meta = await this.rows.get<CopyMeta>(this.metaKey(id));
		if (!isMeta(meta)) {
			return undefined;
		}

		let text = '';
		for (let index = 0; index < meta.chunks; index += 1) {
			const chunk = await this.rows.get<string>(this.chunkKey(id, index));
			if (typeof chunk !== 'string') {
				return undefined;
			}

			text += chunk;
		}

		return JSON.parse(text) as unknown;
	}

	async write(id: string, copy: PageCopy, size: number): Promise<void> {
		const text = JSON.stringify(copy);
		const chunks: string[] = [];
		for (let at = 0; at < text.length; at += CHUNK_CHARS) {
			chunks.push(text.slice(at, at + CHUNK_CHARS));
		}

		if (chunks.length === 0) {
			chunks.push('');
		}

		const previous = await this.rows.get<CopyMeta>(this.metaKey(id));
		for (const [index, chunk] of chunks.entries()) {
			await this.rows.put(this.chunkKey(id, index), chunk);
		}

		if (isMeta(previous)) {
			for (let index = chunks.length; index < previous.chunks; index += 1) {
				await this.rows.delete(this.chunkKey(id, index));
			}
		}

		await this.rows.put(this.metaKey(id), {
			v: 1,
			size,
			chunks: chunks.length,
		} satisfies CopyMeta);
	}

	async remove(id: string): Promise<boolean> {
		if (!isCopyId(id)) {
			return false;
		}

		const meta = await this.rows.get<CopyMeta>(this.metaKey(id));
		if (!isMeta(meta)) {
			return false;
		}

		await this.rows.delete(this.metaKey(id));
		for (let index = 0; index < meta.chunks; index += 1) {
			await this.rows.delete(this.chunkKey(id, index));
		}

		return true;
	}
}

export function createDurableCopyStore(
	rows: CopyRowStorage,
	limits: CopyLimits,
): CopyStore {
	return createCopyStore(new DurableObjectCopyStorage(rows), limits);
}
