import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vite-plus/test';

const source = readFileSync(
	join(import.meta.dirname, '..', 'src/app/popup.tsx'),
	'utf8',
);

function indexOfOrFail(needle: string) {
	const index = source.indexOf(needle);
	assert.notStrictEqual(index, -1, `${needle} is present`);
	return index;
}

test('the pinned-tabs switch comes before the save actions it modifies', () => {
	const pinned = indexOfOrFail('popup-include-pinned');
	const saveCurrentWindow = indexOfOrFail("'Save current window'");
	assert.ok(
		pinned < saveCurrentWindow,
		'the pinned-tabs switch renders above Save current window',
	);
});

test('the checklist is scrolled into view when it expands', () => {
	assert.match(
		source,
		/const chooseSectionRef = useRef<HTMLElement \| null>\(null\)/,
		'the checklist has a ref',
	);
	assert.match(source, /ref=\{chooseSectionRef\}/, 'the ref is attached');
	assert.match(
		source,
		/scrollIntoView\(\{block: 'nearest'\}\)/,
		'expanding scrolls the checklist into view with block nearest',
	);
	assert.match(
		source,
		/\[chooseOpen, currentTabs\.length\]\);/,
		'the scroll effect reruns when the checklist opens or populates',
	);
});

test('the checklist keeps space below it so the footer never clips it', () => {
	assert.match(source, /className="scroll-mb-3 /);
});
