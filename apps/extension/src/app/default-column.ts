import {sourceColumnSite} from '../shared/source-columns';
import type {BookmarkColumn} from '../shared/types';

export const LAST_BOOKMARK_COLUMN_KEY = 'tablodge.lastBookmarkColumn';

export function defaultBookmarkColumnId(
	columns: readonly BookmarkColumn[],
	rememberedColumnId?: string | null,
	rememberLastColumn = true,
): string | undefined {
	const own = columns.filter((column) => !sourceColumnSite(column.id));
	if (
		rememberLastColumn &&
		rememberedColumnId &&
		own.some((column) => column.id === rememberedColumnId)
	) {
		return rememberedColumnId;
	}

	return own[0]?.id;
}
