import type {ActionResult} from '../shared/types';
import {UNDO_OFFER_MS} from '../shared/undo-policy';
import {
	CATCH_UP_MAX_LINKS,
	catchUpCountText,
	detectDocumentBlock,
	type SavedPageCatchUpReply,
	type SavedPageReader,
} from './source-catch-up';
import type {SiteSource} from './site-sources';
import type {SourceLink} from './source-reader';
import {showSourceToast, type ToastAction} from './source-toast';

const READ_EVERY_MS = 1000;
const MANUAL_POLL_MS = 250;
const MANUAL_SETTLE_MS = 500;
const MANUAL_EMPTY_WAIT_MS = 3500;
const RETRIES = 3;

type Send = <T>(message: Record<string, unknown>) => Promise<T | undefined>;

export function watchSavedPage({
	source,
	read,
	send,
	appName,
	undo,
	manualSettleMs = MANUAL_SETTLE_MS,
	manualEmptyWaitMs = MANUAL_EMPTY_WAIT_MS,
}: {
	source: SiteSource;
	read: SavedPageReader;
	send: Send;
	appName: string;
	undo: (id: string) => Promise<string>;
	manualSettleMs?: number;
	manualEmptyWaitMs?: number;
}) {
	let lastAsked = '';
	let latestRequest = 0;
	let visit = 0;
	let asked = false;
	let failures = 0;
	let runningManual = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const add = async (links: SourceLink[], automatic = false) => {
		const unseen = automatic && document.hidden;
		const result = await send<ActionResult<'SITE_SOURCE_CATCH_UP_ADD'>>({
			type: 'SITE_SOURCE_CATCH_UP_ADD',
			source: source.id,
			links,
			...(automatic && {automatic: true}),
			...(unseen && {unseen: true}),
		});
		if (!result) {
			return `${appName} could not add them.`;
		}

		if (!result.ok) {
			return result.error;
		}

		const {added, column, undoId} = result;
		if (automatic && added === 0) {
			return undefined;
		}

		const text =
			added === 0
				? `Nothing to add: they're in ${appName} already.`
				: `Added ${added} to ${appName} in ${column}.`;
		return undoId
			? {
					text,
					action: {
						label: 'Undo',
						expiresMs: UNDO_OFFER_MS,
						...(unseen && {
							async onFirstSeen() {
								await send({type: 'SITE_SOURCE_UNDO_SEEN', id: undoId});
							},
						}),
						run: async () => undo(undoId),
					},
				}
			: text;
	};

	const dismiss = async (
		links: SourceLink[],
	): Promise<{text: string; action: ToastAction} | undefined> => {
		const result = await send<ActionResult<'SITE_SOURCE_CATCH_UP_DISMISS'>>({
			type: 'SITE_SOURCE_CATCH_UP_DISMISS',
			source: source.id,
			links,
		});
		return result?.ok
			? undefined
			: {
					text: `${appName} could not save that answer.`,
					action: {label: 'Try again', run: async () => dismiss(links)},
				};
	};

	const check = async () => {
		if (runningManual) {
			return;
		}

		const loaded = read(document);
		if (!loaded) {
			latestRequest++;
			visit++;
			lastAsked = '';
			asked = false;
			return;
		}

		const links = loaded.slice(0, CATCH_UP_MAX_LINKS);
		if (links.length === 0) {
			lastAsked = '';
			return;
		}

		const key = links
			.map((link) => link.url)
			.toSorted()
			.join('\n');
		if (key === lastAsked) {
			return;
		}

		lastAsked = key;
		const request = ++latestRequest;
		const here = visit;
		const result = await send<ActionResult<'SITE_SOURCE_CATCH_UP'>>({
			type: 'SITE_SOURCE_CATCH_UP',
			source: source.id,
			links,
		});
		if (request !== latestRequest) {
			return;
		}

		if (!result?.ok) {
			if (++failures <= RETRIES) {
				lastAsked = '';
				settle();
			}

			return;
		}

		failures = 0;
		if (!result.ask) {
			return;
		}

		if (result.mode === 'add') {
			const next = await add(links, true);
			if (visit !== here || !next) {
				return;
			}

			const step = typeof next === 'string' ? {text: next} : next;
			showSourceToast(step.text, {
				actions: 'action' in step ? [step.action] : [],
			});
			return;
		}

		if (asked) {
			return;
		}

		asked = true;
		const cut =
			loaded.length > links.length
				? ` Only the first ${links.length} were checked.`
				: '';
		showSourceToast(catchUpCountText(result.missing, appName) + cut, {
			asking: true,
			actions: [
				{label: 'Add them', run: async () => add(links)},
				{
					label: 'Not now',
					run: async () => dismiss(links),
				},
			],
		});
	};

	const settle = () => {
		timer ??= setTimeout(() => {
			timer = undefined;
			void check();
		}, READ_EVERY_MS);
	};

	new MutationObserver(settle).observe(document.documentElement, {
		childList: true,
		subtree: true,
	});
	document.addEventListener('visibilitychange', () => {
		if (!document.hidden) {
			settle();
		}
	});
	settle();
	const catchUpNow = async (): Promise<SavedPageCatchUpReply> => {
		runningManual = true;
		if (timer !== undefined) {
			clearTimeout(timer);
			timer = undefined;
		}

		try {
			const outcome = await new Promise<
				| {kind: 'links'; links: SourceLink[]}
				| {kind: 'empty'}
				| {kind: 'block'; reason: 'signed-out' | 'blocked'}
			>((resolve) => {
				let settled = false;
				let settleTimer: ReturnType<typeof setTimeout> | undefined;
				let latestLinks: SourceLink[] = [];

				const finish = (
					result:
						| {kind: 'links'; links: SourceLink[]}
						| {kind: 'empty'}
						| {kind: 'block'; reason: 'signed-out' | 'blocked'},
				) => {
					if (settled) {
						return;
					}

					settled = true;
					observer.disconnect();
					clearInterval(pollTimer);
					clearTimeout(deadlineTimer);
					if (settleTimer !== undefined) {
						clearTimeout(settleTimer);
					}

					resolve(result);
				};

				const evaluate = () => {
					if (settled) {
						return;
					}

					const loaded = read(document);
					const hasItems = Array.isArray(loaded) && loaded.length > 0;
					const block = detectDocumentBlock(document, source, hasItems);
					if (block) {
						finish({kind: 'block', reason: block});
						return;
					}

					if (!hasItems) {
						return;
					}

					latestLinks = loaded.slice(0, CATCH_UP_MAX_LINKS);
					settleTimer ??= setTimeout(() => {
						const refreshed = read(document);
						const finalLinks =
							Array.isArray(refreshed) && refreshed.length > 0
								? refreshed.slice(0, CATCH_UP_MAX_LINKS)
								: latestLinks;
						finish({kind: 'links', links: finalLinks});
					}, manualSettleMs);
				};

				const observer = new MutationObserver(evaluate);
				observer.observe(document.documentElement, {
					childList: true,
					subtree: true,
				});
				const pollTimer = setInterval(evaluate, MANUAL_POLL_MS);
				const deadlineTimer = setTimeout(() => {
					const loaded = read(document);
					const hasItems = Array.isArray(loaded) && loaded.length > 0;
					const block = detectDocumentBlock(document, source, hasItems);
					if (block) {
						finish({kind: 'block', reason: block});
						return;
					}

					if (hasItems) {
						finish({
							kind: 'links',
							links: loaded.slice(0, CATCH_UP_MAX_LINKS),
						});
						return;
					}

					if (Array.isArray(loaded)) {
						finish({kind: 'empty'});
						return;
					}

					finish({kind: 'block', reason: 'signed-out'});
				}, manualEmptyWaitMs);

				evaluate();
			});

			if (outcome.kind === 'block') {
				return {ok: true, status: outcome.reason};
			}

			if (outcome.kind === 'empty') {
				return {ok: true, status: 'empty'};
			}

			lastAsked = outcome.links
				.map((link) => link.url)
				.toSorted()
				.join('\n');
			const result = await send<ActionResult<'SITE_SOURCE_CATCH_UP_ADD'>>({
				type: 'SITE_SOURCE_CATCH_UP_ADD',
				source: source.id,
				links: outcome.links,
				automatic: true,
				unseen: true,
			});
			if (!result) {
				return {ok: false, error: `${appName} could not add them.`};
			}

			if (!result.ok) {
				return {ok: false, error: result.error};
			}

			return {
				ok: true,
				status: 'done',
				added: result.added,
				...(result.column && {column: result.column}),
				...(result.undoId && {undoId: result.undoId}),
			};
		} finally {
			runningManual = false;
		}
	};

	return {
		refresh() {
			lastAsked = '';
			latestRequest++;
			visit++;
			asked = false;
			settle();
		},
		catchUpNow,
	};
}
