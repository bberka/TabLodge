import assert from 'node:assert/strict';
import {afterEach, beforeEach, test, vi} from 'vite-plus/test';

type ShowEvent = {endCoordinates: {height: number; screenY: number}};

const state = vi.hoisted(() => ({
	focused: null as object | null,
	nativeHeight: 0,
	appActive: undefined as ((active: string) => void) | undefined,
	show: undefined as ((event: ShowEvent) => void) | undefined,
	hide: undefined as (() => void) | undefined,
	insets: [] as Array<() => void>,
	values: [] as Array<{value: number}>,
}));

const insetValue = () => {
	const inset = state.values.at(-1);
	assert.ok(inset);
	return inset.value;
};

vi.mock('react', async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>();
	return {
		...actual,
		useSyncExternalStore(
			subscribe: (listener: () => void) => () => void,
			get: () => unknown,
		) {
			subscribe(() => {});
			return get();
		},
	};
});

vi.mock('react-native', () => ({
	Animated: {
		Value: class {
			value: number;
			constructor(initial: number) {
				this.value = initial;
				state.values.push(this);
			}

			stopAnimation() {}

			setValue(next: number) {
				this.value = next;
			}

			interpolate() {
				return this;
			}
		},
		timing: (value: {value: number}, config: {toValue: number}) => ({
			start(onEnd?: (result: {finished: boolean}) => void) {
				value.value = config.toValue;
				onEnd?.({finished: true});
			},
		}),
	},
	AppState: {
		addEventListener(_name: string, callback: (active: string) => void) {
			state.appActive = callback;
			return {remove() {}};
		},
	},
	Dimensions: {get: () => ({height: 800})},
	Easing: {out: () => (t: number) => t, cubic: (t: number) => t},
	Keyboard: {
		addListener(name: string, callback: (event?: ShowEvent) => void) {
			if (name === 'keyboardDidShow') {
				state.show = (event: ShowEvent) => callback(event);
			}

			if (name === 'keyboardDidHide') {
				state.hide = () => callback();
			}

			return {remove() {}};
		},
	},
	TextInput: {State: {currentlyFocusedInput: () => state.focused}},
}));

vi.mock('../src/ui/motion', () => ({
	motion: (base: number) => Math.round(base * 0.65),
}));

vi.mock('../modules/open-links', () => ({
	nativeKeyboardHeight: () => state.nativeHeight,
	onKeyboardInsetsChange(callback: () => void) {
		state.insets.push(callback);
		return () => {
			state.insets = state.insets.filter((listener) => listener !== callback);
		};
	},
}));

const loadKeyboard = async () => {
	vi.resetModules();
	return import('../src/ui/keyboard');
};

beforeEach(() => {
	state.focused = null;
	state.nativeHeight = 0;
	state.appActive = undefined;
	state.show = undefined;
	state.hide = undefined;
	state.insets = [];
	state.values = [];
});

afterEach(() => {
	vi.restoreAllMocks();
});

test('the drawer follows the keyboard up when it shows', async () => {
	const keyboard = await loadKeyboard();
	assert.equal(keyboard.useKeyboardHeight(), 0);
	state.focused = {};
	state.show?.({endCoordinates: {height: 300, screenY: 500}});
	assert.equal(keyboard.useKeyboardHeight(), 300);
	assert.equal(insetValue(), 300);
});

test('a drawer input that goes away with the keyboard settles on the insets event, with no keyboardDidHide', async () => {
	const keyboard = await loadKeyboard();
	assert.equal(keyboard.useKeyboardHeight(), 0);
	state.focused = {};
	state.show?.({endCoordinates: {height: 300, screenY: 500}});
	assert.equal(keyboard.useKeyboardHeight(), 300);

	state.focused = null;
	state.nativeHeight = 0;
	assert.equal(state.insets.length > 0, true);
	for (const listener of state.insets) {
		listener();
	}

	assert.equal(keyboard.useKeyboardHeight(), 0);
	assert.equal(insetValue(), 0);
});

test('a drawer is not dropped while the keyboard is still up', async () => {
	const keyboard = await loadKeyboard();
	assert.equal(keyboard.useKeyboardHeight(), 0);
	state.focused = {};
	state.show?.({endCoordinates: {height: 300, screenY: 500}});
	assert.equal(keyboard.useKeyboardHeight(), 300);

	state.nativeHeight = 300;
	for (const listener of state.insets) {
		listener();
	}

	assert.equal(keyboard.useKeyboardHeight(), 300);
});

test('becoming the active screen settles a keyboard left behind with no input', async () => {
	const keyboard = await loadKeyboard();
	assert.equal(keyboard.useKeyboardHeight(), 0);
	state.focused = {};
	state.show?.({endCoordinates: {height: 300, screenY: 500}});
	assert.equal(keyboard.useKeyboardHeight(), 300);

	state.focused = null;
	state.nativeHeight = 300;
	state.appActive?.('active');
	assert.equal(keyboard.useKeyboardHeight(), 0);
});

test('the keyboard height is not polled', async () => {
	const spy = vi.spyOn(globalThis, 'setInterval');
	const keyboard = await loadKeyboard();
	keyboard.useKeyboardHeight();
	state.focused = {};
	state.show?.({endCoordinates: {height: 300, screenY: 500}});
	keyboard.useKeyboardHeight();
	assert.equal(spy.mock.calls.length, 0);
});
