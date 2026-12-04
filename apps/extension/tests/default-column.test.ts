import assert from 'node:assert/strict';
import {test} from 'vite-plus/test';
import {defaultBookmarkColumnId} from '../src/app/default-column';
import type {BookmarkColumn} from '../src/shared/types';

const column = (id: string): BookmarkColumn => ({
	id,
	name: id,
	createdAt: 0,
	isDefault: false,
});

test('the default is the remembered column when it exists', () => {
	const columns = [column('a'), column('b')];
	assert.equal(defaultBookmarkColumnId(columns, 'b'), 'b');
});

test('a deleted or unset remembered column falls back to the first non-source column', () => {
	const columns = [column('a'), column('b')];
	assert.equal(defaultBookmarkColumnId(columns, 'gone'), 'a');
	assert.equal(defaultBookmarkColumnId(columns, ''), 'a');
	assert.equal(defaultBookmarkColumnId(columns, undefined), 'a');
	assert.equal(defaultBookmarkColumnId([], 'a'), undefined);
});

test('a source column is never the default, even when remembered or first', () => {
	const columns = [column('source-reddit'), column('a')];
	assert.equal(defaultBookmarkColumnId(columns, 'source-reddit'), 'a');
	assert.equal(defaultBookmarkColumnId(columns, undefined), 'a');
	assert.equal(
		defaultBookmarkColumnId([column('source-reddit')], 'source-reddit'),
		undefined,
	);
	assert.equal(
		defaultBookmarkColumnId([column('source-someday')], 'source-someday'),
		'source-someday',
	);
});

test('always selects the first non-source column when rememberLastColumn is false', () => {
	const columns = [column('a'), column('b')];
	assert.equal(defaultBookmarkColumnId(columns, 'b', false), 'a');
	assert.equal(defaultBookmarkColumnId(columns, 'b', true), 'b');
	assert.equal(
		defaultBookmarkColumnId(
			[column('source-reddit'), column('a'), column('b')],
			'b',
			false,
		),
		'a',
	);
	assert.equal(
		defaultBookmarkColumnId([column('source-reddit')], 'source-reddit', false),
		undefined,
	);
});
