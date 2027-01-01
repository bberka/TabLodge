import assert from 'node:assert/strict';
import {afterEach, beforeEach, describe, test, vi} from 'vite-plus/test';
import type * as PhoneModule from '../src/private/private-library';
import {SYNC_CONFIG_KEY} from '../../extension/src/shared/sync/client';
import {
	connectGlobals,
	makeServer,
	TOKEN,
	URL_BASE,
	type Server,
} from './support/world';

type Phone = typeof PhoneModule;

type Asked = {
	title: string;
	message: string;
	label: string;
	destructive?: boolean;
	confirm: () => void;
};

const asked = vi.hoisted(() => [] as Asked[]);
const notices = vi.hoisted(() => [] as Array<{title: string; message: string}>);

vi.mock('react-native', () => ({
	StyleSheet: {create: <T>(styles: T) => styles},
	Text: () => null,
	View: () => null,
}));
vi.mock('../src/ui/bottom-sheet', () => ({BottomSheet: () => null}));
vi.mock('../src/ui/dialog', () => ({
	confirm(
		title: string,
		message: string,
		action: {label: string; destructive?: boolean},
		onConfirm: () => void,
	) {
		asked.push({
			title,
			message,
			label: action.label,
			destructive: action.destructive,
			confirm: onConfirm,
		});
	},
	notify(title: string, message: string) {
		notices.push({title, message});
	},
}));
vi.mock('../src/ui/snackbar', () => ({showSnack() {}}));
vi.mock('../src/ui/theme', () => ({
	useColors: () => ({}),
	useShape: () => ({}),
}));
vi.mock('../src/ui/widgets', () => ({
	Button: () => null,
	Field: () => null,
	Icon: () => null,
	IconButton: () => null,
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

const {memory, holds} = await import('./support/memory-storage');
const {prefs} = await import('./support/fake-preferences');

const PASSWORD = {value: 'correct horse battery'};
const BASE =
	'Erasing deletes the private library from this phone, with its password, and asks for a new one.';
const NO_SERVER = `${BASE} This cannot be undone.`;
const CONFIRMED = `${BASE} Your server keeps its copy.`;
const MAY_HAVE_COPY = `${BASE} Your server may have a copy; check it before erasing.`;

let server: Server;
let phone: Phone | undefined;

async function startPhone() {
	vi.resetModules();
	const started = await import('../src/private/private-library');
	phone = started;
	await started.startPrivate();
	return started;
}

async function connectPhone(current: Phone) {
	memory.set(SYNC_CONFIG_KEY, JSON.stringify({url: URL_BASE, token: TOKEN}));
	await current.reconnectPrivate();
}

beforeEach(() => {
	memory.clear();
	holds.read.clear();
	holds.write.clear();
	asked.length = 0;
	notices.length = 0;
	server = makeServer();
	connectGlobals(server);
	prefs.syncPrivate = true;
	vi.stubGlobal('__DEV__', false);
});

afterEach(async () => {
	await new Promise((resolve) => {
		setTimeout(resolve, 80);
	});
	prefs.syncPrivate = false;
	await phone?.applyPrivateSyncSetting();
	phone = undefined;
	prefs.syncPrivate = true;
});

describe('confirming a private erase', () => {
	test('no server warns that erasing cannot be undone', async () => {
		const started = await startPhone();
		await started.setupPrivate(PASSWORD);
		await started.lockPrivate();
		const sheets = await import('../src/private/private-sheets');
		const working: boolean[] = [];

		await sheets.confirmErase(undefined, (value) => {
			working.push(value);
		});

		assert.deepEqual(working, [true, false]);
		assert.equal(asked.length, 1);
		assert.equal(asked[0]?.title, 'Erase the private library from this phone?');
		assert.equal(asked[0]?.message, NO_SERVER);
		assert.equal(asked[0]?.label, 'Erase');
		assert.equal(asked[0]?.destructive, true);
	});

	test('a confirmed server copy promises the server keeps it', async () => {
		const started = await startPhone();
		await connectPhone(started);
		await started.setupPrivate(PASSWORD);
		await started.syncPrivate();
		await started.lockPrivate();
		const sheets = await import('../src/private/private-sheets');

		await sheets.confirmErase();

		assert.equal(asked.length, 1);
		assert.equal(asked[0]?.message, CONFIRMED);
	});

	test('shows loading while the server copy is checked, then asks', async () => {
		const started = await startPhone();
		await connectPhone(started);
		await started.setupPrivate(PASSWORD);
		await started.syncPrivate();
		await started.lockPrivate();
		const sheets = await import('../src/private/private-sheets');
		const gate = Promise.withResolvers<void>();
		holds.read.set(SYNC_CONFIG_KEY, gate.promise);
		const working: boolean[] = [];

		const asking = sheets.confirmErase(undefined, (value) => {
			working.push(value);
		});
		assert.deepEqual(working, [true]);
		assert.equal(asked.length, 0);

		gate.resolve();
		await asking;
		assert.deepEqual(working, [true, false]);
		assert.equal(asked.length, 1);
		assert.equal(asked[0]?.message, CONFIRMED);
	});

	test('a failed server copy check hedges instead of blocking the erase', async () => {
		const started = await startPhone();
		await connectPhone(started);
		await started.setupPrivate(PASSWORD);
		await started.syncPrivate();
		await started.lockPrivate();
		const sheets = await import('../src/private/private-sheets');
		const gate = Promise.withResolvers<void>();
		holds.read.set(SYNC_CONFIG_KEY, gate.promise);
		const working: boolean[] = [];

		const asking = sheets.confirmErase(undefined, (value) => {
			working.push(value);
		});
		assert.deepEqual(working, [true]);
		assert.equal(asked.length, 0);

		gate.reject(new Error('read failed'));
		await asking;
		assert.deepEqual(working, [true, false]);
		assert.equal(asked.length, 1);
		assert.equal(asked[0]?.message, MAY_HAVE_COPY);
	});
});
