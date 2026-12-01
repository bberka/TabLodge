import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {afterEach, test, vi} from 'vite-plus/test';

type Page = {
	document: Document;
	fire: (id: string, type: string) => void;
	hide: (id: string) => void;
};

const byId = (document: Document, id: string) => {
	const element = document.querySelector(`#${id}`);
	assert.ok(element, `missing #${id}`);
	return element;
};

function page(html: string): Page {
	const {document, HTMLElement, Event} = parseHTML(
		`<html><body>${html}</body></html>`,
	);
	const prototype = HTMLElement.prototype as unknown as Record<string, unknown>;
	const rects = new WeakMap<Element, number>();
	prototype.getClientRects = function (this: HTMLElement) {
		return rects.get(this) === 0 ? [] : [{width: 10, height: 10}];
	};

	prototype.focus = function (this: HTMLElement) {
		const previous = document.activeElement;
		if (previous instanceof HTMLElement) {
			previous.dispatchEvent(new Event('focusout'));
		}

		Object.defineProperty(document, 'activeElement', {
			configurable: true,
			get: () => this,
		});
		this.dispatchEvent(new Event('focusin'));
	};

	vi.stubGlobal('document', document);
	vi.stubGlobal('HTMLElement', HTMLElement);
	vi.stubGlobal('getComputedStyle', () => ({visibility: 'visible'}));
	vi.stubGlobal('CSS', {escape: (value: string) => value});
	return {
		document,
		fire(id, type) {
			byId(document, id).dispatchEvent(new Event(type));
		},
		hide(id) {
			rects.set(byId(document, id), 0);
		},
	};
}

const DASHBOARD =
	'<header><button id="search" data-finder-trigger>Search</button></header><main><div id="main-content" tabindex="-1"></div></main>';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

async function load() {
	vi.resetModules();
	return import('../src/shared/focus-rescue');
}

test('Escape returns focus to the element that opened the finder', async () => {
	const view = page(DASHBOARD);
	const {focusReturnTarget, installFocusRescue} = await load();
	const stop = installFocusRescue();

	view.fire('search', 'focusin');
	const target = focusReturnTarget();

	stop();
	assert.equal(target?.id, 'search');
});

test('Escape opened from body returns focus to the finder trigger', async () => {
	page(DASHBOARD);
	const {focusReturnTarget} = await load();

	assert.equal(focusReturnTarget()?.id, 'search');
});

test('a hidden finder trigger falls through to the main landmark', async () => {
	const view = page(DASHBOARD);
	const {focusReturnTarget} = await load();

	view.hide('search');
	assert.equal(focusReturnTarget()?.id, 'main-content');
});

test('closing the overlay palette returns focus to the finder trigger', async () => {
	const {document, HTMLElement, CustomEvent} = parseHTML(
		`<html><body>${DASHBOARD}</body></html>`,
	);
	const prototype = HTMLElement.prototype as unknown as Record<string, unknown>;
	prototype.getClientRects = () => [{width: 10, height: 10}];
	prototype.focus = function (this: Element) {
		Object.defineProperty(document, 'activeElement', {
			configurable: true,
			get: () => this,
		});
	};

	const body = document.querySelector('body') as unknown as Element;
	Object.defineProperty(document, 'activeElement', {
		configurable: true,
		get: () => body,
	});
	vi.stubGlobal('document', document);
	vi.stubGlobal('HTMLElement', HTMLElement);
	vi.stubGlobal('CustomEvent', CustomEvent);
	vi.stubGlobal('getComputedStyle', () => ({visibility: 'visible'}));
	vi.stubGlobal('addEventListener', () => undefined);
	vi.stubGlobal('removeEventListener', () => undefined);

	const {togglePaletteOverlay} = await import('../src/app/palette-overlay');
	assert.equal(
		togglePaletteOverlay('chrome-extension://abc/palette.html'),
		true,
	);

	const host = document.querySelector('#tablodge-palette-overlay');
	assert.ok(host, 'the overlay host was mounted');
	host.dispatchEvent(new CustomEvent('tablodge-palette-close'));

	assert.equal((document.activeElement as unknown as Element).id, 'search');
});

test('the last outside focus is dropped once it is no longer visible', async () => {
	const view = page(DASHBOARD);
	const {focusReturnTarget, installFocusRescue} = await load();
	const stop = installFocusRescue();

	view.fire('search', 'focusin');
	view.hide('search');
	const target = focusReturnTarget();

	stop();
	assert.equal(target?.id, 'main-content');
});

test('the last outside focus is dropped once it is disabled', async () => {
	const view = page(DASHBOARD);
	const {focusReturnTarget, installFocusRescue} = await load();
	const stop = installFocusRescue();

	view.fire('search', 'focusin');
	byId(view.document, 'search').setAttribute('disabled', '');
	const target = focusReturnTarget();

	stop();
	assert.equal(target?.id, 'main-content');
});

test('serialized overlay close from body restores focus without module scope', async () => {
	const {document, HTMLElement, CustomEvent} = parseHTML(
		`<html><body>${DASHBOARD}</body></html>`,
	);
	const prototype = HTMLElement.prototype as unknown as Record<string, unknown>;
	prototype.getClientRects = () => [{width: 10, height: 10}];
	prototype.focus = function (this: Element) {
		Object.defineProperty(document, 'activeElement', {
			configurable: true,
			get: () => this,
		});
	};

	const body = document.querySelector('body') as unknown as Element;
	Object.defineProperty(document, 'activeElement', {
		configurable: true,
		get: () => body,
	});

	const {togglePaletteOverlay} = await import('../src/app/palette-overlay');
	const injected = vm.runInNewContext(`(${togglePaletteOverlay.toString()})`, {
		document,
		HTMLElement,
		CustomEvent,
		URL,
		getComputedStyle: () => ({visibility: 'visible'}),
		addEventListener: () => undefined,
		removeEventListener: () => undefined,
	}) as (frameUrl: string) => boolean;

	assert.equal(injected('chrome-extension://abc/palette.html'), true);
	const host = document.querySelector('#tablodge-palette-overlay');
	assert.ok(host, 'the overlay host was mounted');
	host.dispatchEvent(new CustomEvent('tablodge-palette-close'));

	assert.equal((document.activeElement as unknown as Element).id, 'search');
});
