import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseHTML} from 'linkedom';
import {test} from 'vite-plus/test';
import {
	amazonProductUrl,
	ebayItemUrl,
	hepsiburadaProductUrl,
	savedPageHostsForBookmarks,
	siteSourceById,
	siteSourceForUrl,
	siteSourceSavedPageUrl,
	sourcePriceNote,
	trendyolProductUrl,
} from '../src/app/site-sources';
import {
	createAmazonReader,
	readAmazonSavedPage,
} from '../src/app/source-amazon';
import {missingSourceLinks} from '../src/app/source-catch-up';
import {createEbayReader, readEbaySavedPage} from '../src/app/source-ebay';
import {
	createHepsiburadaReader,
	readHepsiburadaSavedPage,
} from '../src/app/source-hepsiburada';
import type {SourceRead, SourceReader} from '../src/app/source-reader';
import {
	createTrendyolReader,
	readTrendyolSavedPage,
} from '../src/app/source-trendyol';

const fixture = (name: string) =>
	readFileSync(
		join(import.meta.dirname, 'fixtures', 'site-sources', name),
		'utf8',
	);

function load(name: string, url: string) {
	const {window, document} = parseHTML(fixture(name));
	Object.defineProperty(document, 'location', {value: new URL(url)});
	return {window, document};
}

function page(
	name: string,
	url: string,
	reader: (document: Document) => SourceReader,
) {
	const {window, document} = load(name, url);
	const read = reader(document);
	let last: SourceRead;
	window.addEventListener(
		'click',
		(event) => {
			last = read(event);
		},
		{capture: true},
	);
	return {
		document,
		click(selector: string): SourceRead {
			last = undefined;
			const target = document.querySelector(selector);
			assert.ok(target, `missing ${selector}`);
			target.dispatchEvent(new window.Event('click', {bubbles: true}));
			return last;
		},
	};
}

test('shopping canonical URLs preserve regional stores and strip tracking parameters', () => {
	assert.equal(
		amazonProductUrl(
			'https://www.amazon.com/Sony-WH-1000XM5/dp/b09xs7jwhh/ref=sr_1_1?qid=123&psc=1',
		),
		'https://www.amazon.com/dp/B09XS7JWHH',
	);
	assert.equal(
		amazonProductUrl(
			'https://m.amazon.com.tr/gp/product/B09V3KXJPB?th=1&utm_source=test',
		),
		'https://www.amazon.com.tr/dp/B09V3KXJPB',
	);
	assert.equal(
		amazonProductUrl('/gp/aw/d/B09TMN58KL?ref=abc', 'https://www.amazon.de/'),
		'https://www.amazon.de/dp/B09TMN58KL',
	);
	assert.equal(
		amazonProductUrl('https://www.amazon.com/gp/help/customer'),
		null,
	);
	assert.equal(amazonProductUrl('https://evil.example/dp/B09XS7JWHH'), null);

	assert.equal(
		ebayItemUrl(
			'https://www.ebay.co.uk/itm/Vintage-Lens/123456789012?hash=item123&itmmeta=abc',
		),
		'https://www.ebay.co.uk/itm/123456789012',
	);
	assert.equal(
		ebayItemUrl('/itm/234567890123?epid=9', 'https://www.ebay.de/'),
		'https://www.ebay.de/itm/234567890123',
	);
	assert.equal(ebayItemUrl('https://www.ebay.com/sch/i.html?_nkw=lens'), null);

	assert.equal(
		trendyolProductUrl(
			'https://m.trendyol.com/logitech/mx-master-3s-p-123456789?boutiqueId=61&merchantId=99',
		),
		'https://www.trendyol.com/logitech/mx-master-3s-p-123456789',
	);
	assert.equal(
		trendyolProductUrl('https://www.trendyol.com/Hesabim/Favoriler'),
		null,
	);

	assert.equal(
		hepsiburadaProductUrl(
			'https://www.hepsiburada.com/philips-airfryer-xxl-p-HBCV0000123456?magaza=Test',
		),
		'https://www.hepsiburada.com/philips-airfryer-xxl-p-HBCV0000123456',
	);
	assert.equal(
		hepsiburadaProductUrl(
			'https://m.hepsiburada.com/sony-dualsense-pm-HBC00000123AB?wt_gl=cpc',
		),
		'https://www.hepsiburada.com/sony-dualsense-pm-HBC00000123AB',
	);
	assert.equal(
		hepsiburadaProductUrl('https://listelerim.hepsiburada.com/begendiklerim'),
		null,
	);
});

test('shopping sources match their regional hosts', () => {
	assert.equal(
		siteSourceForUrl('https://www.amazon.com.tr/dp/B09V3KXJPB')?.id,
		'amazon',
	);
	assert.equal(
		siteSourceForUrl('https://www.amazon.de/hz/wishlist/ls')?.id,
		'amazon',
	);
	assert.equal(
		siteSourceForUrl('https://m.amazon.com.tr/dp/B09V3KXJPB')?.id,
		'amazon',
	);
	assert.equal(
		siteSourceForUrl('https://www.ebay.co.uk/itm/123456789012')?.id,
		'ebay',
	);
	assert.equal(
		siteSourceForUrl('https://m.ebay.co.uk/itm/123456789012')?.id,
		'ebay',
	);
	assert.equal(
		siteSourceForUrl('https://m.trendyol.com/brand/item-p-123456')?.id,
		'trendyol',
	);
	assert.equal(
		siteSourceForUrl('https://listelerim.hepsiburada.com/begendiklerim')?.id,
		'hepsiburada',
	);
	assert.equal(
		siteSourceForUrl(
			'https://m.hepsiburada.com/sony-dualsense-pm-HBC00000123AB',
		)?.id,
		'hepsiburada',
	);
});

test('shopping saved page URLs use the regional storefront and fall back to the default store', () => {
	const amazon = siteSourceById('amazon')!;
	const ebay = siteSourceById('ebay')!;
	const github = siteSourceById('github')!;

	assert.equal(
		siteSourceSavedPageUrl(amazon, 'www.amazon.com.tr'),
		'https://www.amazon.com.tr/hz/wishlist/ls',
	);
	assert.equal(
		siteSourceSavedPageUrl(amazon, 'm.amazon.de'),
		'https://www.amazon.de/hz/wishlist/ls',
	);
	assert.equal(
		siteSourceSavedPageUrl(ebay, 'www.ebay.co.uk'),
		'https://www.ebay.co.uk/mye/myebay/watchlist',
	);
	assert.equal(
		siteSourceSavedPageUrl(amazon),
		'https://www.amazon.com/hz/wishlist/ls',
	);
	assert.equal(
		siteSourceSavedPageUrl(ebay, 'www.ebay.invalid'),
		'https://www.ebay.com/mye/myebay/watchlist',
	);
	assert.equal(
		siteSourceSavedPageUrl(github, 'www.amazon.de'),
		'https://github.com/stars',
	);
});

test('savedPageHostsForBookmarks reads regional shopping hosts in bookmark order', () => {
	const amazon = siteSourceById('amazon')!;
	const ebay = siteSourceById('ebay')!;
	const bookmarks = [
		{url: 'https://www.amazon.com/dp/B09XS7JWHH'},
		{url: 'https://www.amazon.co.uk/dp/B09TMN58KL'},
		{url: 'https://www.amazon.co.uk/dp/B012345678'},
		{url: 'https://www.ebay.de/itm/123456789012'},
		{url: 'https://github.com/bberka/TabLodge'},
	];

	assert.deepEqual(savedPageHostsForBookmarks(amazon, bookmarks), [
		'www.amazon.com',
		'www.amazon.co.uk',
	]);
	assert.deepEqual(savedPageHostsForBookmarks(ebay, bookmarks), [
		'www.ebay.de',
	]);
	assert.deepEqual(savedPageHostsForBookmarks(amazon, undefined), []);
});

test('sourcePriceNote accepts concise prices and rejects free text or oversized strings', () => {
	assert.equal(sourcePriceNote('  $348.00 \n '), '$348.00');
	assert.equal(sourcePriceNote('3.499,00 TL'), '3.499,00 TL');
	assert.equal(sourcePriceNote('Currently unavailable'), undefined);
	assert.equal(sourcePriceNote(''), undefined);
	assert.equal(sourcePriceNote('1'.repeat(65)), undefined);
});

test('Amazon: wish list button, Save for later, dropdown menu ignore, and missing price fallback', () => {
	const site = page(
		'amazon-product.html',
		'https://www.amazon.com/Sony-WH-1000XM5/dp/B09XS7JWHH?ref=sr_1_1',
		createAmazonReader,
	);
	assert.deepEqual(site.click('#add-to-wishlist-button-submit'), {
		kind: 'save',
		link: {
			url: 'https://www.amazon.com/dp/B09XS7JWHH',
			title: 'Sony WH-1000XM5 Wireless Headphones',
			note: '$348.00',
		},
	});
	assert.equal(site.click('#add-to-wishlist-button'), undefined);
	assert.deepEqual(site.click('input[name="submit.save-for-later.C123"]'), {
		kind: 'save',
		link: {
			url: 'https://www.amazon.com/dp/B09V3KXJPB',
			title: 'Apple AirPods Pro (2nd Gen)',
			note: '7.999,00 TL',
		},
	});

	site.document
		.querySelector('#corePriceDisplay_desktop_feature_div')
		?.remove();
	assert.deepEqual(site.click('#add-to-wishlist-button-submit'), {
		kind: 'save',
		link: {
			url: 'https://www.amazon.com/dp/B09XS7JWHH',
			title: 'Sony WH-1000XM5 Wireless Headphones',
		},
	});
});

test('Amazon: wish list catch-up parses products, prices, and omits missing prices', () => {
	const {document} = load(
		'amazon-wishlist.html',
		'https://www.amazon.com/hz/wishlist/ls',
	);
	assert.deepEqual(readAmazonSavedPage(document), [
		{
			url: 'https://www.amazon.com/dp/B09XS7JWHH',
			title: 'Sony WH-1000XM5 Wireless Headphones',
			note: '$348.00',
		},
		{
			url: 'https://www.amazon.com/dp/B09TMN58KL',
			title: 'Kindle Paperwhite',
		},
	]);

	const other = load(
		'amazon-product.html',
		'https://www.amazon.com/dp/B09XS7JWHH',
	);
	assert.equal(readAmazonSavedPage(other.document), undefined);
});

test('eBay: Watchlist capture on product page and listing card, already-watching ignored, and missing price fallback', () => {
	const site = page(
		'ebay-item.html',
		'https://www.ebay.com/itm/Nintendo-Switch/111222333444?epid=1',
		createEbayReader,
	);
	assert.deepEqual(site.click('[data-testid="x-watch-action"] button'), {
		kind: 'save',
		link: {
			url: 'https://www.ebay.com/itm/111222333444',
			title: 'Nintendo Switch OLED White',
			note: 'US $299.99',
		},
	});
	assert.equal(site.click('#already-watching'), undefined);
	assert.deepEqual(site.click('.s-item__watchheart span'), {
		kind: 'save',
		link: {
			url: 'https://www.ebay.co.uk/itm/123456789012',
			title: 'Vintage Camera Lens 50mm',
			note: '£85.00',
		},
	});

	site.document.querySelector('[data-testid="x-price-primary"]')?.remove();
	assert.deepEqual(site.click('[data-testid="x-watch-action"] button'), {
		kind: 'save',
		link: {
			url: 'https://www.ebay.com/itm/111222333444',
			title: 'Nintendo Switch OLED White',
			note: 'US $279.99',
		},
	});

	site.document.querySelector('[itemprop="price"]')?.remove();
	assert.deepEqual(site.click('[data-testid="x-watch-action"] button'), {
		kind: 'save',
		link: {
			url: 'https://www.ebay.com/itm/111222333444',
			title: 'Nintendo Switch OLED White',
		},
	});
});

test('eBay: Watchlist catch-up reads saved listings with optional prices', () => {
	const {document} = load(
		'ebay-watchlist.html',
		'https://www.ebay.com/mye/myebay/watchlist',
	);
	assert.deepEqual(readEbaySavedPage(document), [
		{
			url: 'https://www.ebay.com/itm/234567890123',
			title: 'Retro Mechanical Keyboard',
			note: '$120.50',
		},
		{
			url: 'https://www.ebay.com/itm/345678901234',
			title: 'Desk Lamp without Price',
		},
	]);

	const other = load('ebay-item.html', 'https://www.ebay.com/itm/111222333444');
	assert.equal(readEbaySavedPage(other.document), undefined);
});

test('Trendyol: favorite capture on product page and listing card, active favorite ignored, and missing price fallback', () => {
	const site = page(
		'trendyol-product.html',
		'https://www.trendyol.com/logitech/mx-master-3s-p-123456789?boutiqueId=61',
		createTrendyolReader,
	);
	assert.deepEqual(site.click('button.fv span'), {
		kind: 'save',
		link: {
			url: 'https://www.trendyol.com/logitech/mx-master-3s-p-123456789',
			title: 'Logitech MX Master 3S Kablosuz Mouse',
			note: '3.499,00 TL',
		},
	});
	assert.equal(site.click('#already-fav'), undefined);
	assert.deepEqual(site.click('.fvrt-btn'), {
		kind: 'save',
		link: {
			url: 'https://www.trendyol.com/anker/soundcore-q30-kulaklik-p-987654321',
			title: 'Anker Soundcore Q30 Kulaklık',
			note: '2.199 TL',
		},
	});

	site.document.querySelector('.product-price-container')?.remove();
	assert.deepEqual(site.click('button.fv'), {
		kind: 'save',
		link: {
			url: 'https://www.trendyol.com/logitech/mx-master-3s-p-123456789',
			title: 'Logitech MX Master 3S Kablosuz Mouse',
		},
	});
});

test('Trendyol: favorites catch-up reads saved cards with optional prices', () => {
	const {document} = load(
		'trendyol-favorites.html',
		'https://www.trendyol.com/Hesabim/Favoriler',
	);
	assert.deepEqual(readTrendyolSavedPage(document), [
		{
			url: 'https://www.trendyol.com/logitech/mx-master-3s-p-123456789',
			title: 'Logitech MX Master 3S',
			note: '3.499,00 TL',
		},
		{
			url: 'https://www.trendyol.com/apple/usb-c-kablo-p-555666777',
			title: 'Apple USB-C Şarj Kablosu',
		},
	]);

	const other = load(
		'trendyol-product.html',
		'https://www.trendyol.com/logitech/mx-master-3s-p-123456789',
	);
	assert.equal(readTrendyolSavedPage(other.document), undefined);
});

test('Hepsiburada: like capture on product page and listing card, already-liked ignored, and missing price fallback', () => {
	const site = page(
		'hepsiburada-product.html',
		'https://www.hepsiburada.com/philips-airfryer-xxl-p-HBCV0000123456?magaza=Test',
		createHepsiburadaReader,
	);
	assert.deepEqual(site.click('button[data-test-id="like-button"] span'), {
		kind: 'save',
		link: {
			url: 'https://www.hepsiburada.com/philips-airfryer-xxl-p-HBCV0000123456',
			title: 'Philips Airfryer XXL',
			note: '5.299,00 TL',
		},
	});
	assert.equal(site.click('#already-liked'), undefined);
	assert.deepEqual(site.click('li[data-test-id="product-card-item"] button'), {
		kind: 'save',
		link: {
			url: 'https://www.hepsiburada.com/sony-dualsense-kol-pm-HBC00000123AB',
			title: 'Sony DualSense Kablosuz Kontrol Cihazı',
			note: '3.150,00 TL',
		},
	});

	site.document.querySelector('[data-test-id="price-current-price"]')?.remove();
	assert.deepEqual(site.click('button[data-test-id="like-button"]'), {
		kind: 'save',
		link: {
			url: 'https://www.hepsiburada.com/philips-airfryer-xxl-p-HBCV0000123456',
			title: 'Philips Airfryer XXL',
			note: '4.999,00 TL',
		},
	});

	site.document.querySelector('[itemprop="price"]')?.remove();
	assert.deepEqual(site.click('button[data-test-id="like-button"]'), {
		kind: 'save',
		link: {
			url: 'https://www.hepsiburada.com/philips-airfryer-xxl-p-HBCV0000123456',
			title: 'Philips Airfryer XXL',
		},
	});
});

test('Hepsiburada: Beğendiklerim catch-up reads saved cards with optional prices', () => {
	const {document} = load(
		'hepsiburada-favorites.html',
		'https://listelerim.hepsiburada.com/begendiklerim',
	);
	assert.deepEqual(readHepsiburadaSavedPage(document), [
		{
			url: 'https://www.hepsiburada.com/philips-airfryer-xxl-p-HBCV0000123456',
			title: 'Philips Airfryer XXL',
			note: '5.299,00 TL',
		},
		{
			url: 'https://www.hepsiburada.com/kindle-kilif-pm-HBC0000999888',
			title: 'Kindle Kılıf',
		},
	]);

	const other = load(
		'hepsiburada-product.html',
		'https://www.hepsiburada.com/philips-airfryer-xxl-p-HBCV0000123456',
	);
	assert.equal(readHepsiburadaSavedPage(other.document), undefined);
});

test('missingSourceLinks preserves valid price notes for shopping sources and drops them for non-shopping sources', () => {
	const amazon = siteSourceById('amazon')!;
	const github = siteSourceById('github')!;
	assert.deepEqual(
		missingSourceLinks(
			amazon,
			[
				{
					url: 'https://www.amazon.com/Item/dp/B09XS7JWHH?ref=wl',
					title: 'Sony Headphones',
					note: '$348.00',
				},
				{
					url: 'https://www.amazon.com/Other/dp/B09TMN58KL',
					title: 'Kindle',
					note: 'not a price',
				},
			],
			() => false,
		),
		[
			{
				url: 'https://www.amazon.com/dp/B09XS7JWHH',
				title: 'Sony Headphones',
				note: '$348.00',
			},
			{
				url: 'https://www.amazon.com/dp/B09TMN58KL',
				title: 'Kindle',
			},
		],
	);
	assert.deepEqual(
		missingSourceLinks(
			github,
			[
				{
					url: 'https://github.com/bberka/TabLodge',
					title: 'bberka/TabLodge',
					note: '$99.00',
				},
			],
			() => false,
		),
		[
			{
				url: 'https://github.com/bberka/TabLodge',
				title: 'bberka/TabLodge',
			},
		],
	);
});
