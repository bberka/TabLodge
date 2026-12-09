import type {McpToolDefinition} from './protocol';
import {createReadTools} from './read-tools';
import type {McpSyncStore} from './sync-store';
import {createWriteTools} from './write-tools';

export function createMcpTools(
	syncStore: McpSyncStore,
	now: () => number = Date.now,
): McpToolDefinition[] {
	const readTools = createReadTools(syncStore);
	return syncStore.allowWrites
		? [...readTools, ...createWriteTools(syncStore, now)]
		: readTools;
}
