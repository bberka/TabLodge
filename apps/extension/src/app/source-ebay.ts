import type {SavedPageReader} from './source-catch-up';
import {ebayItemUrl, sourcePriceNote} from './site-sources';
import {
	controlLabel,
	eventElements,
	savedOrUnreadable,
	squash,
	type SourceLink,
	type SourceReader,
} from './source-reader';

const PAGE_WATCH =
	'[data-testid="x-watch-action"] button, button[data-testid*="watch" i], #watchBtn_btn_1, a[href*="AddToWatchList"]';
const CARD_WATCH =
	'button.s-item__watchheart, button[aria-label*="watch" i], button[class*="watch" i]';
const CARD = '.s-item, li.s-card, [data-view*="mi:"]';
const UNWATCH_LABEL = /^(?:unwatch|watching|remove from watchlist|watched)/i;
const WATCH_LABEL = /\bwatch(?:list)?\b/i;
const PAGE_TITLE =
	'h1.x-item-title__mainTitle, [data-testid="x-item-title"] h1, h1';
const PAGE_PRICE = [
	'[data-testid="x-price-primary"] .ux-textspans',
	'.x-price-primary .ux-textspans',
	'#prcIsum',
	'[itemprop="price"]',
];
const CARD_TITLE = '.s-item__title, h3, a[href*="/itm/"]';
const CARD_PRICE = ['.s-item__price', '[class*="price"]'];
const WATCHLIST_PATH =
	/^\/(?:mye\/myebay\/(?:watchlist|saved)|myb\/watchlist)(?:\/|$)/i;
const WATCHLIST_ROW =
	'.m-item, li.m-items-list__item, [data-testid="watchlist-item"], .items-list .item, tr[data-itemid]';
const WATCHLIST_TITLE = '.item-title, a.item-title, h3, a[href*="/itm/"]';
const WATCHLIST_PRICE = [
	'.item-price',
	'.m-item-price',
	'[data-testid="item-price"]',
	'.primary-price',
];

function firstPrice(
	root: ParentNode,
	selectors: readonly string[],
	exclude?: string,
) {
	for (const selector of selectors) {
		for (const element of root.querySelectorAll(selector)) {
			if (exclude && element.closest(exclude)) {
				continue;
			}

			const text = element.textContent?.trim();
			const price = sourcePriceNote(
				text || element.getAttribute('content') || '',
			);
			if (price) {
				return price;
			}
		}
	}

	return undefined;
}

function isAlreadyWatched(control: Element) {
	return control.getAttribute('aria-pressed') === 'true'
		? true
		: UNWATCH_LABEL.test(controlLabel(control));
}

export const readEbaySavedPage: SavedPageReader = (document) => {
	const {pathname, href} = document.location;
	if (!WATCHLIST_PATH.test(pathname)) {
		return undefined;
	}

	const links: SourceLink[] = [];
	for (const row of document.querySelectorAll(WATCHLIST_ROW)) {
		const link = row.querySelector('a[href*="/itm/"]');
		const url = ebayItemUrl(link?.getAttribute('href') ?? '', href);
		const titleElement = row.querySelector(WATCHLIST_TITLE) ?? link;
		const title = squash(titleElement?.textContent);
		if (!url || !title) {
			continue;
		}

		const note = firstPrice(row, WATCHLIST_PRICE);
		links.push({url, title, ...(note && {note})});
	}

	return links;
};

export function createEbayReader(document: Document): SourceReader {
	return (event) => {
		const path = eventElements(event);
		const control = path.find((element) =>
			element.matches(`${PAGE_WATCH}, ${CARD_WATCH}`),
		);
		if (!control || isAlreadyWatched(control)) {
			return undefined;
		}

		const base = document.location.href;
		const card = control.closest(CARD);
		if (card) {
			const label = controlLabel(control);
			if (
				label &&
				!WATCH_LABEL.test(label) &&
				!control.matches('.s-item__watchheart')
			) {
				return undefined;
			}

			const link = card.querySelector(
				'a.s-item__link[href*="/itm/"], a[href*="/itm/"]',
			);
			const url = ebayItemUrl(link?.getAttribute('href') ?? '', base);
			const title = squash(
				(card.querySelector(CARD_TITLE) ?? link)?.textContent,
			);
			const note = firstPrice(card, CARD_PRICE);
			return savedOrUnreadable(url, title, note);
		}

		if (!control.matches(PAGE_WATCH)) {
			return undefined;
		}

		const url = ebayItemUrl(base, base);
		const title = squash(document.querySelector(PAGE_TITLE)?.textContent);
		const note = firstPrice(document, PAGE_PRICE, CARD);
		return savedOrUnreadable(url, title, note);
	};
}
