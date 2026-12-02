export const BAR_HEIGHT = 64;
export const DOCKED_HEIGHT = 76;
export const PILL_HEIGHT = 56;
export const COMPACT_HEIGHT = 56;
export const MAX_TAB_LABEL_FONT_SCALE = 1.5;

export function effectiveTabLabelScale(fontScale: number): number {
	return Math.min(Math.max(1, fontScale), MAX_TAB_LABEL_FONT_SCALE);
}

export type TabBarMetrics = {
	baseLabelHeight: number;
	labelHeight: number;
	floatingHeight: number;
	dockedHeight: number;
	pillHeight: number;
};

export function tabBarMetrics(ios: boolean, fontScale: number): TabBarMetrics {
	const baseLabelHeight = ios ? 14 : 16;
	const scale = effectiveTabLabelScale(fontScale);
	const labelHeight = Math.ceil(baseLabelHeight * scale);
	const extraLabel = labelHeight - baseLabelHeight;
	return {
		baseLabelHeight,
		labelHeight,
		floatingHeight: BAR_HEIGHT + extraLabel,
		dockedHeight: DOCKED_HEIGHT + extraLabel,
		pillHeight: PILL_HEIGHT + extraLabel,
	};
}
