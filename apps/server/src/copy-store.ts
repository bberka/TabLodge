import {randomUUID} from 'node:crypto';
import {
	mkdirSync,
	readFileSync,
	readdirSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import {join} from 'node:path';
import type {PageCopy} from '../../extension/src/shared/copy-format';
import {
	createCopyStore,
	isCopyId,
	type CopyLimits,
	type CopyStorage,
	type CopyStore,
} from '../../extension/src/shared/sync/page-copies';

const COPY_FILE = /^([\da-z]{1,64})\.json$/;

export class FileCopyStorage implements CopyStorage {
	private readonly sizes = new Map<string, number>();
	private scanned = false;

	constructor(private readonly directory: string) {
		mkdirSync(directory, {recursive: true});
	}

	private scan() {
		if (this.scanned) {
			return;
		}

		this.scanned = true;
		for (const name of readdirSync(this.directory)) {
			const id = COPY_FILE.exec(name)?.[1];
			if (!id) {
				continue;
			}

			try {
				this.sizes.set(id, statSync(join(this.directory, name)).size);
			} catch {}
		}
	}

	private path(id: string) {
		return join(this.directory, `${id}.json`);
	}

	async usage() {
		this.scan();
		let bytes = 0;
		for (const size of this.sizes.values()) {
			bytes += size;
		}

		return {count: this.sizes.size, bytes};
	}

	async read(id: string): Promise<unknown> {
		if (!isCopyId(id)) {
			return undefined;
		}

		try {
			return JSON.parse(readFileSync(this.path(id), 'utf8')) as unknown;
		} catch {
			return undefined;
		}
	}

	async write(id: string, copy: PageCopy, size: number): Promise<void> {
		this.scan();
		const staging = `${this.path(id)}.${randomUUID()}.tmp`;
		try {
			writeFileSync(staging, JSON.stringify(copy));
			renameSync(staging, this.path(id));
		} catch (error) {
			rmSync(staging, {force: true});
			throw error;
		}

		this.sizes.set(id, size);
	}

	async remove(id: string): Promise<boolean> {
		if (!isCopyId(id)) {
			return false;
		}

		this.scan();
		if (!this.sizes.has(id)) {
			return false;
		}

		rmSync(this.path(id), {force: true});
		this.sizes.delete(id);
		return true;
	}
}

export function fileCopyStore(
	directory: string,
	limits: CopyLimits,
): CopyStore {
	return createCopyStore(new FileCopyStorage(directory), limits);
}
