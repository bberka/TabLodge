import type {Settings} from '../shared/types';

export const sessionRestoreLabel = (sessionName: string) =>
	`Restore ${sessionName}`;

export const sessionTitleToggles = (action?: Settings['groupTitleAction']) =>
	action !== 'restore' && action !== 'edit';

export const columnFilterAria = (active: boolean) => ({
	'aria-pressed': active,
	'aria-current': active ? ('true' as const) : undefined,
});
