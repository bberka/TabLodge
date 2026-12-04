import assert from 'node:assert/strict';
import {test} from 'vite-plus/test';
import {sectionId} from '../src/app/settings-sections';
import {fieldEntryId, finderSettings} from '../src/app/settings-finder';
import {SETTING_WORDS, settingsFieldGroups} from '../src/app/settings-fields';
import {DEFAULT_SETTINGS} from '../src/shared/library-normalize';
import {
	buildFinderIndex,
	flattenSections,
	searchFinder,
} from '../src/shared/global-search';

const environment = {
	appName: 'TabLodge',
	firefox: false,
	sidePanel: true,
	privateWindows: true,
};
const entries = finderSettings(environment);
const index = buildFinderIndex({
	groups: [],
	folders: [],
	bookmarks: [],
	columns: [],
	tabs: [],
	commands: [],
	settings: entries,
});
const settingIds = (query: string) =>
	flattenSections(searchFinder(query, index))
		.filter((item) => item.kind === 'setting')
		.map((item) => item.id);

const NOT_A_ROW: Partial<Record<keyof typeof DEFAULT_SETTINGS, string>> = {
	excludedOrigins: 'Excluded websites',
	sourceCatchUp: 'Sources',
	mobileApp: '',
	heldSettings: '',
};

test('every setting has a finder entry, or says where else it is found', () => {
	const fields = new Set(
		settingsFieldGroups(environment).flatMap((group) =>
			group.fields.map((field) => field.name),
		),
	);
	const titles = new Set(entries.map((entry) => entry.title));
	for (const key of Object.keys(DEFAULT_SETTINGS)) {
		if (fields.has(key as never)) {
			assert.ok(
				entries.some((entry) => entry.id === fieldEntryId(key)),
				`${key} has a field but no finder entry`,
			);
		} else if (Object.hasOwn(NOT_A_ROW, key)) {
			const section = NOT_A_ROW[key as keyof typeof NOT_A_ROW]!;
			assert.ok(
				section === '' || titles.has(section),
				`${key}: no Settings section named ${section}`,
			);
		} else {
			assert.fail(
				`${key} has no row in settingsFieldGroups (src/app/settings-fields.ts) and is not in NOT_A_ROW`,
			);
		}
	}
});

test('each field is found by its own name', () => {
	for (const group of settingsFieldGroups(environment)) {
		for (const field of group.fields) {
			assert.ok(
				settingIds(field.label).includes(`setting:${fieldEntryId(field.name)}`),
				`"${field.label}" does not find ${field.name}`,
			);
		}
	}
});

test('words are given only for fields that exist', () => {
	const fields = new Set(
		settingsFieldGroups(environment).flatMap((group) =>
			group.fields.map((field) => field.name),
		),
	);
	for (const name of Object.keys(SETTING_WORDS)) {
		assert.ok(fields.has(name as never), `${name} is not a settings field`);
	}
});

test('obvious synonyms find the field, whichever section it sits in', () => {
	const found = (query: string, name: string) =>
		assert.ok(
			settingIds(query).includes(`setting:${fieldEntryId(name)}`),
			`"${query}" does not find ${name}`,
		);
	found('tracking parameters', 'removeTrackingParameters');
	found('quotes', 'contextMenuSelectionEnabled');
	found('site icons', 'siteIcons');
	found('link previews', 'linkPreviews');
	found('header buttons', 'showTrashBinButton');
	found('sort', 'sessionSort');
	found('archive', 'autoArchiveDays');
	found('paste', 'pasteLinkToBookmark');
	found('browser star', 'browserBookmarkAction');
	found('unloading', 'unloadRestoredTabs');
	found('split', 'saveSplitTabs');
	found('session name', 'sessionNameStyle');
	found('new bookmark', 'newBookmarkPosition');
	found('prepend', 'newBookmarkPosition');
	found('first column', 'rememberLastBookmarkColumn');
	found('default column', 'rememberLastBookmarkColumn');
});

test('the catch-up setting is found through its Settings section', () => {
	assert.ok(
		settingIds('catch up').includes(`setting:${sectionId('Sources')}`),
		'"catch up" does not open Settings › Sources',
	);
	assert.ok(
		settingIds('ask first').includes(`setting:${sectionId('Sources')}`),
	);
});

test('rows that cannot exist in Firefox are left out of its finder', () => {
	const firefox = new Set(
		finderSettings({...environment, firefox: true}).map((entry) => entry.id),
	);
	for (const name of [
		'newTabEnabled',
		'newTabFallback',
		'newTabFallbackUrl',
		'restoreSplitTabs',
	]) {
		assert.ok(!firefox.has(fieldEntryId(name)), name);
		assert.ok(
			entries.some((entry) => entry.id === fieldEntryId(name)),
			`${name} is missing from the Chromium finder`,
		);
	}
});

test('Ask before deleting is found by the words people use for it', () => {
	for (const query of ['ask before deleting', 'confirm delete']) {
		assert.ok(
			settingIds(query).includes(
				`setting:${fieldEntryId('askBeforeDeleting')}`,
			),
			query,
		);
	}
});
