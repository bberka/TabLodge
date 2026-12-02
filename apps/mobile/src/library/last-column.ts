import {DEFAULT_BOOKMARK_COLUMN_ID} from '../../../extension/src/shared/bookmark-rules';
import {columnForUrl} from '../../../extension/src/shared/column-sites';
import {sourceColumnSite} from '../../../extension/src/shared/source-columns';
import type {BookmarkColumn} from '../../../extension/src/shared/types';

export function defaultColumnId(
	columns: ReadonlyArray<Pick<BookmarkColumn, 'id'>>,
	lastColumnId: string | null | undefined,
): string {
	const own = columns.filter((column) => !sourceColumnSite(column.id));
	if (lastColumnId && own.some((column) => column.id === lastColumnId)) {
		return lastColumnId;
	}

	return (
		own.find((column) => column.id === DEFAULT_BOOKMARK_COLUMN_ID)?.id ??
		own[0]?.id ??
		DEFAULT_BOOKMARK_COLUMN_ID
	);
}

export function shouldRememberColumn({
	columns,
	urls,
	picked,
	target,
}: {
	columns: readonly BookmarkColumn[];
	urls: readonly string[];
	picked: string;
	target: string;
}): boolean {
	if (!target || sourceColumnSite(target)) {
		return false;
	}

	if (picked) {
		return true;
	}

	return !(
		urls.length > 0 && urls.every((url) => Boolean(columnForUrl(columns, url)))
	);
}
