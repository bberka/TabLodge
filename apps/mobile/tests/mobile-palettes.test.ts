import assert from 'node:assert/strict';
import {describe, test} from 'vite-plus/test';
import {contrast, hexRgb} from '../src/ui/glass-colors';
import {PALETTES} from '../src/ui/palettes';

const AA_NORMAL_TEXT = 4.5;
const ERROR_TEXT_SIZE = 13;
const BACKDROPS = ['background', 'surface', 'pressed'] as const;
const DARK_SCHEMES = Object.entries(PALETTES).map(
	([look, schemes]) => [look, schemes.dark] as const,
);

describe('dark danger colour on every look', () => {
	for (const [look, colors] of DARK_SCHEMES) {
		for (const backdrop of BACKDROPS) {
			test(`${look} danger on ${backdrop} reads at AA`, () => {
				const ratio = contrast(hexRgb(colors.danger), hexRgb(colors[backdrop]));
				assert.ok(
					ratio >= AA_NORMAL_TEXT,
					`${look} dark danger on ${backdrop} is ${ratio.toFixed(2)}:1, under ${AA_NORMAL_TEXT}:1 the ${ERROR_TEXT_SIZE} sp error text needs`,
				);
			});
		}
	}
});

describe('dark material danger', () => {
	test('stays off the surface it was reported on', () => {
		const colors = PALETTES.material.dark;
		assert.notEqual(colors.danger, '#e5484d');
		assert.ok(
			contrast(hexRgb(colors.danger), hexRgb(colors.surface)) >= 5.9,
			'the issue measures 4.22:1 on surface and asks for clearance above the floor',
		);
	});
});
