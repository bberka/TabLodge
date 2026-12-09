import {
	BOOKMARK_UNFILED_ID,
	landingColumnId,
} from '../../extension/src/shared/bookmark-rules';
import {shownTags} from '../../extension/src/shared/bookmark-tags';
import {fold, scoreFolded, searchTerms} from '../../extension/src/shared/fuzzy';
import {
	makeId,
	normalizeBookmark,
} from '../../extension/src/shared/library-normalize';
import {isRecord} from '../../extension/src/shared/library-values';
import {
	bookmarkFacets,
	hasOperators,
	parseSearchQuery,
	passesOperators,
	type SearchFacets,
} from '../../extension/src/shared/search-query';
import {archivedFolderId} from '../../extension/src/shared/session-folders';
import type {TrashEntry} from '../../extension/src/shared/trash';
import type {
	Bookmark,
	BookmarkColumn,
	Folder,
	SavedTab,
	Session,
	Store,
} from '../../extension/src/shared/types';
import {siteName} from '../../extension/src/shared/web-url';

export const DEFAULT_LIMIT = 25;
export const MAX_LIMIT = 100;

export function readString(
	args: Record<string, unknown>,
	key: string,
	required = false,
): string | undefined {
	const value = args[key];
	if (value === undefined) {
		if (required) {
			throw new Error(`Missing required parameter: ${key}`);
		}

		return undefined;
	}

	if (typeof value !== 'string') {
		throw new TypeError(`Parameter "${key}" must be a string.`);
	}

	if (required && value.trim() === '') {
		throw new Error(`Parameter "${key}" must not be empty.`);
	}

	return value;
}

export function readBoolean(
	args: Record<string, unknown>,
	key: string,
	fallback: boolean,
): boolean {
	const value = args[key];
	if (value === undefined) {
		return fallback;
	}

	if (typeof value !== 'boolean') {
		throw new TypeError(`Parameter "${key}" must be a boolean.`);
	}

	return value;
}

export function readBoundedInt(
	args: Record<string, unknown>,
	key: string,
	fallback: number,
	min: number,
	max: number,
): number {
	const value = args[key];
	if (value === undefined) {
		return fallback;
	}

	if (
		typeof value !== 'number' ||
		!Number.isSafeInteger(value) ||
		value < min ||
		value > max
	) {
		throw new Error(
			`Parameter "${key}" must be an integer between ${min} and ${max}.`,
		);
	}

	return value;
}

export function readStringArray(
	args: Record<string, unknown>,
	key: string,
): string[] | undefined {
	const value = args[key];
	if (value === undefined) {
		return undefined;
	}

	if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
		throw new Error(`Parameter "${key}" must be an array of strings.`);
	}

	return value as string[];
}

export function columnNameMap(
	columns: readonly BookmarkColumn[],
): Map<string, string> {
	const map = new Map(columns.map((column) => [column.id, column.name]));
	map.set(BOOKMARK_UNFILED_ID, 'Unfiled');
	return map;
}

export function folderNameMap(folders: readonly Folder[]): Map<string, string> {
	return new Map(folders.map((folder) => [folder.id, folder.name]));
}

export function serializeBookmark(
	bookmark: Bookmark,
	columns: ReadonlyMap<string, string>,
) {
	return {
		id: bookmark.id,
		title: bookmark.title || siteName(bookmark.url),
		url: bookmark.url,
		columnId: bookmark.columnId,
		columnName: columns.get(bookmark.columnId) ?? 'Unfiled',
		tags: shownTags(bookmark),
		customTags: bookmark.tags ?? [],
		...(bookmark.notes !== undefined && {notes: bookmark.notes}),
		...(bookmark.deviceName !== undefined && {deviceName: bookmark.deviceName}),
		...(bookmark.deviceKind !== undefined && {deviceKind: bookmark.deviceKind}),
		createdAt: bookmark.createdAt,
		updatedAt: bookmark.updatedAt,
	};
}

export function serializeColumn(column: BookmarkColumn, bookmarkCount: number) {
	return {
		id: column.id,
		name: column.name,
		...(column.icon !== undefined && {icon: column.icon}),
		...(column.color !== undefined && {color: column.color}),
		...(column.domains !== undefined && {domains: column.domains}),
		isDefault: column.isDefault,
		bookmarkCount,
	};
}

export function serializeFolder(folder: Folder, sessionCount: number) {
	return {
		id: folder.id,
		name: folder.name,
		...(folder.icon !== undefined && {icon: folder.icon}),
		...(folder.color !== undefined && {color: folder.color}),
		isDefault: folder.isDefault,
		sessionCount,
	};
}

export function serializeTab(tab: SavedTab) {
	return {
		id: tab.id,
		title: tab.title || siteName(tab.url),
		url: tab.url,
		...(tab.notes !== '' && {notes: tab.notes}),
		pinned: tab.pinned,
		...(tab.nativeGroup !== null && {
			tabGroup: {
				title: tab.nativeGroup.title,
				color: tab.nativeGroup.color,
			},
		}),
		savedAt: tab.savedAt,
	};
}

export function serializeSessionSummary(
	session: Session,
	folders: ReadonlyMap<string, string>,
) {
	return {
		id: session.id,
		name: session.name,
		folderId: session.folderId,
		folderName: folders.get(session.folderId) ?? '',
		...(session.description !== '' && {description: session.description}),
		tabCount: session.tabs.length,
		...(session.deviceName !== undefined && {deviceName: session.deviceName}),
		...(session.deviceKind !== undefined && {deviceKind: session.deviceKind}),
		createdAt: session.createdAt,
		updatedAt: session.updatedAt,
	};
}

export function serializeSessionDetail(
	session: Session,
	folders: ReadonlyMap<string, string>,
) {
	return {
		...serializeSessionSummary(session, folders),
		tabs: session.tabs.map((tab) => serializeTab(tab)),
	};
}

export function serializeTrashEntry(entry: TrashEntry) {
	return {
		id: entry.id,
		kind: entry.kind,
		label: entry.label,
		origin: entry.origin,
		count: entry.count,
		deletedAt: entry.deletedAt,
	};
}

type SearchCandidate = {
	kind: 'bookmark' | 'session' | 'saved-tab';
	texts: ReadonlyArray<string | undefined>;
	facets: SearchFacets;
	result: Record<string, unknown>;
	recency: number;
};

function matchableUrl(url: string): string {
	return url.replace(/^[a-z][\d+\-.a-z]*:\/\/(?:www\.)?/i, '').slice(0, 400);
}

export function searchStore(
	store: Store,
	queryText: string,
	includeArchived: boolean,
	limit: number,
) {
	const trimmed = queryText.trim();
	const parsed = parseSearchQuery(trimmed);
	const filtering = hasOperators(parsed);
	const terms = searchTerms(`${parsed.text} ${parsed.phrases.join(' ')}`);
	const columns = columnNameMap(store.bookmarkColumns);
	const folders = folderNameMap(store.folders);
	const archivedId = archivedFolderId(store.folders);

	const candidates: SearchCandidate[] = [];
	for (const bookmark of store.bookmarks) {
		const column = columns.get(bookmark.columnId) ?? '';
		candidates.push({
			kind: 'bookmark',
			texts: [
				bookmark.title,
				matchableUrl(bookmark.url),
				column,
				bookmark.notes,
				shownTags(bookmark).join(' '),
			],
			facets: bookmarkFacets(bookmark, column),
			result: {
				kind: 'bookmark',
				...serializeBookmark(bookmark, columns),
			},
			recency: bookmark.updatedAt || bookmark.createdAt,
		});
	}

	for (const session of store.groups) {
		if (!includeArchived && session.folderId === archivedId) {
			continue;
		}

		const folder = folders.get(session.folderId);
		const device = {name: session.deviceName, kind: session.deviceKind};
		candidates.push({
			kind: 'session',
			texts: [session.name, session.description],
			facets: {
				places: ['sessions'],
				urls: session.tabs.map((tab) => tab.url),
				folder,
				date: session.createdAt,
				device,
			},
			result: {
				kind: 'session',
				...serializeSessionSummary(session, folders),
			},
			recency: session.updatedAt || session.createdAt,
		});

		for (const tab of session.tabs) {
			candidates.push({
				kind: 'saved-tab',
				texts: [
					tab.title,
					matchableUrl(tab.url),
					tab.notes,
					session.name,
					session.description,
				],
				facets: {
					places: ['tabs'],
					urls: [tab.url],
					folder,
					date: tab.savedAt,
					device,
				},
				result: {
					kind: 'saved-tab',
					sessionId: session.id,
					sessionName: session.name,
					folderId: session.folderId,
					folderName: folder ?? '',
					...serializeTab(tab),
				},
				recency: tab.savedAt || session.updatedAt,
			});
		}
	}

	const matches: Array<{
		score: number;
		recency: number;
		result: Record<string, unknown>;
	}> = [];
	for (const candidate of candidates) {
		if (
			filtering &&
			!passesOperators(parsed, candidate.texts, candidate.facets)
		) {
			continue;
		}

		const folded = candidate.texts.map((text) => fold(text ?? ''));
		const score =
			terms.length === 0
				? 1
				: scoreFolded(terms, folded, false) || scoreFolded(terms, folded, true);
		if (score <= 0) {
			continue;
		}

		matches.push({
			score,
			recency: candidate.recency,
			result: candidate.result,
		});
	}

	matches.sort((a, b) => b.score - a.score || b.recency - a.recency);
	return {
		query: trimmed,
		total: matches.length,
		results: matches.slice(0, limit).map((entry) => entry.result),
	};
}

export function createBookmarkTrashEntry(
	store: Store,
	bookmark: Bookmark,
	now: number,
): TrashEntry {
	const columnBookmarks = store.bookmarks.filter(
		(item) => item.columnId === bookmark.columnId,
	);
	const index = columnBookmarks.findIndex((item) => item.id === bookmark.id);
	const prevId = index > 0 ? columnBookmarks[index - 1].id : null;
	const nextId =
		index !== -1 && index + 1 < columnBookmarks.length
			? columnBookmarks[index + 1].id
			: null;
	const hadColumn = store.bookmarkColumns.some(
		(column) => column.id === bookmark.columnId,
	);

	return {
		id: makeId(),
		deletedAt: now,
		kind: 'bookmark',
		label: bookmark.title || bookmark.url,
		origin: '',
		count: 1,
		data: {
			bookmark,
			columnId: bookmark.columnId,
			prevId,
			nextId,
			hadColumn,
		},
	};
}

export function restoreBookmarkFromTrash(
	store: Store,
	entry: TrashEntry,
	now: number,
): {store: Store; bookmark: Bookmark} {
	if (entry.kind !== 'bookmark' || !isRecord(entry.data.bookmark)) {
		throw new Error(`Trash entry "${entry.id}" is not a bookmark.`);
	}

	const rawBookmark = entry.data.bookmark;
	const columnIds = new Set(store.bookmarkColumns.map((column) => column.id));
	const wantedColumn =
		typeof entry.data.columnId === 'string'
			? entry.data.columnId
			: typeof rawBookmark.columnId === 'string'
				? rawBookmark.columnId
				: undefined;
	const targetColumnId = landingColumnId(store.bookmarkColumns, wantedColumn, {
		allowUnfiled: true,
	});
	const restored = normalizeBookmark(
		{...rawBookmark, columnId: targetColumnId, updatedAt: now},
		columnIds,
		now,
	);
	if (!restored) {
		throw new Error(
			`Trash entry "${entry.id}" does not contain a valid bookmark.`,
		);
	}

	const withoutDuplicate = store.bookmarks.filter(
		(item) => item.id !== restored.id,
	);
	const prevId =
		typeof entry.data.prevId === 'string' ? entry.data.prevId : null;
	const prevIndex = prevId
		? withoutDuplicate.findIndex((item) => item.id === prevId)
		: -1;
	const nextBookmarks = [...withoutDuplicate];
	if (prevIndex >= 0) {
		nextBookmarks.splice(prevIndex + 1, 0, restored);
	} else {
		nextBookmarks.push(restored);
	}

	return {
		store: {
			...store,
			bookmarks: nextBookmarks,
			updatedAt: now,
		},
		bookmark: restored,
	};
}
