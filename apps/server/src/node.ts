import {mkdirSync} from 'node:fs';
import {lookup} from 'node:dns/promises';
import {join} from 'node:path';
import process from 'node:process';
import {serve} from '@hono/node-server';
import {Hono} from 'hono';
import {createNodeWebSocket} from '@hono/node-ws';
import type {WSContext} from 'hono/ws';
import {
	createApi,
	DEFAULT_LIMITS,
	MIN_TOKEN_LENGTH,
	PRIVATE_PREFIX,
} from './api';
import {
	cursorMessage,
	isAuthMessage,
	LIVE_AUTH_TIMEOUT_MS,
	LIVE_MAX_SOCKETS,
	LIVE_PATH,
	LIVE_PING,
	LIVE_PONG,
	LIVE_UNAUTHORIZED,
	readyMessage,
} from './live';
import {fileCopyStore} from './copy-store';
import {sqlite} from './node-sqlite';
import {fetchPageCopy} from './page-copy-extract';
import {SqlChangeLog} from './sql-change-log';
import {SqlPageStore} from './shared-pages';
import {runTransfer} from './transfer';

async function resolveAddresses(host: string) {
	const found = await lookup(host, {all: true});
	return found.map(({address}) => address);
}

function positive(name: string, fallback: number): number {
	const raw = process.env[name];
	const value = raw === undefined ? fallback : Number(raw);
	if (!Number.isSafeInteger(value) || value < 1) {
		throw new Error(`${name} must be a positive whole number`);
	}

	return value;
}

function startServer() {
	const token = process.env.TABLODGE_SYNC_TOKEN ?? '';
	if (token.length < MIN_TOKEN_LENGTH) {
		console.error(
			`TABLODGE_SYNC_TOKEN must be set to at least ${MIN_TOKEN_LENGTH} characters. Generate one with: openssl rand -base64 32`,
		);
		process.exit(1);
	}

	const dataDirectory = process.env.DATA_DIR ?? 'data';
	mkdirSync(dataDirectory, {recursive: true});
	const limits = {
		maxRecords: positive('MAX_RECORDS', DEFAULT_LIMITS.maxRecords),
		retentionDays: positive('RETENTION_DAYS', DEFAULT_LIMITS.retentionDays),
		requestsPerMinute: positive(
			'RATE_LIMIT_PER_MINUTE',
			DEFAULT_LIMITS.requestsPerMinute,
		),
		maxCopyBytes: positive('MAX_COPY_BYTES', DEFAULT_LIMITS.maxCopyBytes),
		maxCopiesBytes: positive('MAX_COPIES_BYTES', DEFAULT_LIMITS.maxCopiesBytes),
	};
	const waiting = new Map<WSContext, ReturnType<typeof setTimeout>>();
	let openSockets = 0;

	const space = (file: string, withPages: boolean) => {
		const sql = sqlite(join(dataDirectory, file));
		const log = new SqlChangeLog(sql);
		const pages = withPages ? new SqlPageStore(sql) : undefined;
		const copies = withPages
			? fileCopyStore(join(dataDirectory, 'copies'), {
					maxCopyBytes: limits.maxCopyBytes,
					maxCopiesBytes: limits.maxCopiesBytes,
				})
			: undefined;
		const sockets = new Set<WSContext>();
		const api = createApi({
			token,
			compress: true,
			preview: {resolve: resolveAddresses},
			log: () => log,
			pages: pages && (() => pages),
			copies: copies && (() => copies),
			fetchCopy: copies && ((url, now) => fetchPageCopy(url, now)),
			limits,
			onApplied(cursor) {
				for (const socket of sockets) {
					socket.send(cursorMessage(cursor));
				}
			},
		});
		return {log, sockets, api};
	};

	const main = space('library.db', true);
	let privateSpace: ReturnType<typeof space> | undefined;
	const privateLibrary = () => {
		privateSpace ??= space('private.db', false);
		return privateSpace;
	};

	const app = new Hono();
	const {injectWebSocket, upgradeWebSocket} = createNodeWebSocket({app});
	const live = (library: () => ReturnType<typeof space>) =>
		upgradeWebSocket(() => ({
			onOpen(_event, socket) {
				openSockets += 1;
				if (openSockets > LIVE_MAX_SOCKETS) {
					socket.close(1013, 'too many connections');
					return;
				}

				waiting.set(
					socket,
					setTimeout(() => {
						socket.close(LIVE_UNAUTHORIZED, 'unauthorized');
					}, LIVE_AUTH_TIMEOUT_MS),
				);
			},
			onMessage(event, socket) {
				const {log, sockets} = library();
				if (event.data === LIVE_PING) {
					socket.send(LIVE_PONG);
					// eslint-disable-next-line no-empty -- authenticated devices have nothing else to say
				} else if (sockets.has(socket)) {
				} else if (isAuthMessage(event.data, token)) {
					clearTimeout(waiting.get(socket));
					waiting.delete(socket);
					sockets.add(socket);
					socket.send(readyMessage(log.cursor));
				} else {
					socket.close(LIVE_UNAUTHORIZED, 'unauthorized');
				}
			},
			onClose(_event, socket) {
				openSockets -= 1;
				clearTimeout(waiting.get(socket));
				waiting.delete(socket);
				library().sockets.delete(socket);
			},
		}));

	app.get(
		LIVE_PATH,
		live(() => main),
	);
	app.get(`${PRIVATE_PREFIX}${LIVE_PATH}`, live(privateLibrary));
	app.all(`${PRIVATE_PREFIX}/*`, async (c) => {
		const url = new URL(c.req.url);
		url.pathname = url.pathname.slice(PRIVATE_PREFIX.length);
		const {method} = c.req;
		return privateLibrary().api.fetch(
			new Request(url, {
				method,
				headers: c.req.raw.headers,
				body:
					method === 'GET' || method === 'HEAD'
						? undefined
						: await c.req.arrayBuffer(),
			}),
		);
	});
	app.all('*', async (c) => main.api.fetch(c.req.raw));

	const port = positive('PORT', 8787);
	const server = serve({fetch: app.fetch, port}, () => {
		console.log(`TabLodge sync server listening on port ${port}`);
	});
	injectWebSocket(server);

	for (const signal of ['SIGINT', 'SIGTERM'] as const) {
		process.on(signal, () => {
			server.close();
			process.exit(0);
		});
	}
}

const command = process.argv[2];
if (command === 'export' || command === 'import') {
	try {
		await runTransfer(process.argv.slice(2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
} else if (command === undefined) {
	startServer();
} else {
	console.error(
		'Usage: node node.js            start the server\n       node node.js export     write the library to stdout\n       node node.js import     read an export from stdin into the server',
	);
	process.exitCode = 1;
}
