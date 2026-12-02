import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vite-plus/test';

const popupHtml = readFileSync(
	join(import.meta.dirname, '..', 'shell/popup.html'),
	'utf8',
);
const popupSource = readFileSync(
	join(import.meta.dirname, '..', 'src/app/popup.tsx'),
	'utf8',
);

test('popup.html constrains body to the standard 380px popup width', () => {
	const bodyRule = /body\s*\{([^}]*)\}/.exec(popupHtml)?.[1] ?? '';
	assert.match(bodyRule, /width:\s*380px;/);
	assert.match(bodyRule, /max-width:\s*100%;/);
});

test('popup.tsx wraps PrivateLockGate with the 380px popup width', () => {
	const rootRender = popupSource.slice(popupSource.lastIndexOf('createRoot('));
	assert.match(
		rootRender,
		/<div className="w-\[380px\] max-w-full">\s*<PrivateLockGate>\s*<Popup \/>\s*<\/PrivateLockGate>\s*<\/div>/,
	);
});
