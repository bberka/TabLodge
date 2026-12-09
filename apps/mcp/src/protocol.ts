import {createInterface} from 'node:readline';
import type {Readable, Writable} from 'node:stream';
import {isRecord} from '../../extension/src/shared/library-values';

const SUPPORTED_PROTOCOL_VERSIONS = [
	'2025-06-18',
	'2025-03-26',
	'2024-11-05',
] as const;

export type JsonRpcId = string | number | null;

export type JsonRpcResponse =
	| {jsonrpc: '2.0'; id: JsonRpcId; result: unknown}
	| {
			jsonrpc: '2.0';
			id: JsonRpcId;
			error: {code: number; message: string; data?: unknown};
	  };

export type McpToolAnnotations = {
	readOnlyHint?: boolean;
	destructiveHint?: boolean;
	idempotentHint?: boolean;
	openWorldHint?: boolean;
};

export type McpToolDefinition = {
	name: string;
	description: string;
	inputSchema: Record<string, unknown>;
	annotations?: McpToolAnnotations;
	handler: (args: Record<string, unknown>) => Promise<unknown>;
};

export type McpServer = {
	handleMessage(message: unknown): Promise<JsonRpcResponse | undefined>;
};

function rpcError(
	id: JsonRpcId,
	code: number,
	message: string,
): JsonRpcResponse {
	return {jsonrpc: '2.0', id, error: {code, message}};
}

function negotiateProtocolVersion(requested: unknown): string {
	return typeof requested === 'string' &&
		(SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
		? requested
		: SUPPORTED_PROTOCOL_VERSIONS[0];
}

export function createMcpServer(options: {
	name: string;
	version: string;
	tools: readonly McpToolDefinition[];
}): McpServer {
	const toolsByName = new Map(options.tools.map((tool) => [tool.name, tool]));

	return {
		async handleMessage(
			message: unknown,
		): Promise<JsonRpcResponse | undefined> {
			if (!isRecord(message) || message.jsonrpc !== '2.0') {
				return rpcError(null, -32_600, 'Invalid JSON-RPC request.');
			}

			const hasId = Object.hasOwn(message, 'id');
			const id: JsonRpcId =
				typeof message.id === 'string' ||
				typeof message.id === 'number' ||
				message.id === null
					? message.id
					: null;
			const {method} = message;
			if (typeof method !== 'string') {
				return hasId
					? rpcError(id, -32_600, 'Request method must be a string.')
					: undefined;
			}

			if (method === 'notifications/initialized' || !hasId) {
				return undefined;
			}

			const params = isRecord(message.params) ? message.params : {};

			switch (method) {
				case 'initialize': {
					return {
						jsonrpc: '2.0',
						id,
						result: {
							protocolVersion: negotiateProtocolVersion(params.protocolVersion),
							capabilities: {tools: {}},
							serverInfo: {
								name: options.name,
								version: options.version,
							},
						},
					};
				}

				case 'ping': {
					return {jsonrpc: '2.0', id, result: {}};
				}

				case 'tools/list': {
					return {
						jsonrpc: '2.0',
						id,
						result: {
							tools: options.tools.map((tool) => ({
								name: tool.name,
								description: tool.description,
								inputSchema: tool.inputSchema,
								...(tool.annotations && {annotations: tool.annotations}),
							})),
						},
					};
				}

				case 'tools/call': {
					const name = typeof params.name === 'string' ? params.name : '';
					const tool = toolsByName.get(name);
					if (!tool) {
						return rpcError(id, -32_602, `Unknown tool: ${name}`);
					}

					const toolArgs = isRecord(params.arguments) ? params.arguments : {};
					try {
						const payload = await tool.handler(toolArgs);
						return {
							jsonrpc: '2.0',
							id,
							result: {
								content: [
									{
										type: 'text',
										text: JSON.stringify(payload, null, 2),
									},
								],
								structuredContent: payload,
							},
						};
					} catch (error) {
						const text = error instanceof Error ? error.message : String(error);
						return {
							jsonrpc: '2.0',
							id,
							result: {
								content: [{type: 'text', text}],
								isError: true,
							},
						};
					}
				}

				default: {
					return rpcError(id, -32_601, `Method not found: ${method}`);
				}
			}
		},
	};
}

export async function serveStdio(
	server: McpServer,
	input: Readable,
	output: Writable,
): Promise<void> {
	const lines = createInterface({input, crlfDelay: Infinity});
	for await (const rawLine of lines) {
		const line = rawLine.trim();
		if (line === '') {
			continue;
		}

		let parsed: unknown;
		try {
			parsed = JSON.parse(line);
		} catch {
			output.write(
				`${JSON.stringify(rpcError(null, -32_700, 'Invalid JSON.'))}\n`,
			);
			continue;
		}

		const response = await server.handleMessage(parsed);
		if (response !== undefined) {
			output.write(`${JSON.stringify(response)}\n`);
		}
	}
}
