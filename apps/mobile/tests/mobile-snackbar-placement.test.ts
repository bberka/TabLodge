import assert from 'node:assert/strict';
import {describe, test} from 'vite-plus/test';
import {snackbarPlacement} from '../src/ui/snackbar-placement';

const ROOM_FOR_BUTTONS = 76;

const floatingBar = {insetTop: 24, barSpace: 64 + 12 * 2 + 24, buttonsRoom: 76};
const dockedBar = {insetTop: 24, barSpace: 76 + 24, buttonsRoom: 76};

describe('where the snackbar sits', () => {
	test('the bottom message sits above the tab bar and the buttons over it', () => {
		for (const room of [floatingBar, dockedBar]) {
			const {edge} = snackbarPlacement('bottom', room);
			assert.deepEqual(edge, {
				bottom: room.barSpace + ROOM_FOR_BUTTONS + 8,
			});
			const bottom = 'bottom' in edge ? edge.bottom : 0;
			assert.ok(
				bottom > room.barSpace + ROOM_FOR_BUTTONS,
				'A bottom message covers the tab bar or the buttons over it, so its Undo is not tappable.',
			);
		}
	});

	test('the bottom message slides up into place and the top one down', () => {
		assert.equal(snackbarPlacement('bottom', floatingBar).slideFrom, 24);
		assert.equal(snackbarPlacement('top', floatingBar).slideFrom, -24);
	});

	test('the top message keeps the safe area clear', () => {
		assert.deepEqual(snackbarPlacement('top', floatingBar).edge, {top: 32});
		assert.deepEqual(
			snackbarPlacement('top', {...dockedBar, insetTop: 0}).edge,
			{
				top: 8,
			},
		);
	});
});
