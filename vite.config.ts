import {defineConfig} from 'vite-plus';
import {alias} from './apps/extension/scripts/vite-shared.ts';

export default defineConfig({
	resolve: {alias},
	test: {
		include: ['apps/*/tests/**/*.test.ts', 'scripts/**/*.test.ts'],
		environment: 'node',
	},
	staged: {
		'*.{ts,tsx,js,mjs,cjs}': 'xo',
		'package.json': 'xo',
	},
});
