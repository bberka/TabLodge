import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import type {Page} from 'playwright';
import {fromRoot} from '../vite-shared.ts';
import {check, type Env, type Theme} from './harness.ts';
import {openPage, setTheme} from './pages.ts';

const TARGET_FLOOR = 24;

type Profile = {name: string; width: number; height: number};

const SETTINGS_PROFILES: Profile[] = [
	{name: '1920', width: 1920, height: 1080},
	{name: '1440', width: 1440, height: 900},
	{name: '768', width: 768, height: 1024},
	{name: '440', width: 440, height: 956},
	{name: '320', width: 320, height: 900},
	{name: 'zoom200', width: 640, height: 450},
];

const POPUP_PROFILES: Profile[] = [
	{name: '440', width: 440, height: 700},
	{name: '380', width: 380, height: 560},
	{name: '320', width: 320, height: 560},
	{name: 'zoom200', width: 190, height: 280},
];

type Box = {
	x: number;
	y: number;
	width: number;
	height: number;
	right: number;
	bottom: number;
};

type SwitchElement = {
	scrollIntoView: (options: {block: string; inline: string}) => void;
	getBoundingClientRect: () => Box;
	getAttribute: (name: string) => string | null;
	contains: (other: unknown) => boolean;
	closest: (selector: string) => {textContent: string | null} | null;
	ownerDocument: {
		elementFromPoint: (x: number, y: number) => unknown;
	};
};

type SwitchSize = {
	label: string;
	width: number;
	height: number;
	misses: number;
};

async function measureSwitches(page: Page, where: string) {
	const sizes = await page
		.locator('[role="switch"]')
		.evaluateAll((nodes: SwitchElement[]) =>
			nodes.map((node, index) => {
				node.scrollIntoView({block: 'center', inline: 'center'});
				const rect = node.getBoundingClientRect();
				const centerX = rect.x + rect.width / 2;
				const centerY = rect.y + rect.height / 2;
				const points: Array<[number, number]> = [
					[centerX, centerY],
					[rect.x + 2, centerY],
					[rect.right - 2, centerY],
					[centerX, rect.y + 2],
					[centerX, rect.bottom - 2],
				];
				const misses = points.filter(([x, y]) => {
					const hit = node.ownerDocument.elementFromPoint(x, y);
					return !hit || !(hit === node || node.contains(hit));
				}).length;
				const label =
					node.getAttribute('aria-label')?.trim() ||
					node.closest('label, [data-setting]')?.textContent?.trim() ||
					`switch ${index + 1}`;
				return {label, width: rect.width, height: rect.height, misses};
			}),
		);

	assert.ok(sizes.length > 0, `${where}: no switches on the page`);
	for (const measured of sizes satisfies SwitchSize[]) {
		assert.ok(
			measured.height >= TARGET_FLOOR,
			`${where} (${measured.label}): ${measured.height}px tall, below the ${TARGET_FLOOR}px target floor`,
		);
		assert.ok(
			measured.width >= TARGET_FLOOR,
			`${where} (${measured.label}): ${measured.width}px wide, below the ${TARGET_FLOOR}px target floor`,
		);
		assert.equal(
			measured.misses,
			0,
			`${where} (${measured.label}): ${measured.misses} of 5 hit points at 2px inset miss the switch`,
		);
	}

	return sizes;
}

type FocusIndicator = {
	boxShadow: string;
	outlineWidth: string;
	outlineStyle: string;
	outlineColor: string;
};

type FocusableElement = {
	getAttribute: (name: string) => string | null;
	blur: () => void;
};

function alphaOf(color: string) {
	const match = /rgba?\(([^)]+)\)/.exec(color);
	if (!match) {
		return 1;
	}

	const parts = match[1].split(/[\s,/]+/).filter(Boolean);
	return parts.length < 4 ? 1 : Number(parts[3]);
}

function drawsIndicator(indicator: FocusIndicator) {
	if (indicator.boxShadow !== 'none') {
		return true;
	}

	return (
		Number.parseFloat(indicator.outlineWidth) > 0 &&
		indicator.outlineStyle !== 'none' &&
		alphaOf(indicator.outlineColor) > 0
	);
}

async function assertKeyboardFocusRing(page: Page, where: string) {
	await page.locator('body').click({position: {x: 1, y: 1}});
	let reached = false;
	for (let press = 0; press < 60 && !reached; press += 1) {
		await page.keyboard.press('Tab');
		reached = await page.evaluate(() => {
			const {document} = globalThis as typeof globalThis & {
				document: {activeElement: FocusableElement | null};
			};
			return document.activeElement?.getAttribute('role') === 'switch';
		});
	}

	assert.ok(reached, `${where}: Tab never reaches a switch`);
	const indicators = await page.evaluate(() => {
		const {document, getComputedStyle} = globalThis as typeof globalThis & {
			document: {activeElement: FocusableElement | null};
			getComputedStyle: (node: FocusableElement) => FocusIndicator;
		};
		const focused = document.activeElement;
		if (!focused) {
			return null;
		}

		const style = getComputedStyle(focused);
		const read = (): FocusIndicator => ({
			boxShadow: style.boxShadow,
			outlineWidth: style.outlineWidth,
			outlineStyle: style.outlineStyle,
			outlineColor: style.outlineColor,
		});
		const whileFocused = read();
		focused.blur();
		return {whileFocused, whileBlurred: read()};
	});

	assert.ok(indicators, `${where}: no switch held focus after Tab`);
	assert.ok(
		drawsIndicator(indicators.whileFocused),
		`${where}: the focused switch draws no visible focus indicator`,
	);
	assert.notDeepEqual(
		indicators.whileFocused,
		indicators.whileBlurred,
		`${where}: the focus indicator does not change on focus`,
	);
}

async function saveScreenshot(page: Page, theme: Theme, name: string) {
	const directory = fromRoot('.dev/evidence');
	await mkdir(directory, {recursive: true});
	await page.screenshot({
		path: join(directory, `switch-${name}-${theme}.png`),
		animations: 'disabled',
	});
}

async function visit(
	page: Page,
	theme: Theme,
	prefix: string,
	profile: Profile,
) {
	await page.setViewportSize({width: profile.width, height: profile.height});
	await page.locator('[role="switch"]').first().scrollIntoViewIfNeeded();
	await saveScreenshot(page, theme, `${prefix}-${profile.name}`);
	const where = `${theme} ${prefix} at ${profile.name}`;
	const sizes = await measureSwitches(page, where);
	const scrolls = await page
		.locator('html')
		.evaluate(
			(node: {scrollWidth: number; clientWidth: number}) =>
				node.scrollWidth > node.clientWidth,
		);
	assert.ok(!scrolls, `${where}: the page scrolls sideways`);
	if (prefix === 'settings' && profile.name === '1920') {
		await assertKeyboardFocusRing(page, where);
	}

	return sizes;
}

async function reportSwitches(
	page: Page,
	theme: Theme,
	pageName: 'options' | 'popup',
) {
	const prefix = pageName === 'options' ? 'settings' : 'popup';
	const profiles = pageName === 'options' ? SETTINGS_PROFILES : POPUP_PROFILES;
	const minimum = pageName === 'options' ? 8 : 1;
	for (const profile of profiles) {
		const sizes = await visit(page, theme, prefix, profile);
		console.log(
			`${prefix} switch at ${profile.name} in ${theme}: ${sizes[0].width}x${sizes[0].height}px`,
		);
		assert.ok(
			sizes.length >= minimum,
			`${prefix} renders ${sizes.length} switches at ${profile.name}, expected at least ${minimum}`,
		);
	}
}

export async function switchTargetSizeCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`every Settings switch meets the 24px target floor (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'options');
			try {
				await setTheme(page, theme);
				await page.getByRole('switch').first().waitFor();
				await reportSwitches(page, theme, 'options');
			} finally {
				await page.close();
			}
		},
	);
}

export async function popupSwitchTargetSizeCheck(env: Env, theme: Theme) {
	const {context, extensionId} = env;
	await check(
		`the popup include-pinned switch meets the 24px target floor (${theme})`,
		async () => {
			const page = await openPage(context, extensionId, 'popup');
			try {
				await setTheme(page, theme);
				await page
					.getByRole('switch', {name: 'Include pinned tabs in this save'})
					.waitFor();
				await reportSwitches(page, theme, 'popup');
			} finally {
				await page.close();
			}
		},
	);
}
