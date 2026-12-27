import {useState} from 'react';
import type {Session, Store} from '../../../../extension/src/shared/types';
import {editIn, getShownLibrary} from '../../library/library-store';
import {askBeforeDeleting} from '../../library/delete-prompt';
import {sessionDeleteQuestion} from '../../../../extension/src/shared/delete-question';
import {linkToOpen, type LinkSettings} from '../../library/links';
import {openAll} from '../../platform/open-links';
import {showSnack} from '../../ui/snackbar';
import {useColors} from '../../ui/theme';
import {trashDeleted, untrashDeleted} from '../../library/trash-store';
import {isPrivateView} from '../../library/view';
import {ActionBar} from '../bookmarks/bookmark-parts';
import {openShare} from '../transfer/transfer-sheets';
import {MoveSessionsSheet} from './session-sheets';
import {
	archiveSessions,
	deleteSessions,
	moveSessions,
	moveSessionsBack,
	restoreSessions,
	returnSessions,
	sessionCount,
} from './session-changes';

export function SessionSelectionBar({
	active,
	chosen,
	allArchived,
	folders,
	links,
	stop,
}: {
	active: boolean;
	chosen: Session[];
	allArchived: boolean;
	folders: Store['folders'];
	links: LinkSettings;
	stop: () => void;
}) {
	const colors = useColors();
	const [moving, setMoving] = useState(false);
	const deleteSelected = (ids: ReadonlySet<string>) => {
		const library = isPrivateView() ? 'private' : 'regular';
		const gone = getShownLibrary().groups.filter((session) =>
			ids.has(session.id),
		);
		if (gone.length === 0) {
			return;
		}

		void editIn(library, (current) => deleteSessions(current, gone, Date.now));
		const trashed = trashDeleted(
			gone.map((session) => ({kind: 'session', session})),
			library,
		);
		stop();
		showSnack(`Deleted ${sessionCount(gone.length)}`, {
			label: 'Undo',
			async run() {
				await editIn(library, (current) =>
					restoreSessions(current, gone, Date.now),
				);
				await untrashDeleted(library, await trashed);
			},
		});
	};

	const deleteChosen = () => {
		if (chosen.length === 0) {
			return;
		}

		const ids = new Set(chosen.map((session) => session.id));
		askBeforeDeleting(sessionDeleteQuestion(chosen), () => {
			deleteSelected(ids);
		});
	};

	const archiveChosen = () => {
		const library = isPrivateView() ? 'private' : 'regular';
		void editIn(library, (current) =>
			archiveSessions(current, chosen, !allArchived, Date.now),
		);
		stop();
		showSnack(
			`${allArchived ? 'Unarchived' : 'Archived'} ${sessionCount(chosen.length)}`,
			{
				label: 'Undo',
				run() {
					void editIn(library, (current) =>
						returnSessions(current, chosen, Date.now),
					);
				},
			},
		);
	};

	return (
		<>
			{active && (
				<ActionBar
					actions={[
						{
							icon: 'albums-outline',
							label: 'Open',
							disabled: chosen.length === 0,
							onPress() {
								openAll(
									chosen.flatMap((session) =>
										session.tabs.map((tab) => linkToOpen(tab.url, links)),
									),
									sessionCount(chosen.length),
								);
							},
						},
						{
							icon: 'share-outline',
							label: 'Share',
							disabled: chosen.length === 0,
							onPress() {
								openShare({
									title: sessionCount(chosen.length),
									data: {
										kind: 'sessions',
										groups: chosen,
										folders,
									},
								});
							},
						},
						{
							icon: 'folder-open-outline',
							label: 'Move',
							disabled: chosen.length === 0 || folders.length < 2,
							onPress() {
								setMoving(true);
							},
						},
						{
							icon: allArchived ? 'arrow-undo-outline' : 'archive-outline',
							label: allArchived ? 'Unarchive' : 'Archive',
							color: colors.warn,
							disabled: chosen.length === 0,
							onPress: archiveChosen,
						},
						{
							icon: 'trash-outline',
							label: 'Delete',
							color: colors.danger,
							disabled: chosen.length === 0,
							onPress: deleteChosen,
						},
					]}
				/>
			)}
			<MoveSessionsSheet
				visible={moving}
				count={chosen.length}
				folders={folders}
				onPick={(target) => {
					const library = isPrivateView() ? 'private' : 'regular';
					const ids = chosen.map((session) => session.id);
					const was = new Map(
						chosen.map((session) => [session.id, session.folderId]),
					);
					void editIn(library, (current) =>
						moveSessions(current, ids, target, Date.now),
					);
					stop();
					showSnack(`Moved ${sessionCount(ids.length)}`, {
						label: 'Undo',
						run() {
							void editIn(library, (current) =>
								moveSessionsBack(current, ids, was, target, Date.now),
							);
						},
					});
				}}
				onClose={() => {
					setMoving(false);
				}}
			/>
		</>
	);
}
