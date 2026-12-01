const light = {
	background: '#faf9f7',
	surface: '#ffffff',
	pressed: '#efedf5',
	text: '#1c1b22',
	muted: '#5f5d6b',
	border: '#dcd9e3',
	accent: '#5043c4',
	accentSoft: '#e8e5fb',
	onAccent: '#ffffff',
	danger: '#b3261e',
	ok: '#1f7a45',
	warn: '#8a5a00',
	info: '#1d5fbf',
	teal: '#0b7a75',
};

export type Colors = typeof light;
export type Scheme = 'light' | 'dark';
export type LookName = 'material' | 'ios';

const darkMaterial: Colors = {
	background: '#16151b',
	surface: '#1f1e26',
	pressed: '#2b2a35',
	text: '#f1f0f5',
	muted: '#a9a6b6',
	border: '#383643',
	accent: '#a99fff',
	accentSoft: '#2f2b52',
	onAccent: '#16151b',
	danger: '#ff6b70',
	ok: '#7fd9a0',
	warn: '#f0c36d',
	info: '#7db4ff',
	teal: '#5fd3c8',
};

const iosLight: Colors = {
	background: '#f2f2f7',
	surface: '#ffffff',
	pressed: '#e5e5ea',
	text: '#000000',
	muted: '#6c6c70',
	border: '#c6c6c8',
	accent: '#007aff',
	accentSoft: '#e5f0ff',
	onAccent: '#ffffff',
	danger: '#ff3b30',
	ok: '#248a3d',
	warn: '#b25000',
	info: '#0a60c8',
	teal: '#0a7d73',
};

const iosDark: Colors = {
	background: '#000000',
	surface: '#1c1c1e',
	pressed: '#2c2c2e',
	text: '#ffffff',
	muted: '#98989f',
	border: '#38383a',
	accent: '#0a84ff',
	accentSoft: '#0a2a4d',
	onAccent: '#ffffff',
	danger: '#ff6b70',
	ok: '#32d74b',
	warn: '#ff9f0a',
	info: '#64a8ff',
	teal: '#40d0c4',
};

export const PALETTES: Record<LookName, Record<Scheme, Colors>> = {
	material: {light, dark: darkMaterial},
	ios: {light: iosLight, dark: iosDark},
};

export function palette(look: LookName, dark: boolean): Colors {
	return PALETTES[look][dark ? 'dark' : 'light'];
}
