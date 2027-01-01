import {useEffect, useState} from 'react';
import {
	beginPrivateChange,
	getPrivateStore,
	nudgePrivate,
} from '../private/private-library';
import {isPrivateView} from './view';
import {
	editIn,
	getLibrary,
	newId,
	nudgeRegular,
	type LibraryName,
} from './library-store';
import {
	changeTrash,
	onTrashChange,
	readTrash,
	type TrashName,
} from './trash-storage';
import {
	addToTrash,
	DEFAULT_RETENTION_DAYS,
	type NewTrash,
	removeFromTrash,
	restoreEntry,
	type TrashEntry,
} from './trash';

const retentionDays = (name: TrashName): number =>
	(name === 'private' ? getPrivateStore() : getLibrary()).settings
		.trashRetentionDays || DEFAULT_RETENTION_DAYS;

const change = async (
	name: LibraryName,
	work: (items: TrashEntry[]) => TrashEntry[],
	{quiet = false} = {},
): Promise<void> => {
	const isPrivate = name === 'private';
	if (isPrivate) {
		await beginPrivateChange();
	}

	try {
		await changeTrash(name, retentionDays(name), work);
	} finally {
		if (isPrivate) {
			nudgePrivate(!quiet);
		} else if (!quiet) {
			nudgeRegular();
		}
	}
};

export async function trashDeleted(
	added: readonly NewTrash[],
	library: LibraryName = isPrivateView() ? 'private' : 'regular',
): Promise<string[]> {
	if (added.length === 0) {
		return [];
	}

	const ids = added.map(() => newId());
	await change(library, (items) => addToTrash(items, added, ids, Date.now()));
	return ids;
}

export async function untrashDeleted(
	name: LibraryName,
	ids: readonly string[],
): Promise<void> {
	if (ids.length === 0) {
		return;
	}

	const gone = new Set(ids);
	await change(name, (items) => items.filter((entry) => !gone.has(entry.id)));
}

export async function purgeTrash(): Promise<void> {
	await change('regular', (items) => items, {quiet: true});
	await change('private', (items) => items, {quiet: true});
}

export type Restoration = {
	note?: string;
	error?: string;
};

export async function restoreFromTrash(
	name: LibraryName,
	entry: TrashEntry,
): Promise<Restoration> {
	let outcome: Restoration = {};
	await editIn(name, (current) => {
		const restored = restoreEntry(current, entry, newId, Date.now());
		outcome = {note: restored.note, error: restored.error};
		return restored.store;
	});
	if (!outcome.error) {
		await change(name, (items) => removeFromTrash(items, entry.id));
	}

	return outcome;
}

export const deleteForever = async (
	name: LibraryName,
	id: string,
): Promise<void> => change(name, (items) => removeFromTrash(items, id));

export const emptyTrash = async (name: LibraryName): Promise<void> =>
	change(name, () => []);

export function useTrash(name: LibraryName, active = true): TrashEntry[] {
	const [items, setItems] = useState<TrashEntry[]>([]);
	useEffect(() => {
		if (!active) {
			return;
		}

		let live = true;
		const load = () => {
			void readTrash(name, retentionDays(name)).then((next) => {
				if (live) {
					setItems(next);
				}
			});
		};

		load();
		const stop = onTrashChange(load);
		return () => {
			live = false;
			stop();
		};
	}, [name, active]);
	return items;
}
