import assert from 'node:assert/strict';
import {describe, test} from 'vite-plus/test';
import {
	checkLink,
	EXCLUDED_SHARE_PROBLEM,
	LINK_FORMAT_PROBLEM,
	MANAGE_EXCLUDED_LABEL,
	type ParkedSave,
	restorableSnapshot,
	restoredForm,
	shouldResumeSave,
	type SaveLinkSnapshot,
} from '../src/screens/save/excluded-share';

const EXCLUDED = ['example.com', 'news.example.org'];

describe('a shared link from an excluded site', () => {
	test('offers the way out instead of a dead end', () => {
		const check = checkLink('https://example.com/page', EXCLUDED, false);
		assert.equal(check.problem, EXCLUDED_SHARE_PROBLEM);
		assert.equal(check.saveBlocked, true);
		assert.equal(check.canManageExcluded, true);
		assert.equal(check.host, 'example.com');
		assert.equal(MANAGE_EXCLUDED_LABEL, 'Manage excluded websites');
	});

	test('a subdomain of an excluded site is offered the same way out', () => {
		const check = checkLink('https://www.example.com/page', EXCLUDED, false);
		assert.equal(check.canManageExcluded, true);
		assert.equal(check.saveBlocked, true);
	});

	test('a link that is not excluded saves with nothing to manage', () => {
		const check = checkLink('https://fine.example/page', EXCLUDED, false);
		assert.equal(check.problem, undefined);
		assert.equal(check.saveBlocked, false);
		assert.equal(check.canManageExcluded, false);
	});

	test('editing a bookmark already saved from that site is not blocked', () => {
		const check = checkLink('https://example.com/page', EXCLUDED, true);
		assert.equal(check.problem, undefined);
		assert.equal(check.canManageExcluded, false);
		assert.equal(check.saveBlocked, false);
	});

	test('half typed text asks for a web address, not for excluded websites', () => {
		const check = checkLink('example.com', EXCLUDED, false);
		assert.equal(check.problem, LINK_FORMAT_PROBLEM);
		assert.equal(check.canManageExcluded, false);
		assert.equal(check.saveBlocked, true);
	});

	test('empty text blocks saving without an error message', () => {
		const check = checkLink('', EXCLUDED, false);
		assert.equal(check.problem, undefined);
		assert.equal(check.saveBlocked, true);
		assert.equal(check.canManageExcluded, false);
	});

	test('a library with nothing excluded saves every link', () => {
		const check = checkLink('https://example.com/page', [], false);
		assert.equal(check.problem, undefined);
		assert.equal(check.saveBlocked, false);
	});
});

describe('returning from Excluded websites', () => {
	const shared = 'https://example.com/page';

	test('taking the site off the list lets the same link save', () => {
		const before = checkLink(shared, EXCLUDED, false);
		assert.equal(before.saveBlocked, true);
		assert.equal(before.canManageExcluded, true);

		const after = checkLink(shared, ['news.example.org'], false);
		assert.equal(after.problem, undefined);
		assert.equal(after.canManageExcluded, false);
		assert.equal(after.saveBlocked, false);
		assert.equal(after.url, before.url);
	});

	const form: SaveLinkSnapshot = {
		text: shared,
		title: 'Example Domain',
		titleEdited: true,
		notes: 'read later',
		library: 'regular',
		destination: 'bookmark',
		sessionPick: '__new-session__',
		sessionName: '',
		picked: 'column-1',
		newName: '',
		newIcon: '',
		newColor: '',
		tagged: {tags: ['kept']},
		tagsTouched: true,
		tagDraft: 'draft',
	};
	const parked = (generation: number): ParkedSave => ({
		key: 4,
		generation,
		form,
	});

	test('the drawer reopens on the save it was left from', () => {
		assert.equal(shouldResumeSave(parked(1), 1, 'bookmarks', true), true);
	});

	test('it reopens with the form the person had filled in', () => {
		const restored = restoredForm(parked(1), 4);
		assert.equal(restored?.title, 'Example Domain');
		assert.equal(restored?.notes, 'read later');
		assert.equal(restored?.tagged.tags?.[0], 'kept');
		assert.equal(restored?.tagDraft, 'draft');
		assert.equal(restored?.picked, 'column-1');
	});

	test('it does not restore into a different save session', () => {
		assert.equal(restoredForm(parked(1), 5), undefined);
	});

	test('it waits until the library is ready', () => {
		assert.equal(shouldResumeSave(parked(1), 1, 'bookmarks', false), false);
	});

	test('it waits while the person is still in Settings', () => {
		assert.equal(shouldResumeSave(parked(1), 1, 'settings', true), false);
	});

	test('it does nothing when no save was left behind', () => {
		assert.equal(shouldResumeSave(undefined, 1, 'bookmarks', true), false);
	});

	test('a later open replaces the parked save', () => {
		const stale = parked(1);
		assert.equal(shouldResumeSave(stale, 2, 'bookmarks', true), false);
	});

	test('the resumed form only reaches the save session it was resumed into', () => {
		assert.equal(
			restorableSnapshot({key: 5, form}, 5)?.title,
			'Example Domain',
		);
	});

	test('a share that opens later does not inherit the resumed form', () => {
		assert.equal(restorableSnapshot({key: 5, form}, 6), undefined);
	});

	test('nothing is restored when no save was resumed', () => {
		assert.equal(restorableSnapshot(undefined, 5), undefined);
	});
});
