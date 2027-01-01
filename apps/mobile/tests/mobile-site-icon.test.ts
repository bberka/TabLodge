import assert from 'node:assert/strict';
import {beforeEach, describe, test, vi} from 'vite-plus/test';

type Sync = {connected: boolean; url: string | null};
type Config = {url?: unknown; token?: unknown};
type Slot = {
	value?: unknown;
	initialized?: boolean;
	deps?: unknown[];
	cleanup?: () => void;
	pending?: () => void | (() => void);
};
type Element = {
	type: string | ((props: Record<string, unknown>) => unknown);
	props: Record<string, unknown>;
};

const state = vi.hoisted(() => {
	const status: Sync = {connected: true, url: 'https://sync.example.test'};
	const config: Config = {
		url: 'https://sync.example.test',
		token: 'token-one',
	};
	return {
		status,
		siteIcons: 'server',
		config,
		current: undefined as
			{slots: Array<Slot | undefined>; dirty: boolean} | undefined,
		cursor: 0,
	};
});

vi.mock('react', () => ({
	useState(initial: unknown) {
		const instance = state.current;
		assert.ok(instance);
		const index = state.cursor++;
		const slot = instance.slots[index] ?? {};
		instance.slots[index] = slot;
		if (!slot.initialized) {
			slot.value = initial;
			slot.initialized = true;
		}

		const update = (next: unknown) => {
			if (typeof next === 'function') {
				const produce = next as (value: unknown) => unknown;
				slot.value = produce(slot.value);
			} else {
				slot.value = next;
			}

			instance.dirty = true;
		};

		return [slot.value, update];
	},
	useEffect(effect: () => void | (() => void), deps: unknown[]) {
		const instance = state.current;
		assert.ok(instance);
		const index = state.cursor++;
		const slot = instance.slots[index] ?? {};
		instance.slots[index] = slot;
		if (
			slot.deps &&
			deps.every((value, position) => Object.is(value, slot.deps?.[position]))
		) {
			return;
		}

		slot.deps = deps;
		slot.pending = effect;
	},
}));

vi.mock('react-native', () => ({
	Image: 'Image',
	StyleSheet: {create: (styles: Record<string, unknown>) => styles},
	View: 'View',
}));

vi.mock('../src/library/link-preview', () => ({USER_AGENT: 'test-agent'}));

vi.mock('../src/library/library-store', () => ({
	useSyncStatus: () => state.status,
}));

vi.mock('../src/library/use-link-settings', () => ({
	useLinkSettings: () => ({siteIcons: state.siteIcons}),
}));

vi.mock('../src/platform/storage', () => ({
	readJson() {
		return Promise.resolve({...state.config});
	},
}));

vi.mock('../src/ui/widgets', () => ({Avatar: () => null}));

const {SiteIcon} = await import('../src/ui/site-icon');

const iconElement = (host = 'example.com', always = false): Element => ({
	type: SiteIcon as Element['type'],
	props: {host, always},
});

const resolve = (node: unknown): unknown => {
	if (Array.isArray(node)) {
		return node.map((item) => resolve(item));
	}

	if (!node || typeof node !== 'object') {
		return node;
	}

	const element = node as Element;
	if (typeof element.type !== 'function') {
		return element;
	}

	state.cursor = 0;
	return resolve(element.type(element.props));
};

const sourceOf = (node: unknown): unknown => {
	if (!node || typeof node !== 'object') {
		return undefined;
	}

	if (Array.isArray(node)) {
		for (const child of node) {
			const found = sourceOf(child);
			if (found !== undefined) {
				return found;
			}
		}

		return undefined;
	}

	const element = node as {
		type?: unknown;
		props?: {children?: unknown; source?: unknown};
	};
	return element.type === 'Image'
		? element.props?.source
		: sourceOf(element.props?.children);
};

const tick = async () => {
	await new Promise((done) => {
		setImmediate(done);
	});
};

async function mount(host = 'example.com', always = false) {
	const instance = {slots: [] as Array<Slot | undefined>, dirty: false};
	state.current = instance;
	let tree = resolve(iconElement(host, always));

	async function settle() {
		instance.dirty = false;
		for (let pass = 0; pass < 10; pass += 1) {
			let changed = instance.dirty;
			instance.dirty = false;
			for (const slot of instance.slots) {
				if (!slot?.pending) {
					continue;
				}

				const effect = slot.pending;
				slot.pending = undefined;
				slot.cleanup?.();
				const cleanup = effect();
				slot.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
				changed = true;
			}

			await tick();
			const before = sourceOf(tree);
			tree = resolve(iconElement(host, always));
			const pending = instance.slots.some((slot) => slot?.pending);
			if (
				!changed &&
				!pending &&
				!instance.dirty &&
				before === sourceOf(tree)
			) {
				return;
			}
		}
	}

	await settle();
	return {
		get source() {
			return sourceOf(tree);
		},
		async rerender() {
			await settle();
		},
		unmount() {
			for (const slot of instance.slots) {
				if (!slot) {
					continue;
				}

				slot.cleanup?.();
				slot.cleanup = undefined;
				slot.deps = undefined;
			}
		},
	};
}

beforeEach(() => {
	state.current = undefined;
	state.status = {connected: true, url: 'https://sync.example.test'};
	state.siteIcons = 'server';
	state.config = {url: 'https://sync.example.test', token: 'token-one'};
});

describe('site icon tokens', () => {
	test('reads the token fresh on each mount', async () => {
		const first = await mount();
		assert.deepEqual(first.source, {
			uri: 'https://sync.example.test/v1/icon?host=example.com',
			headers: {Authorization: 'Bearer token-one'},
		});
		first.unmount();
		state.config = {url: 'https://sync.example.test', token: 'token-two'};
		const second = await mount();
		assert.deepEqual(second.source, {
			uri: 'https://sync.example.test/v1/icon?host=example.com',
			headers: {Authorization: 'Bearer token-two'},
		});
		second.unmount();
	});

	test('forgets the token when the server disconnects', async () => {
		const mounted = await mount();
		assert.ok(mounted.source);
		state.status = {connected: false, url: null};
		await mounted.rerender();
		assert.equal(mounted.source, undefined);
		mounted.unmount();
	});

	test('drops the token on disconnect and reads the new one after reconnect', async () => {
		const mounted = await mount();
		assert.deepEqual(mounted.source, {
			uri: 'https://sync.example.test/v1/icon?host=example.com',
			headers: {Authorization: 'Bearer token-one'},
		});
		state.status = {connected: false, url: null};
		await mounted.rerender();
		assert.equal(mounted.source, undefined);
		state.config = {url: 'https://sync.example.test', token: 'token-two'};
		state.status = {connected: true, url: 'https://sync.example.test'};
		await mounted.rerender();
		assert.deepEqual(mounted.source, {
			uri: 'https://sync.example.test/v1/icon?host=example.com',
			headers: {Authorization: 'Bearer token-two'},
		});
		mounted.unmount();
	});

	test('never sends a stored token to a different server address', async () => {
		state.status = {connected: true, url: 'https://other.example.test'};
		const other = await mount();
		assert.equal(other.source, undefined);
		other.unmount();
	});
});
