import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vite-plus/test';

const source = readFileSync(
	join(import.meta.dirname, '../src/app/sidepanel.tsx'),
	'utf8',
);

const tabListAt = source.indexOf('role="tablist"');
const searchAt = source.indexOf('aria-label={searchLabel}');

test('the side panel tab bar comes before the search field it scopes', () => {
	assert.notEqual(tabListAt, -1, 'the side panel has a tab list');
	assert.notEqual(searchAt, -1, 'the side panel has a tab-scoped search field');
	assert.ok(
		tabListAt < searchAt,
		'the tab list renders above the search field',
	);
});

test('the side panel search field keeps the search label the tab sets', () => {
	const field = source.slice(searchAt, searchAt + 400);
	assert.match(field, /placeholder=\{searchLabel\}/);
	assert.match(field, /value=\{query\}/);
	assert.match(
		field,
		/onChange=\{\(event\) => setQuery\(event\.target\.value\)\}/,
	);
});

test('the side panel tab labels keep the #533 non-truncating label', () => {
	const label =
		/<span className="([^"]*\bwrap-anywhere\b[^"]*)">\{label\}<\/span>/.exec(
			source,
		);
	assert.ok(label, 'the tab label span wraps instead of truncating');
	assert.doesNotMatch(
		label[1],
		/\btruncate\b|\btext-ellipsis\b|\bwhitespace-nowrap\b/,
	);
});
