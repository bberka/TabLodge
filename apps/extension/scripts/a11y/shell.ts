import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {fromRoot} from '../vite-shared.ts';
import {check, type Env, type Theme, until} from './harness.ts';
import {
	focusedLabel,
	openMenuItemByKeyboard,
	openPage,
	setTheme,
} from './pages.ts';

type TabLabelSpan = {
	scrollWidth: number;
	clientWidth: number;
	ownerDocument: {
		defaultView: {
			getComputedStyle(element: TabLabelSpan): {
				textOverflow: string;
				whiteSpace: string;
			};
		} | null;
	};
};

export async function landmarkCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`page chrome stays out of the main landmark (${theme})`,
		async () => {
			for (const name of ['newtab', 'options', 'help']) {
				const page = await openPage(context, extensionId, name);
				try {
					await setTheme(page, theme);
					const main = page.getByRole('main');
					const skipLink = page.locator('a[href="#main-content"]');
					assert.equal(await main.count(), 1, `${name} has one main landmark`);
					assert.equal(
						await main.getByRole('banner').count(),
						0,
						`${name} keeps the header out of main`,
					);
					assert.equal(
						await main.locator('nav[aria-label$="pages"]').count(),
						0,
						`${name} keeps the primary navigation out of main`,
					);
					assert.equal(
						await main.locator('aside, footer').count(),
						0,
						`${name} keeps complementary content and the page footer out of main`,
					);
					assert.equal(
						await main.locator('a[href="#main-content"]').count(),
						0,
						`${name} keeps the skip link out of main`,
					);
					assert.equal(await skipLink.count(), 1, `${name} has one skip link`);
					assert.equal(
						await page.getByRole('banner').count(),
						1,
						`${name} has one banner`,
					);
					assert.equal(
						await page
							.getByRole('banner')
							.locator('nav[aria-label$="pages"]')
							.count(),
						1,
						`${name} puts the primary navigation in the banner`,
					);
					assert.equal(
						await page
							.locator('a[href="#main-content"], main')
							.first()
							.getAttribute('href'),
						'#main-content',
						`${name} puts the skip link before main`,
					);
					assert.equal(
						await main.getAttribute('id'),
						'main-content',
						`${name} names the main landmark after the skip link target`,
					);
				} finally {
					await page.close();
				}
			}
		},
	);
}

export async function narrowHeaderCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`dashboard header and buttons fit narrow windows (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'newtab');
			await setTheme(page, theme);
			assert.equal(
				await page
					.getByRole('button', {name: 'Import and back up sessions'})
					.count(),
				0,
				'sessions section has no three-dot menu',
			);
			assert.equal(
				await page
					.getByRole('button', {name: 'Import, back up and share bookmarks'})
					.count(),
				0,
				'bookmarks section has no three-dot menu',
			);
			const menuTrigger = page.getByRole('button', {
				name: 'Dashboard menu',
				exact: true,
			});
			assert.equal(
				await menuTrigger.count(),
				1,
				'dashboard has one top bar menu',
			);
			for (const item of [
				'Import',
				'Share and export',
				'Shared pages',
				'Find duplicate bookmarks',
				'Trash bin',
			]) {
				await openMenuItemByKeyboard(page, menuTrigger, item);
				const dialog = page.getByRole('dialog');
				await dialog.waitFor();
				await page.keyboard.press('Escape');
				await dialog.waitFor({state: 'hidden'});
				await until(
					async () => (await focusedLabel(page)) === 'Dashboard menu',
					`focus returns to Dashboard menu after closing ${item}`,
				);
			}

			for (const width of [320, 440, 480]) {
				await page.setViewportSize({width, height: 900});
				await mkdir(fromRoot('.dev/evidence'), {recursive: true});
				await page.screenshot({
					path: fromRoot(`.dev/evidence/dashboard-${width}-${theme}.png`),
				});
				for (const control of await page
					.locator('header a, main button')
					.all()) {
					const rect = await control.boundingBox();
					if (!rect) {
						continue;
					}

					assert.ok(rect.x >= 0, `control starts inside ${width}px viewport`);
					assert.ok(
						rect.x + rect.width <= width,
						`control ends inside ${width}px viewport`,
					);
				}

				const header = page.locator('header');
				const brand = await header
					.getByRole('link', {name: 'TabLodge', exact: true})
					.boundingBox();
				const nav = await header.getByRole('navigation').boundingBox();
				assert.ok(brand);
				assert.ok(nav);
				assert.ok(
					nav.y >= brand.y + brand.height,
					'narrow navigation has its own row',
				);
			}

			await page.close();
		},
	);
}

export async function sidePanelHeaderIconsCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`side panel header icons work by keyboard (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'sidepanel');
			await page.setViewportSize({width: 320, height: 900});
			await setTheme(page, theme);
			for (const label of ['Recent snapshots', 'Trash bin']) {
				const button = page.getByRole('button', {name: label, exact: true});
				assert.equal(await button.count(), 1, `${label} has a direct button`);
				await button.focus();
				await page.keyboard.press('Enter');
				await page.getByRole('dialog').waitFor();
				await page.keyboard.press('Escape');
				await until(
					async () => (await focusedLabel(page)) === label,
					'focus returns to the header icon',
				);
			}

			for (const [label, destination] of [
				['Open dashboard', 'newtab'],
				['Open settings', 'options'],
			]) {
				const link = page.getByRole('link', {name: label, exact: true});
				await link.focus();
				const opened = context.waitForEvent('page');
				await page.keyboard.press('Enter');
				const tab = await opened;
				await tab.waitForLoadState();
				assert.equal(
					tab.url(),
					`chrome-extension://${extensionId}/${destination}.html`,
				);
				assert.equal(
					page.url(),
					`chrome-extension://${extensionId}/sidepanel.html`,
				);
				await tab.close();
			}

			for (const control of await page
				.locator('header a, header button')
				.all()) {
				const rect = await control.boundingBox();
				assert.ok(rect);
				assert.ok(rect.x >= 0);
				assert.ok(rect.x + rect.width <= 320);
				assert.ok(rect.width >= 24);
				assert.ok(rect.height >= 24);
			}

			await page.close();
		},
	);
}

export async function sidePanelSearchOrderCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`side panel puts its tab bar above the search it scopes (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'sidepanel');
			await page.setViewportSize({width: 360, height: 800});
			await setTheme(page, theme);
			const tabList = page.getByRole('tablist');
			await tabList.waitFor();
			const search = page.getByRole('searchbox');
			await search.waitFor();

			assert.equal(
				await page
					.locator('[role="tablist"] ~ div input[type="search"]')
					.count(),
				1,
				'the search field follows the tab list in the DOM',
			);
			const listBox = await tabList.boundingBox();
			const searchBox = await search.boundingBox();
			assert.ok(listBox);
			assert.ok(searchBox);
			assert.ok(
				listBox.y + listBox.height <= searchBox.y,
				'the tab bar renders above the search field',
			);
			assert.equal(
				await search.getAttribute('aria-label'),
				'Search bookmarks',
				'search is scoped to the selected tab',
			);

			for (const [name, expected] of [
				['Sessions', 'Search sessions'],
				['Tabs', 'Search open tabs'],
			]) {
				await page.getByRole('tab', {name: new RegExp(name)}).click();
				assert.equal(await search.getAttribute('aria-label'), expected);
			}

			await page.getByRole('tab', {name: /Bookmarks/}).click();
			for (const label of await page.getByRole('tab').locator('span').all()) {
				assert.deepEqual(
					await label.evaluate((span: TabLabelSpan) => {
						const style =
							span.ownerDocument.defaultView?.getComputedStyle(span);
						return {
							squeezed: span.scrollWidth > span.clientWidth,
							clipped: style?.textOverflow === 'ellipsis',
							nowrap: style?.whiteSpace === 'nowrap',
						};
					}),
					{squeezed: false, clipped: false, nowrap: false},
					'tab labels fit the 360 px panel without ellipsis',
				);
			}

			await page.getByRole('tab', {name: /Bookmarks/}).focus();
			await page.keyboard.press('Tab');
			assert.equal(
				await page.locator(':focus').getAttribute('type'),
				'search',
				'tab order goes from the tab bar to the search field',
			);

			await page.close();
		},
	);
}

export async function sidePanelTitleCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(`side panel title opens a dashboard tab (${theme})`, async () => {
		const page = await openPage(context, extensionId, 'sidepanel');
		await page.setViewportSize({width: 320, height: 900});
		await setTheme(page, theme);
		const brand = page.getByRole('link', {name: 'TabLodge', exact: true});
		await brand.waitFor();
		await mkdir(fromRoot('.dev/evidence'), {recursive: true});
		await page.screenshot({
			path: fromRoot(`.dev/evidence/sidebar-${theme}.png`),
		});
		await brand.focus();
		assert.equal(await brand.getAttribute('target'), '_blank');
		const opened = context.waitForEvent('page');
		await page.keyboard.press('Enter');
		const dashboard = await opened;
		await dashboard.waitForLoadState();
		assert.equal(
			dashboard.url(),
			`chrome-extension://${extensionId}/newtab.html`,
		);
		assert.equal(
			page.url(),
			`chrome-extension://${extensionId}/sidepanel.html`,
		);
		await dashboard.close();
		await page.close();
	});
}

export async function syncButtonCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(`sync button names its state and action (${theme})`, async () => {
		const page = await openPage(context, extensionId, 'newtab');
		try {
			await setTheme(page, theme);
			await page.evaluate(async () => {
				const {chrome} = globalThis as typeof globalThis & {
					chrome: {
						storage: {
							local: {set(items: Record<string, unknown>): Promise<void>};
						};
					};
				};
				await chrome.storage.local.set({
					'tablodge.sync.status': {
						connected: true,
						phase: 'idle',
						pending: 0,
						live: false,
					},
				});
			});
			const sync = page.getByRole('link', {
				name: 'Sync: up to date. Open Sync settings',
				exact: true,
			});
			await sync.waitFor();
			assert.equal(
				await sync.getAttribute('href'),
				'options.html#settings-sync',
			);
			await sync.focus();
			const tip = page.getByRole('tooltip');
			await tip.waitFor();
			assert.equal(
				await tip.first().textContent(),
				'Sync: up to date. Open Sync settings',
			);
		} finally {
			await page.evaluate(async () => {
				const {chrome} = globalThis as typeof globalThis & {
					chrome: {
						storage: {local: {remove(key: string): Promise<void>}};
					};
				};
				await chrome.storage.local.remove('tablodge.sync.status');
			});
			await page.close();
		}
	});
}

export async function dialogFocusReturnCheck(env: Env) {
	const {context, extensionId} = env;
	await check('dialogs hand focus back to what opened them', async () => {
		const page = await openPage(context, extensionId, 'newtab');
		const add = page.getByRole('button', {name: 'Add', exact: true});
		await add.focus();
		await page.keyboard.press('Enter');
		await page.getByRole('menuitem', {name: 'Add bookmark'}).focus();
		await page.keyboard.press('Enter');
		await page.getByRole('dialog').waitFor();
		await page.keyboard.press('Escape');
		await until(
			async () => (await page.locator(':focus').innerText()).trim() === 'Add',
			'focus to return to the Add button',
		);
		const trigger = page
			.locator('[data-bookmark-id] [data-move-focus]')
			.first();
		const label = await trigger.getAttribute('aria-label');
		await trigger.focus();
		await page.keyboard.press('Enter');
		await page.getByRole('menuitem', {name: 'Edit', exact: true}).click();
		await page.getByRole('dialog').waitFor();
		await page.keyboard.press('Escape');
		await until(async () => (await focusedLabel(page)) === label, 'focus');
		await page.close();
	});
}

export async function searchAnnouncementCheck(env: Env) {
	const {context, extensionId} = env;
	await check('searches announce how many results they found', async () => {
		const page = await openPage(context, extensionId, 'newtab');
		await page.getByRole('button', {name: 'Search bookmarks'}).click();
		await page.keyboard.type('zzzqq');
		await until(
			async () =>
				(await page.getByRole('status').allTextContents()).includes(
					'No bookmarks match',
				),
			'the no results announcement',
		);
		await page.keyboard.press('Escape');
		await until(
			async () => (await focusedLabel(page)) === 'Search bookmarks',
			'focus to return to the search button',
		);
		await page.close();
	});
}

export async function emptyBookmarksActionCheck(env: Env) {
	const {context, extensionId} = env;
	await check('empty Bookmarks card offers Add bookmark', async () => {
		const page = await openPage(context, extensionId, 'newtab');
		try {
			const card = page.locator('section[aria-label="All bookmarks"]');
			await card.waitFor();
			const button = card.getByRole('button', {
				name: 'Add bookmark',
				exact: true,
			});
			assert.equal(await button.count(), 1);
			await button.click();
			await page.getByRole('dialog').waitFor();
			await page.keyboard.press('Escape');
		} finally {
			await page.close();
		}
	});
}

export async function minimumFontSizeCheck(env: Env) {
	const {context, extensionId} = env;
	await check(
		'Dashboard, Side Panel, and Palette keep text at or above 12px and scale with root size',
		async () => {
			for (const name of ['newtab', 'sidepanel', 'palette'] as const) {
				const page = await openPage(context, extensionId, name);
				try {
					await page.setViewportSize({width: 1366, height: 768});
					const measureMin = async () =>
						page.evaluate(() => {
							type DomElement = {
								tagName: string;
								getBoundingClientRect: () => {width: number; height: number};
								closest: (selector: string) => unknown;
							};
							type DomTextNode = {
								textContent: string | null;
								parentElement: DomElement | null;
							};
							type DomGlobal = {
								document: {
									body: unknown;
									createTreeWalker: (
										root: unknown,
										whatToShow: number,
									) => {nextNode: () => DomTextNode | null};
								};
								getComputedStyle: (element: DomElement) => {
									display: string;
									visibility: string;
									fontSize: string;
								};
							};
							const dom = globalThis as typeof globalThis & DomGlobal;
							const walker = dom.document.createTreeWalker(
								dom.document.body,
								4,
							);
							const seen = new Set<DomElement>();
							let min = Infinity;
							let smallest = '';
							let node = walker.nextNode();
							while (node) {
								const text = node.textContent?.trim();
								const element = node.parentElement;
								if (text && element && !seen.has(element)) {
									seen.add(element);
									const style = dom.getComputedStyle(element);
									const rect = element.getBoundingClientRect();
									if (
										style.display !== 'none' &&
										style.visibility !== 'hidden' &&
										rect.width > 0 &&
										rect.height > 0 &&
										!element.closest('.sr-only')
									) {
										const size = Number.parseFloat(style.fontSize);
										if (size < min) {
											min = size;
											smallest = `${element.tagName.toLowerCase()}: ${text.slice(0, 30)}`;
										}
									}
								}

								node = walker.nextNode();
							}

							return {min, smallest};
						});

					const atDefault = await measureMin();
					assert.ok(
						atDefault.min >= 12,
						`${name} rendered ${atDefault.min}px (${atDefault.smallest}) at default 16px root`,
					);
					await page
						.locator('html')
						.evaluate((node: {style: {fontSize: string}}) => {
							node.style.fontSize = '20px';
						});
					const atLarge = await measureMin();
					assert.ok(
						atLarge.min >= 15,
						`${name} did not scale with 20px root (${atLarge.min}px on ${atLarge.smallest})`,
					);
				} finally {
					await page.close();
				}
			}
		},
	);
}
