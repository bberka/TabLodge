import assert from 'node:assert/strict';
import {describe, test} from 'vite-plus/test';
import {DEFAULTS} from '../src/library/links';
import {
	isChanged,
	RESETS,
	resetLabel,
	type SettingValues,
	spokenRowLabel,
} from '../src/screens/settings/row-defaults';
import {ROWS} from '../src/screens/settings/settings-index';
import {defaults as prefsDefaults} from '../src/settings/preference-schema';
import type {Preferences} from '../src/settings/preferences';

const prefs = {
	barLabels: 'always',
	privateLockMinutes: 5,
	openApp: '',
	showSavedOn: true,
	floatingBar: true,
} as unknown as Preferences;
const defaults: SettingValues = {prefs, synced: DEFAULTS};
const change = (
	values: Partial<Preferences>,
	synced = DEFAULTS,
): SettingValues => ({prefs: {...prefs, ...values}, synced});

describe('row defaults', () => {
	test('a row at its default is not changed', () => {
		assert.equal(isChanged(ROWS.barLabels, defaults, defaults), false);
		assert.equal(isChanged(ROWS.showAll, defaults, defaults), false);
	});

	test('a row away from its default is changed', () => {
		assert.equal(
			isChanged(ROWS.barLabels, change({barLabels: 'active'}), defaults),
			true,
		);
		assert.equal(
			isChanged(ROWS.floatingBar, change({floatingBar: false}), defaults),
			true,
		);
	});

	test('an extension setting is compared in the library', () => {
		const synced = {...DEFAULTS, showAllBookmarks: !DEFAULTS.showAllBookmarks};
		assert.equal(isChanged(ROWS.showAll, change({}, synced), defaults), true);
		assert.equal(
			isChanged(ROWS.barLabels, change({}, synced), defaults),
			false,
		);
		assert.equal(
			isChanged(
				ROWS.newBookmarkPosition,
				change({}, {...DEFAULTS, newBookmarkPosition: 'top'}),
				defaults,
			),
			true,
		);
		assert.equal(
			resetLabel(ROWS.newBookmarkPosition, defaults, [
				{id: 'bottom', name: 'Bottom'},
				{id: 'top', name: 'Top'},
			]),
			'Reset to Bottom',
		);
		assert.equal(
			isChanged(
				ROWS.rememberLastBookmarkColumn,
				change({}, {...DEFAULTS, rememberLastBookmarkColumn: false}),
				defaults,
			),
			true,
		);
		assert.equal(
			resetLabel(ROWS.rememberLastBookmarkColumn, defaults),
			'Reset to On',
		);
	});

	test('Default shared link type is compared in the library and can be reset', () => {
		assert.equal(RESETS.has(ROWS.defaultShareMode), true);
		const base: SettingValues = {prefs: prefsDefaults, synced: DEFAULTS};
		assert.equal(isChanged(ROWS.defaultShareMode, base, base), false);
		const changed: SettingValues = {
			prefs: prefsDefaults,
			synced: {
				...DEFAULTS,
				defaultShareMode:
					DEFAULTS.defaultShareMode === 'live' ? 'snapshot' : 'live',
			},
		};
		assert.equal(isChanged(ROWS.defaultShareMode, changed, base), true);
		assert.equal(resetLabel(ROWS.defaultShareMode, base), 'Reset to default');
	});

	test('a row that cannot be reset is never changed', () => {
		assert.equal(isChanged(ROWS.syncSettings, change({}), defaults), false);
	});

	test('the drawer names the default from the row choices', () => {
		const choices = [
			{id: 'active', name: 'Open tab only'},
			{id: 'always', name: 'All tabs'},
		];
		assert.equal(
			resetLabel(ROWS.barLabels, defaults, choices),
			'Reset to All tabs',
		);
	});

	test('a number default matches the choice with the same digits', () => {
		const choices = [{id: '5', name: '5 minutes'}];
		assert.equal(
			resetLabel(ROWS.privateLockMinutes, defaults, choices),
			'Reset to 5 minutes',
		);
	});

	test('a switch says On or Off, also when it is stored as something else', () => {
		assert.equal(resetLabel(ROWS.showSavedOn, defaults), 'Reset to On');
		const comfortable = {
			...defaults,
			synced: {...DEFAULTS, bookmarkDensity: 'comfortable' as const},
		};
		assert.equal(resetLabel(ROWS.spacing, comfortable), 'Reset to Off');
	});

	test('falls back to "default" when no choice carries the default', () => {
		assert.equal(resetLabel(ROWS.openApp, defaults, []), 'Reset to default');
		assert.equal(resetLabel(ROWS.barLabels, defaults), 'Reset to default');
	});

	test('a row speaks its value and, when away from the default, that it changed', () => {
		assert.equal(
			spokenRowLabel('Bottom bar labels', 'All tabs', false),
			'Bottom bar labels, All tabs',
		);
		assert.equal(
			spokenRowLabel('Bottom bar labels', 'None', true),
			'Bottom bar labels, None, changed from its default',
		);
	});

	test('a switch speaks that it changed without a value of its own', () => {
		assert.equal(
			spokenRowLabel('Glass effect', undefined, true),
			'Glass effect, changed from its default',
		);
		assert.equal(
			spokenRowLabel('Glass effect', undefined, false),
			'Glass effect',
		);
	});

	test('the Settings labels that named the wrong thing now say what they change', () => {
		assert.equal(ROWS.barLabels.label, 'Bottom bar labels');
		assert.equal(ROWS.messagePosition.label, 'Notice position');
		assert.equal(ROWS.toastDuration.label, 'Notices stay');
	});
});
