export type Row = {label: string; hint?: string};

export const ROWS = {
	style: {label: 'Style'},
	floatingBar: {
		label: 'Floating tab bar',
		hint: 'A rounded bar above the content',
	},
	barSize: {
		label: 'Floating bar size',
		hint: 'Full, small while scrolling, or always small',
	},
	barLabels: {
		label: 'Bottom bar labels',
		hint: 'Tab names in the bottom bar: under the open tab, under every tab, or hidden',
	},
	glassEffect: {
		label: 'Glass effect',
		hint: 'Frost the floating bar and buttons. Off is lighter on a slow phone',
	},
	openWith: {
		label: 'Open links in',
		hint: 'The default browser, an in-app tab, or one browser',
	},
	openApp: {label: 'Browser', hint: 'The app that opens your links'},
	privateOpenWith: {
		label: 'Private library links',
		hint: 'Open them somewhere other than your other links',
	},
	privateOpenApp: {label: 'Private browser', hint: 'The app for private links'},
	deviceName: {
		label: 'Device name',
		hint: 'Shown on sessions saved here. Empty uses your phone’s make and model',
	},
	syncSettings: {
		label: 'Sync settings',
		hint: 'Link options reach every device, the look and gestures your other phones. The device name and browsers stay here',
	},
	syncPrivate: {
		label: 'Sync the private library',
		hint: 'Off, it stays on this phone and never reaches your server',
	},
	backgroundSync: {
		label: 'Sync in the background',
		hint: 'About every 15 minutes with the app closed, and updates the widgets',
	},
	startupTab: {
		label: 'Open on',
		hint: 'The tab the app starts on. Shares and links still open where they always do',
	},
	theme: {label: 'Theme', hint: "Light, dark, or your phone's setting"},
	accent: {
		label: 'Accent color',
		hint: "Buttons and highlights. System follows your phone's color",
	},
	messagePosition: {
		label: 'Notice position',
		hint: 'Where the Undo notice appears',
	},
	toastDuration: {
		label: 'Notices stay',
		hint: 'How long an Undo notice stays',
	},
	compactSessions: {
		label: 'Compact session cards',
		hint: 'Tighter cards: no tab icon strip, description, or Saved on line',
	},
	sessionIcons: {
		label: 'Tab icons on session cards',
		hint: 'Small icons under the session name',
	},
	showSavedOn: {
		label: 'Show where a session was saved',
		hint: 'The device name on the card. Compact cards hide it',
	},
	expandSessions: {
		label: 'Keep sessions expanded',
		hint: 'Show all tabs without opening a card',
	},
	privateLockMode: {
		label: 'Lock automatically',
		hint: 'When the private library locks without you',
	},
	privateLockMinutes: {
		label: 'Lock after',
		hint: 'How long it waits without use',
	},
	showPrivateButton: {
		label: 'Private library button',
		hint: 'Off keeps a private library out of sight',
	},
	bookmarkView: {
		label: 'Show columns as',
		hint: 'Chips to swipe across, or a list of every column',
	},
	sessionView: {
		label: 'Show folders as',
		hint: 'Chips to swipe across, or a list of every folder',
	},
	sessionTap: {label: 'Tap a session'},
	sessionMain: {label: 'Main button on a session'},
	sessionSwipeRight: {label: 'Swipe a session right'},
	sessionSwipeLeft: {label: 'Swipe a session left'},
	linkSwipeRight: {label: 'Swipe a link right', hint: 'In an open session'},
	linkSwipeLeft: {label: 'Swipe a link left', hint: 'In an open session'},
	tap: {label: 'Tap a bookmark', hint: 'Open the link or edit it'},
	swipeRight: {label: 'Swipe a bookmark right'},
	swipeLeft: {label: 'Swipe a bookmark left'},
	siteIcons: {
		label: 'Site icons',
		hint: 'Through your server, or letter tiles only',
	},
	savePreview: {
		label: 'Preview links when saving',
		hint: 'Fetches the title and icon of the page you save',
	},
	afterShare: {
		label: 'After sharing to TabLodge',
		hint: 'When a share starts TabLodge, close it to return or stay open',
	},
	cleanTitles: {
		label: 'Clean page titles',
		hint: 'Remove counters such as (3) from titles',
	},
	removeTracking: {
		label: 'Remove tracking parameters',
		hint: 'Removes utm_source, fbclid and similar when opening or copying saved links. Stored links stay unchanged',
	},
	showUnder: {label: 'Under a bookmark title'},
	shortenAddresses: {
		label: 'Shorten addresses',
		hint: 'Hide https:// and www.',
	},
	markInsecure: {
		label: 'Mark links that are not secure',
		hint: 'An open lock next to http:// links',
	},
	markLocal: {
		label: 'Mark local links too',
		hint: 'Addresses on this device or home network',
	},
	spacing: {label: 'Compact bookmarks', hint: 'Tighter rows'},
	showAll: {
		label: 'Show All in the bookmark list',
		hint: 'The first item, listing every bookmark. Shared with the extension',
	},
	sortSessions: {
		label: 'Sort sessions',
		hint: 'Newest, oldest, last opened, name, most tabs, or your order. The extension uses it too',
	},
	sortBookmarks: {
		label: 'Sort bookmarks',
		hint: 'Only Manual order can be rearranged',
	},
	newBookmarkPosition: {
		label: 'Add new bookmarks to',
		hint: 'Bottom or top of a column under Manual order. The extension uses it too',
	},
	rememberLastBookmarkColumn: {
		label: 'Remember last bookmark column',
		hint: 'Pre-select the column you last saved to, or turn off to always use the first column. Website rules still win. The extension uses it too',
	},
	sessionName: {
		label: 'Session name',
		hint: 'How a new session is named. The name field on the save sheet wins when you type one',
	},
	sessionNameFallback: {
		label: 'Name to use when left empty',
		hint: 'Used when the name is left empty, with Ask each time',
	},
	sessionNameTemplate: {
		label: 'Session name template',
		hint: 'Placeholders: {date}, {time}, {weekday}, {title}, {domain}, {count}',
	},
	archiveSessions: {
		label: 'Archive sessions not opened for',
		hint: 'Moves them to the Archived folder when the app starts. Nothing is deleted',
	},
	askBeforeDeleting: {
		label: 'Ask before deleting',
		hint: 'Confirm before a bookmark, session or column is deleted. The extension uses it too',
	},
	trashRetention: {
		label: 'Keep items in the trash for',
		hint: 'Then deleted items are removed for good',
	},
	defaultShareMode: {
		label: 'Default shared link type',
		hint: 'Whether Get a link starts as a Snapshot or a Live link',
	},
	licences: {
		label: 'Open source licences',
		hint: 'The third party code this app is built from',
	},
} satisfies Record<string, Row>;

export type Section = {title: string; aliases: string[]; rows: Row[]};

export const SECTIONS = {
	appearance: {
		title: 'Appearance',
		aliases: [
			'look',
			'theme',
			'design',
			'android',
			'ios',
			'material',
			'color',
			'colour',
			'primary',
			'material you',
			'dynamic',
			'dark',
			'light',
			'night',
			'blur',
			'frosted',
			'liquid glass',
			'transparent',
			'toast',
			'snackbar',
			'undo',
			'messages',
			'notices',
			'tab names',
			'tab labels',
			'message position',
			'messages stay',
		],
		rows: [
			ROWS.style,
			ROWS.theme,
			ROWS.accent,
			ROWS.floatingBar,
			ROWS.barSize,
			ROWS.barLabels,
			ROWS.glassEffect,
			ROWS.messagePosition,
			ROWS.toastDuration,
		],
	},
	startup: {
		title: 'Startup',
		aliases: [
			'launch',
			'start',
			'open app',
			'cold start',
			'first screen',
			'home',
			'last used',
			'remember',
		],
		rows: [ROWS.startupTab],
	},
	syncApp: {
		title: 'Sync settings',
		aliases: ['phones', 'devices', 'share settings'],
		rows: [ROWS.syncSettings],
	},
	sessions: {
		title: 'Sessions',
		aliases: [
			'compact',
			'dense',
			'cards',
			'icons',
			'favicon',
			'expand',
			'swipe',
			'archive',
			'rename',
			'collapse',
			'hide',
			'device',
			'links',
			'address',
		],
		rows: [
			ROWS.sortSessions,
			ROWS.sessionName,
			ROWS.sessionNameFallback,
			ROWS.sessionNameTemplate,
			ROWS.archiveSessions,
			ROWS.sessionView,
			ROWS.sessionTap,
			ROWS.sessionMain,
			ROWS.sessionSwipeRight,
			ROWS.sessionSwipeLeft,
			ROWS.linkSwipeRight,
			ROWS.linkSwipeLeft,
			ROWS.compactSessions,
			ROWS.sessionIcons,
			ROWS.showSavedOn,
			ROWS.expandSessions,
		],
	},
	bookmarks: {
		title: 'Bookmarks',
		aliases: [
			'gesture',
			'swipe',
			'tap',
			'open',
			'edit',
			'move',
			'delete',
			'favicon',
			'icon',
			'share',
		],
		rows: [
			ROWS.bookmarkView,
			ROWS.tap,
			ROWS.swipeRight,
			ROWS.swipeLeft,
			ROWS.showUnder,
			ROWS.spacing,
			ROWS.showAll,
			ROWS.sortBookmarks,
			ROWS.newBookmarkPosition,
			ROWS.rememberLastBookmarkColumn,
			ROWS.siteIcons,
			ROWS.savePreview,
			ROWS.afterShare,
		],
	},
	extension: {
		title: 'Links and titles',
		aliases: ['browser', 'url', 'link', 'address', 'sessions', 'density'],
		rows: [
			ROWS.cleanTitles,
			ROWS.removeTracking,
			ROWS.shortenAddresses,
			ROWS.markInsecure,
			ROWS.markLocal,
		],
	},
	openLinks: {
		title: 'Open links',
		aliases: [
			'browser',
			'chrome',
			'firefox',
			'brave',
			'custom tab',
			'in app',
			'default browser',
			'incognito',
			'private mode',
			'private browser',
		],
		rows: [
			ROWS.openWith,
			ROWS.openApp,
			ROWS.privateOpenWith,
			ROWS.privateOpenApp,
		],
	},
	data: {
		title: 'Import and export',
		aliases: [
			'import',
			'import from a link',
			'shared page',
			'export',
			'backup',
			'file',
			'paste',
			'json',
			'csv',
			'html',
			'markdown',
			'onetab',
			'bookmarks file',
			'restore',
			'statistics',
			'stats',
			'erase',
			'delete everything',
			'clear',
		],
		rows: [],
	},
	trash: {
		title: 'Trash',
		aliases: [
			'deleted',
			'recover',
			'restore',
			'bin',
			'undelete',
			'empty trash',
			'retention',
			'confirm',
		],
		rows: [ROWS.askBeforeDeleting, ROWS.trashRetention],
	},
	private: {
		title: 'Private library',
		aliases: [
			'incognito',
			'private windows',
			'pin',
			'password',
			'forget',
			'lock',
			'lock now',
			'change password',
			'eye',
			'glasses',
			'send to private storage',
			'sent from regular windows',
		],
		rows: [
			ROWS.showPrivateButton,
			ROWS.privateLockMode,
			ROWS.privateLockMinutes,
		],
	},
	sync: {
		title: 'Sync',
		aliases: [
			'server',
			'connect',
			'token',
			'address',
			'disconnect',
			'sync now',
			'offline',
			'private',
			'background',
			'widget',
			'battery',
			'shared pages',
			'share link',
			'get a link',
			'live link',
			'snapshot',
			'password',
		],
		rows: [
			ROWS.syncPrivate,
			ROWS.backgroundSync,
			ROWS.deviceName,
			ROWS.defaultShareMode,
		],
	},
	excluded: {
		title: 'Excluded websites',
		aliases: ['exclude', 'block', 'ignore', 'domains', 'sites', 'hosts'],
		rows: [],
	},
	restore: {
		title: 'Restore defaults',
		aliases: ['reset', 'default', 'preferences', 'settings'],
		rows: [],
	},
	about: {
		title: 'About',
		aliases: [
			'licenses',
			'open source',
			'third party',
			'notices',
			'copyright',
			'credits',
			'apache',
			'mit',
		],
		rows: [ROWS.licences],
	},
	development: {
		title: 'Development',
		aliases: ['sample data', 'clear library', 'debug'],
		rows: [],
	},
} satisfies Record<string, Section>;

export const normalizeQuery = (text: string) => text.trim().toLocaleLowerCase();

const has = (text: string, query: string) =>
	text.toLocaleLowerCase().includes(query);

export const rowHit = (row: Row, query: string) =>
	has(`${row.label} ${row.hint ?? ''}`, query);

export const headHit = (section: Section, query: string) =>
	has(section.title, query) ||
	section.aliases.some((alias) => has(alias, query));

export function sectionVisible(section: Section, query: string): boolean {
	return (
		query === '' ||
		headHit(section, query) ||
		section.rows.some((row) => rowHit(row, query))
	);
}

export function matchCount(
	query: string,
	sections: readonly Section[] = Object.values(SECTIONS),
): number {
	let count = 0;
	for (const section of sections) {
		if (!sectionVisible(section, query)) {
			continue;
		}

		count +=
			section.rows.length === 0
				? 1
				: headHit(section, query)
					? section.rows.length
					: section.rows.filter((row) => rowHit(row, query)).length;
	}

	return count;
}

export const CONNECTED_ONLY_ROWS = new Set<Row>([
	ROWS.syncSettings,
	ROWS.syncPrivate,
	ROWS.backgroundSync,
	ROWS.deviceName,
	ROWS.defaultShareMode,
]);

export function visibleSections({
	dev,
	connected,
}: {
	dev: boolean;
	connected: boolean;
}): Record<string, Section> {
	return Object.fromEntries(
		(Object.entries(SECTIONS) as Array<[string, Section]>)
			.filter(([key]) => dev || key !== 'development')
			.map(([key, section]) => [
				key,
				key === 'sync' && !connected
					? {
							...section,
							rows: section.rows.filter((row) => !CONNECTED_ONLY_ROWS.has(row)),
						}
					: section,
			]),
	);
}
