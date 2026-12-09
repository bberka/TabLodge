import {
	MIN_TOKEN_LENGTH,
	parseServerUrl,
	SyncError,
} from '../../extension/src/shared/sync/client';

export type McpConfig = {
	url: string;
	token: string;
	encryptionKey?: string;
	allowWrites: boolean;
};

function isTruthy(value: string | undefined): boolean {
	if (!value) {
		return false;
	}

	const normalized = value.trim().toLowerCase();
	return ['1', 'true', 'yes'].includes(normalized);
}

export function assertRegularLibraryUrl(url: string): string {
	const parsed = new URL(url);
	const segments = parsed.pathname
		.split('/')
		.filter(Boolean)
		.map((segment) => segment.toLowerCase());
	if (segments.includes('private')) {
		throw new SyncError(
			'config',
			'The MCP server cannot connect to the private library.',
		);
	}

	return url;
}

export function parseMcpConfig(
	env: Readonly<Record<string, string | undefined>>,
	argv: readonly string[] = [],
): McpConfig {
	const rawUrl = env.TABLODGE_SYNC_URL?.trim() ?? '';
	if (!rawUrl) {
		throw new SyncError(
			'config',
			'TABLODGE_SYNC_URL is required (for example https://sync.example.com).',
		);
	}

	const url = assertRegularLibraryUrl(parseServerUrl(rawUrl));
	const token = env.TABLODGE_SYNC_TOKEN?.trim() ?? '';
	if (token.length < MIN_TOKEN_LENGTH) {
		throw new SyncError(
			'auth',
			`TABLODGE_SYNC_TOKEN is required and must be at least ${MIN_TOKEN_LENGTH} characters.`,
		);
	}

	const encryptionKey =
		env.TABLODGE_ENCRYPTION_KEY !== undefined &&
		env.TABLODGE_ENCRYPTION_KEY !== ''
			? env.TABLODGE_ENCRYPTION_KEY
			: undefined;
	const allowWrites =
		argv.includes('--allow-writes') || isTruthy(env.TABLODGE_MCP_ALLOW_WRITES);

	return {
		url,
		token,
		...(encryptionKey !== undefined && {encryptionKey}),
		allowWrites,
	};
}
