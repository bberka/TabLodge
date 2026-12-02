import {describe, expect, it} from 'vite-plus/test';
import {
	BAR_HEIGHT,
	DOCKED_HEIGHT,
	effectiveTabLabelScale,
	MAX_TAB_LABEL_FONT_SCALE,
	PILL_HEIGHT,
	tabBarMetrics,
} from '../src/ui/tab-bar-layout';

describe('tabBarMetrics', () => {
	it('keeps baseline dimensions at default and smaller font scales', () => {
		expect(tabBarMetrics(false, 1)).toEqual({
			baseLabelHeight: 16,
			labelHeight: 16,
			floatingHeight: BAR_HEIGHT,
			dockedHeight: DOCKED_HEIGHT,
			pillHeight: PILL_HEIGHT,
		});
		expect(tabBarMetrics(true, 0.85)).toEqual({
			baseLabelHeight: 14,
			labelHeight: 14,
			floatingHeight: BAR_HEIGHT,
			dockedHeight: DOCKED_HEIGHT,
			pillHeight: PILL_HEIGHT,
		});
	});

	it('grows label, bar, and active pill heights with font scale', () => {
		const at130 = tabBarMetrics(false, 1.3);
		expect(at130.labelHeight).toBe(21);
		expect(at130.floatingHeight).toBe(BAR_HEIGHT + 5);
		expect(at130.dockedHeight).toBe(DOCKED_HEIGHT + 5);
		expect(at130.pillHeight).toBe(PILL_HEIGHT + 5);

		const at150 = tabBarMetrics(false, 1.5);
		expect(at150.labelHeight).toBe(24);
		expect(at150.floatingHeight).toBe(BAR_HEIGHT + 8);
		expect(at150.dockedHeight).toBe(DOCKED_HEIGHT + 8);
		expect(at150.pillHeight).toBe(PILL_HEIGHT + 8);

		const iosAt150 = tabBarMetrics(true, 1.5);
		expect(iosAt150.labelHeight).toBe(21);
		expect(iosAt150.floatingHeight).toBe(BAR_HEIGHT + 7);
		expect(iosAt150.dockedHeight).toBe(DOCKED_HEIGHT + 7);
		expect(iosAt150.pillHeight).toBe(PILL_HEIGHT + 7);
	});

	it('clamps scaling at MAX_TAB_LABEL_FONT_SCALE (>= 1.5) for 2.0x system font', () => {
		expect(MAX_TAB_LABEL_FONT_SCALE).toBeGreaterThanOrEqual(1.5);
		expect(effectiveTabLabelScale(2)).toBe(MAX_TAB_LABEL_FONT_SCALE);
		expect(tabBarMetrics(false, 2)).toEqual(
			tabBarMetrics(false, MAX_TAB_LABEL_FONT_SCALE),
		);
	});
});
