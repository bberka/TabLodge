import assert from 'node:assert/strict';
import {describe, test} from 'vite-plus/test';
import {
	checkLink,
	EXCLUDED_SHARE_PROBLEM,
	LINK_FORMAT_PROBLEM,
	MANAGE_EXCLUDED_LABEL,
	shouldResumeSave,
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

	test('the drawer reopens on the save it was left from', () => {
		assert.equal(shouldResumeSave(true, 'bookmarks', true), true);
	});

	test('it waits until the library is ready', () => {
		assert.equal(shouldResumeSave(true, 'bookmarks', false), false);
	});

	test('it waits while the person is still in Settings', () => {
		assert.equal(shouldResumeSave(true, 'settings', true), false);
	});

	test('it does nothing when no save was left behind', () => {
		assert.equal(shouldResumeSave(false, 'bookmarks', true), false);
	});
});
