import {isRecord} from '../shared/library-values';
import {normalizeUrl} from '../shared/library-normalize';
import {
	SITE_SOURCES,
	siteSourceForUrl,
	sourcePriceNote,
	type SiteSource,
	type SiteSourceId,
} from './site-sources';
import type {SourceLink} from './source-reader';

export const CATCH_UP_MAX_LINKS = 5000;
export const RUN_SAVED_PAGE_CATCH_UP = 'SITE_SOURCE_RUN_CATCH_UP';
const TITLE_MAX = 500;

export type SavedPageReader = (document: Document) => SourceLink[] | undefined;

export type SavedPageBlockReason = 'signed-out' | 'blocked';

export type SavedPageCatchUpReply =
	| {ok: true; status: 'done'; added: number; column?: string; undoId?: string}
	| {ok: true; status: SavedPageBlockReason | 'empty'}
	| {ok: false; error: string};

const BLOCKED_HOSTS = new Set([
	'challenges.cloudflare.com',
	'consent.youtube.com',
	'consent.google.com',
]);

const LOGIN_HOSTS = new Set([
	'accounts.google.com',
	'accounts.youtube.com',
	'login.live.com',
]);

const BLOCKED_PATH =
	/\/(?:captcha|challenge|cdn-cgi\/challenge-platform|blocked|bot-check|verify-human)\b/i;

const LOGIN_PATH =
	/^\/(?:login|signin|sign-in|sign_in|session|account\/login|accounts\/login|i\/flow\/login|register|signup)\b/i;

const BLOCKED_HOST_HINT = /(?:^|\.)(?:captcha|challenge|consent)\b/i;
const LOGIN_HOST_HINT = /(?:^|\.)(?:login|signin|auth|sso|accounts)\b/i;

const CAPTCHA_SELECTOR = [
	'iframe[src*="recaptcha"]',
	'iframe[src*="hcaptcha"]',
	'iframe[src*="challenges.cloudflare.com"]',
	'.g-recaptcha',
	'.h-captcha',
	'#cf-challenge-running',
	'[name="cf-turnstile-response"]',
].join(', ');

const BLOCKED_HEADING =
	/\b(?:just a moment|attention required|verify you are human|are you a robot|access denied|temporarily blocked)\b/i;

const SIGNED_OUT_TEXT =
	/\b(?:sign in|log in|login required|you must be logged in)\b/i;

export function detectUrlBlock(
	href: string,
	source: SiteSource,
): SavedPageBlockReason | undefined {
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return undefined;
	}

	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		return undefined;
	}

	const host = url.hostname.toLowerCase();
	if (BLOCKED_HOSTS.has(host) || BLOCKED_PATH.test(url.pathname)) {
		return 'blocked';
	}

	if (LOGIN_HOSTS.has(host) || LOGIN_PATH.test(url.pathname)) {
		return 'signed-out';
	}

	if (siteSourceForUrl(url.href)?.id !== source.id) {
		if (BLOCKED_HOST_HINT.test(host)) {
			return 'blocked';
		}

		if (LOGIN_HOST_HINT.test(host)) {
			return 'signed-out';
		}
	}

	return undefined;
}

export function detectDocumentBlock(
	document: Document,
	source: SiteSource,
	hasItems = false,
): SavedPageBlockReason | undefined {
	const urlBlock = detectUrlBlock(document.location?.href ?? '', source);
	if (urlBlock) {
		return urlBlock;
	}

	if (document.querySelector(CAPTCHA_SELECTOR)) {
		return 'blocked';
	}

	const title = document.title ?? '';
	const heading = document.querySelector('h1')?.textContent ?? '';
	if (BLOCKED_HEADING.test(title) || BLOCKED_HEADING.test(heading)) {
		return 'blocked';
	}

	if (hasItems) {
		return undefined;
	}

	if (document.querySelector('form input[type="password"]')) {
		return 'signed-out';
	}

	if (source.id === 'github') {
		const login = document
			.querySelector('meta[name="user-login"]')
			?.getAttribute('content');
		if (!login) {
			return 'signed-out';
		}
	}

	if (
		(source.id === 'youtube' &&
			document.querySelector(
				'ytd-browse a[href*="accounts.google.com/ServiceLogin"], ytd-message-renderer a[href*="ServiceLogin"]',
			)) ||
		(source.id === 'x' &&
			document.querySelector(
				'[data-testid="loginButton"], a[href="/i/flow/login"]',
			)) ||
		(source.id === 'reddit' &&
			document.querySelector(
				'form[action*="/login"], shreddit-async-loader[bundlename="auth_flow"]',
			)) ||
		SIGNED_OUT_TEXT.test(heading)
	) {
		return 'signed-out';
	}

	return undefined;
}

export function missingSourceLinks(
	source: SiteSource,
	links: unknown,
	known: (url: string) => boolean,
): SourceLink[] {
	if (!Array.isArray(links)) {
		return [];
	}

	const seen = new Set<string>();
	const missing: SourceLink[] = [];
	for (const link of links.slice(0, CATCH_UP_MAX_LINKS)) {
		if (!isRecord(link) || typeof link.url !== 'string') {
			continue;
		}

		const url = normalizeUrl(source.canonicalUrl(link.url));
		if (!url || seen.has(url)) {
			continue;
		}

		seen.add(url);
		if (known(url)) {
			continue;
		}

		const note = source.priceNote ? sourcePriceNote(link.note) : undefined;
		missing.push({
			url,
			title:
				typeof link.title === 'string' ? link.title.slice(0, TITLE_MAX) : '',
			...(typeof link.discussion === 'string' && {
				discussion: link.discussion,
			}),
			...(note && {note}),
		});
	}

	return missing;
}

export const SOURCE_CATCH_UP_KEY = 'tablodge.sourceCatchUp';
const DISMISSED_MAX = CATCH_UP_MAX_LINKS;

export type CatchUpState = Partial<Record<SiteSourceId, string[]>>;

export function parseCatchUpState(raw: unknown): CatchUpState {
	const saved = isRecord(raw) && isRecord(raw.dismissed) ? raw.dismissed : {};
	const state: CatchUpState = {};
	for (const {id} of SITE_SOURCES) {
		const value = saved[id];
		if (Array.isArray(value)) {
			state[id] = value
				.filter((url): url is string => typeof url === 'string')
				.slice(-DISMISSED_MAX);
		}
	}

	return state;
}

export const catchUpValue = (state: CatchUpState) => ({
	version: 1,
	dismissed: state,
});

export const catchUpAsks = (
	missing: readonly SourceLink[],
	dismissed: readonly string[] = [],
) => {
	const answered = new Set(dismissed);
	return missing.some((link) => !answered.has(link.url));
};

export function dismissMissing(
	dismissed: readonly string[] | undefined,
	missing: readonly SourceLink[],
) {
	const urls = new Set(missing.map((link) => link.url));
	return [...(dismissed ?? []).filter((url) => !urls.has(url)), ...urls].slice(
		-DISMISSED_MAX,
	);
}

export const catchUpCountText = (count: number, appName: string) =>
	count === 1
		? `1 saved item on this page isn't in ${appName}.`
		: `${count} saved items on this page aren't in ${appName}.`;
