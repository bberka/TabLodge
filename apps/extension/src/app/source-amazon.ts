import type {SavedPageReader} from './source-catch-up';
import {amazonProductUrl, sourcePriceNote} from './site-sources';
import {
	eventElements,
	savedOrUnreadable,
	squash,
	type SourceLink,
	type SourceReader,
} from './source-reader';

const WISHLIST_SAVE =
	'#add-to-wishlist-button-submit, input[name="submit.add-to-registry.wishlist"], button[data-action="add-to-wishlist"], #wishListMainButton input[type="submit"], #wishListMainButton button';
const WISHLIST_MENU =
	'#add-to-wishlist-button, #add-to-wishlist-button-group .a-button-dropdown, [aria-haspopup]';
const SAVE_FOR_LATER =
	'input[name^="submit.save-for-later"], [data-action="save-for-later"] input, [data-action="save-for-later"] button';
const PRODUCT_TITLE = '#productTitle, h1#title, h1';
const PRODUCT_PRICE = [
	'#corePriceDisplay_desktop_feature_div .a-price .a-offscreen',
	'#corePrice_feature_div .a-price .a-offscreen',
	'#apex_desktop .a-price .a-offscreen',
	'#price_inside_buybox',
	'#priceblock_ourprice',
	'#priceblock_dealprice',
	'.a-price .a-offscreen',
];
const CART_ROW = '.sc-list-item, [data-asin]';
const CART_TITLE =
	'.sc-product-title, a[href*="/dp/"], a[href*="/gp/product/"]';
const CART_PRICE = [
	'.sc-product-price',
	'.sc-badge-price-to-pay .a-offscreen',
	'.a-price .a-offscreen',
];
const WISHLIST_PATH = /^\/(?:hz\/wishlist|gp\/registry\/wishlist)(?:\/|$)/i;
const CART_PATH = /^\/(?:gp\/cart|cart)(?:\/|$)/i;
const WISHLIST_ROW = 'li[data-itemid], div[data-itemid], .g-item-sortable';
const WISHLIST_LINK =
	'a[id^="itemName_"][href], h2 a[href*="/dp/"], a[href*="/dp/"], a[href*="/gp/product/"]';
const WISHLIST_PRICE = [
	'[id^="itemPrice_"] .a-offscreen',
	'.a-price .a-offscreen',
	'[id^="itemPrice_"]',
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

			const price = sourcePriceNote(element.textContent);
			if (price) {
				return price;
			}
		}
	}

	return undefined;
}

function readRow(
	row: Element,
	base: string,
	linkSelector: string,
	titleSelector: string,
	priceSelectors: readonly string[],
): SourceLink | undefined {
	const link = row.querySelector(linkSelector);
	const asin = (row as Partial<HTMLElement>).dataset?.asin;
	const href = link?.getAttribute('href') ?? (asin ? `/dp/${asin}` : '');
	const url = amazonProductUrl(href, base);
	const titleElement = row.querySelector(titleSelector) ?? link;
	const title = squash(
		titleElement?.getAttribute('title') ?? titleElement?.textContent,
	);
	if (!url || !title) {
		return undefined;
	}

	const note = firstPrice(row, priceSelectors);
	return {url, title, ...(note && {note})};
}

export const readAmazonSavedPage: SavedPageReader = (document) => {
	const {pathname, href} = document.location;
	const links: SourceLink[] = [];
	if (WISHLIST_PATH.test(pathname)) {
		for (const row of document.querySelectorAll(WISHLIST_ROW)) {
			const item = readRow(
				row,
				href,
				WISHLIST_LINK,
				WISHLIST_LINK,
				WISHLIST_PRICE,
			);
			if (item) {
				links.push(item);
			}
		}

		return links;
	}

	if (CART_PATH.test(pathname)) {
		const savedSection = document.querySelector(
			'#sc-saved-cart, #savedCartViewForm',
		);
		if (!savedSection) {
			return links;
		}

		for (const row of savedSection.querySelectorAll(CART_ROW)) {
			const item = readRow(
				row,
				href,
				'a[href*="/dp/"], a[href*="/gp/product/"]',
				CART_TITLE,
				CART_PRICE,
			);
			if (item) {
				links.push(item);
			}
		}

		return links;
	}

	return undefined;
};

export function createAmazonReader(document: Document): SourceReader {
	return (event) => {
		const path = eventElements(event);
		const control = path.find((element) =>
			element.matches(`${WISHLIST_SAVE}, ${SAVE_FOR_LATER}`),
		);
		if (!control || path.some((element) => element.matches(WISHLIST_MENU))) {
			return undefined;
		}

		const base = document.location.href;
		if (control.matches(SAVE_FOR_LATER)) {
			const row = control.closest(CART_ROW);
			const item = row
				? readRow(
						row,
						base,
						'a[href*="/dp/"], a[href*="/gp/product/"]',
						CART_TITLE,
						CART_PRICE,
					)
				: undefined;
			return item ? {kind: 'save', link: item} : {kind: 'unreadable'};
		}

		const url = amazonProductUrl(base, base);
		const title = squash(document.querySelector(PRODUCT_TITLE)?.textContent);
		const note = firstPrice(document, PRODUCT_PRICE, CART_ROW);
		return savedOrUnreadable(url, title, note);
	};
}
