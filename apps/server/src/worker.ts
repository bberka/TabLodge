import {DurableObject} from 'cloudflare:workers';
import {
	SHARED_PAGE_ID,
	SHARED_PAGE_PREFIX,
} from '../../extension/src/shared/sync/shared-pages';
import {
	CORS_HEADERS,
	createApi,
	DEFAULT_LIMITS,
	MIN_TOKEN_LENGTH,
	PRIVATE_PREFIX,
} from './api';
import {
	createDurableCopyStore,
	type CopyRowStorage,
} from './copy-store-durable';
import {fetchPageCopy} from './page-copy-extract';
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
	sameToken,
} from './live';
import {pageNotFound, SqlPageStore} from './shared-pages';
import {type Sql, SqlChangeLog} from './sql-change-log';

type Env = {
	LIBRARY: DurableObjectNamespace<SyncLibrary>;
	TABLODGE_SYNC_TOKEN?: string;
	MAX_RECORDS?: string;
	RETENTION_DAYS?: string;
	RATE_LIMIT_PER_MINUTE?: string;
	MAX_COPY_BYTES?: string;
	MAX_COPIES_BYTES?: string;
};

const positive = (raw: string | undefined, fallback: number) => {
	const value = Number(raw);
	return Number.isSafeInteger(value) && value > 0 ? value : fallback;
};

type Attachment = {authenticated: boolean; openedAt: number};

const SPACE_HEADER = 'TabLodge-Library';

export class SyncLibrary extends DurableObject<Env> {
	private readonly log: SqlChangeLog;
	private readonly apis: Record<
		'default' | 'private',
		ReturnType<typeof createApi>
	>;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		const {storage} = ctx;
		const sql: Sql = {
			all: (query, ...parameters) =>
				storage.sql.exec(query, ...parameters).toArray() as Array<
					Record<string, string | number | null>
				>,
			transaction: (work) => storage.transactionSync(work),
		};
		this.log = new SqlChangeLog(sql);
		let pages: SqlPageStore | undefined;
		const limits = {
			maxRecords: positive(env.MAX_RECORDS, DEFAULT_LIMITS.maxRecords),
			retentionDays: positive(env.RETENTION_DAYS, DEFAULT_LIMITS.retentionDays),
			requestsPerMinute: positive(
				env.RATE_LIMIT_PER_MINUTE,
				DEFAULT_LIMITS.requestsPerMinute,
			),
			maxCopyBytes: positive(env.MAX_COPY_BYTES, DEFAULT_LIMITS.maxCopyBytes),
			maxCopiesBytes: positive(
				env.MAX_COPIES_BYTES,
				DEFAULT_LIMITS.maxCopiesBytes,
			),
		};
		const copies = createDurableCopyStore(
			{
				get: (key) => storage.get(key),
				put: async (key, value) => storage.put(key, value),
				delete: (key) => storage.delete(key),
				list: (options) => storage.list(options),
			} satisfies CopyRowStorage,
			limits,
		);
		const api = (withPages: boolean) =>
			createApi({
				token: env.TABLODGE_SYNC_TOKEN ?? '',
				log: () => this.log,
				pages: withPages
					? () => {
							pages ??= new SqlPageStore(sql);
							return pages;
						}
					: undefined,
				copies: withPages ? () => copies : undefined,
				fetchCopy: withPages
					? (url, now) => fetchPageCopy(url, now)
					: undefined,
				limits,
				onApplied(cursor) {
					for (const socket of ctx.getWebSockets()) {
						if (
							(socket.deserializeAttachment() as Attachment | null)
								?.authenticated
						) {
							socket.send(cursorMessage(cursor));
						}
					}
				},
			});
		this.apis = {default: api(true), private: api(false)};
		ctx.setWebSocketAutoResponse(
			new WebSocketRequestResponsePair(LIVE_PING, LIVE_PONG),
		);
	}

	override async fetch(request: Request): Promise<Response> {
		if (new URL(request.url).pathname !== LIVE_PATH) {
			return this.apis[
				request.headers.get(SPACE_HEADER) === 'private' ? 'private' : 'default'
			].fetch(request);
		}

		if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
			return new Response('Expected a WebSocket upgrade', {status: 426});
		}

		if (this.ctx.getWebSockets().length >= LIVE_MAX_SOCKETS) {
			return new Response('Too many connections', {status: 503});
		}

		const pair = new WebSocketPair();
		this.ctx.acceptWebSocket(pair[1]);
		pair[1].serializeAttachment({
			authenticated: false,
			openedAt: Date.now(),
		} satisfies Attachment);
		if ((await this.ctx.storage.getAlarm()) === null) {
			await this.ctx.storage.setAlarm(Date.now() + LIVE_AUTH_TIMEOUT_MS);
		}

		return new Response(null, {status: 101, webSocket: pair[0]});
	}

	override async alarm() {
		const now = Date.now();
		let waiting = false;
		for (const socket of this.ctx.getWebSockets()) {
			const attachment = socket.deserializeAttachment() as Attachment | null;
			if (attachment?.authenticated) {
				continue;
			}

			if (now - (attachment?.openedAt ?? 0) >= LIVE_AUTH_TIMEOUT_MS) {
				socket.close(LIVE_UNAUTHORIZED, 'unauthorized');
			} else {
				waiting = true;
			}
		}

		if (waiting) {
			await this.ctx.storage.setAlarm(now + LIVE_AUTH_TIMEOUT_MS);
		}
	}

	override async webSocketMessage(
		socket: WebSocket,
		message: string | ArrayBuffer,
	) {
		if ((socket.deserializeAttachment() as Attachment | null)?.authenticated) {
			return;
		}

		if (isAuthMessage(message, this.env.TABLODGE_SYNC_TOKEN ?? '')) {
			socket.serializeAttachment({
				authenticated: true,
				openedAt: 0,
			} satisfies Attachment);
			socket.send(readyMessage(this.log.cursor));
		} else {
			socket.close(LIVE_UNAUTHORIZED, 'unauthorized');
		}
	}
}

export default {
	async fetch(request, env): Promise<Response> {
		const url = new URL(request.url);
		const space =
			url.pathname === PRIVATE_PREFIX ||
			url.pathname.startsWith(`${PRIVATE_PREFIX}/`)
				? 'private'
				: 'default';
		if (space === 'private') {
			url.pathname = url.pathname.slice(PRIVATE_PREFIX.length) || '/';
		}

		const {pathname} = url;
		if (request.method === 'OPTIONS') {
			return new Response(null, {status: 204, headers: CORS_HEADERS});
		}

		if (pathname === '/health') {
			return Response.json({ok: true}, {headers: CORS_HEADERS});
		}

		const token = env.TABLODGE_SYNC_TOKEN ?? '';
		if (token.length < MIN_TOKEN_LENGTH) {
			return Response.json(
				{error: 'not_configured'},
				{status: 503, headers: CORS_HEADERS},
			);
		}

		const sharedPage =
			space === 'default' &&
			(request.method === 'GET' || request.method === 'POST') &&
			pathname.startsWith(SHARED_PAGE_PREFIX);
		if (
			sharedPage &&
			!SHARED_PAGE_ID.test(pathname.slice(SHARED_PAGE_PREFIX.length))
		) {
			return pageNotFound();
		}

		if (pathname !== LIVE_PATH && !sharedPage) {
			const given =
				/^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ??
				'';
			if (!sameToken(given, token)) {
				return Response.json(
					{error: 'unauthorized'},
					{status: 401, headers: CORS_HEADERS},
				);
			}
		}

		const forwarded = new Request(url, request);
		forwarded.headers.set(SPACE_HEADER, space);
		return env.LIBRARY.get(env.LIBRARY.idFromName(space)).fetch(forwarded);
	},
} satisfies ExportedHandler<Env>;
