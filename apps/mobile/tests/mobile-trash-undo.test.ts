import assert from 'node:assert/strict';
import {beforeEach, describe, test, vi} from 'vite-plus/test';
import type {Session} from '../../extension/src/shared/types';
import {emptyStore} from '../src/library/store-shape';
import {addSession} from '../src/library/session-edits';
import type {NewTrash} from '../src/library/trash';

vi.mock('expo-crypto', () => ({
	randomUUID: () => globalThis.crypto.randomUUID(),
}));
vi.mock(
	'../modules/tablodge-crypto',
	async () => import('./support/fake-crypto'),
);
vi.mock(
	'../src/platform/storage',
	async () => import('./support/memory-storage'),
);
vi.mock(
	'../src/settings/preferences',
	async () => import('./support/fake-preferences'),
);

vi.stubGlobal('__DEV__', false);

const {memory} = await import('./support/memory-storage');
const {setView} = await import('../src/library/view');
const {trashDeleted, untrashDeleted} =
	await import('../src/library/trash-store');
const {parseTrash} = await import('../src/library/trash');

const session = (id: string): Session =>
	addSession(
		emptyStore(1),
		{name: `Session ${id}`, urls: ['https://example.test/']},
		id,
		[`${id}-tab`],
		1,
	).groups[0];

const deleted = (id: string): NewTrash => ({
	kind: 'session',
	session: session(id),
});

const trashOf = (key: string) =>
	parseTrash(JSON.parse(memory.get(key) ?? '[]'));

beforeEach(() => {
	memory.clear();
	setView('regular');
});

describe('trash entries removed when a delete is undone', () => {
	test('trashDeleted returns the ids it created and uses the shown library', async () => {
		const regularIds = await trashDeleted([deleted('s1')]);
		assert.equal(regularIds.length, 1);
		assert.deepEqual(
			trashOf('tablodge.trash').map((entry) => entry.id),
			regularIds,
		);

		setView('private');
		const privateIds = await trashDeleted([deleted('s2')]);
		assert.equal(privateIds.length, 1);
		assert.deepEqual(
			trashOf('tablodge.private.trash').map((entry) => entry.id),
			privateIds,
		);
		assert.deepEqual(
			trashOf('tablodge.trash').map((entry) => entry.id),
			regularIds,
		);
	});

	test('the library captured at deletion stays the one used when another view is active', async () => {
		setView('private');
		const ids = await trashDeleted([deleted('s1')], 'regular');
		assert.deepEqual(
			trashOf('tablodge.trash').map((entry) => entry.id),
			ids,
		);
		assert.deepEqual(trashOf('tablodge.private.trash'), []);
	});

	test('untrashDeleted removes only the entries of the undone delete', async () => {
		const first = await trashDeleted([deleted('s1')]);
		const second = await trashDeleted([deleted('s2')]);
		await untrashDeleted('regular', first);
		assert.deepEqual(
			trashOf('tablodge.trash').map((entry) => entry.id),
			second,
		);
		await untrashDeleted('regular', second);
		assert.deepEqual(trashOf('tablodge.trash'), []);
	});

	test('an empty id list changes nothing', async () => {
		const ids = await trashDeleted([deleted('s1')]);
		await untrashDeleted('regular', []);
		assert.deepEqual(
			trashOf('tablodge.trash').map((entry) => entry.id),
			ids,
		);
	});

	test('untrashDeleted removes from the private trash when the delete was private', async () => {
		setView('private');
		const ids = await trashDeleted([deleted('s1')], 'private');
		setView('regular');
		await untrashDeleted('private', ids);
		assert.deepEqual(trashOf('tablodge.private.trash'), []);
		assert.deepEqual(trashOf('tablodge.trash'), []);
	});

	test('undoing a delete leaves nothing for the trash restore to duplicate', async () => {
		const ids = await trashDeleted([deleted('s1')]);
		await untrashDeleted('regular', ids);
		assert.deepEqual(trashOf('tablodge.trash'), []);
	});
});
