import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, test, vi} from 'vite-plus/test';

vi.stubGlobal('chrome', {
	runtime: {
		getManifest: () => ({short_name: 'TabLodge', version: '1.0.0'}),
		getURL: (path: string) => `chrome-extension://abc/${path}`,
	},
});

const {AppHeader, PageMain, PageShell} = await import('../src/app/common');

const mainMarkup = (html: string) => html.slice(html.indexOf('<main'));

describe('page landmarks', () => {
	test('PageMain is the one focusable main landmark', () => {
		const html = renderToStaticMarkup(createElement(PageMain, null, 'content'));
		assert.match(html, /^<main id="main-content" tabindex="-1"/);
		assert.match(html, /content<\/main>$/);
	});

	test('PageShell adds page width without a second main landmark', () => {
		const html = renderToStaticMarkup(
			createElement(PageShell, null, 'content'),
		);
		assert.equal(html.match(/<main/g)?.length, 1);
		assert.match(mainMarkup(html), /^<main id="main-content" tabindex="-1"/);
	});

	test('the header holds the primary navigation and precedes main', () => {
		const html = renderToStaticMarkup(
			createElement(AppHeader, {active: 'settings'}),
		);
		assert.match(html, /<a href="#main-content"/);
		assert.match(html, /Skip to main content/);
		assert.match(html, /<header/);
		assert.match(html, /<nav aria-label="TabLodge pages"/);
		assert.doesNotMatch(html, /<main/);
	});

	test('the skip link target id matches the main landmark id', () => {
		const header = renderToStaticMarkup(
			createElement(AppHeader, {active: 'dashboard'}),
		);
		const main = renderToStaticMarkup(createElement(PageMain, null, ''));
		assert.ok(header.includes(`href="#${/id="([^"]+)"/.exec(main)?.[1]}"`));
	});
});
