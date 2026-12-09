import process from 'node:process';
import {version as MCP_VERSION} from '../package.json';
import {parseMcpConfig} from './config';
import {createMcpServer, serveStdio} from './protocol';
import {createMcpSyncStore} from './sync-store';
import {createMcpTools} from './tools';

async function main() {
	const config = parseMcpConfig(process.env, process.argv.slice(2));
	const syncStore = createMcpSyncStore(config);
	const server = createMcpServer({
		name: 'tablodge-mcp',
		version: MCP_VERSION,
		tools: createMcpTools(syncStore),
	});

	for (const signal of ['SIGINT', 'SIGTERM'] as const) {
		process.on(signal, () => {
			syncStore.stop();
			process.exit(0);
		});
	}

	try {
		await serveStdio(server, process.stdin, process.stdout);
	} finally {
		syncStore.stop();
	}
}

try {
	await main();
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
