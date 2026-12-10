import type {SavedPageReader} from './source-catch-up';
import {sourcePriceNote, trendyolProductUrl} from './site-sources';
import {
	controlLabel,
	eventElements,
	savedOrUnreadable,
	squash,
	type SourceLink,
	type SourceReader,
} from './source-reader';

const PAGE_FAVORITE =
	'button.fv, button[data-testid="favorite-button"], button.favorite-button, button[aria-label*="favori" i]';
const CARD_FAVORITE =
	'.fvrt-btn, button[data-testid="favorite-button"], .favorite-button';
const CARD = '.p-card-wrppr, [data-testid="product-card"], .product-card';
const UNFAVORITE_LABEL = /favorilerden çıkar|remove from favorites/i;
const PAGE_TITLE = 'h1.pr-new-br, h1[data-testid="product-title"], h1';
const PAGE_PRICE = [
	'span.prc-dsc',
	'[data-testid="price-current-price"]',
	'.product-price-container .prc-dsc',
	'.ty-plus-price-discounted-price',
	'.price-view .discounted',
	'.prc-org',
];
const CARD_PRICE = [
	'.prc-box-dscntd',
	'.price-item.discounted',
	'[data-testid="price-current-price"]',
	'.prc-box-orgnl',
	'.price-item',
];
const FAVORITES_PATH = /^\/hesabim\/(?:favoriler|koleksiyonlar)(?:\/|$)/i;
const FAVORITES_ROW =
	'.p-card-wrppr, [data-testid="favorite-product-card"], .product-card';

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

			const price = sourcePriceNote(element.textContent);
			if (price) {
				return price;
			}
		}
	}

	return undefined;
}

function isAlreadyFavorited(control: Element) {
	if (control.getAttribute('aria-pressed') === 'true') {
		return true;
	}

	for (const active of [
		'fv-active',
		'fvrt-btn-active',
		'active',
		'favorited',
		'is-favorited',
	]) {
		if (control.classList.contains(active)) {
			return true;
		}
	}

	return control.querySelector('i.i-heart-orange')
		? true
		: UNFAVORITE_LABEL.test(controlLabel(control));
}

function cardTitle(card: Element, link: Element | null) {
	const brand = squash(
		card.querySelector('.prdct-desc-cntnr-ttl')?.textContent,
	);
	const name = squash(
		card.querySelector('.prdct-desc-cntnr-name')?.textContent,
	);
	if (brand && name) {
		return `${brand} ${name}`;
	}

	return squash(
		card.querySelector(
			'.prdct-desc-cntnr-ttl-w, .product-desc-sub-text, [data-testid="product-name"], .product-name',
		)?.textContent ??
			link?.getAttribute('title') ??
			link?.textContent,
	);
}

export const readTrendyolSavedPage: SavedPageReader = (document) => {
	if (!FAVORITES_PATH.test(document.location.pathname)) {
		return undefined;
	}

	const links: SourceLink[] = [];
	for (const row of document.querySelectorAll(FAVORITES_ROW)) {
		const link = row.querySelector('a[href*="-p-"]');
		const url = trendyolProductUrl(link?.getAttribute('href') ?? '');
		const title = cardTitle(row, link);
		if (!url || !title) {
			continue;
		}

		const note = firstPrice(row, CARD_PRICE);
		links.push({url, title, ...(note && {note})});
	}

	return links;
};

export function createTrendyolReader(document: Document): SourceReader {
	return (event) => {
		const path = eventElements(event);
		const control = path.find((element) =>
			element.matches(`${PAGE_FAVORITE}, ${CARD_FAVORITE}`),
		);
		if (!control || isAlreadyFavorited(control)) {
			return undefined;
		}

		const card = control.closest(CARD);
		if (card) {
			const link = card.querySelector('a[href*="-p-"]');
			const url = trendyolProductUrl(link?.getAttribute('href') ?? '');
			const title = cardTitle(card, link);
			const note = firstPrice(card, CARD_PRICE);
			return savedOrUnreadable(url, title, note);
		}

		if (!control.matches(PAGE_FAVORITE)) {
			return undefined;
		}

		const url = trendyolProductUrl(document.location.href);
		const title = squash(document.querySelector(PAGE_TITLE)?.textContent);
		const note = firstPrice(document, PAGE_PRICE, CARD);
		return savedOrUnreadable(url, title, note);
	};
}
