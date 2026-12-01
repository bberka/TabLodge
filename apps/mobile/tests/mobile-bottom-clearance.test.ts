import assert from 'node:assert/strict';
import {test} from 'vite-plus/test';
import {
	bottomClearance,
	CLEARANCE_MARGIN,
	DOCKED_FAB_GAP,
	FAB_SIZE,
	FAB_STACK_GAP,
	KEYBOARD_DOCK_GAP,
	SELECTION_BAR_HEIGHT,
} from '../src/ui/bottom-clearance';

const BAR_GAP = 12;
const INSET_BOTTOM = 24;
const FULL_BAR_HEIGHT = 64;
const COMPACT_BAR_HEIGHT = 56;
const DOCKED_BAR_SPACE = 76 + INSET_BOTTOM;
const FULL_FLOATING_BAR_SPACE = FULL_BAR_HEIGHT + BAR_GAP * 2 + INSET_BOTTOM;
const COMPACT_FLOATING_BAR_SPACE =
	COMPACT_BAR_HEIGHT + BAR_GAP * 2 + INSET_BOTTOM;

test('clears the stacked floating FAB and tab bar across font scales 1.0 to 2.0', () => {
	const fabTop = INSET_BOTTOM + BAR_GAP + FULL_BAR_HEIGHT * 2 + FAB_STACK_GAP;

	for (const fontScale of [1, 1.3, 1.5, 2]) {
		const clearance = bottomClearance({
			floatingBar: true,
			barSpace: FULL_FLOATING_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight: 0,
			searchOpen: false,
			fontScale,
		});
		assert.equal(clearance, fabTop + Math.ceil(CLEARANCE_MARGIN * fontScale));
		assert.ok(clearance > fabTop);
	}
});

test('clears compact floating tab bar and scales up with fontScale', () => {
	const compactFabTop =
		INSET_BOTTOM + BAR_GAP + COMPACT_BAR_HEIGHT * 2 + FAB_STACK_GAP;
	const atDefault = bottomClearance({
		floatingBar: true,
		barSpace: COMPACT_FLOATING_BAR_SPACE,
		barHeight: COMPACT_BAR_HEIGHT,
		barGap: BAR_GAP,
		insetBottom: INSET_BOTTOM,
		keyboardHeight: 0,
		searchOpen: false,
		fontScale: 1,
	});
	const atLarge = bottomClearance({
		floatingBar: true,
		barSpace: COMPACT_FLOATING_BAR_SPACE,
		barHeight: COMPACT_BAR_HEIGHT,
		barGap: BAR_GAP,
		insetBottom: INSET_BOTTOM,
		keyboardHeight: 0,
		searchOpen: false,
		fontScale: 2,
	});

	assert.equal(atDefault, compactFabTop + CLEARANCE_MARGIN);
	assert.equal(atLarge, compactFabTop + CLEARANCE_MARGIN * 2);
	assert.ok(atLarge > atDefault);
});

test('clears the docked tab bar and FAB when floatingBar is off across font scales 1.0 to 2.0', () => {
	const fabTop = DOCKED_BAR_SPACE + DOCKED_FAB_GAP + FAB_SIZE;

	for (const fontScale of [1, 1.3, 1.5, 2]) {
		const clearance = bottomClearance({
			floatingBar: false,
			barSpace: DOCKED_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight: 0,
			searchOpen: false,
			fontScale,
		});
		assert.equal(clearance, fabTop + Math.ceil(CLEARANCE_MARGIN * fontScale));
		assert.ok(clearance > fabTop);
	}
});

test('clears the search dock and scroll-to-top button when search is open with floatingBar on and off', () => {
	const floatingDockTop = INSET_BOTTOM + BAR_GAP + FAB_SIZE * 2 + FAB_STACK_GAP;
	const dockedDockTop = DOCKED_BAR_SPACE + FAB_SIZE * 2 + FAB_STACK_GAP;

	assert.equal(
		bottomClearance({
			floatingBar: true,
			barSpace: FULL_FLOATING_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight: 0,
			searchOpen: true,
			fontScale: 1.5,
		}),
		floatingDockTop + Math.ceil(CLEARANCE_MARGIN * 1.5),
	);

	assert.equal(
		bottomClearance({
			floatingBar: false,
			barSpace: DOCKED_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight: 0,
			searchOpen: true,
			fontScale: 2,
		}),
		dockedDockTop + CLEARANCE_MARGIN * 2,
	);
});

test('clears the keyboard and search dock when the keyboard is open', () => {
	const keyboardHeight = 320;

	assert.equal(
		bottomClearance({
			floatingBar: true,
			barSpace: FULL_FLOATING_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight,
			searchOpen: true,
			fontScale: 1,
		}),
		keyboardHeight +
			KEYBOARD_DOCK_GAP +
			FAB_SIZE * 2 +
			FAB_STACK_GAP +
			CLEARANCE_MARGIN,
	);

	assert.equal(
		bottomClearance({
			floatingBar: false,
			barSpace: DOCKED_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight,
			searchOpen: true,
			fontScale: 1,
		}),
		keyboardHeight + FAB_SIZE * 2 + FAB_STACK_GAP + CLEARANCE_MARGIN,
	);
});

test('clamps fontScale below 1.0 and reserves selection bar height when selecting', () => {
	const fabTop = DOCKED_BAR_SPACE + DOCKED_FAB_GAP + FAB_SIZE;
	assert.equal(
		bottomClearance({
			floatingBar: false,
			barSpace: DOCKED_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight: 0,
			searchOpen: false,
			fontScale: 0.85,
		}),
		fabTop + CLEARANCE_MARGIN,
	);

	assert.equal(
		bottomClearance({
			floatingBar: true,
			barSpace: FULL_FLOATING_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight: 0,
			searchOpen: false,
			selecting: true,
			fontScale: 2,
		}),
		SELECTION_BAR_HEIGHT + INSET_BOTTOM + CLEARANCE_MARGIN * 2,
	);
});

test('uses the larger clearance when selecting while search is open', () => {
	const selectionClearance =
		SELECTION_BAR_HEIGHT + INSET_BOTTOM + CLEARANCE_MARGIN;
	const floatingSearchClearance =
		INSET_BOTTOM + BAR_GAP + FAB_SIZE * 2 + FAB_STACK_GAP + CLEARANCE_MARGIN;
	const dockedSearchClearance =
		DOCKED_BAR_SPACE + FAB_SIZE * 2 + FAB_STACK_GAP + CLEARANCE_MARGIN;

	assert.equal(
		bottomClearance({
			floatingBar: true,
			barSpace: FULL_FLOATING_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight: 0,
			searchOpen: true,
			selecting: true,
			fontScale: 1,
		}),
		Math.max(selectionClearance, floatingSearchClearance),
	);

	assert.equal(
		bottomClearance({
			floatingBar: false,
			barSpace: DOCKED_BAR_SPACE,
			barHeight: FULL_BAR_HEIGHT,
			barGap: BAR_GAP,
			insetBottom: INSET_BOTTOM,
			keyboardHeight: 0,
			searchOpen: true,
			selecting: true,
			fontScale: 1,
		}),
		Math.max(selectionClearance, dockedSearchClearance),
	);
});
