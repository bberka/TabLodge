import assert from 'node:assert/strict';
import {describe, test} from 'vite-plus/test';
import {DEFAULT_BOOKMARK_COLUMN_ID} from '../../extension/src/shared/bookmark-rules';
import type {BookmarkColumn} from '../../extension/src/shared/types';
import {addBookmark} from '../src/library/board-edits';
import {
	defaultColumnId,
	shouldRememberColumn,
} from '../src/library/last-column';
import {emptyStore} from '../src/library/store-shape';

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

	test('ignores lastColumnId and picks the first non-source column when rememberLastColumn is false', () => {
		const columns = [
			column('source-reddit'),
			column('reading'),
			column(DEFAULT_BOOKMARK_COLUMN_ID),
			column('work'),
		];
		assert.equal(defaultColumnId(columns, 'work', true), 'work');
		assert.equal(defaultColumnId(columns, 'work', false), 'reading');
		assert.equal(
			defaultColumnId([column('source-reddit')], 'source-reddit', false),
			DEFAULT_BOOKMARK_COLUMN_ID,
		);
	});

	test('URL rules still take precedence when rememberLastBookmarkColumn is false', () => {
		const store = emptyStore(0);
		const github = column('github', ['github.com']);
		const next = addBookmark(
			{
				...store,
				bookmarkColumns: [...store.bookmarkColumns, github],
				settings: {...store.settings, rememberLastBookmarkColumn: false},
			},
			{
				url: 'https://github.com/bberka/TabLodge',
				title: 'TabLodge',
				columnId: defaultColumnId(
					[...store.bookmarkColumns, github],
					'work',
					false,
				),
			},
			'b1',
			1,
		);
		assert.equal(next.bookmarks[0]?.columnId, 'github');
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
