export const FAB_SIZE = 52;
export const FAB_STACK_GAP = 12;
export const DOCKED_FAB_GAP = 16;
export const KEYBOARD_DOCK_GAP = 8;
export const SELECTION_BAR_HEIGHT = 72;
export const CLEARANCE_MARGIN = 20;

export type BottomClearanceInput = {
	floatingBar: boolean;
	barSpace: number;
	barHeight: number;
	barGap: number;
	insetBottom: number;
	keyboardHeight: number;
	searchOpen: boolean;
	selecting?: boolean;
	fontScale: number;
};

export function bottomClearance({
	floatingBar,
	barSpace,
	barHeight,
	barGap,
	insetBottom,
	keyboardHeight,
	searchOpen,
	selecting = false,
	fontScale,
}: BottomClearanceInput): number {
	const margin = Math.ceil(CLEARANCE_MARGIN * Math.max(1, fontScale));
	const selectionClearance = SELECTION_BAR_HEIGHT + insetBottom + margin;

	if (searchOpen) {
		const dockBottom =
			keyboardHeight > 0
				? keyboardHeight + (floatingBar ? KEYBOARD_DOCK_GAP : 0)
				: floatingBar
					? insetBottom + barGap
					: barSpace;
		const searchClearance = dockBottom + FAB_SIZE * 2 + FAB_STACK_GAP + margin;
		return selecting
			? Math.max(selectionClearance, searchClearance)
			: searchClearance;
	}

	if (selecting) {
		return selectionClearance;
	}

	const floatingStackTop = insetBottom + barGap + barHeight * 2 + FAB_STACK_GAP;

	if (keyboardHeight > 0) {
		const overlayTop = floatingBar
			? Math.max(keyboardHeight, floatingStackTop)
			: keyboardHeight + DOCKED_FAB_GAP + FAB_SIZE;
		return overlayTop + margin;
	}

	const overlayTop = floatingBar
		? Math.max(barSpace, floatingStackTop)
		: barSpace + DOCKED_FAB_GAP + FAB_SIZE;
	return overlayTop + margin;
}
