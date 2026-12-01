import assert from 'node:assert/strict';
import {describe, test} from 'vite-plus/test';
import {DEFAULT_BOOKMARK_COLUMN_ID} from '../../extension/src/shared/bookmark-rules';
import type {BookmarkColumn} from '../../extension/src/shared/types';
import {
	defaultColumnId,
	shouldRememberColumn,
} from '../src/library/last-column';

const column = (id: string, domains?: string[]): BookmarkColumn => ({
	id,
	name: id,
	createdAt: 0,
	isDefault: id === DEFAULT_BOOKMARK_COLUMN_ID,
	...(domains && {domains}),
});

describe('defaultColumnId', () => {
	test('uses the remembered column when it still exists', () => {
		const columns = [
			column(DEFAULT_BOOKMARK_COLUMN_ID),
			column('reading'),
			column('work'),
		];
		assert.equal(defaultColumnId(columns, 'reading'), 'reading');
	});

	test('falls back cleanly when the remembered column was deleted or unset', () => {
		const columns = [column(DEFAULT_BOOKMARK_COLUMN_ID), column('reading')];
		assert.equal(
			defaultColumnId(columns, 'deleted'),
			DEFAULT_BOOKMARK_COLUMN_ID,
		);
		assert.equal(defaultColumnId(columns, ''), DEFAULT_BOOKMARK_COLUMN_ID);
		assert.equal(
			defaultColumnId([column('reading'), column('work')], 'gone'),
			'reading',
		);
		assert.equal(defaultColumnId([], 'gone'), DEFAULT_BOOKMARK_COLUMN_ID);
	});

	test('never defaults to a built-in site source column', () => {
		const columns = [column('source-reddit'), column('reading')];
		assert.equal(defaultColumnId(columns, 'source-reddit'), 'reading');
		assert.equal(defaultColumnId(columns, ''), 'reading');
	});
});

describe('shouldRememberColumn', () => {
	const columns = [
		column(DEFAULT_BOOKMARK_COLUMN_ID),
		column('reading'),
		column('github', ['github.com']),
		column('source-youtube'),
	];

	test('remembers manual saves when no URL rule auto-routed the link', () => {
		assert.equal(
			shouldRememberColumn({
				columns,
				urls: ['https://example.com/article'],
				picked: '',
				target: 'reading',
			}),
			true,
		);
	});

	test('does not overwrite lastColumnId when a URL rule matched without a manual override', () => {
		assert.equal(
			shouldRememberColumn({
				columns,
				urls: ['https://github.com/bberka/TabLodge'],
				picked: '',
				target: 'github',
			}),
			false,
		);
		assert.equal(
			shouldRememberColumn({
				columns,
				urls: [
					'https://github.com/bberka/TabLodge',
					'https://docs.github.com/en',
				],
				picked: '',
				target: 'github',
			}),
			false,
		);
	});

	test('remembers the column when the user explicitly overrides a URL-ruled link', () => {
		assert.equal(
			shouldRememberColumn({
				columns,
				urls: ['https://github.com/bberka/TabLodge'],
				picked: 'reading',
				target: 'reading',
			}),
			true,
		);
	});

	test('never remembers a built-in site source column', () => {
		assert.equal(
			shouldRememberColumn({
				columns,
				urls: ['https://example.com/article'],
				picked: 'source-youtube',
				target: 'source-youtube',
			}),
			false,
		);
	});
});
