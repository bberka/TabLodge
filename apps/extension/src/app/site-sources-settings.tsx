import {
	useEffect,
	useId,
	useRef,
	useState,
	type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
	CheckCircle2,
	ChevronDown,
	CircleAlert,
	CircleHelp,
	ExternalLink,
	Plus,
	Power,
	RefreshCw,
	RotateCcw,
	Trash2,
	X,
} from 'lucide-react';
import {
	Badge,
	Button,
	ConfirmationDialog,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	IconTooltip,
	Input,
	Label,
	Popover,
	PopoverContent,
	PopoverTrigger,
	RadioCard,
	RadioCardGroup,
	SelectItem,
} from '../shared/ui';
import type {
	Bookmark,
	Settings,
	SiteSourceStatus,
	SourceCatchUpMode,
} from '../shared/types';
import {ColumnSelect} from './column-select';
import {send, type ShowStatus} from './common';
import {Favicon} from './favicon';
import {ColumnLabel} from './icon-label';
import {PROJECT} from './project';
import {
	catchUpSavedPages,
	catchUpSummary,
	manualCatchUpNeedsConfirm,
	openSavedPagesStatus,
	openSavedPageTabs,
	savedPagesPlan,
	skippedSourcesHint,
	type CatchUpProgress,
	type CatchUpSummary,
} from './open-saved-pages';
import {removeSiteSource, turnOnSiteSources} from './site-source-access';
import {
	SITE_SOURCES,
	SITE_SOURCES_KEY,
	type SiteSource,
	type SiteSourceId,
} from './site-sources';
import {cn} from '@/lib/utils';

export const SOURCES_TITLE = 'Sources';
export const SOURCES_DESCRIPTION = `Save a link to ${PROJECT.name} when you save it on a site you add here. Each site asks for access to that site only.`;
export const SOURCES_WORDS = [
	'sources',
	'Add a site',
	'Remove',
	...SITE_SOURCES.flatMap((source) => [source.label, source.description]),
	'Twitter',
	'site access',
	'permission',
	'Save to',
	'column',
	'When a saved page has items TabLodge lacks',
	'Add them automatically',
	'Ask first',
	'catch up',
	'Catch up now',
	'saved page',
	'Open saved page',
	`Save to ${PROJECT.name} only`,
	'keep saves off the site',
	'On in another browser',
	'Turn on',
	'sync',
];
const SITE_COLUMN = 'site-column';

function noticeText(source: SiteSource, notice: SiteSourceStatus['notice']) {
	if (notice === 'revoked') {
		return `Off in this browser because it removed ${PROJECT.name}'s access to ${source.hosts[0]}. Allow it again, or remove the site.`;
	}

	return notice === 'unreadable'
		? `${PROJECT.name} can't read this page anymore, so your last save there was not added. The site may have changed.`
		: undefined;
}

const isListed = (status: SiteSourceStatus | undefined) =>
	status?.wanted === true ||
	status?.enabled === true ||
	status?.notice === 'revoked';

function matches(source: SiteSource, query: string) {
	const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
	const text = [source.label, source.description, ...source.hosts]
		.join(' ')
		.toLocaleLowerCase();
	return words.every((word) => text.includes(word));
}

function KeepOffHelpButton({site}: {site: string}) {
	const label = `About saving on ${site}`;
	return (
		<Popover>
			<IconTooltip label={label}>
				<PopoverTrigger asChild>
					<Button
						variant="ghost"
						size="icon"
						className="h-7 w-7 shrink-0 text-muted-foreground"
						aria-label={label}
					>
						<CircleHelp className="h-4 w-4" aria-hidden="true" />
					</Button>
				</PopoverTrigger>
			</IconTooltip>
			<PopoverContent
				align="start"
				aria-label={label}
				className="w-80 space-y-2 p-3 text-xs leading-[1.6667]"
			>
				<p>
					With Save to {PROJECT.name} only, hold Shift as you click to save on{' '}
					{site} too. The notice in the page also offers Also save on {site}.
				</p>
				<p>
					If {PROJECT.name} can&apos;t read or save the item, the click goes on
					to {site}, so a save is never lost. {site}&apos;s keyboard shortcuts
					still save there.
				</p>
				<p className="text-muted-foreground">
					To save only on {site}, remove it from Sources.
				</p>
			</PopoverContent>
		</Popover>
	);
}

export function useSiteSources(
	showStatus: ShowStatus,
	bookmarks?: ReadonlyArray<Pick<Bookmark, 'url'>>,
) {
	const [sources, setSources] = useState<SiteSourceStatus[]>();
	const [busy, setBusy] = useState<SiteSourceId>();
	const [openingSavedPages, setOpeningSavedPages] = useState(false);
	const [catchingUp, setCatchingUp] = useState<CatchUpProgress>();
	const [catchUpNotice, setCatchUpNotice] = useState<CatchUpSummary>();
	const catchUpAbortRef = useRef<AbortController | null>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const isPrivateWindow = chrome.extension?.inIncognitoContext;

	useEffect(
		() => () => {
			catchUpAbortRef.current?.abort();
		},
		[],
	);

	useEffect(() => {
		let isAlive = true;
		const read = () => {
			void send('GET_SITE_SOURCES')
				.then((result) => {
					if (isAlive && result.ok) {
						setSources(result.sources);
					}
				})
				.catch(() => undefined);
		};

		const onChanged = (
			changes: Record<string, chrome.storage.StorageChange>,
			area: string,
		) => {
			if (area === 'local' && Object.hasOwn(changes, SITE_SOURCES_KEY)) {
				read();
			}
		};

		read();
		chrome.storage.onChanged.addListener(onChanged);
		return () => {
			isAlive = false;
			chrome.storage.onChanged.removeListener(onChanged);
		};
	}, []);

	const status = (source: SiteSource) =>
		sources?.find((entry) => entry.id === source.id);

	async function add(source: SiteSource) {
		const request = turnOnSiteSources([source]);
		const wasOn = status(source)?.wanted === true;
		setBusy(source.id);
		try {
			const result = await request;
			if (!result.ok) {
				showStatus(result.error, true);
				return;
			}

			setSources(result.sources);
			showStatus(
				wasOn
					? `Turned on ${source.label} in this browser.`
					: `Added ${source.label}.`,
			);
		} finally {
			setBusy(undefined);
		}
	}

	async function remove(source: SiteSource) {
		setBusy(source.id);
		try {
			const result = await removeSiteSource(source);
			if (!result.ok) {
				showStatus(result.error, true);
				return;
			}

			setSources(result.sources);
			triggerRef.current?.focus();
			showStatus(
				`Removed ${source.label}, also from your other synced browsers. ${PROJECT.name} no longer has access to ${source.hosts[0]} here.`,
			);
		} finally {
			setBusy(undefined);
		}
	}

	async function chooseColumn(
		source: SiteSource,
		columnId: string | null,
		columnName: string,
	) {
		const result = await send('SET_SITE_SOURCE_COLUMN', {
			source: source.id,
			columnId,
		});
		if (!result.ok) {
			showStatus(result.error, true);
			return;
		}

		setSources(result.sources);
		showStatus(`${source.label} now saves to ${columnName}.`);
	}

	async function chooseKeepOff(source: SiteSource, keepOffSite: boolean) {
		const result = await send('SET_SITE_SOURCE_KEEP_OFF', {
			source: source.id,
			keepOffSite,
		});
		if (!result.ok) {
			showStatus(result.error, true);
			return;
		}

		setSources(result.sources);
		showStatus(
			keepOffSite
				? `Saves on ${source.column.name} now go to ${PROJECT.name} only.`
				: `Saves on ${source.column.name} now stay on ${source.column.name} and go to ${PROJECT.name}.`,
		);
	}

	const savedPages = savedPagesPlan(SITE_SOURCES, sources);

	async function catchUpAll() {
		if (catchingUp || openingSavedPages) {
			return;
		}

		const abort = new AbortController();
		catchUpAbortRef.current = abort;
		setCatchUpNotice(undefined);
		try {
			const result = await catchUpSavedPages(savedPages.openable, {
				skipped: savedPages.skipped,
				bookmarks,
				signal: abort.signal,
				onProgress: setCatchingUp,
			});
			const summary = catchUpSummary(result);
			setCatchUpNotice(summary);
			showStatus(summary.text, summary.isError);
		} finally {
			catchUpAbortRef.current = null;
			setCatchingUp(undefined);
		}
	}

	function cancelCatchUp() {
		catchUpAbortRef.current?.abort();
	}

	function dismissCatchUpNotice() {
		setCatchUpNotice(undefined);
	}

	async function undoLastCatchUp() {
		const ids =
			catchUpNotice?.undoIds ??
			(catchUpNotice?.undoId ? [catchUpNotice.undoId] : []);
		if (ids.length === 0) {
			return;
		}

		let undone = 0;
		let error: string | undefined;
		for (const id of ids.toReversed()) {
			await send('SITE_SOURCE_UNDO_SEEN', {id});
			const result = await send('SITE_SOURCE_UNDO', {id});
			if (!result.ok) {
				error ??= result.error;
				continue;
			}

			undone += 1;
		}

		setCatchUpNotice(undefined);
		showStatus(
			error ??
				(undone === 1
					? 'Undid the catch-up add.'
					: `Undid ${undone} catch-up adds.`),
			Boolean(error),
		);
	}

	async function openSourceSavedPage(source: SiteSource) {
		if (catchingUp || openingSavedPages || !source.savedPageUrl) {
			return;
		}

		setOpeningSavedPages(true);
		try {
			const result = await openSavedPageTabs([source], {
				group: false,
				bookmarks,
			});
			const feedback = openSavedPagesStatus({
				opened: result.opened,
				skipped: [],
				failed: result.failed,
			});
			showStatus(feedback.text, feedback.isError);
		} finally {
			setOpeningSavedPages(false);
		}
	}

	return {
		sources,
		busy,
		openingSavedPages,
		catchingUp,
		catchUpNotice,
		savedPages,
		triggerRef,
		privateWindow: isPrivateWindow,
		status,
		add,
		remove,
		chooseColumn,
		chooseKeepOff,
		catchUpAll,
		cancelCatchUp,
		dismissCatchUpNotice,
		undoLastCatchUp,
		openSourceSavedPage,
	};
}

export type SiteSourcesController = ReturnType<typeof useSiteSources>;

export function SourcesHeaderActions({
	controller,
	catchUpMode,
}: {
	controller: SiteSourcesController;
	catchUpMode?: SourceCatchUpMode;
}) {
	const {
		privateWindow,
		savedPages,
		openingSavedPages,
		catchingUp,
		catchUpAll,
		cancelCatchUp,
	} = controller;
	const [confirmOpen, setConfirmOpen] = useState(false);
	if (privateWindow) {
		return null;
	}

	const requestCatchUp = () => {
		if (manualCatchUpNeedsConfirm(catchUpMode)) {
			setConfirmOpen(true);
			return;
		}

		void catchUpAll();
	};

	const hasOpenable = savedPages.openable.length > 0;
	const skippedHint =
		savedPages.skipped.length > 0
			? skippedSourcesHint(savedPages.skipped)
			: undefined;
	const catchUpButton = catchingUp ? (
		<>
			<Button disabled variant="outline" size="sm">
				<RefreshCw
					className="h-4 w-4 motion-safe:animate-spin"
					aria-hidden="true"
				/>
				{`Catching up (${catchingUp.index + 1}/${catchingUp.total})…`}
			</Button>
			<Button variant="outline" size="sm" onClick={cancelCatchUp}>
				<X className="h-4 w-4" aria-hidden="true" />
				Cancel
			</Button>
		</>
	) : hasOpenable ? (
		<Button
			variant="outline"
			size="sm"
			disabled={openingSavedPages}
			onClick={requestCatchUp}
		>
			<RefreshCw className="h-4 w-4" aria-hidden="true" />
			Catch up now
		</Button>
	) : null;

	return (
		<>
			<div className="flex flex-wrap items-center gap-2 max-sm:[&>*]:flex-1">
				{!catchingUp && catchUpButton && skippedHint ? (
					<IconTooltip label={skippedHint}>{catchUpButton}</IconTooltip>
				) : (
					catchUpButton
				)}
				<AddSiteSource controller={controller} />
			</div>
			<Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<DialogContent size="sm">
					<DialogHeader>
						<DialogTitle>Catch up now?</DialogTitle>
						<DialogDescription>
							Catch up now opens each added site&apos;s saved page in a
							background tab and adds missing items to that site&apos;s column
							automatically. Cancel changes nothing.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								setConfirmOpen(false);
							}}
						>
							<X aria-hidden="true" />
							Cancel
						</Button>
						<Button
							type="button"
							onClick={() => {
								setConfirmOpen(false);
								void catchUpAll();
							}}
						>
							<RefreshCw aria-hidden="true" />
							Catch up now
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}

export function AddSiteSource({
	controller,
}: {
	controller: SiteSourcesController;
}) {
	const {sources, triggerRef, privateWindow, status, add} = controller;
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const [active, setActive] = useState(0);
	const listId = useId();
	const listRef = useRef<HTMLDivElement>(null);
	if (privateWindow) {
		return null;
	}

	const available = SITE_SOURCES.filter((source) => !isListed(status(source)));
	const shown = available.filter((source) => matches(source, query));
	const current = shown[Math.min(active, shown.length - 1)];

	function pick(source: SiteSource) {
		setOpen(false);
		setQuery('');
		void add(source);
	}

	function onKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
		const last = shown.length - 1;
		const next = {
			ArrowDown: Math.min(active + 1, last),
			ArrowUp: Math.max(active - 1, 0),
			Home: 0,
			End: last,
		}[event.key];
		if (next !== undefined) {
			event.preventDefault();
			setActive(Math.max(next, 0));
			listRef.current?.children[Math.max(next, 0)]?.scrollIntoView({
				block: 'nearest',
			});
		} else if (event.key === 'Enter') {
			event.preventDefault();
			if (current) {
				pick(current);
			}
		}
	}

	return (
		<Popover
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				setQuery('');
				setActive(0);
			}}
		>
			<PopoverTrigger asChild>
				<Button
					ref={triggerRef}
					variant="outline"
					size="sm"
					disabled={!sources}
				>
					<Plus className="h-4 w-4" aria-hidden="true" />
					Add a site
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-80 p-0">
				<div className="border-b border-border p-2">
					<Input
						type="search"
						role="combobox"
						aria-label="Search supported sites"
						aria-expanded="true"
						aria-controls={listId}
						aria-autocomplete="list"
						aria-activedescendant={
							current ? `${listId}-${current.id}` : undefined
						}
						placeholder="Search sites"
						autoComplete="off"
						value={query}
						onChange={(event) => {
							setQuery(event.target.value);
							setActive(0);
						}}
						onKeyDown={onKeyDown}
					/>
				</div>
				<div
					ref={listRef}
					id={listId}
					role="listbox"
					aria-label="Supported sites"
					className="max-h-72 overflow-y-auto p-1"
				>
					{shown.map((source) => {
						const isSelected = source === current;
						return (
							<div
								key={source.id}
								id={`${listId}-${source.id}`}
								role="option"
								aria-selected={isSelected}
								className={cn(
									'flex cursor-pointer items-start gap-3 rounded-sm px-2 py-2',
									isSelected && 'bg-accent text-accent-foreground',
								)}
								onMouseMove={() => {
									setActive(shown.indexOf(source));
								}}
								onClick={() => {
									pick(source);
								}}
							>
								<Favicon
									url={source.homepage}
									label={source.label}
									className="mt-0.5 h-5 w-5 rounded-sm"
								/>
								<span className="min-w-0">
									<span className="block text-sm font-medium">
										{source.label}
									</span>
									<span
										className={cn(
											'block text-xs leading-[1.6667]',
											isSelected
												? 'text-accent-foreground/80'
												: 'text-muted-foreground',
										)}
									>
										{source.description}
									</span>
								</span>
							</div>
						);
					})}
				</div>
				{shown.length === 0 && (
					<p className="px-3 pb-4 pt-2 text-center text-sm text-muted-foreground">
						{available.length === 0
							? 'Every supported site is added.'
							: 'No supported site matches.'}
					</p>
				)}
				<p className="sr-only" role="status" aria-live="polite">
					{`${shown.length} ${shown.length === 1 ? 'site' : 'sites'}`}
				</p>
			</PopoverContent>
		</Popover>
	);
}

type ColumnOption = {
	id: string;
	name: string;
	icon?: string;
	color?: string;
};

type SiteState = {
	badge: string;
	variant: 'accent' | 'secondary' | 'outline';
	problem?: string;
};

function siteState(entry: SiteSourceStatus | undefined): SiteState {
	if (entry?.enabled) {
		return entry.notice === 'unreadable'
			? {badge: 'On', variant: 'accent', problem: "Can't read the page"}
			: {badge: 'On', variant: 'accent'};
	}

	return entry?.notice === 'revoked'
		? {
				badge: 'Access removed',
				variant: 'outline',
				problem: 'Off in this browser',
			}
		: {badge: 'On in another browser', variant: 'secondary'};
}

function SiteSummary({
	source,
	problem,
}: {
	source: SiteSource;
	problem: string | undefined;
}) {
	return (
		<>
			<Favicon
				url={source.homepage}
				label={source.label}
				className="h-5 w-5 shrink-0 rounded-sm"
			/>
			<span className="min-w-0 flex-1">
				<span className="block truncate text-sm font-medium">
					{source.label}
				</span>
				<span className="block truncate text-xs text-muted-foreground">
					{source.hosts[0]}
				</span>
				{problem && (
					<span className="flex items-center gap-1 text-xs text-destructive">
						<CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
						{problem}
					</span>
				)}
			</span>
		</>
	);
}

function SiteOptions({
	source,
	entry,
	columns,
	controller,
	onRemove,
}: {
	source: SiteSource;
	entry: SiteSourceStatus | undefined;
	columns: readonly ColumnOption[];
	controller: SiteSourcesController;
	onRemove: () => void;
}) {
	const {busy, add, chooseColumn, chooseKeepOff} = controller;
	const notice = noticeText(source, entry?.notice);
	const columnFieldId = `site-source-column-${source.id}`;
	const keepOffLabelId = `site-source-keep-off-${source.id}`;
	const site = source.column.name;
	const siteColumn = columns.find((column) => column.id === source.column.id);
	const chosen = columns.some((column) => column.id === entry?.columnId)
		? entry?.columnId
		: (siteColumn?.id ?? SITE_COLUMN);
	return (
		<div className="space-y-3">
			<p className="max-w-xl text-xs leading-[1.6667] text-muted-foreground">
				{source.description}
			</p>
			{!entry?.enabled && !entry?.notice && (
				<p className="max-w-xl text-xs leading-[1.6667] text-muted-foreground">
					On in another browser. Turn it on to save here too; the browser asks
					for access to {source.hosts[0]}.
				</p>
			)}
			{notice && (
				<p
					role="status"
					className="flex max-w-xl items-start gap-1.5 text-xs leading-[1.6667] text-destructive"
				>
					<CircleAlert
						className="mt-0.5 h-3.5 w-3.5 shrink-0"
						aria-hidden="true"
					/>
					{notice}
				</p>
			)}
			{entry?.enabled && (
				<div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
					<Label htmlFor={columnFieldId} className="text-sm font-medium">
						Save to
					</Label>
					<ColumnSelect
						id={columnFieldId}
						columns={columns}
						value={chosen}
						className="w-full sm:w-64"
						onValueChange={(value) => {
							const columnId = value === SITE_COLUMN ? null : value;
							void chooseColumn(
								source,
								columnId,
								columns.find((column) => column.id === columnId)?.name ??
									`the ${source.column.name} column`,
							);
						}}
					>
						{!siteColumn && (
							<SelectItem value={SITE_COLUMN}>
								<ColumnLabel
									column={{
										...source.column,
										name: `${source.column.name} (new)`,
									}}
								/>
							</SelectItem>
						)}
					</ColumnSelect>
				</div>
			)}
			{entry?.enabled && source.keepOffSite && (
				<div className="border-t border-border pt-3">
					<div className="flex items-center gap-1">
						<p id={keepOffLabelId} className="text-sm font-medium">
							When you save on {site}
						</p>
						<KeepOffHelpButton site={site} />
					</div>
					<RadioCardGroup
						aria-labelledby={keepOffLabelId}
						className="mt-2 sm:grid-cols-2"
						value={entry.keepOffSite ? 'tablodge' : 'both'}
						onValueChange={(value) => {
							void chooseKeepOff(source, value === 'tablodge');
						}}
					>
						<RadioCard
							value="both"
							title={`Save on ${site} and in ${PROJECT.name}`}
							description={`${site} saves it as usual, and ${PROJECT.name} saves the same link.`}
						/>
						<RadioCard
							value="tablodge"
							title={`Save to ${PROJECT.name} only`}
							description={`${site} doesn't save it or show it as saved.`}
						/>
					</RadioCardGroup>
				</div>
			)}
			<div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
				{!entry?.enabled && entry?.notice === 'revoked' && (
					<Button
						variant="outline"
						size="sm"
						disabled={busy !== undefined}
						aria-label={`Allow access to ${source.hosts[0]} again for ${source.label}`}
						onClick={() => void add(source)}
					>
						<RotateCcw className="h-4 w-4" aria-hidden="true" />
						Allow again
					</Button>
				)}
				{!entry?.enabled && entry?.notice !== 'revoked' && (
					<Button
						variant="outline"
						size="sm"
						disabled={busy !== undefined}
						aria-label={`Turn on ${source.label} in this browser`}
						onClick={() => void add(source)}
					>
						<Power className="h-4 w-4" aria-hidden="true" />
						Turn on
					</Button>
				)}
				<Button
					variant="ghost"
					size="sm"
					disabled={busy !== undefined}
					aria-label={`Remove ${source.label}`}
					onClick={onRemove}
				>
					<Trash2 className="h-4 w-4" aria-hidden="true" />
					Remove
				</Button>
			</div>
		</div>
	);
}

export function SiteSourcesSettings({
	controller,
	columns,
	settings,
	onCatchUpChange,
}: {
	controller: SiteSourcesController;
	columns: readonly ColumnOption[];
	settings: Partial<Settings>;
	onCatchUpChange: (mode: SourceCatchUpMode) => void;
}) {
	const {
		sources,
		openingSavedPages,
		catchingUp,
		catchUpNotice,
		privateWindow,
		status,
		remove,
		dismissCatchUpNotice,
		undoLastCatchUp,
		openSourceSavedPage,
	} = controller;
	const [removing, setRemoving] = useState<SiteSource>();
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [openId, setOpenId] = useState<SiteSourceId>();
	const catchUpLabelId = useId();
	const panelBaseId = useId();

	if (privateWindow) {
		return (
			<p className="text-sm text-muted-foreground">
				Add or remove sites in a regular window. A save in a private window is
				added only when private windows use the regular library.
			</p>
		);
	}

	const listed = SITE_SOURCES.filter((source) => isListed(status(source)));
	const catchUpMode: SourceCatchUpMode =
		settings.sourceCatchUp === 'ask' ? 'ask' : 'add';
	return (
		<div className="space-y-4">
			<div>
				<p id={catchUpLabelId} className="text-sm font-medium">
					When a saved page has items {PROJECT.name} lacks
				</p>
				<RadioCardGroup
					aria-labelledby={catchUpLabelId}
					className="mt-2 sm:grid-cols-2"
					value={catchUpMode}
					onValueChange={(value) => {
						onCatchUpChange(value === 'ask' ? 'ask' : 'add');
					}}
				>
					<RadioCard
						value="add"
						title="Add them automatically"
						description="They go into the site’s column at once, and the notice offers Undo."
					/>
					<RadioCard
						value="ask"
						title="Ask first"
						description="Catch up now asks before it adds, and the notice offers Add them and Not now."
					/>
				</RadioCardGroup>
			</div>
			{catchingUp && (
				<div
					role="status"
					className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-xs text-muted-foreground"
				>
					<RefreshCw
						className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin"
						aria-hidden="true"
					/>
					<span>
						Checking {catchingUp.current.label} ({catchingUp.index + 1} of{' '}
						{catchingUp.total}) in a background tab…
					</span>
				</div>
			)}
			{!catchingUp && catchUpNotice && (
				<div
					role="status"
					className="flex items-start justify-between gap-2 rounded-md border border-border bg-muted px-3 py-2 text-xs leading-[1.6667]"
				>
					<span className="flex min-w-0 items-start gap-2">
						{catchUpNotice.isError ? (
							<CircleAlert
								className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive"
								aria-hidden="true"
							/>
						) : (
							<CheckCircle2
								className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
								aria-hidden="true"
							/>
						)}
						<span>{catchUpNotice.text}</span>
					</span>
					{catchUpNotice.undoId && (
						<Button
							variant="ghost"
							size="sm"
							className="-my-1 h-6 shrink-0 px-1.5 text-xs font-semibold text-primary"
							onClick={() => void undoLastCatchUp()}
						>
							Undo
						</Button>
					)}
					<IconTooltip label="Dismiss catch-up summary">
						<Button
							variant="ghost"
							size="icon"
							className="-mr-1 -mt-0.5 h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
							aria-label="Dismiss catch-up summary"
							onClick={dismissCatchUpNotice}
						>
							<X className="h-3.5 w-3.5" aria-hidden="true" />
						</Button>
					</IconTooltip>
				</div>
			)}
			{sources && listed.length === 0 && (
				<p className="rounded-md bg-muted px-3 py-3 text-sm text-muted-foreground">
					No sites added.
				</p>
			)}
			{sources && listed.length > 0 && (
				<ul className="divide-y divide-border rounded-md border border-border">
					{listed.map((source) => {
						const entry = status(source);
						const state = siteState(entry);
						const isOpen = openId === source.id;
						const panelId = `${panelBaseId}-${source.id}`;
						const badgeId = `${panelBaseId}-${source.id}-state`;
						const canOpenSavedPage = Boolean(
							entry?.enabled && source.savedPageUrl,
						);
						return (
							<li key={source.id} data-site-source={source.id}>
								<div className="relative flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-accent/50">
									<button
										type="button"
										className="flex min-w-0 flex-1 items-center gap-3 text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
										aria-expanded={isOpen}
										aria-controls={isOpen ? panelId : undefined}
										aria-describedby={badgeId}
										onClick={() => {
											setOpenId(isOpen ? undefined : source.id);
										}}
									>
										<SiteSummary source={source} problem={state.problem} />
									</button>
									{canOpenSavedPage && (
										<IconTooltip label={`Open saved page for ${source.label}`}>
											<Button
												variant="ghost"
												size="icon"
												className="relative z-10 h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
												disabled={Boolean(catchingUp) || openingSavedPages}
												aria-label={`Open saved page for ${source.label}`}
												onClick={() => void openSourceSavedPage(source)}
											>
												<ExternalLink className="h-4 w-4" aria-hidden="true" />
											</Button>
										</IconTooltip>
									)}
									<Badge
										id={badgeId}
										variant={state.variant}
										className="pointer-events-none shrink-0 text-center"
									>
										{state.badge}
									</Badge>
									<ChevronDown
										className={cn(
											'pointer-events-none h-4 w-4 shrink-0 text-muted-foreground transition-transform',
											isOpen && 'rotate-180',
										)}
										aria-hidden="true"
									/>
								</div>
								{isOpen && (
									<div
										id={panelId}
										role="region"
										aria-label={`${source.label} options`}
										className="border-t border-border px-3 py-3"
									>
										<SiteOptions
											source={source}
											entry={entry}
											columns={columns}
											controller={controller}
											onRemove={() => {
												setRemoving(source);
												setConfirmOpen(true);
											}}
										/>
									</div>
								)}
							</li>
						);
					})}
				</ul>
			)}
			<ConfirmationDialog
				open={confirmOpen}
				title={`Remove ${removing?.label ?? 'this site'}?`}
				description={
					removing &&
					`${PROJECT.name} gives back its access to ${removing.hosts[0]} and stops adding what you save there, also in your other synced browsers. Bookmarks it already added stay.`
				}
				confirmLabel="Remove"
				onOpenChange={setConfirmOpen}
				onConfirm={() => {
					setConfirmOpen(false);
					setOpenId(undefined);
					if (removing) {
						void remove(removing);
					}
				}}
			/>
		</div>
	);
}
