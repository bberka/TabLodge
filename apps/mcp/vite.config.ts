import {defineConfig} from 'vite-plus';

export default defineConfig({
	build: {
		ssr: 'src/cli.ts',
		outDir: 'dist',
		target: 'node24',
		emptyOutDir: true,
		rollupOptions: {
			output: {
				entryFileNames: 'cli.js',
				banner: '#!/usr/bin/env node',
			},
		},
	},
	ssr: {noExternal: true},
});
