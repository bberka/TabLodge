import type {SavedPageReader} from './source-catch-up';
import {hepsiburadaProductUrl, sourcePriceNote} from './site-sources';
import {
	controlLabel,
	eventElements,
	savedOrUnreadable,
	squash,
	type SourceLink,
	type SourceReader,
} from './source-reader';

const LIKE_BUTTON =
	'[data-test-id="like-button"], [data-testid="like-button"], [data-test-id="add-to-list-button"], button[aria-label*="beğen" i], button[aria-label*="favori" i]';
const CARD =
	'li[class*="productListContent"], [data-test-id="product-card-item"], [data-testid="product-card-item"], .product-card';
const UNLIKE_LABEL = /beğenmekten vazgeç|favorilerden çıkar|beğenildi|remove/i;
const PAGE_TITLE =
	'h1#product-name, h1[data-test-id="title"], h1[data-testid="title"], h1';
const PAGE_PRICE = [
	'[data-test-id="price-current-price"]',
	'[data-testid="price-current-price"]',
	'[data-test-id="default-price"] span',
	'#offering-price',
	'[itemprop="price"]',
];
const CARD_TITLE =
	'[data-test-id="product-card-name"], [data-testid="product-card-name"], h3, h2';
const CARD_PRICE = [
	'[data-test-id="price-current-price"]',
	'[data-testid="price-current-price"]',
	'[data-test-id="default-price"]',
	'[class*="price"]',
];
const SAVED_PATH = /^\/(?:begendiklerim|listelerim)(?:\/|$)/i;
const SAVED_ROW =
	'[data-test-id="product-card-item"], [data-testid="product-card-item"], [class*="product-card"], li[class*="product"], article';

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

function isAlreadyLiked(control: Element) {
	if (
		control.getAttribute('aria-pressed') === 'true' ||
		control.matches('[data-liked="true"]')
	) {
		return true;
	}

	for (const active of ['liked', 'active', 'is-liked']) {
		if (control.classList.contains(active)) {
			return true;
		}
	}

	return UNLIKE_LABEL.test(controlLabel(control));
}

function isSavedPage(location: Location) {
	return location.hostname === 'listelerim.hepsiburada.com'
		? location.pathname === '/' || SAVED_PATH.test(location.pathname)
		: SAVED_PATH.test(location.pathname);
}

export const readHepsiburadaSavedPage: SavedPageReader = (document) => {
	if (!isSavedPage(document.location)) {
		return undefined;
	}

	const links: SourceLink[] = [];
	for (const row of document.querySelectorAll(SAVED_ROW)) {
		const link = row.querySelector('a[href*="-p-"], a[href*="-pm-"]');
		const url = hepsiburadaProductUrl(link?.getAttribute('href') ?? '');
		const titleElement = row.querySelector(CARD_TITLE) ?? link;
		const title = squash(
			titleElement?.getAttribute('title') ?? titleElement?.textContent,
		);
		if (!url || !title) {
			continue;
		}

		const note = firstPrice(row, CARD_PRICE);
		links.push({url, title, ...(note && {note})});
	}

	return links;
};

export function createHepsiburadaReader(document: Document): SourceReader {
	return (event) => {
		const path = eventElements(event);
		const control = path.find((element) => element.matches(LIKE_BUTTON));
		if (!control || isAlreadyLiked(control)) {
			return undefined;
		}

		const card = control.closest(CARD);
		if (card) {
			const link = card.querySelector('a[href*="-p-"], a[href*="-pm-"]');
			const url = hepsiburadaProductUrl(link?.getAttribute('href') ?? '');
			const titleElement = card.querySelector(CARD_TITLE) ?? link;
			const title = squash(
				titleElement?.getAttribute('title') ?? titleElement?.textContent,
			);
			const note = firstPrice(card, CARD_PRICE);
			return savedOrUnreadable(url, title, note);
		}

		const url = hepsiburadaProductUrl(document.location.href);
		const title = squash(document.querySelector(PAGE_TITLE)?.textContent);
		const note = firstPrice(document, PAGE_PRICE, CARD);
		return savedOrUnreadable(url, title, note);
	};
}
