import assert from 'node:assert/strict';
import type {Locator, Page} from 'playwright';
import {check, type Env, type Theme, until} from './harness.ts';
import {focusedLabel, openPage, setTheme} from './pages.ts';
import {readDevStore, writeDevStore} from './fixtures.ts';

async function openByKeyboard(page: Page, trigger: Locator) {
	await trigger.focus();
	await page.keyboard.press('Enter');
	await page.getByRole('menu').waitFor();
}

async function closeToTrigger(page: Page, name: string) {
	await page.keyboard.press('Escape');
	await page.getByRole('menu').waitFor({state: 'hidden'});
	await until(
		async () => (await focusedLabel(page)) === name,
		`focus to return to the ${name} button`,
	);
}

export async function toolbarMenusCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`Add and Sessions View menus work by keyboard, multi-select sits next to Search (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'newtab');
			const original = await readDevStore(page);
			try {
				await setTheme(page, theme);
				const bookmarks = page.locator('#bookmark-library');
				const sessions = page.locator(
					'section[aria-labelledby="sessions-title"]',
				);

				const add = bookmarks.getByRole('button', {name: 'Add', exact: true});
				for (const item of ['Add bookmark', 'New column']) {
					await openByKeyboard(page, add);
					await closeToTrigger(page, 'Add');
					await openByKeyboard(page, add);
					await page.getByRole('menuitem', {name: item, exact: true}).focus();
					await page.keyboard.press('Enter');
					await page.getByRole('dialog').waitFor();
					await page.keyboard.press('Escape');
					await page.getByRole('dialog').waitFor({state: 'hidden'});
					await until(
						async () => (await focusedLabel(page)) === 'Add',
						`focus to return to Add after ${item}`,
					);
				}

				const view = sessions.getByRole('button', {name: 'View', exact: true});
				const bookmarkView = bookmarks.getByRole('button', {
					name: 'View',
					exact: true,
				});
				for (const [trigger, name] of [
					[add, 'Add'],
					[bookmarkView, 'View'],
					[view, 'View'],
				] as const) {
					assert.equal(
						(await trigger.innerText()).trim(),
						'',
						`${name} button shows only its icon`,
					);
					await trigger.focus();
					await page
						.locator('[role="tooltip"]', {hasText: new RegExp(`^${name}$`)})
						.waitFor();
				}

				await openByKeyboard(page, view);
				for (const name of [
					'Folder chips',
					'Folder list',
					'Newest first',
					'Oldest first',
					'Last opened',
					'Name A–Z',
					'Most tabs',
					'Custom order',
				]) {
					assert.equal(
						await page.getByRole('menuitemradio', {name, exact: true}).count(),
						1,
						`the View menu offers ${name}`,
					);
				}

				await closeToTrigger(page, 'View');
				for (const name of ['Folder list', 'Name A–Z']) {
					await openByKeyboard(page, view);
					await page.getByRole('menuitemradio', {name, exact: true}).focus();
					await page.keyboard.press('Enter');
					await openByKeyboard(page, view);
					await until(
						async () =>
							(await page
								.getByRole('menuitemradio', {name, exact: true})
								.getAttribute('aria-checked')) === 'true',
						`${name} to be checked`,
					);
					await closeToTrigger(page, 'View');
				}

				assert.equal(
					await sessions
						.getByRole('button', {name: 'Recent snapshots'})
						.count(),
					1,
				);

				for (const [section, search, select] of [
					[sessions, 'Search sessions and tabs', 'Select sessions'],
					[bookmarks, 'Search bookmarks', 'Select bookmarks'],
				] as const) {
					const toggle = section.getByRole('button', {
						name: select,
						exact: true,
					});
					await section.getByRole('button', {name: search}).focus();
					await page.keyboard.press('Tab');
					await until(
						async () => (await focusedLabel(page)) === select,
						`${select} to follow search`,
					);
					await page.keyboard.press('Enter');
					assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
					if (section === sessions) {
						assert.match(
							(await section
								.locator('[data-session-select]')
								.first()
								.getAttribute('class')) ?? '',
							/(^| )opacity-100( |$)/,
							'selection mode keeps session checkboxes on screen',
						);
					}

					await page.keyboard.press('Escape');
					await until(
						async () => (await toggle.getAttribute('aria-pressed')) === 'false',
						`Escape to leave ${select}`,
					);
				}
			} finally {
				await writeDevStore(page, original);
				await page.close();
			}
		},
	);
}

export async function columnShareMenuCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`column headers have no Share button, the column menu shares (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'newtab');
			const original = await readDevStore(page);
			try {
				await setTheme(page, theme);
				const bookmarks = page.locator('#bookmark-library');
				for (const view of ['Board view', 'Focus view']) {
					await openByKeyboard(
						page,
						bookmarks.getByRole('button', {name: 'View', exact: true}),
					);
					await page
						.getByRole('menuitemradio', {name: view, exact: true})
						.click();
					await bookmarks.locator('section header').first().waitFor();
					assert.equal(
						await bookmarks
							.locator('section header')
							.getByRole('button', {name: /^Share/})
							.count(),
						0,
						`no header Share button in ${view}`,
					);
				}

				const trigger = bookmarks
					.locator('section header [data-move-focus]')
					.first();
				await openByKeyboard(page, trigger);
				await page.getByRole('menuitem', {name: 'Share', exact: true}).focus();
				await page.keyboard.press('Enter');
				await page.getByRole('dialog').waitFor();
				await page.keyboard.press('Escape');
				await page.getByRole('dialog').waitFor({state: 'hidden'});
			} finally {
				await writeDevStore(page, original);
				await page.close();
			}
		},
	);
}
