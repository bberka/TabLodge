import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vite-plus/test';

const mobile = join(import.meta.dirname, '..');

const sourceFiles = (dir: string): string[] =>
	readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			return sourceFiles(path);
		}

		return path.endsWith('.tsx') ? [path] : [];
	});

test('every Modal counts touch activity for the private auto-lock', () => {
	const modalFiles = sourceFiles(join(mobile, 'src')).filter((file) =>
		/<Modal\b/.test(readFileSync(file, 'utf8')),
	);
	assert.ok(modalFiles.length > 0);
	for (const file of modalFiles) {
		const source = readFileSync(file, 'utf8');
		assert.match(
			source,
			/import \{[^}]*\bmarkActive\b[^}]*\} from '[^']*private\/private-autolock';/,
			file,
		);
		const modal = source.slice(source.indexOf('<Modal'));
		assert.match(modal, /onTouchStart=\{markActive\}/, file);
	}
});
