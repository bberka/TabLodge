import {hashText, isRecord} from '../library-values';
import {parsePageCopy, type PageCopy} from '../copy-format';

export const PAGE_COPIES_FEATURE = 'page-copies';
export const COPIES_PREFIX = '/v1/copies';
export const DEFAULT_MAX_COPY_BYTES = 1_000_000;
export const DEFAULT_MAX_COPIES_BYTES = 200_000_000;

export type CopyLimits = {
	maxCopyBytes: number;
	maxCopiesBytes: number;
};

export type CopyUsage = CopyLimits & {count: number; usedBytes: number};

export type CopyRecord = PageCopy & {id: string; size: number};

export type CopyStorageUsage = {count: number; bytes: number};

export type CopyStorage = {
	read(id: string): Promise<unknown>;
	write(id: string, copy: PageCopy, size: number): Promise<void>;
	remove(id: string): Promise<boolean>;
	usage(): Promise<CopyStorageUsage>;
};

export type CopySaveResult =
	| {ok: true; record: CopyRecord}
	| {ok: false; reason: 'empty' | 'too-large' | 'full'};

export type CopyStore = {
	usage(): Promise<CopyUsage>;
	read(id: string): Promise<CopyRecord | undefined>;
	readUrl(url: string): Promise<CopyRecord | undefined>;
	save(copy: PageCopy): Promise<CopySaveResult>;
	remove(id: string): Promise<boolean>;
};

const COPY_ID = /^[\da-z]{1,64}$/;
const SCRIPT_ELEMENT = /<script\b[\s\S]*?<\/script\s*>/gi;
const SCRIPT_TAG = /<\/?script\b[^>]*>/gi;

export const isCopyId = (value: string): boolean => COPY_ID.test(value);

export const copyId = (url: string): string => hashText(url);

export const copyBytes = (copy: PageCopy): number =>
	new TextEncoder().encode(JSON.stringify(copy)).length;

export const stripScripts = (text: string): string =>
	text.replaceAll(SCRIPT_ELEMENT, ' ').replaceAll(SCRIPT_TAG, ' ');

const textBlocks = (copy: PageCopy): PageCopy => ({
	...copy,
	blocks: copy.blocks.flatMap(({type, text}) => {
		const kept = stripScripts(text).trim();
		return kept === '' ? [] : [{type, text: kept}];
	}),
});

export function parseStoredCopy(value: unknown): PageCopy | undefined {
	const copy = parsePageCopy(value);
	return copy && textBlocks(copy);
}

export function copyRecord(copy: PageCopy): CopyRecord {
	return {...copy, id: copyId(copy.url), size: copyBytes(copy)};
}

export function parseCopyRecord(value: unknown): CopyRecord | undefined {
	if (!isRecord(value) || typeof value.id !== 'string' || !isCopyId(value.id)) {
		return undefined;
	}

	const copy = parseStoredCopy(value);
	if (!copy) {
		return undefined;
	}

	const size = Number(value.size);
	return {
		...copy,
		id: value.id,
		size: Number.isSafeInteger(size) && size >= 0 ? size : copyBytes(copy),
	};
}

const wholeNumber = (value: unknown): number | undefined => {
	const number = Number(value);
	return Number.isSafeInteger(number) && number >= 0 ? number : undefined;
};

export function readCopyUsage(value: unknown): CopyUsage | undefined {
	if (!isRecord(value)) {
		return undefined;
	}

	const maxCopyBytes = wholeNumber(value.maxCopyBytes);
	const maxCopiesBytes = wholeNumber(value.maxCopiesBytes);
	const count = wholeNumber(value.count);
	const usedBytes = wholeNumber(value.usedBytes);
	return maxCopyBytes === undefined ||
		maxCopiesBytes === undefined ||
		count === undefined ||
		usedBytes === undefined
		? undefined
		: {maxCopyBytes, maxCopiesBytes, count, usedBytes};
}

export function copiesSupport(status: unknown): CopyUsage | undefined {
	return isRecord(status) &&
		Array.isArray(status.features) &&
		status.features.includes(PAGE_COPIES_FEATURE)
		? readCopyUsage(status.copies)
		: undefined;
}

export function createCopyStore(
	storage: CopyStorage,
	limits: CopyLimits,
): CopyStore {
	let queue: Promise<unknown> = Promise.resolve();
	const serial = <T>(work: () => Promise<T>): Promise<T> => {
		const next = queue.then(work);
		queue = next.catch(() => undefined);
		return next;
	};

	const read = async (id: string): Promise<CopyRecord | undefined> => {
		if (!isCopyId(id)) {
			return undefined;
		}

		try {
			const copy = parseStoredCopy(await storage.read(id));
			return copy ? copyRecord(copy) : undefined;
		} catch {
			return undefined;
		}
	};

	const place = async (copy: PageCopy): Promise<CopySaveResult> => {
		const safe = textBlocks(copy);
		if (safe.blocks.length === 0) {
			return {ok: false, reason: 'empty'};
		}

		const size = copyBytes(safe);
		if (size > limits.maxCopyBytes) {
			return {ok: false, reason: 'too-large'};
		}

		const id = copyId(safe.url);
		const previous = await read(id);
		const {bytes} = await storage.usage();
		if (bytes - (previous?.size ?? 0) + size > limits.maxCopiesBytes) {
			return {ok: false, reason: 'full'};
		}

		await storage.write(id, safe, size);
		return {ok: true, record: {...safe, id, size}};
	};

	return {
		async usage() {
			const {count, bytes} = await storage.usage();
			return {...limits, count, usedBytes: bytes};
		},

		read,

		async readUrl(url: string) {
			const copy = await read(copyId(url));
			return copy?.url === url ? copy : undefined;
		},

		save: (copy) => serial(async () => place(copy)),

		remove: (id) => serial(async () => storage.remove(id)),
	};
}

export function megabytes(bytes: number): string {
	return `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;
}

const positiveOr = (value: unknown, fallback: number) => {
	const number = Number(value);
	return Number.isSafeInteger(number) && number > 0 ? number : fallback;
};

export function copyErrorMessage(
	code: string,
	detail: Record<string, unknown> = {},
): string {
	switch (code) {
		case 'copy_too_large': {
			return `This page is too long for the server. The server keeps a copy of up to ${megabytes(positiveOr(detail.maxBytes, DEFAULT_MAX_COPY_BYTES))}.`;
		}

		case 'copies_full': {
			return `The server is full of copies (${megabytes(positiveOr(detail.maxCopiesBytes, DEFAULT_MAX_COPIES_BYTES))}). Delete a copy you no longer need, then try again.`;
		}

		case 'no_page': {
			return 'The server could not read this page.';
		}

		default: {
			return 'The server turned down this copy.';
		}
	}
}
