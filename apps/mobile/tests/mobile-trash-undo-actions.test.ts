import assert from 'node:assert/strict';
import {beforeEach, describe, test, vi} from 'vite-plus/test';
import type {Session} from '../../extension/src/shared/types';
import {addBookmark, addColumn} from '../src/library/board-edits';
import {
	addFolder,
	addSession,
	sessionFolders,
} from '../src/library/session-edits';

type Snack = {message: string; run?: () => void | Promise<void>};
const snacks = vi.hoisted(() => [] as Snack[]);

vi.mock('../src/ui/snackbar', () => ({
	showSnack(message: string, action?: Snack) {
		snacks.push({message, run: action?.run});
	},
}));
vi.mock('../src/ui/action-sheet', () => ({}));
vi.mock('../src/ui/theme', () => ({
	useColors: () => ({accent: '', muted: '', teal: '', danger: '', text: ''}),
}));
vi.mock('../src/ui/column-icons', () => ({
	columnGlyph: () => undefined,
	useChipLook: () => () => ({}),
}));
vi.mock('../src/ui/widgets', () => ({
	Button: () => null,
	Chips: () => null,
	Field: () => null,
	IconButton: () => null,
}));
vi.mock('../src/ui/bottom-sheet', () => ({
	BottomSheet: () => null,
	SheetHeader: () => null,
}));
vi.mock('../src/ui/color-picker', () => ({ColorPicker: () => null}));
vi.mock('../src/ui/icon-picker', () => ({IconPicker: () => null}));
vi.mock('react-native', () => ({
	ScrollView: () => null,
	StyleSheet: {create: (value: unknown) => value},
	Text: () => null,
	View: () => null,
	Pressable: () => null,
	FlatList: () => null,
	Animated: {View: () => null},
}));
vi.mock('../src/library/delete-prompt', () => ({
	askBeforeDeleting(_question: unknown, remove: () => void) {
		remove();
	},
}));
vi.mock('../src/library/row-actions', () => ({
	sessionActionLook: () => ({
		icon: 'trash-outline',
		label: 'Delete',
		color: '',
	}),
}));
vi.mock('../src/platform/open-links', () => ({
	openAll() {},
	openLink() {},
}));
vi.mock('../src/screens/transfer/transfer-sheets', () => ({
	openShare() {},
}));
vi.mock('../src/screens/open-in', () => ({
	linkOpenActions: () => [],
	openIn() {},
}));
vi.mock('../src/private/send-to-private', () => ({
	SEND_TO_PRIVATE_LABEL: 'Send to Private',
	async sendToPrivate() {},
}));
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
const {parseTrash} = await import('../src/library/trash');

const trashOf = (key: string) =>
	parseTrash(JSON.parse(memory.get(key) ?? '[]'));

const settle = async () => {
	for (let index = 0; index < 20; index += 1) {
		await new Promise((resolve) => {
			setImmediate(resolve);
		});
	}
};

const restoreFlow = async () => {
	await new Promise((resolve) => {
		setTimeout(resolve, 50);
	});
};

const tab = (id: string) => ({
	id,
	title: `Tab ${id}`,
	url: `https://example.com/${id}`,
	notes: '',
	pinned: false,
	nativeGroup: null,
	savedAt: 1,
	originalIndex: 0,
});

const session = (id: string, folderId = 'f1'): Session => ({
	id,
	name: `Session ${id}`,
	folderId,
	description: '',
	createdAt: 1,
	updatedAt: 1,
	sourceWindowName: '',
	sourceWindowId: null,
	tabs: [tab(`${id}-a`), tab(`${id}-b`)],
});

async function startApp() {
	vi.resetModules();
	const regular = await import('../src/library/library-store');
	const privateLibrary = await import('../src/private/private-library');
	await regular.startLibrary();
	await privateLibrary.startPrivate();
	const {setView} = await import('../src/library/view');
	return {regular, privateLibrary, setView};
}

beforeEach(() => {
	memory.clear();
	snacks.length = 0;
});

describe('Undo of a delete on Android removes its trash entry', () => {
	test('a deleted session restored from Undo leaves no trash entry', async () => {
		const {regular} = await startApp();
		const original = session('s1');
		await regular.editRegular((store) => ({
			...store,
			folders: [{id: 'f1', name: 'Unfiled', createdAt: 1, isDefault: true}],
			groups: [original],
		}));
		const {runSessionAction} =
			await import('../src/screens/sessions/session-actions');
		runSessionAction('delete', original, {
			folders: regular.getLibrary().folders,
			links: {} as never,
			rename() {},
			move() {},
		});
		await settle();
		assert.equal(regular.getLibrary().groups.length, 0);
		assert.equal(trashOf('tablodge.trash').length, 1);

		await snacks.at(-1)?.run?.();
		assert.equal(regular.getLibrary().groups.length, 1);
		assert.deepEqual(trashOf('tablodge.trash'), []);
	});

	test('a session deleted in the private view and undone after switching removes its private trash entry', async () => {
		const {regular, privateLibrary, setView} = await startApp();
		await privateLibrary.setupPrivate({value: '4821'});
		const original = session('s1');
		await privateLibrary.editPrivate((store) => ({
			...store,
			folders: [{id: 'f1', name: 'Unfiled', createdAt: 1, isDefault: true}],
			groups: [original],
		}));
		setView('private');
		const {runSessionAction} =
			await import('../src/screens/sessions/session-actions');
		runSessionAction('delete', original, {
			folders: privateLibrary.getPrivateStore().folders,
			links: {} as never,
			rename() {},
			move() {},
		});
		await restoreFlow();
		assert.equal(privateLibrary.getPrivateStore().groups.length, 0);
		assert.equal(trashOf('tablodge.private.trash').length, 1);
		assert.deepEqual(trashOf('tablodge.trash'), []);

		setView('regular');
		await snacks.at(-1)?.run?.();
		assert.equal(privateLibrary.getPrivateStore().groups.length, 1);
		assert.equal(regular.getLibrary().groups.length, 0);
		assert.deepEqual(trashOf('tablodge.private.trash'), []);
		assert.deepEqual(trashOf('tablodge.trash'), []);
	});

	test('a tab removed from a session and restored leaves no trash entry', async () => {
		const {regular} = await startApp();
		const original = session('s1');
		await regular.editRegular((store) => ({
			...store,
			folders: [{id: 'f1', name: 'Unfiled', createdAt: 1, isDefault: true}],
			groups: [original],
		}));
		const {removeTab} = await import('../src/screens/sessions/session-actions');
		removeTab(original, 's1-b');
		await settle();
		assert.deepEqual(
			regular.getLibrary().groups[0]?.tabs.map((entry) => entry.id),
			['s1-a'],
		);
		assert.equal(trashOf('tablodge.trash').length, 1);

		await snacks.at(-1)?.run?.();
		assert.deepEqual(
			regular.getLibrary().groups[0]?.tabs.map((entry) => entry.id),
			['s1-a', 's1-b'],
		);
		assert.deepEqual(trashOf('tablodge.trash'), []);
	});

	test('a deleted folder restored from Undo leaves no trash entry', async () => {
		const {regular} = await startApp();
		let store = addFolder(
			regular.getLibrary(),
			{name: 'Work', icon: '', color: '', colorSessions: false},
			'work',
			1,
		);
		store = addSession(
			store,
			{name: 'One', urls: ['https://a.test/'], folderId: 'work'},
			's1',
			['t1'],
			1,
		);
		await regular.editRegular(() => store);
		const {folderMenuFor} =
			await import('../src/screens/sessions/folder-chips');
		const menu = folderMenuFor('work', store, sessionFolders(store), {
			sort: 'newest',
			colors: {} as never,
			edit() {},
			removed() {},
		});
		const remove = menu?.actions.find(
			(action) => action.label === 'Delete folder',
		);
		assert.ok(remove);
		remove.onPress();
		await settle();
		assert.equal(
			regular.getLibrary().folders.some((entry) => entry.id === 'work'),
			false,
		);
		assert.equal(trashOf('tablodge.trash').length, 1);

		await snacks.at(-1)?.run?.();
		assert.equal(
			regular.getLibrary().folders.some((entry) => entry.id === 'work'),
			true,
		);
		assert.deepEqual(trashOf('tablodge.trash'), []);
	});

	test('a deleted bookmark column restored from Undo leaves no trash entry', async () => {
		const {regular} = await startApp();
		let store = addColumn(regular.getLibrary(), 'Work', 'work', 1);
		store = addBookmark(
			store,
			{url: 'https://a.test/', title: 'A', columnId: 'work'},
			'b1',
			1,
		);
		await regular.editRegular(() => store);
		const {confirmDeleteColumn} =
			await import('../src/screens/bookmarks/column-sheet');
		confirmDeleteColumn(store, store.bookmarkColumns[0], () => {});
		await settle();
		assert.equal(regular.getLibrary().bookmarkColumns.length, 0);
		assert.equal(trashOf('tablodge.trash').length, 1);

		await snacks.at(-1)?.run?.();
		assert.equal(regular.getLibrary().bookmarkColumns.length, 1);
		assert.deepEqual(trashOf('tablodge.trash'), []);
	});
});
