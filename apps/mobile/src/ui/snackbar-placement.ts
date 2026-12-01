import type {Preferences} from '../settings/preferences';

const EDGE_GAP = 8;

const SLIDE = 24;

export type SnackbarRoom = {
	insetTop: number;
	barSpace: number;
	buttonsRoom: number;
};

export type SnackbarPlacement = {
	edge: {top: number} | {bottom: number};
	slideFrom: number;
};

export function snackbarPlacement(
	position: Preferences['messagePosition'],
	{insetTop, barSpace, buttonsRoom}: SnackbarRoom,
): SnackbarPlacement {
	return position === 'top'
		? {edge: {top: insetTop + EDGE_GAP}, slideFrom: -SLIDE}
		: {edge: {bottom: barSpace + buttonsRoom + EDGE_GAP}, slideFrom: SLIDE};
}
