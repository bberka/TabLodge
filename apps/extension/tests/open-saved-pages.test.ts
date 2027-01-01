import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {test} from 'vite-plus/test';
import {
	catchUpSavedPages,
	catchUpSummary,
	manualCatchUpNeedsConfirm,
	openSavedPagesStatus,
	openSavedPageTabs,
	SAVED_PAGES_GROUP_TITLE,
	savedPagesPlan,
	skippedSourcesHint,
	type CatchUpProgress,
	type OpenSavedPagesBrowser,
} from '../src/app/open-saved-pages';
import {
	SITE_SOURCES,
	siteSourceById,
	siteSourceForUrl,
	type SiteSourceId,
} from '../src/app/site-sources';
import {
	detectDocumentBlock,
	detectUrlBlock,
	RUN_SAVED_PAGE_CATCH_UP,
	type SavedPageReader,
} from '../src/app/source-catch-up';
import {readAmazonSavedPage} from '../src/app/source-amazon';
import {readEbaySavedPage} from '../src/app/source-ebay';
import {readGithubSavedPage} from '../src/app/source-github';
import {readHepsiburadaSavedPage} from '../src/app/source-hepsiburada';
import {readInstagramSavedPage} from '../src/app/source-instagram';
import {readRedditSavedPage} from '../src/app/source-reddit';
import {readTrendyolSavedPage} from '../src/app/source-trendyol';
import {readTwitterSavedPage} from '../src/app/source-x';
import {readYoutubeSavedPage} from '../src/app/source-youtube';
import type {SiteSourceStatus} from '../src/shared/types';

const READERS: Partial<Record<SiteSourceId, SavedPageReader>> = {
	youtube: readYoutubeSavedPage,
	reddit: readRedditSavedPage,
	x: readTwitterSavedPage,
	instagram: readInstagramSavedPage,
	github: readGithubSavedPage,
	amazon: readAmazonSavedPage,
	ebay: readEbaySavedPage,
	trendyol: readTrendyolSavedPage,
	hepsiburada: readHepsiburadaSavedPage,
};

function documentAt(
	url: string,
	html = '<html><head></head><body></body></html>',
) {
	const {document} = parseHTML(html);
	Object.defineProperty(document, 'location', {value: new URL(url)});
	return document;
}

const statusOf = (
	id: SiteSourceId,
	overrides: Partial<SiteSourceStatus> = {},
): SiteSourceStatus => ({
	id,
	enabled: true,
	wanted: true,
	...overrides,
});

test('every source with a savedPageUrl is accepted by its catch-up reader and matches its own site', () => {
	const withUrl = SITE_SOURCES.filter((source) => source.savedPageUrl);
	assert.deepEqual(
		withUrl.map((source) => source.id),
		[
			'youtube',
			'reddit',
			'x',
			'github',
			'amazon',
			'ebay',
			'trendyol',
			'hepsiburada',
		],
	);

	for (const source of withUrl) {
		const url = source.savedPageUrl!;
		assert.equal(siteSourceForUrl(url)?.id, source.id, source.id);
		const reader = READERS[source.id];
		assert.ok(reader, `${source.id} has a saved page reader`);
		const html =
			source.id === 'github'
				? '<html><head><meta name="user-login" content="octo"></head><body></body></html>'
				: '<html><body></body></html>';
		assert.ok(
			Array.isArray(reader(documentAt(url, html))),
			`${source.id} reader accepts ${url}`,
		);
	}
});

test('instagram is marked as needing a username and sources without readers have neither flag', () => {
	const instagram = siteSourceById('instagram')!;
	assert.equal(instagram.savedPageUrl, undefined);
	assert.equal(instagram.savedPageNeedsUsername, true);

	for (const source of SITE_SOURCES) {
		if (Object.hasOwn(READERS, source.id)) {
			continue;
		}

		assert.equal(source.savedPageUrl, undefined, source.id);
		assert.equal(source.savedPageNeedsUsername, undefined, source.id);
	}
});

test('savedPagesPlan includes only enabled sources with readers and separates skipped username-dependent sources', () => {
	const statuses: SiteSourceStatus[] = [
		statusOf('youtube'),
		statusOf('reddit', {enabled: false, notice: 'revoked'}),
		statusOf('x', {enabled: false, wanted: true}),
		statusOf('github'),
		statusOf('instagram'),
		statusOf('spotify'),
		statusOf('hackernews', {enabled: false, wanted: false}),
	];

	const plan = savedPagesPlan(SITE_SOURCES, statuses);
	assert.deepEqual(
		plan.openable.map((source) => source.id),
		['youtube', 'github'],
	);
	assert.deepEqual(
		plan.skipped.map((source) => source.id),
		['instagram'],
	);
	assert.equal(
		skippedSourcesHint(plan.skipped),
		'Skips Instagram saved (saved page URL includes your username).',
	);
});

test('savedPagesPlan returns empty lists when statuses are not loaded or nothing is enabled', () => {
	assert.deepEqual(savedPagesPlan(SITE_SOURCES, undefined), {
		openable: [],
		skipped: [],
	});
	assert.deepEqual(
		savedPagesPlan(SITE_SOURCES, [
			statusOf('spotify'),
			statusOf('youtube', {enabled: false}),
		]),
		{openable: [], skipped: []},
	);
});

test('openSavedPageTabs opens background tabs in the current window and groups multiple tabs', async () => {
	const created: chrome.tabs.CreateProperties[] = [];
	const groupedCalls: chrome.tabs.GroupOptions[] = [];
	const updatedGroups: Array<[number, chrome.tabGroups.UpdateProperties]> = [];
	let nextTabId = 10;

	const browser: OpenSavedPagesBrowser = {
		windows: {
			getCurrent: async () => ({id: 7}) as chrome.windows.Window,
		},
		permissions: {
			contains: async () => true,
		},
		tabs: {
			async create(properties) {
				created.push(properties);
				return {id: nextTabId++} as chrome.tabs.Tab;
			},
			async group(options) {
				groupedCalls.push(options);
				return 42;
			},
		},
		tabGroups: {
			async update(groupId, properties) {
				updatedGroups.push([groupId, properties]);
				return {id: groupId} as chrome.tabGroups.TabGroup;
			},
		},
	};

	const youtube = siteSourceById('youtube')!;
	const x = siteSourceById('x')!;
	const result = await openSavedPageTabs([youtube, x], {group: true, browser});

	assert.deepEqual(
		result.opened.map((source) => source.id),
		['youtube', 'x'],
	);
	assert.deepEqual(result.failed, []);
	assert.deepEqual(result.tabIds, [10, 11]);
	assert.equal(result.grouped, true);
	assert.deepEqual(created, [
		{
			url: 'https://www.youtube.com/playlist?list=WL',
			active: false,
			windowId: 7,
		},
		{url: 'https://x.com/i/bookmarks', active: false, windowId: 7},
	]);
	assert.deepEqual(groupedCalls, [
		{tabIds: [10, 11], createProperties: {windowId: 7}},
	]);
	assert.deepEqual(updatedGroups, [[42, {title: SAVED_PAGES_GROUP_TITLE}]]);
});

test('openSavedPageTabs opens the regional Amazon storefront from existing bookmarks and checks that host permission', async () => {
	const created: string[] = [];
	const checks: string[][] = [];
	const browser: OpenSavedPagesBrowser = {
		permissions: {
			async contains({origins}) {
				checks.push(origins ?? []);
				return origins?.includes('https://www.amazon.co.uk/*') ?? false;
			},
		},
		tabs: {
			async create(properties) {
				created.push(properties.url ?? '');
				return {id: created.length} as chrome.tabs.Tab;
			},
		},
	};

	const result = await openSavedPageTabs([siteSourceById('amazon')!], {
		group: false,
		browser,
		bookmarks: [
			{url: 'https://www.amazon.com/dp/B09XS7JWHH'},
			{url: 'https://www.amazon.co.uk/dp/B09TMN58KL'},
		],
	});
	assert.deepEqual(
		result.opened.map((source) => source.id),
		['amazon'],
	);
	assert.deepEqual(created, ['https://www.amazon.co.uk/hz/wishlist/ls']);
	assert.deepEqual(checks, [
		['https://www.amazon.com/*'],
		['https://www.amazon.co.uk/*'],
	]);
});

test('openSavedPageTabs falls back to the default shopping store only when its host permission is granted', async () => {
	const created: string[] = [];
	const browser: OpenSavedPagesBrowser = {
		permissions: {
			contains: async ({origins}) =>
				origins?.includes('https://www.ebay.com/*') ?? false,
		},
		tabs: {
			async create(properties) {
				created.push(properties.url ?? '');
				return {id: created.length} as chrome.tabs.Tab;
			},
		},
	};

	const result = await openSavedPageTabs([siteSourceById('ebay')!], {
		group: false,
		browser,
		bookmarks: [{url: 'https://www.ebay.de/itm/123456789012'}],
	});
	assert.deepEqual(
		result.opened.map((source) => source.id),
		['ebay'],
	);
	assert.deepEqual(created, ['https://www.ebay.com/mye/myebay/watchlist']);
});

test('openSavedPageTabs skips sources without host permission and tolerates missing or failing tab groups', async () => {
	const created: string[] = [];
	const browser: OpenSavedPagesBrowser = {
		permissions: {
			contains: async ({origins}) =>
				origins?.includes('https://www.youtube.com/*') ?? false,
		},
		tabs: {
			async create(properties) {
				created.push(properties.url ?? '');
				return {id: created.length} as chrome.tabs.Tab;
			},
		},
	};

	const result = await openSavedPageTabs(
		[siteSourceById('youtube')!, siteSourceById('github')!],
		{group: true, browser},
	);
	assert.deepEqual(
		result.opened.map((source) => source.id),
		['youtube'],
	);
	assert.deepEqual(created, ['https://www.youtube.com/playlist?list=WL']);
	assert.equal(result.grouped, false);
});

test('openSavedPageTabs does not group a single tab even when group is true', async () => {
	let groupCalled = false;
	const browser: OpenSavedPagesBrowser = {
		tabs: {
			create: async () => ({id: 1}) as chrome.tabs.Tab,
			async group() {
				groupCalled = true;
				return 1;
			},
		},
	};

	const result = await openSavedPageTabs([siteSourceById('github')!], {
		group: true,
		browser,
	});
	assert.equal(result.opened.length, 1);
	assert.equal(result.grouped, false);
	assert.equal(groupCalled, false);
});

test('openSavedPagesStatus reports opened, skipped, and failed sources clearly', () => {
	const youtube = siteSourceById('youtube')!;
	const github = siteSourceById('github')!;
	const instagram = siteSourceById('instagram')!;

	assert.deepEqual(
		openSavedPagesStatus({opened: [youtube], skipped: [], failed: []}),
		{
			text: 'Opened YouTube Watch later in a background tab.',
			isError: false,
		},
	);
	assert.deepEqual(
		openSavedPagesStatus({
			opened: [youtube, github],
			skipped: [instagram],
			failed: [],
		}),
		{
			text: 'Opened 2 saved pages in background tabs. Skipped Instagram saved (saved page URL includes your username).',
			isError: false,
		},
	);
	assert.deepEqual(
		openSavedPagesStatus({opened: [], skipped: [instagram], failed: []}),
		{
			text: 'Nothing to open. Skipped Instagram saved (saved page URL includes your username).',
			isError: false,
		},
	);
	assert.deepEqual(
		openSavedPagesStatus({opened: [], skipped: [], failed: [youtube]}),
		{
			text: 'Could not open YouTube Watch later.',
			isError: true,
		},
	);
});

type TabUpdateListener = (
	tabId: number,
	changeInfo: chrome.tabs.OnUpdatedInfo,
	tab: chrome.tabs.Tab,
) => void;
type TabRemovedListener = (tabId: number) => void;

function createCatchUpBrowser(handlers: {
	withTabGroups?: boolean;
	permitted?: (origins: string[] | undefined) => boolean;
	onCreate?: (
		tabId: number,
		url: string,
		emitUpdate: (
			changeInfo: chrome.tabs.OnUpdatedInfo,
			tab: chrome.tabs.Tab,
		) => void,
		emitRemove: () => void,
	) => void;
	onMessage?: (tabId: number, message: unknown) => Promise<unknown> | unknown;
}) {
	const events: string[] = [];
	const updatedGroups: Array<[number, chrome.tabGroups.UpdateProperties]> = [];
	const updateListeners = new Set<TabUpdateListener>();
	const tabRemovedListeners = new Set<TabRemovedListener>();
	const tabs = new Map<number, {url: string; status: string}>();
	let nextTabId = 100;

	const emitUpdate = (
		tabId: number,
		changeInfo: chrome.tabs.OnUpdatedInfo,
		tab: chrome.tabs.Tab,
	) => {
		const existing = tabs.get(tabId);
		if (existing) {
			if (changeInfo.url ?? tab.url) {
				existing.url = (changeInfo.url ?? tab.url)!;
			}

			if (changeInfo.status) {
				existing.status = changeInfo.status;
			}
		}

		for (const listener of updateListeners) {
			listener(tabId, changeInfo, tab);
		}
	};

	const emitRemove = (tabId: number) => {
		tabs.delete(tabId);
		for (const listener of tabRemovedListeners) {
			listener(tabId);
		}
	};

	const browser: OpenSavedPagesBrowser = {
		windows: {
			getCurrent: async () => ({id: 9}) as chrome.windows.Window,
		},
		permissions: {
			contains: async ({origins}) =>
				handlers.permitted ? handlers.permitted(origins) : true,
		},
		tabs: {
			async create(properties) {
				const id = nextTabId++;
				const url = properties.url ?? '';
				tabs.set(id, {url, status: 'loading'});
				events.push(`create:${id}:${url}`);
				queueMicrotask(() => {
					handlers.onCreate?.(
						id,
						url,
						(changeInfo, tab) => {
							emitUpdate(id, changeInfo, tab);
						},
						() => {
							emitRemove(id);
						},
					);
				});
				return {id, url, status: 'loading'} as chrome.tabs.Tab;
			},
			...(handlers.withTabGroups !== false && {
				async group(options) {
					events.push(`group:${String(options.tabIds)}`);
					return 50;
				},
			}),
			async get(tabId) {
				const entry = tabs.get(tabId);
				return {
					id: tabId,
					url: entry?.url,
					status: entry?.status,
				} as chrome.tabs.Tab;
			},
			async remove(tabId) {
				events.push(`remove:${String(tabId)}`);
				tabs.delete(tabId as number);
			},
			async sendMessage(tabId, message) {
				events.push(`message:${tabId}`);
				return handlers.onMessage?.(tabId, message);
			},
			onUpdated: {
				addListener(listener: TabUpdateListener) {
					updateListeners.add(listener);
				},
				removeListener(listener: TabUpdateListener) {
					updateListeners.delete(listener);
				},
			} as unknown as typeof chrome.tabs.onUpdated,
			onRemoved: {
				addListener(listener: TabRemovedListener) {
					tabRemovedListeners.add(listener);
				},
				removeListener(listener: TabRemovedListener) {
					tabRemovedListeners.delete(listener);
				},
			} as unknown as typeof chrome.tabs.onRemoved,
		},
		...(handlers.withTabGroups !== false && {
			tabGroups: {
				async update(groupId, properties) {
					updatedGroups.push([groupId, properties]);
					return {id: groupId} as chrome.tabGroups.TabGroup;
				},
			},
		}),
	};

	return {browser, events, updatedGroups};
}

test('catchUpSavedPages runs sources sequentially, collapses the Saved pages tab group, and auto-closes each tab before opening the next', async () => {
	const youtube = siteSourceById('youtube')!;
	const github = siteSourceById('github')!;
	const instagram = siteSourceById('instagram')!;
	const progress: CatchUpProgress[] = [];

	const {browser, events, updatedGroups} = createCatchUpBrowser({
		onCreate(_tabId, url, emitUpdate) {
			emitUpdate({status: 'complete'}, {
				url,
				status: 'complete',
			} as chrome.tabs.Tab);
		},
		onMessage(_tabId, message) {
			const payload = message as {type: string; source: string};
			assert.equal(payload.type, RUN_SAVED_PAGE_CATCH_UP);
			return payload.source === 'youtube'
				? {ok: true, status: 'done', added: 3, column: 'YouTube'}
				: {ok: true, status: 'done', added: 2, column: 'GitHub'};
		},
	});

	const result = await catchUpSavedPages([youtube, github], {
		skipped: [instagram],
		browser,
		onProgress(step) {
			progress.push(step);
		},
	});

	assert.equal(result.added, 5);
	assert.equal(result.grouped, true);
	assert.equal(result.cancelled, false);
	assert.deepEqual(
		progress.map((step) => [step.current.id, step.index, step.total]),
		[
			['youtube', 0, 2],
			['github', 1, 2],
		],
	);
	assert.deepEqual(events, [
		'create:100:https://www.youtube.com/playlist?list=WL',
		'group:100',
		'message:100',
		'remove:100',
		'create:101:https://github.com/stars',
		'group:101',
		'message:101',
		'remove:101',
	]);
	assert.deepEqual(updatedGroups, [
		[50, {title: SAVED_PAGES_GROUP_TITLE, collapsed: true}],
		[50, {title: SAVED_PAGES_GROUP_TITLE, collapsed: true}],
	]);

	const summary = catchUpSummary(result);
	assert.equal(summary.isError, false);
	assert.equal(
		summary.text,
		'Caught up 2 sources: added 5 new items. Skipped Instagram saved (saved page URL includes your username).',
	);
});

test('catchUpSavedPages skips login redirects and captcha/blocked pages and closes their tabs', async () => {
	const youtube = siteSourceById('youtube')!;
	const x = siteSourceById('x')!;
	const github = siteSourceById('github')!;

	const {browser, events} = createCatchUpBrowser({
		onCreate(_tabId, url, emitUpdate) {
			if (url.includes('youtube.com')) {
				emitUpdate({url: 'https://accounts.google.com/v3/signin'}, {
					url: 'https://accounts.google.com/v3/signin',
				} as chrome.tabs.Tab);
				return;
			}

			if (url.includes('x.com')) {
				emitUpdate(
					{url: 'https://challenges.cloudflare.com/cdn-cgi/challenge-platform'},
					{
						url: 'https://challenges.cloudflare.com/cdn-cgi/challenge-platform',
					} as chrome.tabs.Tab,
				);
				return;
			}

			emitUpdate({status: 'complete'}, {
				url,
				status: 'complete',
			} as chrome.tabs.Tab);
		},
		onMessage: () => ({ok: true, status: 'done', added: 1}),
	});

	const result = await catchUpSavedPages([youtube, x, github], {browser});
	assert.deepEqual(
		result.outcomes.map((outcome) => [outcome.source.id, outcome.status]),
		[
			['youtube', 'signed-out'],
			['x', 'blocked'],
			['github', 'done'],
		],
	);
	assert.equal(result.added, 1);
	assert.ok(events.includes('remove:100'));
	assert.ok(events.includes('remove:101'));
	assert.ok(events.includes('remove:102'));
	assert.equal(events.includes('message:100'), false);
	assert.equal(events.includes('message:101'), false);

	const summary = catchUpSummary(result);
	assert.equal(summary.isError, true);
	assert.equal(
		summary.text,
		'Caught up 1 source: added 1 new item. Skipped YouTube Watch later (signed out) and X bookmarks (blocked or captcha).',
	);
});

test('catchUpSavedPages enforces per-page timeout, closes the hung tab, and continues to the next source', async () => {
	const youtube = siteSourceById('youtube')!;
	const github = siteSourceById('github')!;

	const {browser, events} = createCatchUpBrowser({
		onCreate(_tabId, url, emitUpdate) {
			if (url.includes('github.com')) {
				emitUpdate({status: 'complete'}, {
					url,
					status: 'complete',
				} as chrome.tabs.Tab);
			}
		},
		onMessage: () => ({ok: true, status: 'done', added: 4}),
	});

	const result = await catchUpSavedPages([youtube, github], {
		browser,
		timeoutMs: 30,
		messageRetryMs: 5,
	});
	assert.deepEqual(
		result.outcomes.map((outcome) => [outcome.source.id, outcome.status]),
		[
			['youtube', 'timed-out'],
			['github', 'done'],
		],
	);
	assert.equal(result.added, 4);
	assert.ok(events.includes('remove:100'));
	assert.ok(events.includes('remove:101'));

	const summary = catchUpSummary(result);
	assert.equal(summary.isError, true);
	assert.equal(
		summary.text,
		'Caught up 1 source: added 4 new items. Skipped YouTube Watch later (timed out).',
	);
});

test('catchUpSavedPages falls back cleanly when tabGroups is unavailable (Firefox)', async () => {
	const github = siteSourceById('github')!;
	const {browser, events} = createCatchUpBrowser({
		withTabGroups: false,
		onCreate(_tabId, url, emitUpdate) {
			emitUpdate({status: 'complete'}, {
				url,
				status: 'complete',
			} as chrome.tabs.Tab);
		},
		onMessage: () => ({ok: true, status: 'done', added: 0}),
	});

	const result = await catchUpSavedPages([github], {browser});
	assert.equal(result.grouped, false);
	assert.equal(result.added, 0);
	assert.deepEqual(events, [
		'create:100:https://github.com/stars',
		'message:100',
		'remove:100',
	]);
	assert.deepEqual(catchUpSummary(result), {
		text: 'Caught up 1 source: already up to date.',
		isError: false,
		added: 0,
		skipped: [],
	});
});

test('catchUpSavedPages reports an empty page as not found and keeps the add undo id in the summary', async () => {
	const youtube = siteSourceById('youtube')!;
	const github = siteSourceById('github')!;
	const {browser} = createCatchUpBrowser({
		onCreate(_tabId, url, emitUpdate) {
			emitUpdate({status: 'complete'}, {
				url,
				status: 'complete',
			} as chrome.tabs.Tab);
		},
		onMessage(_tabId, message) {
			const payload = message as {source: string};
			return payload.source === 'youtube'
				? {ok: true, status: 'empty'}
				: {
						ok: true,
						status: 'done',
						added: 2,
						column: 'GitHub',
						undoId: 'undo-github',
					};
		},
	});
	const result = await catchUpSavedPages([youtube, github], {browser});
	assert.deepEqual(
		result.outcomes.map((outcome) => [
			outcome.source.id,
			outcome.status,
			outcome.status === 'done' ? outcome.undoId : undefined,
		]),
		[
			['youtube', 'empty', undefined],
			['github', 'done', 'undo-github'],
		],
	);
	assert.deepEqual(catchUpSummary(result), {
		text: 'Caught up 1 source: added 2 new items. Skipped YouTube Watch later (no saved items found, or the page could not be read).',
		isError: true,
		added: 2,
		skipped: [
			{
				source: youtube,
				reason: 'no saved items found, or the page could not be read',
			},
		],
		undoId: 'undo-github',
	});
});

test('catchUpSavedPages stops cleanly and closes the active tab when cancelled', async () => {
	const youtube = siteSourceById('youtube')!;
	const github = siteSourceById('github')!;
	const abort = new AbortController();

	const {browser, events} = createCatchUpBrowser({
		onCreate(_tabId, url, emitUpdate) {
			if (url.includes('youtube.com')) {
				emitUpdate({status: 'complete'}, {
					url,
					status: 'complete',
				} as chrome.tabs.Tab);
				return;
			}

			abort.abort();
		},
		onMessage: () => ({ok: true, status: 'done', added: 2}),
	});

	const result = await catchUpSavedPages([youtube, github], {
		browser,
		signal: abort.signal,
	});
	assert.equal(result.cancelled, true);
	assert.equal(result.added, 2);
	assert.ok(events.includes('remove:100'));
	assert.ok(events.includes('remove:101'));
	assert.equal(
		catchUpSummary(result).text,
		'Catch-up cancelled. Added 2 new items before stopping.',
	);
});

test('catchUpSavedPages checks the regional shopping host from existing bookmarks and falls back to the default store when permitted', async () => {
	const amazon = siteSourceById('amazon')!;
	const {browser, events} = createCatchUpBrowser({
		permitted: (origins) =>
			origins?.includes('https://www.amazon.com.tr/*') ?? false,
		onCreate(_tabId, url, emitUpdate) {
			emitUpdate({status: 'complete'}, {
				url,
				status: 'complete',
			} as chrome.tabs.Tab);
		},
		onMessage: () => ({ok: true, status: 'done', added: 2}),
	});

	const result = await catchUpSavedPages([amazon], {
		browser,
		bookmarks: [{url: 'https://www.amazon.com.tr/dp/B09V3KXJPB'}],
	});
	assert.deepEqual(
		result.outcomes.map((outcome) => [outcome.source.id, outcome.status]),
		[['amazon', 'done']],
	);
	assert.ok(
		events.includes('create:100:https://www.amazon.com.tr/hz/wishlist/ls'),
	);

	const {browser: defaultBrowser, events: defaultEvents} = createCatchUpBrowser(
		{
			permitted: (origins) =>
				origins?.includes('https://www.amazon.com/*') ?? false,
			onCreate(_tabId, url, emitUpdate) {
				emitUpdate({status: 'complete'}, {
					url,
					status: 'complete',
				} as chrome.tabs.Tab);
			},
			onMessage: () => ({ok: true, status: 'done', added: 1}),
		},
	);
	const fallback = await catchUpSavedPages([amazon], {
		browser: defaultBrowser,
		bookmarks: [{url: 'https://www.amazon.com.tr/dp/B09V3KXJPB'}],
	});
	assert.deepEqual(
		fallback.outcomes.map((outcome) => [outcome.source.id, outcome.status]),
		[['amazon', 'done']],
	);
	assert.ok(
		defaultEvents.includes('create:100:https://www.amazon.com/hz/wishlist/ls'),
	);

	const {browser: lockedBrowser, events: lockedEvents} = createCatchUpBrowser({
		permitted: () => false,
		withTabGroups: false,
	});
	const locked = await catchUpSavedPages([amazon], {
		browser: lockedBrowser,
		bookmarks: [{url: 'https://www.amazon.com.tr/dp/B09V3KXJPB'}],
	});
	assert.deepEqual(
		locked.outcomes.map((outcome) => [outcome.source.id, outcome.status]),
		[['amazon', 'no-permission']],
	);
	assert.deepEqual(lockedEvents, []);
});

test('detectUrlBlock and detectDocumentBlock classify login redirects and captcha pages', () => {
	const youtube = siteSourceById('youtube')!;
	const github = siteSourceById('github')!;
	const x = siteSourceById('x')!;

	assert.equal(
		detectUrlBlock('https://accounts.google.com/ServiceLogin', youtube),
		'signed-out',
	);
	assert.equal(
		detectUrlBlock('https://github.com/login?return_to=%2Fstars', github),
		'signed-out',
	);
	assert.equal(detectUrlBlock('https://x.com/i/flow/login', x), 'signed-out');
	assert.equal(
		detectUrlBlock('https://challenges.cloudflare.com/turnstile', x),
		'blocked',
	);
	assert.equal(detectUrlBlock('https://github.com/stars', github), undefined);

	const captchaDoc = documentAt(
		'https://github.com/stars',
		'<html><head><title>Just a moment...</title></head><body><div class="g-recaptcha"></div></body></html>',
	);
	assert.equal(detectDocumentBlock(captchaDoc, github), 'blocked');

	const signedOutGithub = documentAt(
		'https://github.com/stars',
		'<html><head></head><body></body></html>',
	);
	assert.equal(detectDocumentBlock(signedOutGithub, github), 'signed-out');

	const signedInGithub = documentAt(
		'https://github.com/stars',
		'<html><head><meta name="user-login" content="octo"></head><body></body></html>',
	);
	assert.equal(detectDocumentBlock(signedInGithub, github), undefined);
});

test('manual Catch up now asks first only when Ask first is chosen', () => {
	assert.equal(manualCatchUpNeedsConfirm('ask'), true);
	assert.equal(manualCatchUpNeedsConfirm('add'), false);
	assert.equal(manualCatchUpNeedsConfirm(undefined), false);
});
