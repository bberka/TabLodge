import assert from 'node:assert/strict';
import {beforeEach, test, vi} from 'vite-plus/test';
import type {Store} from '../../extension/src/shared/types';
import {emptyStore} from '../src/library/store-shape';
import {addSession} from '../src/library/session-edits';

const NOW = 1_700_000_000_000;
const snacks: Array<{message: string; run?: () => void}> = [];
const trashed: Array<{library: string | undefined}> = [];
let view: 'regular' | 'private' = 'regular';
let regular: Store;
let priv: Store;

const makeLibrary = (name: string) =>
	addSession(
		emptyStore(NOW),
		{name, urls: ['https://example.test/']},
		's1',
		['t1'],
		NOW,
	);

const currentView = () => (view === 'private' ? 'private' : 'regular');

vi.mock('../src/library/view', () => ({
	isPrivateView: () => view === 'private',
	useView: () => view,
	setView(next: 'regular' | 'private') {
		view = next;
	},
}));
vi.mock('../src/library/library-store', () => ({
	async edit(change: (current: Store) => Store) {
		const name = currentView();
		if (name === 'private') {
			priv = change(priv);
		} else {
			regular = change(regular);
		}
	},
	async editIn(name: 'regular' | 'private', change: (current: Store) => Store) {
		if (name === 'private') {
			priv = change(priv);
		} else {
			regular = change(regular);
		}
	},
	getShownLibrary: () => (view === 'private' ? priv : regular),
}));
vi.mock('../src/library/trash-store', () => ({
	async trashDeleted(_items: unknown, library?: string) {
		trashed.push({library: library ?? currentView()});
		return ['trash-entry'];
	},
	async untrashDeleted(_library: string, _ids: string[]) {},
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
vi.mock('../src/ui/snackbar', () => ({
	showSnack(message: string, action?: {run: () => void}) {
		snacks.push({message, run: action?.run});
	},
}));
vi.mock('../src/ui/action-sheet', () => ({}));
vi.mock('../src/ui/theme', () => ({}));
vi.mock('../src/settings/preferences', () => ({}));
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
vi.mock('../src/library/links', () => ({
	linkToOpen: () => ({url: 'https://example.test/'}),
}));
vi.mock('../../extension/src/shared/sync/shared-pages-client', () => ({
	sharedPageSource: () => undefined,
}));
vi.mock('./session-link-sheets', () => ({}));

const {runSessionAction} =
	await import('../src/screens/sessions/session-actions');

beforeEach(() => {
	snacks.length = 0;
	trashed.length = 0;
	view = 'regular';
	regular = makeLibrary('Regular session');
	priv = makeLibrary('Private session');
});

for (const start of ['private', 'regular'] as const) {
	test(`deleting a session in ${start} and undoing after switching libraries restores it there`, () => {
		checkUndo(start);
	});
}

function checkUndo(start: 'regular' | 'private') {
	view = start;
	const before = start === 'private' ? priv : regular;
	const other = start === 'private' ? regular : priv;
	const session = before.groups.find((group) => group.id === 's1')!;
	runSessionAction('delete', session, {
		folders: before.folders,
		links: {} as never,
		rename() {},
		move() {},
	});
	assert.equal((start === 'private' ? priv : regular).groups.length, 0);
	assert.equal(trashed.at(-1)?.library, start);

	view = start === 'private' ? 'regular' : 'private';
	snacks.at(-1)?.run?.();

	assert.equal((start === 'private' ? priv : regular).groups.length, 1);
	assert.equal(other.groups.length, 1);
	assert.equal(
		(start === 'private' ? priv : regular).groups[0]?.name,
		start === 'private' ? 'Private session' : 'Regular session',
	);
}
