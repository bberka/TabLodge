import assert from 'node:assert/strict';
import {type BrowserContext, type Locator, type Page} from 'playwright';
import {type ExtensionApi} from './fixtures.ts';
import {
	check,
	type Env,
	type Theme,
	THEMES,
	until,
	watchConsole,
} from './harness.ts';
import {openPage, setTheme} from './pages.ts';

async function openPopupOver(
	context: BrowserContext,
	extensionId: string,
	activeUrl: string,
) {
	const page = await context.newPage();
	watchConsole(page, 'popup page');
	await page.addInitScript((url) => {
		const {chrome} = globalThis as typeof globalThis & {chrome: ExtensionApi};
		const query = chrome.tabs.query.bind(chrome.tabs);
		let first = true;
		chrome.tabs.query = async (info) => {
			if (first && info.active && info.lastFocusedWindow) {
				first = false;
				return [{id: 1, url, active: true}];
			}

			return query(info);
		};
	}, activeUrl);
	await page.setViewportSize({width: 380, height: 560});
	await page.goto(`chrome-extension://${extensionId}/popup.html`);
	await page.waitForLoadState('networkidle');
	return page;
}

async function typeNote(field: Locator, note: string) {
	assert.equal(await field.getAttribute('rows'), '1', 'Notes starts collapsed');
	const page = field.page();
	await until(
		async () => (await page.locator('[role="listbox"]').count()) === 0,
		'the column select to close',
	);
	await until(async () => {
		if ((await field.and(page.locator(':focus')).count()) === 0) {
			await field.focus();
		}

		return (await field.getAttribute('rows')) === '3';
	}, 'Notes to open on focus');
	await field.pressSequentially(note);
}

export async function popupUnsavablePageCheck(env: Env) {
	const {context, extensionId} = env;
	await check(
		'toolbar popup disables page buttons on unsavable pages',
		async () => {
			const popup = await openPopupOver(
				context,
				extensionId,
				'chrome://newtab/',
			);
			for (const name of [
				'Bookmark this page',
				'Add this page to a session',
				'Save offline copy',
			]) {
				const button = popup.getByRole('button', {name, exact: true});
				assert.equal(await button.isDisabled(), true, `${name} is disabled`);
				assert.equal(
					await button.getAttribute('aria-describedby'),
					'page-unsavable',
				);
			}

			const notice = popup.locator('#page-unsavable');
			assert.equal(await notice.textContent(), 'This page cannot be saved.');
			const box = await notice.boundingBox();
			assert.ok(box, 'disabled-page message has a bounding box');
			assert.ok(box.width > 10, `disabled-page message width is ${box.width}`);
			assert.ok(
				box.height > 10,
				`disabled-page message height is ${box.height}`,
			);
			await popup.close();
		},
	);
}

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	assert.ok(box, 'the element has a box');
	return box;
}

async function chooseTabsClearsFooter(page: Page) {
	const section = page.locator('section[aria-label="Choose tabs to save"]');
	await section.waitFor();
	await section
		.getByRole('checkbox', {name: /^Include /})
		.first()
		.waitFor();
	const footer = page.locator('footer');
	const viewport = page.locator('[data-radix-scroll-area-viewport]').first();
	await until(async () => {
		const [sectionBox, footerBox, scrollTop] = await Promise.all([
			section.boundingBox(),
			footer.boundingBox(),
			viewport.evaluate((node: {scrollTop: number}) => node.scrollTop),
		]);
		return Boolean(
			sectionBox &&
			footerBox &&
			scrollTop > 0 &&
			sectionBox.y >= 0 &&
			sectionBox.y + sectionBox.height <= footerBox.y + 1,
		);
	}, 'the popup to scroll the expanded checklist above the footer');
	const footerBox = await boxOf(footer);
	const sectionBox = await boxOf(section);
	assert.ok(
		sectionBox.y >= 0,
		`the checklist starts inside the viewport (${sectionBox.y})`,
	);
	assert.ok(
		sectionBox.y + sectionBox.height <= footerBox.y + 1,
		`the checklist bottom ${sectionBox.y + sectionBox.height} clears the footer ${footerBox.y}`,
	);
}

export async function popupChooseTabsCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`popup Choose tabs and title expands above the footer (${theme})`,
		async () => {
			const url = `https://example.com/popup-choose-${theme}`;
			const webPage = await context.newPage();
			try {
				await webPage.route(url, async (route) =>
					route.fulfill({
						contentType: 'text/html',
						body: '<title>Popup choose tabs test</title>',
					}),
				);
				await webPage.goto(url);
				for (const width of [380, 320]) {
					await webPage.bringToFront();
					const popup = await openPage(context, extensionId, 'popup');
					try {
						await setTheme(popup, theme);
						await popup.setViewportSize({width, height: 560});
						const pinned = popup.locator('#popup-include-pinned');
						const saveWindow = popup.getByRole('button', {
							name: /^Save current window/,
						});
						const pinnedBox = await boxOf(pinned);
						const saveWindowBox = await boxOf(saveWindow);
						assert.ok(
							pinnedBox.y + pinnedBox.height <= saveWindowBox.y,
							'the pinned-tabs switch sits above Save current window',
						);
						const toggle = popup.getByRole('button', {
							name: 'Choose tabs and title',
							exact: true,
						});
						const toggleBox = await boxOf(toggle);
						const footerBox = await boxOf(popup.locator('footer'));
						assert.ok(
							toggleBox.y + toggleBox.height <= footerBox.y + 1,
							'the toggle is not clipped behind the footer',
						);
						await toggle.focus();
						assert.equal(
							await toggle.evaluate(
								(node: {ownerDocument: {activeElement: unknown}}) =>
									node === node.ownerDocument.activeElement,
							),
							true,
						);
						await popup.keyboard.press('Enter');
						assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
						await chooseTabsClearsFooter(popup);
						const title = popup.getByRole('textbox', {name: 'Session title'});
						await title.focus();
						await popup.keyboard.type('Keyboard title');
						assert.equal(await title.inputValue(), 'Keyboard title');
						const checkbox = popup
							.getByRole('checkbox', {name: /^Include /})
							.first();
						const wasChecked = await checkbox.isChecked();
						await checkbox.focus();
						await popup.keyboard.press('Space');
						assert.equal(
							await checkbox.isChecked(),
							!wasChecked,
							'a tab checkbox toggles from the keyboard',
						);
						await toggle.focus();
						await popup.keyboard.press('Enter');
						assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
					} finally {
						await popup.close();
					}
				}
			} finally {
				await webPage.close();
			}
		},
	);
}

export async function popupNewColumnCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`toolbar popup bookmarks into a new column (${theme})`,
		async () => {
			const url = `https://example.com/popup-bookmark-${theme}`;
			const webPage = await context.newPage();
			await webPage.route(url, async (route) =>
				route.fulfill({
					contentType: 'text/html',
					body: '<title>Popup bookmark test</title>',
				}),
			);
			await webPage.goto(url);
			const popup = await openPopupOver(context, extensionId, url);
			await setTheme(popup, theme);
			const name = `Popup ${theme}`;
			for (const save of [false, true]) {
				await webPage.bringToFront();
				await popup
					.getByRole('button', {name: 'Bookmark this page', exact: true})
					.press('Enter');
				const dialog = popup.getByRole('dialog');
				await dialog.getByText('Popup bookmark test', {exact: true}).waitFor();
				await dialog.getByRole('combobox').press('Space');
				await popup
					.getByRole('option', {name: 'New column', exact: true})
					.press('Enter', {timeout: 2000});
				await dialog.getByRole('textbox', {name: 'New column name'}).fill(name);
				const note = `Popup note ${theme}`;
				await typeNote(dialog.getByRole('textbox', {name: 'Notes'}), note);
				await popup.screenshot({
					path: `.dev/evidence/popup-new-column-${theme}.png`,
				});
				await dialog
					.getByRole('button', {
						name: save ? 'Save bookmark' : 'Cancel',
						exact: true,
					})
					.press('Enter');
				await dialog.waitFor({state: 'hidden'});
				const board = await openPage(context, extensionId, 'newtab');
				const column = board
					.locator('section[data-column-id]')
					.filter({has: board.getByRole('heading', {name, exact: true})});
				if (save) {
					await column.waitFor();
					const card = column
						.locator('[data-bookmark-id]')
						.filter({has: board.locator(`a[href="${url}"]`)});
					assert.equal(await card.count(), 1);
					assert.match(await card.innerText(), new RegExp(note));
				} else {
					assert.equal(await column.count(), 0, 'Cancel creates no column');
				}

				await board.close();
			}

			await popup.close();
			await webPage.close();
		},
	);
}

export async function addBookmarkNewColumnCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	for (const entry of ['dashboard', 'prompt']) {
		await check(
			`${entry} adds a bookmark into a new column (${theme})`,
			async () => {
				const url = `https://example.com/${entry}-bookmark-${theme}`;
				const page = await openPage(
					context,
					extensionId,
					entry === 'dashboard' ? 'newtab' : 'add-bookmark',
				);
				if (entry === 'prompt') {
					await page.goto(
						`chrome-extension://${extensionId}/add-bookmark.html?url=${encodeURIComponent(url)}&title=Prompt%20bookmark&source=browser`,
					);
				}

				await setTheme(page, theme);
				if (entry === 'dashboard') {
					await page
						.getByRole('button', {name: 'Add bookmark', exact: true})
						.first()
						.focus();
					await page.keyboard.press('Enter');
					await page.getByRole('dialog').waitFor({timeout: 5000});
					await page
						.getByRole('textbox', {name: 'Title', exact: true})
						.fill('Dashboard bookmark', {timeout: 5000});
					await page
						.getByRole('textbox', {name: 'Web address', exact: true})
						.fill(url);
				}

				await page.getByRole('combobox').press('Space');
				await page
					.getByRole('option', {name: 'New column', exact: true})
					.press('Enter');
				const name = `${entry} ${theme}`;
				await page.getByRole('textbox', {name: 'New column name'}).fill(name);
				const note = `${entry} note ${theme}`;
				await typeNote(page.getByRole('textbox', {name: 'Notes'}), note);
				await page.screenshot({
					path: `.dev/evidence/${entry}-new-column-${theme}.png`,
				});
				const saveButton = page.getByRole('button', {
					name: entry === 'dashboard' ? 'Create column and save' : 'Save',
					exact: true,
				});
				await (entry === 'prompt'
					? Promise.all([page.waitForEvent('close'), saveButton.press('Enter')])
					: saveButton.press('Enter'));
				const board = await openPage(context, extensionId, 'newtab');
				const column = board
					.locator('section[data-column-id]')
					.filter({has: board.getByRole('heading', {name, exact: true})});
				await column.waitFor();
				const card = column
					.locator('[data-bookmark-id]')
					.filter({has: board.locator(`a[href="${url}"]`)});
				await card.waitFor();
				assert.equal(await card.count(), 1);
				assert.match(await card.innerText(), new RegExp(note));
				await board.close();
				if (!page.isClosed()) {
					await page.close();
				}
			},
		);
	}
}

export async function archivedHiddenCheck(env: Env) {
	const {context, extensionId} = env;
	await check(
		'Archived sessions are hidden from popup and side panel',
		async () => {
			for (const theme of THEMES) {
				const popup = await openPage(context, extensionId, 'popup');
				await setTheme(popup, theme);
				await popup.getByRole('region', {name: 'Recent sessions'}).waitFor();
				assert.equal(
					await popup.getByText('Archived example', {exact: true}).count(),
					0,
				);
				assert.equal(
					await popup.getByText('Lisbon trip', {exact: true}).count(),
					1,
				);
				await popup.close();

				const sidepanel = await openPage(context, extensionId, 'sidepanel');
				await setTheme(sidepanel, theme);
				const sessionsTab = sidepanel.getByRole('tab', {name: /Sessions/});
				await sessionsTab.focus();
				await sidepanel.keyboard.press('Enter');
				assert.equal(
					await sidepanel.getByText('Archived example', {exact: true}).count(),
					0,
				);
				assert.equal(
					await sidepanel.getByText('Lisbon trip', {exact: true}).count(),
					1,
				);
				await sidepanel.close();
			}
		},
	);
}
