import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vite-plus/test';

const root = join(import.meta.dirname, '..');
const component = readFileSync(
	join(root, 'src/components/ui/switch.tsx'),
	'utf8',
);
const stylesheet = readFileSync(join(root, 'styles/extension-app.css'), 'utf8');

const TARGET_FLOOR = 24;

function openingTag(element: string) {
	const start = component.indexOf(`<${element}`);
	assert.notStrictEqual(start, -1, `${element} is missing from switch.tsx`);
	const end = component.indexOf('>', start);
	assert.ok(end > start, `${element} has no closing angle bracket`);
	return component.slice(start, end);
}

function tailwindSize(tag: string, prefix: 'h' | 'w') {
	const match = new RegExp(
		String.raw`(?<![\w-])${prefix}-(\d+(?:\.\d+)?)(?![\w-])`,
	).exec(tag);
	assert.ok(match, `no ${prefix}-<n> size class in ${tag.slice(0, 60)}`);
	return Number(match[1]) * 4;
}

test('the switch track is at least the 24px target floor in both directions', () => {
	const track = openingTag('SwitchPrimitives.Root');
	const height = tailwindSize(track, 'h');
	const width = tailwindSize(track, 'w');
	assert.ok(
		height >= TARGET_FLOOR,
		`the switch track is ${height}px tall, below the ${TARGET_FLOOR}px target floor`,
	);
	assert.ok(
		width >= TARGET_FLOOR,
		`the switch track is ${width}px wide, below the ${TARGET_FLOOR}px target floor`,
	);
});

test('the thumb stays inside the track and the checked offset matches it', () => {
	const track = openingTag('SwitchPrimitives.Root');
	const thumb = openingTag('SwitchPrimitives.Thumb');
	const border = Number(
		/(?<![\w-])border-(\d+)(?![\w-])/.exec(track)?.[1] ?? 0,
	);
	const travel =
		tailwindSize(track, 'w') - border * 2 - tailwindSize(thumb, 'w');
	assert.ok(travel > 0, 'the thumb has no room to travel');
	assert.ok(
		tailwindSize(track, 'h') - border * 2 >= tailwindSize(thumb, 'h'),
		'the thumb is taller than the inside of the track',
	);
	const offset = Number(
		/\.tn-switch\[data-state='checked'\]\s*>\s*span\s*\{\s*transform:\s*translateX\((\d+)px\)/.exec(
			stylesheet,
		)?.[1],
	);
	assert.equal(
		offset,
		travel,
		'the checked thumb offset does not match the track and thumb sizes',
	);
});
