import {useMemo} from 'react';
import {useColorScheme} from 'react-native';
import {systemAccent} from '../../modules/open-links';
import {resolveLook, usePreferences} from '../settings/preferences';
import {resolveAccent} from './accent';
import {type Colors, palette} from './palettes';

export type {Colors} from './palettes';

const system = systemAccent();

export const useColors = (): Colors => {
	const dark = useColorScheme() === 'dark';
	const {look: choice, accent} = usePreferences();
	const look = resolveLook(choice);
	return useMemo(() => {
		const base = palette(look, dark);
		const chosen = resolveAccent(
			accent,
			dark ? 'dark' : 'light',
			look === 'ios',
			base.background,
			base.surface,
			system,
		);
		return chosen ? {...base, ...chosen} : base;
	}, [look, accent, dark]);
};

type Shape = {
	ios: boolean;
	buttonRadius: number;
	buttonHeight: number;
	fieldRadius: number;
	cardRadius: number;
	sheetRadius: number;
	chipRadius: number;
	titleSize: number;
	barGap: number;
};

const materialShape: Shape = {
	ios: false,
	buttonRadius: 24,
	buttonHeight: 48,
	fieldRadius: 12,
	cardRadius: 16,
	sheetRadius: 28,
	chipRadius: 20,
	titleSize: 28,
	barGap: 12,
};

const iosShape: Shape = {
	ios: true,
	buttonRadius: 12,
	buttonHeight: 50,
	fieldRadius: 10,
	cardRadius: 12,
	sheetRadius: 14,
	chipRadius: 9,
	titleSize: 34,
	barGap: 12,
};

const SHAPES = {material: materialShape, ios: iosShape};

export const useShape = (): Shape => SHAPES[resolveLook(usePreferences().look)];

export const TARGET = 48;

const AVATAR_HUES = [262, 200, 150, 30, 340, 90, 220, 10];

export function avatarColor(host: string, scheme: 'light' | 'dark'): string {
	let hash = 0;
	for (const char of host) {
		hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 997;
	}

	const hue = AVATAR_HUES[hash % AVATAR_HUES.length];
	return scheme === 'dark' ? `hsl(${hue} 45% 38%)` : `hsl(${hue} 55% 42%)`;
}

export function soften(color: string): string {
	return color.startsWith('#')
		? `${color}26`
		: color.replace(/^hsl\((\d+) (\d+)% (\d+)%\)$/, 'hsla($1, $2%, $3%, 0.18)');
}

export function readableOn(color: string): string {
	const hsl = /^hsl\(\d+ \d+% (\d+)%\)$/.exec(color);
	const bright = hsl
		? Number(hsl[1]) > 60
		: color.startsWith('#') && luminance(color) > 0.4;
	return bright ? '#1b1b1f' : '#ffffff';
}

function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return channel <= 0.03928
			? channel / 12.92
			: ((channel + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export {BAR_HEIGHT} from './tab-bar-layout';
