import {isRecord} from './library-values';

export const COPY_BLOCK_TYPES = [
	'heading',
	'paragraph',
	'item',
	'quote',
	'code',
] as const;
export type CopyBlockType = (typeof COPY_BLOCK_TYPES)[number];
export type CopyBlock = {type: CopyBlockType; text: string};

export type PageCopy = {
	v: 1;
	url: string;
	title: string;
	byline?: string;
	savedAt: number;
	blocks: CopyBlock[];
};

const TITLE_MAX = 300;
const BYLINE_MAX = 200;
const BLOCK_TYPES: ReadonlySet<string> = new Set(COPY_BLOCK_TYPES);

const isControlCharacter = (character: string) => {
	const code = character.codePointAt(0) ?? 0;
	return code < 0x20 || code === 0x7f;
};

export function copyCleanText(
	value: unknown,
	fallback: unknown = '',
	max = 240,
): string {
	const text = [...String(value ?? '')]
		.map((character) => (isControlCharacter(character) ? ' ' : character))
		.join('')
		.trim()
		.slice(0, max);
	return text || String(fallback).slice(0, max);
}

export function copyUrl(value: unknown): string | null {
	if (typeof value !== 'string' || value.length > 16_384) {
		return null;
	}

	try {
		const url = new URL(value);
		return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
	} catch {
		return null;
	}
}

export function parsePageCopy(value: unknown): PageCopy | undefined {
	if (!isRecord(value) || value.v !== 1 || !Array.isArray(value.blocks)) {
		return undefined;
	}

	const url = copyUrl(value.url);
	const savedAt = Number(value.savedAt);
	if (!url || !Number.isFinite(savedAt) || savedAt <= 0) {
		return undefined;
	}

	const blocks: CopyBlock[] = [];
	for (const block of value.blocks as unknown[]) {
		if (
			isRecord(block) &&
			typeof block.type === 'string' &&
			BLOCK_TYPES.has(block.type) &&
			typeof block.text === 'string' &&
			block.text.trim() !== ''
		) {
			blocks.push({type: block.type as CopyBlockType, text: block.text});
		}
	}

	const byline = copyCleanText(value.byline, '', BYLINE_MAX);
	return {
		v: 1,
		url,
		title: copyCleanText(value.title, url, TITLE_MAX),
		...(byline && {byline}),
		savedAt,
		blocks,
	};
}

export {TITLE_MAX as COPY_TITLE_MAX, BYLINE_MAX as COPY_BYLINE_MAX};
