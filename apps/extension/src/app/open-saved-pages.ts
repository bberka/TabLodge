import type {
	Bookmark,
	SiteSourceStatus,
	SourceCatchUpMode,
} from '../shared/types';
import {isRecord} from '../shared/library-values';
import {
	savedPageHostsForBookmarks,
	siteSourceSavedPageUrl,
	type SiteSource,
} from './site-sources';
import {
	detectUrlBlock,
	RUN_SAVED_PAGE_CATCH_UP,
	type SavedPageBlockReason,
	type SavedPageCatchUpReply,
} from './source-catch-up';

export const SAVED_PAGES_GROUP_TITLE = 'Saved pages';
export const CATCH_UP_PAGE_TIMEOUT_MS = 20_000;
export const manualCatchUpNeedsConfirm = (
	mode: SourceCatchUpMode | undefined,
) => mode === 'ask';
const DEFAULT_MESSAGE_RETRY_MS = 250;
const MAX_MESSAGE_ATTEMPTS = 8;

export type SavedPagesPlan = {
	openable: SiteSource[];
	skipped: SiteSource[];
};

export function savedPagesPlan(
	sources: readonly SiteSource[],
	statuses: readonly SiteSourceStatus[] | undefined,
): SavedPagesPlan {
	if (!statuses) {
		return {openable: [], skipped: []};
	}

	const enabled = new Set(
		statuses.filter((entry) => entry.enabled).map((entry) => entry.id),
	);
	const openable: SiteSource[] = [];
	const skipped: SiteSource[] = [];
	for (const source of sources) {
		if (!enabled.has(source.id)) {
			continue;
		}

		if (source.savedPageUrl) {
			openable.push(source);
		} else if (source.savedPageNeedsUsername) {
			skipped.push(source);
		}
	}

	return {openable, skipped};
}

export function formatSourceList(sources: readonly SiteSource[]): string {
	const labels = sources.map((source) => source.label);
	if (labels.length <= 1) {
		return labels.join('');
	}

	return labels.length === 2
		? `${labels[0]} and ${labels[1]}`
		: `${labels.slice(0, -1).join(', ')}, and ${labels.at(-1)}`;
}

export function skippedSourcesHint(skipped: readonly SiteSource[]): string {
	return `Skips ${formatSourceList(skipped)} (saved page URL includes your username).`;
}

export function openSavedPagesStatus({
	opened,
	skipped,
	failed,
}: {
	opened: readonly SiteSource[];
	skipped: readonly SiteSource[];
	failed: readonly SiteSource[];
}): {text: string; isError: boolean} {
	const skippedNote =
		skipped.length > 0
			? ` Skipped ${formatSourceList(skipped)} (saved page URL includes your username).`
			: '';
	const failedNote =
		failed.length > 0 ? ` Could not open ${formatSourceList(failed)}.` : '';

	if (opened.length === 0) {
		if (failed.length > 0) {
			return {
				text: `Could not open ${formatSourceList(failed)}.${skippedNote}`,
				isError: true,
			};
		}

		if (skipped.length > 0) {
			return {
				text: `Nothing to open.${skippedNote}`,
				isError: false,
			};
		}

		return {text: 'No saved pages to open.', isError: false};
	}

	const openedText =
		opened.length === 1
			? `Opened ${opened[0].label} in a background tab.`
			: `Opened ${opened.length} saved pages in background tabs.`;
	return {
		text: `${openedText}${skippedNote}${failedNote}`,
		isError: failed.length > 0,
	};
}

type SavedPageCandidate = {url: string; origins: string[]};

function savedPageCandidates(
	source: SiteSource,
	bookmarks: ReadonlyArray<Pick<Bookmark, 'url'>> | undefined,
): SavedPageCandidate[] {
	const fallback = siteSourceSavedPageUrl(source);
	if (!fallback) {
		return [];
	}

	if (!source.savedPageUrlForHost) {
		return [{url: fallback, origins: source.origins}];
	}

	const candidates: SavedPageCandidate[] = [];
	const seen = new Set<string>();
	for (const host of [
		...savedPageHostsForBookmarks(source, bookmarks),
		new URL(fallback).hostname,
	]) {
		const url = siteSourceSavedPageUrl(source, host);
		if (!url || seen.has(url)) {
			continue;
		}

		seen.add(url);
		candidates.push({
			url,
			origins: [`https://${new URL(url).hostname}/*`],
		});
	}

	return candidates;
}

async function resolveSavedPageUrl(
	source: SiteSource,
	browser: OpenSavedPagesBrowser,
	bookmarks: ReadonlyArray<Pick<Bookmark, 'url'>> | undefined,
): Promise<string | undefined> {
	const candidates = savedPageCandidates(source, bookmarks);
	if (candidates.length === 0) {
		return undefined;
	}

	if (typeof browser.permissions?.contains !== 'function') {
		return candidates[0].url;
	}

	for (const candidate of candidates) {
		const permitted = await Promise.resolve(
			browser.permissions.contains({origins: candidate.origins}),
		).catch(() => false);
		if (permitted) {
			return candidate.url;
		}
	}

	return undefined;
}

export type OpenSavedPagesBrowser = {
	tabs?: Pick<typeof chrome.tabs, 'create'> &
		Partial<
			Pick<
				typeof chrome.tabs,
				'group' | 'remove' | 'get' | 'sendMessage' | 'onUpdated' | 'onRemoved'
			>
		>;
	tabGroups?: Partial<Pick<typeof chrome.tabGroups, 'update'>>;
	windows?: Partial<Pick<typeof chrome.windows, 'getCurrent'>>;
	permissions?: Partial<Pick<typeof chrome.permissions, 'contains'>>;
};

export type CatchUpSkipStatus =
	| 'signed-out'
	| 'blocked'
	| 'empty'
	| 'timed-out'
	| 'failed'
	| 'closed'
	| 'no-permission'
	| 'needs-username';

export type CatchUpSourceOutcome =
	| {
			source: SiteSource;
			status: 'done';
			added: number;
			column?: string;
			undoId?: string;
	  }
	| {source: SiteSource; status: CatchUpSkipStatus; error?: string};

export type CatchUpProgress = {
	current: SiteSource;
	index: number;
	total: number;
};

export type CatchUpRunResult = {
	outcomes: CatchUpSourceOutcome[];
	added: number;
	grouped: boolean;
	cancelled: boolean;
};

export type CatchUpSummary = {
	text: string;
	isError: boolean;
	added: number;
	skipped: Array<{source: SiteSource; reason: string}>;
	undoId?: string;
	undoIds?: string[];
};

export type OpenSavedPagesResult = {
	opened: SiteSource[];
	failed: SiteSource[];
	tabIds: number[];
	grouped: boolean;
};

export async function openSavedPageTabs(
	sources: readonly SiteSource[],
	options: {
		group?: boolean;
		browser?: OpenSavedPagesBrowser;
		bookmarks?: ReadonlyArray<Pick<Bookmark, 'url'>>;
	} = {},
): Promise<OpenSavedPagesResult> {
	const browser = options.browser ?? chrome;
	const tabsApi = browser.tabs;
	const candidates = sources.filter((source) => Boolean(source.savedPageUrl));
	if (!tabsApi || candidates.length === 0) {
		return {opened: [], failed: [], tabIds: [], grouped: false};
	}

	const currentWindow = await Promise.resolve(
		browser.windows?.getCurrent?.(),
	).catch(() => undefined);
	const windowId =
		typeof currentWindow?.id === 'number' ? currentWindow.id : undefined;

	const opened: SiteSource[] = [];
	const failed: SiteSource[] = [];
	const tabIds: number[] = [];

	for (const source of candidates) {
		const url = await resolveSavedPageUrl(source, browser, options.bookmarks);
		if (!url) {
			continue;
		}

		try {
			const tab = await tabsApi.create({
				url,
				active: false,
				...(windowId !== undefined && {windowId}),
			});
			opened.push(source);
			if (typeof tab?.id === 'number') {
				tabIds.push(tab.id);
			}
		} catch {
			failed.push(source);
		}
	}

	let grouped = false;
	if (
		(options.group ?? true) &&
		tabIds.length > 1 &&
		typeof tabsApi.group === 'function'
	) {
		const groupId = await Promise.resolve(
			tabsApi.group({
				tabIds: tabIds as [number, ...number[]],
				...(windowId !== undefined && {createProperties: {windowId}}),
			}),
		).catch(() => undefined);
		if (groupId !== undefined) {
			grouped = true;
			await Promise.resolve(
				browser.tabGroups?.update?.(groupId, {title: SAVED_PAGES_GROUP_TITLE}),
			).catch(() => undefined);
		}
	}

	return {opened, failed, tabIds, grouped};
}

function parseCatchUpReply(raw: unknown): SavedPageCatchUpReply | undefined {
	if (!isRecord(raw) || typeof raw.ok !== 'boolean') {
		return undefined;
	}

	if (!raw.ok) {
		return {
			ok: false,
			error: typeof raw.error === 'string' ? raw.error : 'Catch-up failed.',
		};
	}

	if (
		typeof raw.status === 'string' &&
		['signed-out', 'blocked', 'empty'].includes(raw.status)
	) {
		return {
			ok: true,
			status: raw.status as SavedPageBlockReason | 'empty',
		};
	}

	if (raw.status === 'done' && typeof raw.added === 'number') {
		return {
			ok: true,
			status: 'done',
			added: Math.max(0, Math.trunc(raw.added)),
			...(typeof raw.column === 'string' && {column: raw.column}),
			...(typeof raw.undoId === 'string' &&
				raw.undoId !== '' && {undoId: raw.undoId}),
		};
	}

	return undefined;
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
	return new Promise((resolve) => {
		if (signal?.aborted) {
			resolve();
			return;
		}

		const onAbort = () => {
			clearTimeout(timer);
			resolve();
		};

		const timer = setTimeout(() => {
			signal?.removeEventListener('abort', onAbort);
			resolve();
		}, ms);
		signal?.addEventListener('abort', onAbort, {once: true});
	});
}

async function groupBackgroundTab(
	browser: OpenSavedPagesBrowser,
	tabId: number,
	windowId: number | undefined,
): Promise<boolean> {
	const tabsApi = browser.tabs;
	if (!tabsApi || typeof tabsApi.group !== 'function') {
		return false;
	}

	const groupId = await Promise.resolve(
		tabsApi.group({
			tabIds: [tabId],
			...(windowId !== undefined && {createProperties: {windowId}}),
		}),
	).catch(() => undefined);
	if (groupId === undefined) {
		return false;
	}

	await Promise.resolve(
		browser.tabGroups?.update?.(groupId, {
			title: SAVED_PAGES_GROUP_TITLE,
			collapsed: true,
		}),
	).catch(() => undefined);
	return true;
}

async function waitForTabReady(
	tabId: number,
	source: SiteSource,
	browser: OpenSavedPagesBrowser,
	signal: AbortSignal,
): Promise<
	| {kind: 'ready'; url?: string}
	| {kind: 'block'; reason: 'signed-out' | 'blocked'}
	| {kind: 'closed'}
	| {kind: 'aborted'}
> {
	const tabsApi = browser.tabs;
	if (!tabsApi) {
		return {kind: 'ready'};
	}

	const initial = await Promise.resolve(tabsApi.get?.(tabId)).catch(
		() => undefined,
	);
	if (initial?.url) {
		const block = detectUrlBlock(initial.url, source);
		if (block) {
			return {kind: 'block', reason: block};
		}
	}

	if (initial?.status === 'complete' || !tabsApi.onUpdated) {
		return {kind: 'ready', url: initial?.url};
	}

	return new Promise((resolve) => {
		let settled = false;
		const finish = (
			result:
				| {kind: 'ready'; url?: string}
				| {kind: 'block'; reason: 'signed-out' | 'blocked'}
				| {kind: 'closed'}
				| {kind: 'aborted'},
		) => {
			if (settled) {
				return;
			}

			settled = true;
			tabsApi.onUpdated?.removeListener(onUpdated);
			tabsApi.onRemoved?.removeListener(onRemoved);
			signal.removeEventListener('abort', onAbort);
			resolve(result);
		};

		const onUpdated = (
			updatedTabId: number,
			changeInfo: chrome.tabs.OnUpdatedInfo,
			tab: chrome.tabs.Tab,
		) => {
			if (updatedTabId !== tabId) {
				return;
			}

			const url = changeInfo.url ?? tab.url;
			if (url) {
				const block = detectUrlBlock(url, source);
				if (block) {
					finish({kind: 'block', reason: block});
					return;
				}
			}

			if (changeInfo.status === 'complete') {
				finish({kind: 'ready', url});
			}
		};

		const onRemoved = (removedTabId: number) => {
			if (removedTabId === tabId) {
				finish({kind: 'closed'});
			}
		};

		const onAbort = () => {
			finish({kind: 'aborted'});
		};

		tabsApi.onUpdated?.addListener(onUpdated);
		tabsApi.onRemoved?.addListener(onRemoved);
		if (signal.aborted) {
			finish({kind: 'aborted'});
			return;
		}

		signal.addEventListener('abort', onAbort, {once: true});
	});
}

async function requestTabCatchUp(
	tabId: number,
	source: SiteSource,
	browser: OpenSavedPagesBrowser,
	signal: AbortSignal,
	retryMs: number,
): Promise<CatchUpSourceOutcome | 'aborted'> {
	const tabsApi = browser.tabs;
	if (!tabsApi || typeof tabsApi.sendMessage !== 'function') {
		return {source, status: 'failed'};
	}

	let closed = false;
	const onRemoved = (removedTabId: number) => {
		if (removedTabId === tabId) {
			closed = true;
		}
	};

	tabsApi.onRemoved?.addListener(onRemoved);
	try {
		for (let attempt = 0; attempt < MAX_MESSAGE_ATTEMPTS; attempt++) {
			if (signal.aborted) {
				return 'aborted';
			}

			if (closed) {
				return {source, status: 'closed'};
			}

			const tab = await Promise.resolve(tabsApi.get?.(tabId)).catch(
				() => undefined,
			);
			if (tab?.url) {
				const block = detectUrlBlock(tab.url, source);
				if (block) {
					return {source, status: block};
				}
			}

			try {
				const raw = await new Promise<unknown>((resolve, reject) => {
					const onAbort = () => {
						resolve(undefined);
					};

					signal.addEventListener('abort', onAbort, {once: true});
					Promise.resolve(
						tabsApi.sendMessage?.(tabId, {
							type: RUN_SAVED_PAGE_CATCH_UP,
							source: source.id,
						}),
					).then(
						(value) => {
							signal.removeEventListener('abort', onAbort);
							resolve(value);
						},
						(error: unknown) => {
							signal.removeEventListener('abort', onAbort);
							reject(
								error instanceof Error ? error : new Error('Message failed.'),
							);
						},
					);
				});
				if (signal.aborted) {
					return 'aborted';
				}

				if (closed) {
					return {source, status: 'closed'};
				}

				const reply = parseCatchUpReply(raw);
				if (reply) {
					if (!reply.ok) {
						return {source, status: 'failed', error: reply.error};
					}

					if (reply.status === 'done') {
						return {
							source,
							status: 'done',
							added: reply.added,
							...(reply.column && {column: reply.column}),
							...(reply.undoId && {undoId: reply.undoId}),
						};
					}

					return {source, status: reply.status};
				}
			} catch {
				if (signal.aborted) {
					return 'aborted';
				}

				if (closed) {
					return {source, status: 'closed'};
				}
			}

			if (attempt + 1 < MAX_MESSAGE_ATTEMPTS) {
				await delay(retryMs, signal);
			}
		}

		return {source, status: 'failed'};
	} finally {
		tabsApi.onRemoved?.removeListener(onRemoved);
	}
}

async function runSourceCatchUp(
	source: SiteSource,
	url: string,
	browser: OpenSavedPagesBrowser,
	windowId: number | undefined,
	options: {
		timeoutMs: number;
		messageRetryMs: number;
		signal?: AbortSignal;
	},
): Promise<{
	outcome?: CatchUpSourceOutcome;
	grouped: boolean;
	cancelled: boolean;
}> {
	const tabsApi = browser.tabs;
	if (!tabsApi) {
		return {
			outcome: {source, status: 'failed'},
			grouped: false,
			cancelled: false,
		};
	}

	let tab: chrome.tabs.Tab | undefined;
	try {
		tab = await tabsApi.create({
			url,
			active: false,
			...(windowId !== undefined && {windowId}),
		});
	} catch {
		return {
			outcome: {source, status: 'failed'},
			grouped: false,
			cancelled: false,
		};
	}

	const tabId = tab?.id;
	if (typeof tabId !== 'number') {
		return {
			outcome: {source, status: 'failed'},
			grouped: false,
			cancelled: false,
		};
	}

	const grouped = await groupBackgroundTab(browser, tabId, windowId);

	const stepController = new AbortController();
	let timedOut = false;
	const timer = setTimeout(() => {
		timedOut = true;
		stepController.abort();
	}, options.timeoutMs);

	const onExternalAbort = () => {
		stepController.abort();
	};

	options.signal?.addEventListener('abort', onExternalAbort, {once: true});
	if (options.signal?.aborted) {
		stepController.abort();
	}

	let tabRemoved = false;
	const onRemoved = (removedTabId: number) => {
		if (removedTabId === tabId) {
			tabRemoved = true;
		}
	};

	tabsApi.onRemoved?.addListener(onRemoved);

	try {
		const ready = await waitForTabReady(
			tabId,
			source,
			browser,
			stepController.signal,
		);
		if (ready.kind === 'block') {
			return {
				outcome: {source, status: ready.reason},
				grouped,
				cancelled: false,
			};
		}

		if (ready.kind === 'closed') {
			return {outcome: {source, status: 'closed'}, grouped, cancelled: false};
		}

		if (ready.kind === 'aborted') {
			return timedOut
				? {outcome: {source, status: 'timed-out'}, grouped, cancelled: false}
				: {grouped, cancelled: true};
		}

		const outcome = await requestTabCatchUp(
			tabId,
			source,
			browser,
			stepController.signal,
			options.messageRetryMs,
		);
		if (outcome === 'aborted') {
			return timedOut
				? {outcome: {source, status: 'timed-out'}, grouped, cancelled: false}
				: {grouped, cancelled: true};
		}

		return {outcome, grouped, cancelled: false};
	} finally {
		clearTimeout(timer);
		options.signal?.removeEventListener('abort', onExternalAbort);
		tabsApi.onRemoved?.removeListener(onRemoved);
		if (!tabRemoved && typeof tabsApi.remove === 'function') {
			await Promise.resolve(tabsApi.remove(tabId)).catch(() => undefined);
		}
	}
}

export async function catchUpSavedPages(
	sources: readonly SiteSource[],
	options: {
		skipped?: readonly SiteSource[];
		browser?: OpenSavedPagesBrowser;
		bookmarks?: ReadonlyArray<Pick<Bookmark, 'url'>>;
		timeoutMs?: number;
		messageRetryMs?: number;
		signal?: AbortSignal;
		onProgress?: (progress: CatchUpProgress) => void;
	} = {},
): Promise<CatchUpRunResult> {
	const browser = options.browser ?? chrome;
	const candidates = sources.filter((source) => Boolean(source.savedPageUrl));
	const timeoutMs = options.timeoutMs ?? CATCH_UP_PAGE_TIMEOUT_MS;
	const messageRetryMs = options.messageRetryMs ?? DEFAULT_MESSAGE_RETRY_MS;
	const skippedUsername = options.skipped ?? [];

	const currentWindow = await Promise.resolve(
		browser.windows?.getCurrent?.(),
	).catch(() => undefined);
	const windowId =
		typeof currentWindow?.id === 'number' ? currentWindow.id : undefined;

	const outcomes: CatchUpSourceOutcome[] = [];
	let added = 0;
	let grouped = false;
	let cancelled = false;

	for (const [index, source] of candidates.entries()) {
		if (options.signal?.aborted) {
			cancelled = true;
			break;
		}

		options.onProgress?.({current: source, index, total: candidates.length});

		const url = await resolveSavedPageUrl(source, browser, options.bookmarks);
		if (!url) {
			outcomes.push({source, status: 'no-permission'});
			continue;
		}

		const step = await runSourceCatchUp(source, url, browser, windowId, {
			timeoutMs,
			messageRetryMs,
			signal: options.signal,
		});
		if (step.grouped) {
			grouped = true;
		}

		if (step.outcome) {
			outcomes.push(step.outcome);
			if (step.outcome.status === 'done') {
				added += step.outcome.added;
			}
		}

		if (step.cancelled) {
			cancelled = true;
			break;
		}
	}

	if (!cancelled) {
		for (const source of skippedUsername) {
			outcomes.push({source, status: 'needs-username'});
		}
	}

	return {outcomes, added, grouped, cancelled};
}

const SKIP_REASONS: Record<CatchUpSkipStatus, string> = {
	'signed-out': 'signed out',
	blocked: 'blocked or captcha',
	empty: 'no saved items found, or the page could not be read',
	'timed-out': 'timed out',
	failed: 'failed',
	closed: 'tab closed',
	'no-permission': 'no site access',
	'needs-username': 'saved page URL includes your username',
};

function formatSkippedReasons(
	entries: ReadonlyArray<{source: SiteSource; reason: string}>,
): string {
	const parts = entries.map(
		(entry) => `${entry.source.label} (${entry.reason})`,
	);
	if (parts.length <= 1) {
		return parts.join('');
	}

	return parts.length === 2
		? `${parts[0]} and ${parts[1]}`
		: `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`;
}

export function catchUpSummary(result: CatchUpRunResult): CatchUpSummary {
	const doneCount = result.outcomes.filter(
		(outcome) => outcome.status === 'done',
	).length;
	const skipped = result.outcomes
		.filter(
			(
				outcome,
			): outcome is Extract<
				CatchUpSourceOutcome,
				{status: CatchUpSkipStatus}
			> => outcome.status !== 'done',
		)
		.map((outcome) => ({
			source: outcome.source,
			reason: SKIP_REASONS[outcome.status],
		}));

	const hasFailure = result.outcomes.some((outcome) =>
		['failed', 'timed-out', 'blocked', 'empty'].includes(outcome.status),
	);

	const undoIds = result.outcomes.flatMap((outcome) =>
		outcome.status === 'done' && outcome.undoId ? [outcome.undoId] : [],
	);
	const undoFields =
		undoIds.length === 0
			? {}
			: undoIds.length === 1
				? {undoId: undoIds[0]}
				: {undoId: undoIds[0], undoIds};

	const skippedNote =
		skipped.length > 0 ? ` Skipped ${formatSkippedReasons(skipped)}.` : '';
	const itemWord = result.added === 1 ? 'item' : 'items';

	if (result.cancelled) {
		const addedPart =
			result.added > 0
				? ` Added ${result.added} new ${itemWord} before stopping.`
				: '';
		return {
			text: `Catch-up cancelled.${addedPart}${skippedNote}`,
			isError: false,
			added: result.added,
			skipped,
			...undoFields,
		};
	}

	if (doneCount === 0) {
		const text =
			skipped.length > 0
				? `No new items added.${skippedNote}`
				: 'No saved pages to catch up.';
		return {text, isError: hasFailure, added: 0, skipped, ...undoFields};
	}

	const sourceWord = doneCount === 1 ? 'source' : 'sources';
	const lead =
		result.added > 0
			? `Caught up ${doneCount} ${sourceWord}: added ${result.added} new ${itemWord}.`
			: `Caught up ${doneCount} ${sourceWord}: already up to date.`;

	return {
		text: `${lead}${skippedNote}`,
		isError: hasFailure,
		added: result.added,
		skipped,
		...undoFields,
	};
}
