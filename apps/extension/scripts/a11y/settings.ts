import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import type {Locator, Page} from 'playwright';
import {settingsSections} from '../../src/app/settings-sections.ts';
import {fromRoot} from '../vite-shared.ts';
import {captureEvidence, captureResetEvidence} from './evidence.ts';
import {type ExtensionApi} from './fixtures.ts';
import {check, type Env, type Theme, THEMES, until} from './harness.ts';
import {attributes, axeViolationLines, openPage, setTheme} from './pages.ts';

export async function settingsSearchCheck(env: Env) {
	const {context, extensionId} = env;
	await check(
		'settings search stays active when navigating categories',
		async () => {
			for (const theme of THEMES) {
				const page = await openPage(context, extensionId, 'options');
				try {
					await setTheme(page, theme);
					const search = page.getByRole('searchbox', {
						name: 'Search settings',
					});
					await search.fill('saving');
					const savingCategory = page.getByRole('link', {
						name: 'Saving',
						exact: true,
					});
					await savingCategory.waitFor();
					await savingCategory.focus();
					await page.keyboard.press('Enter');
					assert.equal(await search.inputValue(), 'saving');
					assert.match(page.url(), /[&?]q=saving/);
					assert.match(page.url(), /#settings-when-saving$/);
					assert.equal(
						await page
							.locator('[data-setting-row="saveDuplicateHandling"]')
							.count(),
						1,
					);
					await captureEvidence(
						page,
						`settings-search-navigation-${theme}.png`,
					);
				} finally {
					await page.close();
				}
			}
		},
	);
}

export async function settingsNarrowLayoutCheck(env: Env) {
	const {context, extensionId} = env;
	await check(
		'settings resets and row controls stay level at narrow widths',
		async () => {
			const page = await openPage(context, extensionId, 'options');
			const saved = await page.evaluate(async () => {
				const {chrome} = globalThis as typeof globalThis & {
					chrome: ExtensionApi;
				};
				const before = (await chrome.runtime.sendMessage({
					type: 'UPDATE_SETTINGS',
					settings: {},
				})) as {settings: Record<string, unknown>};
				await chrome.runtime.sendMessage({
					type: 'UPDATE_SETTINGS',
					settings: {autoArchiveDays: 45, sessionSort: 'oldest'},
				});
				return {
					autoArchiveDays: before.settings.autoArchiveDays,
					sessionSort: before.settings.sessionSort,
				};
			});
			try {
				await page.setViewportSize({width: 320, height: 640});
				await page.goto(page.url());
				const scrollMetrics = await page
					.locator('html')
					.evaluate((node: {scrollWidth: number; clientWidth: number}) => ({
						scrollWidth: node.scrollWidth,
						clientWidth: node.clientWidth,
					}));
				assert.ok(
					scrollMetrics.scrollWidth <= scrollMetrics.clientWidth,
					`Settings overflows horizontally at 320px (${scrollMetrics.scrollWidth} > ${scrollMetrics.clientWidth})`,
				);
				const firstSectionBox = await page
					.locator('main section')
					.first()
					.boundingBox();
				assert.ok(firstSectionBox, 'first settings section has a bounding box');
				assert.ok(
					firstSectionBox.y < 480,
					`first settings section pushed down to ${firstSectionBox.y}px at 320x640`,
				);
				for (const width of [360, 390, 768]) {
					await page.setViewportSize({width, height: 900});
					await page.goto(page.url());
					const card = page.locator('[id="settings-session-board"]');
					await card.waitFor();
					const centerOf = async (locator: Locator) => {
						const box = await locator.boundingBox();
						assert.ok(box);
						return {
							middle: box.y + box.height / 2,
							top: box.y,
							bottom: box.y + box.height,
						};
					};

					const title = await centerOf(
						card.getByRole('heading', {name: 'Session board'}),
					);
					const sectionReset = await centerOf(
						card.getByRole('button', {name: 'Reset Session board to default'}),
					);
					assert.ok(
						sectionReset.middle >= title.top - 24,
						`section reset sits above the title at ${width}px`,
					);
					assert.ok(
						sectionReset.middle <= title.bottom + 24,
						`section reset wrapped below the title at ${width}px`,
					);
					const row = card.locator('[data-setting-row="autoArchiveDays"]');
					let lines = {resetY: 0, selectY: 0, daysY: 0};
					await until(
						async () => {
							lines = {
								resetY: (
									await centerOf(
										row.getByRole('button', {name: /^Reset Archive/}),
									)
								).middle,
								selectY: (await centerOf(row.getByRole('combobox'))).middle,
								daysY: (await centerOf(row.getByRole('spinbutton'))).middle,
							};
							return (
								Math.abs(lines.resetY - lines.selectY) <= 3 &&
								(width >= 640 || Math.abs(lines.daysY - lines.selectY) <= 3)
							);
						},
						`Archive reset and days field level with the select at ${width}px (${JSON.stringify(lines)})`,
					);
				}
			} finally {
				await page.evaluate(async (values) => {
					const {chrome} = globalThis as typeof globalThis & {
						chrome: ExtensionApi;
					};
					await chrome.runtime.sendMessage({
						type: 'UPDATE_SETTINGS',
						settings: values,
					});
				}, saved);
				await page.close();
			}
		},
	);
}

export async function skipLinkCheck(env: Env) {
	const {context, extensionId} = env;
	await check('skip link moves focus to the content', async () => {
		const page = await openPage(context, extensionId, 'options');
		await page.bringToFront();
		await page.locator('body').focus();
		await page.keyboard.press('Tab');
		assert.equal(
			await page.locator(':focus').textContent(),
			'Skip to main content',
		);
		await page.keyboard.press('Enter');
		assert.equal(
			await page.locator(':focus').getAttribute('id'),
			'main-content',
		);
		await page.close();
	});
}

export async function appearanceCheck(env: Env) {
	const {context, extensionId} = env;
	await check(
		'appearance is one tab stop with arrow key selection',
		async () => {
			const page = await openPage(context, extensionId, 'options');
			await page
				.getByRole('button', {name: 'Accent color: Default', exact: true})
				.click();
			assert.equal(
				await page.getByRole('option', {name: 'Default', exact: true}).count(),
				1,
			);
			assert.equal(
				await page
					.getByRole('option', {name: 'TabLodge default', exact: true})
					.count(),
				0,
			);
			const radios = page
				.getByRole('radiogroup', {name: 'Appearance', exact: true})
				.getByRole('radio');
			assert.equal(await radios.count(), 3);
			assert.deepEqual(await attributes(page, '[role="radio"]', 'tabindex'), [
				'0',
				'-1',
				'-1',
			]);
			await page.getByRole('radio', {name: 'System'}).focus();
			await page.keyboard.press('ArrowRight');
			await page.getByRole('radio', {name: 'Light', checked: true}).waitFor();
			assert.equal(await page.locator(':focus').textContent(), 'Light');
			await page.keyboard.press('End');
			await page.getByRole('radio', {name: 'Dark', checked: true}).waitFor();
			await page.keyboard.press('ArrowRight');
			await page.getByRole('radio', {name: 'System', checked: true}).waitFor();
			await page.close();
		},
	);
}

export async function settingResetCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`changed setting resets to its default by keyboard (${theme})`,
		async () => {
			const setupPage = await openPage(context, extensionId, 'options');
			const updated = await setupPage.evaluate(async () => {
				const {chrome} = globalThis as typeof globalThis & {
					chrome: ExtensionApi;
				};
				return chrome.runtime.sendMessage({
					type: 'UPDATE_SETTINGS',
					settings: {
						closeOnSave: false,
						restoreTarget: 'current-window',
					},
				});
			});
			assert.equal((updated as {ok: boolean}).ok, true);
			await setupPage.close();

			const page = await openPage(context, extensionId, 'options');
			await setTheme(page, theme);
			const reset = page.getByRole('button', {
				name: 'Reset Close tabs after saving to default',
			});
			const resetSelect = page.getByRole('button', {
				name: 'Reset Open restored tabs in to default',
			});
			await reset.waitFor();
			await resetSelect.waitFor();
			assert.equal(
				await page
					.getByRole('button', {
						name: 'Reset Include pinned tabs to default',
					})
					.count(),
				0,
			);
			await captureResetEvidence(page, reset, theme);
			await page.setViewportSize({width: 375, height: 900});
			await reset.scrollIntoViewIfNeeded();
			assert.ok(
				await page
					.locator('html')
					.evaluate(
						(node: {scrollWidth: number; clientWidth: number}) =>
							node.scrollWidth <= node.clientWidth,
					),
				'settings overflow at 375px',
			);
			await page.screenshot({
				path: fromRoot(`.dev/evidence/reset-setting-${theme}-375x900.png`),
			});
			await reset.focus();
			await page.keyboard.press('Enter');
			await page
				.getByRole('switch', {
					name: 'Close tabs after saving',
					checked: true,
				})
				.waitFor();
			await until(
				async () => (await reset.count()) === 0,
				'reset button to disappear',
			);
			assert.equal(await page.locator(':focus').getAttribute('role'), 'switch');
			await resetSelect.scrollIntoViewIfNeeded();
			await resetSelect.focus();
			await page.keyboard.press('Enter');
			await until(
				async () => (await resetSelect.count()) === 0,
				'select reset button to disappear',
			);
			assert.equal(
				await page.locator(':focus').getAttribute('role'),
				'combobox',
			);
			const state = await page.evaluate(async () => {
				const {chrome} = globalThis as typeof globalThis & {
					chrome: ExtensionApi;
				};
				return chrome.runtime.sendMessage({type: 'GET_STATE'});
			});
			const currentSettings = (
				state as {
					settings: {
						closeOnSave: boolean;
						restoreTarget: string;
					};
				}
			).settings;
			assert.equal(currentSettings.closeOnSave, true);
			assert.equal(currentSettings.restoreTarget, 'new-window-unless-only-tab');
			await page.close();
		},
	);
}

export async function siteSourcePickerCheck(env: Env, theme: Theme) {
	const {context, extensionId, axeSource} = env;
	await check(
		`Sources: Add a site is a keyboard combobox (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'options');
			try {
				await setTheme(page, theme);
				const trigger = page.getByRole('button', {name: 'Add a site'});
				await trigger.waitFor();
				await page.getByText('No sites added.').waitFor();
				await trigger.focus();
				await page.keyboard.press('Enter');
				const search = page.getByRole('combobox', {
					name: 'Search supported sites',
				});
				await search.waitFor();
				assert.equal(
					await page.locator(':focus').getAttribute('aria-label'),
					'Search supported sites',
				);
				const active = async () => {
					const id = await search.getAttribute('aria-activedescendant');
					return id
						? page.locator(`[id="${id}"] .font-medium`).textContent()
						: undefined;
				};

				assert.equal(await active(), 'YouTube Watch later');
				await page.keyboard.press('ArrowDown');
				assert.equal(await active(), 'Reddit saved');
				await page.keyboard.press('End');
				assert.equal(await active(), 'Hepsiburada favorites');
				const last = await page
					.getByRole('option', {name: /Hepsiburada favorites/})
					.boundingBox();
				const list = await page.getByRole('listbox').boundingBox();
				assert.ok(last, 'the last site has a box');
				assert.ok(list, 'the list has a box');
				assert.ok(last.y >= list.y, 'the last site is not above the list');
				assert.ok(
					last.y + last.height <= list.y + list.height + 1,
					'the last site is not below the list',
				);
				await search.fill('twitter');
				assert.deepEqual(await page.getByRole('option').allTextContents(), [
					'X bookmarksPosts you bookmark on x.com or twitter.com',
				]);
				assert.equal(await active(), 'X bookmarks');
				await search.fill('');
				assert.equal(await page.getByRole('option').count(), 21);
				const violations = await axeViolationLines(page, axeSource);
				assert.deepEqual(violations, [], violations.join('\n'));
				await page.keyboard.press('Escape');
				await until(
					async () =>
						(await page.locator(':focus').textContent()) === 'Add a site',
					'focus back on Add a site',
				);
			} finally {
				await page.close();
			}
		},
	);
}

async function animationsDone(page: Page) {
	await page.evaluate(async () => {
		const {document} = globalThis as typeof globalThis & {
			document: {getAnimations(): Array<{finished: Promise<unknown>}>};
		};
		await Promise.all(
			document
				.getAnimations()
				.map(async (animation) => animation.finished.catch(() => undefined)),
		);
	});
}

async function writeSources(page: Page, sources: Record<string, unknown>) {
	await page.evaluate(async (value) => {
		const {chrome} = globalThis as typeof globalThis & {chrome: ExtensionApi};
		await chrome.storage.local.set({
			'tablodge.sources': {version: 1, sources: value},
		});
	}, sources);
}

export async function siteSourceRemoveCheck(env: Env, theme: Theme) {
	const {context, extensionId, axeSource} = env;
	await check(
		`Sources: Remove asks first, and Cancel keeps the site (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'options');
			try {
				await setTheme(page, theme);
				await writeSources(page, {
					github: {enabled: true},
					reddit: {enabled: false, notice: 'revoked'},
				});
				await page
					.getByRole('button', {name: 'Open saved page for GitHub stars'})
					.waitFor();
				const arrows = await Promise.all(
					['github', 'reddit'].map(async (id) =>
						page
							.locator(`[data-site-source="${id}"] svg.lucide-chevron-down`)
							.boundingBox(),
					),
				);
				assert.ok(arrows[0], 'the GitHub row has an arrow');
				assert.ok(arrows[1], 'the Reddit row has an arrow');
				assert.equal(
					arrows[0].x,
					arrows[1].x,
					'the open icon does not push its row arrow out of line',
				);
				await writeSources(page, {
					github: {enabled: false, notice: 'revoked'},
					reddit: {enabled: false, notice: 'revoked'},
				});
				const row = page.locator('[data-site-source="github"]');
				const toggle = row.getByRole('button', {name: /^GitHub stars/});
				const other = page
					.locator('[data-site-source="reddit"]')
					.getByRole('button', {name: /^Reddit saved/});
				assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
				await other.focus();
				await page.keyboard.press('Enter');
				assert.equal(await other.getAttribute('aria-expanded'), 'true');
				await toggle.focus();
				await page.keyboard.press('Enter');
				assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
				assert.equal(await other.getAttribute('aria-expanded'), 'false');
				const remove = row.getByRole('button', {name: 'Remove GitHub stars'});
				await remove.focus();
				await page.keyboard.press('Enter');
				const confirm = page.getByRole('alertdialog', {
					name: 'Remove GitHub stars?',
				});
				await confirm
					.getByText(/gives back its access to github\.com/)
					.waitFor();
				await animationsDone(page);
				const violations = await axeViolationLines(page, axeSource);
				assert.deepEqual(violations, [], violations.join('\n'));
				await confirm.getByRole('button', {name: 'Cancel'}).focus();
				await page.keyboard.press('Enter');
				await confirm.waitFor({state: 'hidden'});
				await until(
					async () =>
						(await page.locator(':focus').getAttribute('aria-label')) ===
						'Remove GitHub stars',
					'focus back on Remove',
				);
				assert.equal(await row.count(), 1, 'Cancel keeps the site');
				await page.keyboard.press('Enter');
				await confirm.getByRole('button', {name: 'Remove'}).focus();
				await page.keyboard.press('Enter');
				await row.waitFor({state: 'detached'});
				assert.equal(
					await page.locator('[data-site-source="reddit"]').count(),
					1,
					'only the removed site goes',
				);
				await until(
					async () =>
						(await page.locator(':focus').textContent()) === 'Add a site',
					'focus on Add a site',
				);
			} finally {
				await writeSources(page, {});
				await page.close();
			}
		},
	);
}

export async function backupsDialogCheck(env: Env, theme: Theme) {
	const {context, extensionId, axeSource} = env;
	await check(
		`Recovery: Backups opens a labelled dialog from the keyboard (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'options');
			try {
				await page.bringToFront();
				await setTheme(page, theme);
				const backUp = page.getByRole('button', {name: 'Back up now'});
				await backUp.click();
				await until(async () => backUp.isEnabled(), 'Back up now finished');
				const trigger = page.getByRole('button', {
					name: 'Backups',
					exact: true,
				});
				await trigger.focus();
				await page.keyboard.press('Enter');
				const dialog = page.getByRole('dialog', {name: 'Backups'});
				await dialog.waitFor();
				const rows = dialog
					.getByRole('list', {name: 'Backups'})
					.getByRole('listitem');
				await rows.first().waitFor();
				const before = await rows.count();
				await dialog
					.getByRole('button', {name: /^Delete the backup from/})
					.first()
					.focus();
				await page.keyboard.press('Enter');
				const ask = page.getByRole('alertdialog', {
					name: 'Delete this backup?',
				});
				await ask.getByRole('button', {name: 'Delete'}).focus();
				await page.keyboard.press('Enter');
				await ask.waitFor({state: 'hidden'});
				const undo = dialog.getByRole('button', {name: 'Undo'});
				await undo.waitFor();
				await until(
					async () => (await page.locator(':focus').textContent()) === 'Undo',
					'focus on Undo in the dialog',
				);
				await until(
					async () => (await rows.count()) === before - 1,
					'the backup is gone',
				);
				await page.keyboard.press('Control+z');
				await dialog.getByText(/^Undone:/).waitFor();
				await until(
					async () => (await rows.count()) === before,
					'the backup is back',
				);
				await dialog.getByRole('button', {name: 'Clear snapshots'}).focus();
				await page.keyboard.press('Enter');
				const confirm = page.getByRole('alertdialog', {
					name: 'Clear all snapshots?',
				});
				await confirm.waitFor();
				await confirm.getByRole('button', {name: 'Cancel'}).focus();
				await page.keyboard.press('Enter');
				await confirm.waitFor({state: 'hidden'});
				await until(
					async () =>
						(await page.locator(':focus').textContent()) === 'Clear snapshots',
					'focus back on Clear snapshots',
				);
				const help = dialog.getByRole('button', {name: 'About backups'});
				await help.focus();
				await page.keyboard.press('Enter');
				await page.getByRole('dialog', {name: 'About backups'}).waitFor();
				await animationsDone(page);
				const violations = await axeViolationLines(page, axeSource);
				assert.deepEqual(violations, [], violations.join('\n'));
				await page.keyboard.press('Escape');
				await page
					.getByRole('dialog', {name: 'About backups'})
					.waitFor({state: 'hidden'});
				await dialog.waitFor();
				await dialog.getByRole('button', {name: 'Done'}).focus();
				await page.keyboard.press('Escape');
				await dialog.waitFor({state: 'hidden'});
				await until(
					async () =>
						(await page.locator(':focus').textContent()) === 'Backups',
					'focus back on Backups',
				);
			} finally {
				await page.close();
			}
		},
	);
}

export async function settingsFinderCheck(env: Env) {
	const {context, extensionId} = env;
	await check('every Settings section is in the finder', async () => {
		const page = await openPage(context, extensionId, 'options');
		const manifest = JSON.parse(
			await readFile(fromRoot('shell/manifest.json'), 'utf8'),
		) as {short_name: string};
		const sections = page.locator('main [id^="settings-"]');
		await sections.first().waitFor();
		const rendered = await Promise.all(
			(await sections.all()).map(
				async (section) => (await section.getAttribute('id')) ?? '',
			),
		);
		await page.close();
		const entries = settingsSections(manifest.short_name, false);
		const targets = new Set(entries.map((entry) => entry.target ?? entry.id));
		assert.deepEqual(
			rendered.filter((id) => !targets.has(id)),
			[],
			'Settings sections with no finder entry (add them to src/app/settings-sections.ts)',
		);
		assert.deepEqual(
			[...targets].filter((id) => !rendered.includes(id)),
			[],
			'Finder entries that lead to no Settings section',
		);

		const palette = await openPage(context, extensionId, 'palette');
		await palette.keyboard.type('shared pages');
		const option = palette
			.getByRole('group', {name: 'Settings'})
			.getByRole('option', {name: /Shared pages/});
		await option.waitFor({timeout: 2000});
		await palette.screenshot({
			path: fromRoot('.dev/evidence/finder-settings-result.png'),
		});
		const opened = context.waitForEvent('page');
		await option.click();
		const settings = await opened;
		await settings.waitForLoadState();
		assert.match(settings.url(), /options\.html#settings-sync$/);
		await settings.close();
		await palette.close().catch(() => {});
	});
}

export async function settingsStructureCheck(env: Env) {
	const {context, extensionId} = env;
	await check(
		'Settings Defaults has an h2 heading and Default shared link type sits in Data',
		async () => {
			const page = await openPage(context, extensionId, 'options');
			try {
				const defaults = page.locator('#settings-restore-default-settings');
				await defaults.waitFor();
				const defaultsHeading = defaults.getByRole('heading', {
					level: 2,
					name: 'Defaults',
					exact: true,
				});
				assert.equal(
					await defaultsHeading.count(),
					1,
					'Defaults section has an h2 Defaults heading',
				);
				assert.equal(
					await page
						.getByRole('navigation', {name: 'Settings categories'})
						.getByRole('link', {name: 'Defaults', exact: true})
						.count(),
					1,
					'Settings sidebar has matching Defaults link',
				);

				const data = page.locator('#settings-data');
				const recovery = page.locator('#settings-recovery-backups');
				assert.equal(
					await data.locator('[data-setting-row="defaultShareMode"]').count(),
					1,
					'Default shared link type is in Data',
				);
				assert.equal(
					await recovery
						.locator('[data-setting-row="defaultShareMode"]')
						.count(),
					0,
					'Default shared link type is not in Recovery & backups',
				);
			} finally {
				await page.close();
			}
		},
	);
}
