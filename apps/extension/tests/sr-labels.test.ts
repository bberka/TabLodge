import assert from 'node:assert/strict';
import {test} from 'vite-plus/test';
import {
	DATA_TITLE,
	RECOVERY_TITLE,
	settingsFieldGroups,
} from '../src/app/settings-fields';
import {fieldEntryId, finderSettings} from '../src/app/settings-finder';
import {sectionId} from '../src/app/settings-sections';
import {
	columnFilterAria,
	sessionRestoreLabel,
	sessionTitleToggles,
} from '../src/app/sr-labels';

test('sessionRestoreLabel includes the session name', () => {
	assert.equal(
		sessionRestoreLabel('Home lab rebuild'),
		'Restore Home lab rebuild',
	);
	assert.equal(sessionRestoreLabel('Q4 / Planning'), 'Restore Q4 / Planning');
});

test('sessionTitleToggles is true only when clicking the title toggles expansion', () => {
	assert.equal(sessionTitleToggles(undefined), true);
	assert.equal(sessionTitleToggles('toggle'), true);
	assert.equal(sessionTitleToggles('restore'), false);
	assert.equal(sessionTitleToggles('edit'), false);
});

test('columnFilterAria exposes pressed and current state for the active column only', () => {
	assert.deepEqual(columnFilterAria(true), {
		'aria-pressed': true,
		'aria-current': 'true',
	});
	assert.deepEqual(columnFilterAria(false), {
		'aria-pressed': false,
		'aria-current': undefined,
	});
});

test('defaultShareMode belongs to the Data settings section rather than Recovery & backups', () => {
	const environment = {
		appName: 'TabLodge',
		firefox: false,
		sidePanel: true,
		privateWindows: true,
	};
	const groups = settingsFieldGroups(environment);
	const recovery = groups.find((group) => group.title === RECOVERY_TITLE);
	const data = groups.find((group) => group.title === DATA_TITLE);
	assert.ok(recovery);
	assert.ok(data);
	assert.equal(
		recovery.fields.some((field) => field.name === 'defaultShareMode'),
		false,
	);
	assert.equal(
		data.fields.some((field) => field.name === 'defaultShareMode'),
		true,
	);
	const finderEntry = finderSettings(environment).find(
		(entry) => entry.id === fieldEntryId('defaultShareMode'),
	);
	assert.equal(finderEntry?.detail, DATA_TITLE);
	assert.equal(finderEntry?.target, sectionId(DATA_TITLE));
});
