import {useState, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {
	Code,
	ArrowUpRight,
	BookOpen,
	Bookmark,
	Bug,
	Check,
	CircleHelp,
	Database,
	ExternalLink,
	FileText,
	Globe,
	Keyboard,
	Layers2,
	LifeBuoy,
	Image as ImageIcon,
	Link2,
	MoreHorizontal,
	MousePointer2,
	MousePointerClick,
	RotateCcw,
	Scale,
	Search,
	Settings2,
	Tag,
	X,
} from 'lucide-react';
import {Badge, Button, Input, TooltipProvider} from '../shared/ui';
import '../../styles/extension-app.css';
import {ThemeProvider} from '../shared/theme';
import {SHORTCUTS_HINT, isFirefox, openShortcutsPage} from '../shared/browser';
import {PrivateWindowAppearance} from './private-window-appearance';
import {AppHeader, PageMain, type IconComponent} from './common';
import {PROJECT} from './project';

const SHORTCUTS_URL = 'chrome://extensions/shortcuts';
const normalizeSearchText = (value: string) =>
	value
		.toLocaleLowerCase()
		.replaceAll(/[^0-9a-z]+/g, ' ')
		.trim();

type GuideEntry = {
	title: string;
	body: ReactNode;
	searchText: string;
	gesture?: {
		label: string;
		icon: IconComponent;
	};
};

type GuideAction = {
	label: string;
	href: string;
	icon?: IconComponent;
};

type GuideSection = {
	id: string;
	title: string;
	icon: IconComponent;
	intro: string;
	keywords: string[];
	entries: GuideEntry[];
	action?: GuideAction;
};

function GestureBadge({
	label,
	icon: Icon,
}: {
	label: string;
	icon: IconComponent;
}) {
	return (
		<Badge variant="accent" className="gap-1.5 whitespace-nowrap">
			<Icon className="h-3.5 w-3.5" aria-hidden="true" />
			{label}
		</Badge>
	);
}

function MenuLocation({label}: {label: string}) {
	return (
		<Badge
			variant="outline"
			className="mx-0.5 inline-flex align-middle gap-1 whitespace-nowrap"
		>
			{label}
			<MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
			<span>menu</span>
		</Badge>
	);
}

function Key({children}: {children: ReactNode}) {
	return (
		<kbd className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-medium text-foreground">
			{children}
		</kbd>
	);
}

function Op({children}: {children: ReactNode}) {
	return (
		<code className="whitespace-nowrap rounded-sm bg-muted px-1 py-0.5 font-mono text-xs text-foreground">
			{children}
		</code>
	);
}

function Help() {
	const [shortcutsFailed, setShortcutsFailed] = useState(false);
	const [query, setQuery] = useState('');
	const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
	const hasTerms = (value: string) => {
		const normalized = normalizeSearchText(value);
		return terms.every((term) => normalized.includes(term));
	};

	const sections: GuideSection[] = [
		{
			id: 'quick-actions',
			title: 'Quick actions',
			icon: MousePointer2,
			intro:
				'Save a few tabs from the toolbar, or open the full dashboard to manage everything.',
			keywords: [
				'toolbar icon',
				'popup',
				'side panel',
				'save window',
				'action button',
			],
			entries: [
				{
					title: 'Toolbar button',
					body: `By default, the ${PROJECT.name} button opens a compact popup. Choose tabs and a session title there, or select Open Dashboard to open the full page.`,
					searchText:
						'default compact popup choose tabs session title open dashboard full page toolbar button',
				},
				{
					title: 'Change what the button does',
					body: 'In Settings, assign it to save selected tabs, the whole window, a tab group, the active tab, all windows, or to add the active tab to your first session. You can also choose whether to open the saved session afterward.',
					searchText:
						'settings toolbar button action selected tabs window group active tab all windows first session open after saving',
				},
				{
					title: 'Use the side panel',
					body: 'In Chromium browsers, choose Open the side panel in Settings under Toolbar button action. In every browser you can open it from the popup, the toolbar button’s right-click menu, the browser’s sidebar menu, or a keyboard shortcut. The side panel keeps your session list beside the page you are viewing. Its header has icons for the dashboard, recent snapshots, trash bin, and Settings. The TabLodge title and dashboard icon open the dashboard in a new tab.',
					searchText:
						'side panel sidebar session list beside page toolbar icon settings keyboard shortcut',
				},
				{
					title: 'Close duplicate tabs',
					body: 'Use Close duplicate tabs in the popup or at the top of the side panel Tabs section to close extra copies of the same page. Two tabs are duplicates when their web addresses match exactly, so a different query or fragment counts as a different page. It checks the tabs in all your normal windows. The most recently used copy stays open. Pinned tabs and the tab you are viewing in each window are never closed, and when one of them has duplicates, the other copies are closed. A toast offers Undo, which reopens the tabs in their window and position. Reopened tabs load fresh, so they lose scroll position and form data.',
					searchText:
						'close duplicate tabs remove extra copies same page address url pinned active most recently used all windows undo reopen popup side panel',
				},
			],
			action: {label: 'Open Settings', href: 'options.html', icon: Settings2},
		},
		{
			id: 'saving-sessions',
			title: 'Saving sessions',
			icon: Layers2,
			intro:
				'Save a set of tabs to come back to later. By default the saved tabs close; turn off Close tabs after saving to keep them open.',
			keywords: [
				'save tabs',
				'selected tabs',
				'pinned tabs',
				'tab groups',
				'session names',
			],
			entries: [
				{
					title: 'Save the tabs you want',
					body: 'Save from the popup, side panel, a keyboard shortcut, or a right-click menu. The save shortcut uses your selected tabs, or the whole window when no tabs are selected. Choose tabs and title in the popup starts with your selected tabs checked.',
					searchText:
						'popup side panel keyboard shortcut right-click menu selected tabs whole window choose tabs and title',
				},
				{
					title: 'What a session keeps',
					body: 'Each saved tab keeps its title, address, and notes. Tab groups are kept unless Ignore tab groups is on. Pinned tabs are skipped by default; turn on Include pinned tabs to save and restore them.',
					searchText:
						'title address url notes tab groups ignore groups pinned tabs include pinned tabs default',
				},
				{
					title: 'Select tabs and bookmark them together',
					body: 'Use the checkbox on a session card to select all its links, or select links one at a time. Ctrl or Command clicks, Shift clicks, and Alt-clicking a saved link also select tabs. The selection bar keeps Open, Bookmark, Export, and Share actions inline. Drag selected tabs to a bookmark column to add them together.',
					searchText:
						'select multiple saved tabs checkbox ctrl command shift alt click open export share bookmark selected drag bookmark column',
				},
				{
					title: 'Name a session',
					body: 'Choose a naming style in Settings. Ask each time prompts in the popup, dashboard, or side panel before saving. A direct-save toolbar action, shortcut, or right-click save opens a small rename window after saving. Leave the name empty to use the fallback name.',
					searchText:
						'name naming style ask each time date first tab custom fallback rename window shortcut right-click',
				},
				{
					title: 'Close tabs after saving',
					body: `This is on by default, and you can turn it off in Settings. ${PROJECT.name} saves and checks the session before closing tabs. Pinned tabs close only when Include pinned tabs is on. If a save closes every tab in a window, that window keeps a new tab by default. In Settings you can have it close instead when another browser window is open, and the browser switches to that window. The last window always stays open.`,
					searchText:
						'close tabs after saving delete remove verify pinned tabs include empty window close extra second window',
				},
			],
			action: {
				label: 'Save or naming settings',
				href: 'options.html?q=When+saving',
				icon: Settings2,
			},
		},
		{
			id: 'restoring-sessions',
			title: 'Restoring sessions',
			icon: RotateCcw,
			intro:
				'Restore a whole session. You can keep the original session and choose where tabs open.',
			keywords: [
				'restore tabs',
				'duplicate tabs',
				'new window',
				'split view',
				'keyboard modifiers',
			],
			entries: [
				{
					title: 'Session card previews',
					body: 'On wide layouts, collapsed session cards show favicon previews for saved tabs. In Settings › Session board, turn off Show favicon previews on session cards to hide the icons and overflow count.',
					searchText:
						'session card collapsed favicon icons preview strip hide overflow count settings session board',
				},
				{
					title: 'Session colors',
					body: 'Open Edit details from a session’s menu and choose a Color, from the same selector as the accent color and column colors, or type any #rrggbb. The color shows as a line along the top of the session card and syncs with the session. Choose None to remove it.',
					searchText:
						'session color colour card line accent hex edit details tint label',
				},
				{
					title: 'Folder colors',
					body: 'Edit a folder (or create one) and choose a Color. The folder’s icon takes that color in the folder selectors. Turn on Update session colors to folder color when moved and a session you move into that folder, from its menu, by dragging it onto the folder, or in Edit details, takes the folder’s color. Colors already set stay as they are, and a color you pick in Edit details in the same save wins. The Android app sets the color and the switch in New folder and Edit folder, and applies them when you move a session there.',
					searchText:
						'folder color colour switch update session colors move drag edit folder icon tint',
				},
				{
					title: 'Device names on sessions and bookmarks',
					body: 'With sync connected, Settings › Sync has a Device name. It starts as the browser and system, such as Chrome on macOS, and you can change it to something like Berkay’s MacBook. Each session and bookmark you save records that name, including saves from Sources and from the phone. Session cards show where each one was saved, with a computer or phone icon, and a bookmark shows Saved on and the device when you edit it. Imported bookmarks and bookmarks saved before this have none. The name belongs to this browser only. Renaming it does not change what was already saved. Searching sessions also matches the device name, and from:phone, from:computer, or from:"a device name" keeps what was saved there.',
					searchText:
						'device name which device saved session bookmark computer phone mobile desktop sync settings rename where saved from saved on',
				},
				{
					title: 'Site icons',
					body: 'With a sync server connected, a bookmark or saved tab whose site the browser has no icon for, such as an imported link, gets its icon from your server. The server fetches it, so the site never sees this browser, and the icon is kept on this device. Settings › Site icons is Through my server by default; choose Browser only to show just the browser’s own icons. It is one setting with the Android app, where Browser only is Letter tiles only, and with Sync settings on a change here reaches your phone and your other browsers. Without a server nothing is asked.',
					searchText:
						'site icons favicon missing imported links letter tile globe sync server through my server browser only',
				},
				{
					title: 'Preview links on hover',
					body: 'With a sync server connected, turn on Settings › Preview links on hover. Rest the pointer on a bookmark or saved tab, or move keyboard focus to it, and a card shows the page image, title, and description. Escape closes it. The server fetches the page, so the server and the site see its address, and nothing goes to any other service. It is off by default.',
					searchText:
						'link preview hover card page image description og image sync server thumbnail focus escape',
				},
				{
					title: 'Share a page by link',
					body: 'With a sync server connected, Share › HTML page also offers Get a link. Choose Snapshot (a frozen copy) or Live link (a single column or session whose page updates automatically after your edits sync), and optionally protect either with a password. Your server keeps the page and gives it a link with random characters that cannot be guessed; the link is copied and shown with Copy and Open. You can choose the default link type in Settings › Data › Default shared link type. A column’s or session’s Share lists the links made from it, and Shared pages in the dashboard menu (and Settings › Sync) lists every page with its kind (Snapshot or Live) and password status; Delete asks, then takes the page down so the link stops working. Private windows never upload. Older servers explain which features need an update. On Cloudflare’s free plan, page views count against the same daily limit as sync.',
					searchText:
						'share link upload server publish public web page html page shared pages delete copy link url get a link live link snapshot password default share',
				},
				{
					title: 'Add a shared page to TabLodge',
					body: 'Someone sent you a TabLodge shared page? Open it, click TabLodge in the toolbar, and choose Add this shared page. Or paste its address into Import › From a link on the dashboard. If the page has a password, TabLodge asks for it before showing or importing any links. The review shows its columns or sessions before anything is saved, and links you already have are skipped. TabLodge fetches the page once from your browser, without your token.',
					searchText:
						'import from a link shared page add to tablodge paste address url receive friend password',
				},
				{
					title: 'Keep or remove restored tabs',
					body: 'Settings controls whether restored tabs stay in their session or are removed after a successful restore. You can also choose the destination window and what to do when a URL is already open.',
					searchText:
						'settings restore keep remove saved tabs successful restore destination current window new window duplicate urls already open skip',
				},
				{
					title: 'Restore saved window size and position',
					body: 'When enabled, sessions opened in a new window use the size and position recorded when you saved the whole window. Your browser or window manager may override those bounds, especially with tiling window managers.',
					searchText:
						'restore saved window size position bounds new window tiling window manager monitors',
				},
				{
					title: 'Switch workspaces',
					body: 'Choose Switch to this session in the menu of a session on the dashboard, or the switch button next to a session in the popup or side panel, to save the tabs in this window as a new session and open that session in their place. Pinned tabs and pages that cannot be saved stay open. The item is off while this window has no tab it could save.',
					searchText:
						'switch workspace context swap current window save open another session pinned tabs',
				},
				{
					title: 'Update or split a session',
					body: 'In the menu of a session on the dashboard, Update from this window copies the tabs of the window you are in into the saved session. Replace all links swaps its links for the web tabs in this window, and Add missing tabs appends the tabs the session does not hold yet. Excluded sites, pinned tabs, and the duplicate setting work as they do when saving, and no tab is opened or closed. The session keeps its name, folder, description, and the notes on links it still holds. To split a session, select some of its links with their checkboxes and choose Split in the selection bar, or Split selected links in the session menu. The links move into a new session next to it. A split view pair moves only when you select both halves, and at least one link must stay behind. Each action shows an Undo button for a couple of minutes.',
					searchText:
						'update from this window replace all links add missing tabs append refresh session split divide new session selected links undo current window',
				},
				{
					title: 'Use a click modifier',
					body: (
						<>
							<Key>Ctrl</Key> or <Key>⌘</Key> click to keep the saved session.{' '}
							<Key>Shift</Key> click to open it in a new window.
						</>
					),
					searchText:
						'ctrl control command cmd meta click keep original session shift click new window',
				},
				{
					title: 'Split view',
					body: 'Tabs saved side by side reopen as a split view in Chromium 155 or newer. Settings can instead open them as separate tabs, and the browser may do the same if it cannot recreate the split. Firefox has no split view, so the pair opens as neighboring tabs.',
					searchText:
						'split view side by side chromium 155 separate neighboring tabs',
				},
			],
			action: {
				label: 'Restore settings',
				href: 'options.html?q=When+restoring',
				icon: Settings2,
			},
		},
		{
			id: 'bookmarks',
			title: 'Bookmarks',
			icon: BookOpen,
			intro:
				'Keep useful pages on your bookmark board, arranged in columns you choose.',
			keywords: [
				'bookmark board',
				'columns',
				'board view',
				'focus view',
				'drag and drop',
				'browser star',
				'import bookmarks',
				'export bookmarks',
			],
			entries: [
				{
					title: 'Add a page or link',
					body: 'Bookmark the current page from the popup or a right-click menu, or use the Bookmark this page shortcut. When adding, pasting, or importing bookmarks, the column selector starts on the column that took your newest bookmark, or the first column if none has. Turn off Remember last bookmark column in Settings › Bookmark board to always start on the first column instead, in both the extension and the Android app. Columns that Sources fills never count, so saves on a site do not move it. Choose New column in it to name a destination. It is created when you save or import. Under Manual order, new bookmarks go to the bottom of a column by default; choose Top in Settings › Bookmark board › Add new bookmarks to to place newly saved bookmarks at the top instead, in both the extension and the Android app. In Settings, the browser bookmark star can prompt you to add the page here or add it automatically. Under Advanced in the Edit column dialog, list websites (or a site and path such as github.com/bberka) for the column, and pages on those sites (and their subdomains) saved with the toolbar popup, the Bookmark this page shortcut, or the browser star go into that column without asking. The longest match wins when several columns match. In the same dialog, give a column an icon and a color from the accent palette (or any #rrggbb): its icon takes the color and its header gets a line in it, and the color syncs with the Android app. None, or Clear, removes it.',
					searchText:
						'add bookmark current page popup right-click shortcut browser star ctrl cmd d automatic prompt new bookmark position top bottom prepend append',
				},
				{
					title: 'Images, PDFs, and videos',
					body: 'A bookmark that links to an image, a PDF, or a video gets a small mark on the corner of its site icon on the board, in the side panel, and in search. It is read from the address (an ending such as .jpg or .pdf, a video page on YouTube or Vimeo, or a PDF on arXiv), so nothing extra is stored or fetched. Screen readers say the kind before the bookmark’s name.',
					searchText:
						'image picture photo pdf document video kind type icon mark badge jpg png youtube vimeo arxiv',
				},
				{
					title: 'Tags',
					body: 'Each bookmark shows its tags as small labels under its name. One tag comes from the address: movie (IMDb, Letterboxd), show, video (YouTube, Vimeo), music (Spotify, SoundCloud, Bandcamp), image, pdf, repo (GitHub, GitLab, Codeberg), read (Medium, Substack, dev.to), docs, discussion (Reddit, Hacker News, Stack Overflow, X, Bluesky), shop, or recipe. It is worked out on this device from the address alone, so nothing is fetched and older bookmarks get it too. Add your own in the Tags field when you add or edit a bookmark: type a tag and press Enter or a comma. Remove the automatic tag there with its × to keep it off that bookmark; Show automatic tag puts it back. Saving an edit that removes a tag shows Undo. The tag button next to the bookmark search lists every tag with how many bookmarks have it, and picking tags filters the board. Your own tags go into JSON, CSV, and browser bookmark exports (TAGS=) and full backups, come in from Raindrop, Pinboard, Linkwarden, Karakeep, wallabag, and browser files, and sync with the Android app through a sync server that supports tags.',
					searchText:
						'tag tags label labels kind type automatic movie film show video music repo article read docs discussion shop recipe filter edit tags remove undo',
				},
				{
					title: 'Add a note to a bookmark',
					body: 'Write a note in the Notes field when you add a bookmark (on the dashboard, in the toolbar popup, or in the Bookmark this page window) or edit one, for example why you saved the page. The field stays one line until you click into it. It shows under the bookmark’s title (one line in the compact layout), search and the palette find it, and it goes into JSON, CSV, Markdown, and browser bookmark exports and full backups. Clear the field to remove it. The Android app has the same field, and a sync server that supports notes carries them between the two.',
					searchText:
						'bookmark note notes description comment why saved edit dialog search export',
				},
				{
					title: 'Save an image',
					body: `Right-click an image, open ${PROJECT.name}, and choose Save image to and a column. The image is bookmarked there, as Bookmark image to does, and the picture itself is kept on this device, so it is still there after its address expires. A note on the page says what was saved. ${PROJECT.name} reads the image from inside the page and asks for no website access, so a site that refuses that request gets a bookmark without its picture, and the note says so. An image that is already bookmarked keeps its bookmark and gains the picture. It keeps JPEG, PNG, GIF, WebP, and AVIF images, up to 10 MB each and 100 MB on this device; when either is full, the bookmark is still added and the note says the picture was not kept. On the bookmark board the bookmark shows the picture’s thumbnail in place of the site icon. Open image in the bookmark’s menu shows the picture with its type, size, and the date it was saved; Download there saves the original file, and Delete image, there or in the menu, removes the picture at once and keeps the bookmark, with Undo in the toast. Settings › Recovery & backups shows how much of the 100 MB is used. A picture goes to the trash with its bookmark and is deleted when the trash is emptied. The picture file stays on this device. With a sync server that supports it, a small thumbnail syncs, so your other browsers and the Android app show it and say which device holds the picture; deleting the image on one device deletes it on all of them. A full backup includes every picture as a file in the ZIP’s images folder, so a backup with many pictures is large. Images are never kept from private windows, and the Android app shows thumbnails only.`,
					searchText:
						'save image picture photo keep original file right-click menu thumbnail open image viewer download delete image expire signed address storage full limit 10 MB 100 MB sync thumbnail backup zip android other device',
				},
				{
					title: 'Save offline copy of a page',
					body: `Save offline copy saves the readable text of the open page on this device, so you can still read it after the page changes or disappears. Choose it from the toolbar popup, the page’s right-click menu (under ${PROJECT.name}), or a saved link’s menu in the side panel when that link is the open tab and ${PROJECT.name} may read it, which it can after you use the toolbar button or the right-click menu on that tab. A page that is not saved yet is bookmarked to hold the copy. Open copy in a bookmark’s or saved tab’s menu shows it in a reader with the date it was kept and the original link; Delete copy there removes it at once and keeps the link; Undo in the toast brings it back. A copy is text only, never shown as the page’s own HTML, and stays on this device: it does not sync. It goes to the trash with its link and is deleted when the trash is emptied. Each copy holds up to 1 MB of text and the device up to 25 MB of copies; when either is full, ${PROJECT.name} says so. Copies are never kept from private windows. Open in Internet Archive is the other choice for a page that is gone: it needs no copy, but only works for pages the Archive captured, and not for pages behind a sign-in. The Android app keeps copies of any saved link the same way, from the link’s menu.`,
					searchText:
						'keep a copy page copy save offline read later reader readable text article archive link rot dead link gone deleted open copy delete copy storage full limit 25 MB internet archive wayback',
				},
				{
					title: 'Bookmark quick actions',
					body: 'By default, each bookmark has a quick action button to open it in a new tab. In Settings › Bookmark board, choose up to three actions, such as Open in a private window (Chrome and Brave only, off by default) for buttons beside each bookmark’s menu. Selected actions appear first in the picker, and Move up or Move down changes their order on the bookmark. Remove them all to hide the buttons. Delete moves the bookmark to the trash and offers Undo in a toast.',
					searchText:
						'quick action buttons open new tab private window incognito bookmark menu copy edit delete checkbox settings',
				},
				{
					title: 'Move and add links',
					body: 'Drag bookmarks between columns to move or reorder them; the All item of the Focus view only lists them, so open a column to reorder. The sort button in the bookmarks toolbar lists a column by Newest, Oldest, Title, or Site; only Manual order can be rearranged by dragging, and the other sorts leave your own order untouched. The page scrolls on its own while you hold a drag near the top or bottom edge of the window or of a scrolling column, faster the closer you get. Without a mouse, open a bookmark’s or column’s menu and choose Move up, Move down, Move left, or Move right; open a session’s menu to move it up or down. Move to column… and Add to session… open a searchable list, so a bookmark reaches any of your columns or sessions without scrolling a menu. Type to narrow the list, use the arrow keys and Enter to choose, and press Escape to close it without a change. Move to column… sends the bookmark to another column, and Add to session… saves its link in a saved session. Drag a browser link or a link from a saved session onto a column. Drop a browser link or a bookmark onto a saved session to add it there too. You can also paste one or more links on the dashboard, outside a text field, to open Add bookmark. Choose Session there to add the links to a saved session instead of a column. When you paste several links, choose New session in the session list to save them as a new session, with a name if you like.',
					searchText:
						'drag reorder sort move scroll edge keyboard menu up down left right browser link saved session paste one several links dashboard text field add bookmark column new session color colour icon palette move to column add to session searchable list picker search type arrow keys enter escape',
				},
				{
					title: 'Choose Board or Focus view',
					body: 'Use the view button in the bookmarks toolbar to switch between Board and Focus. Board shows every column in a grid. Focus shows a column list next to one open column. Drag a column in that list to reorder it, or use Move up and Move down in its menu. With more than six columns, a banner above the board offers the switch to Focus; Not now hides it for good on this browser. Limit bookmarks shown at a time is on by default, so a busy column scrolls inside the panel instead of making the page tall. The choice is saved in Settings › Bookmark board.',
					searchText:
						'board focus view column list single column switch layout grid panel scroll busy column drag reorder many columns banner suggestion',
				},
				{
					title: 'Change column width and spacing',
					body: 'In Settings › Bookmark board, Bookmark column width sets how narrow a column can get in Board view, from Narrow to Extra wide. Columns per row sets the most columns in a row, and a smaller window still shows fewer. Default width with Automatic columns keeps the layout from Dashboard width. Bookmark density set to Compact tightens the gaps, padding, and rows in Board and Focus so more bookmarks fit on screen. Focus view always shows one column beside the list, so width and columns per row only change Board.',
					searchText:
						'column width narrow wide extra wide columns per row grid density compact comfortable spacing padding margin tighter board focus layout settings',
				},
				{
					title: 'Keep long columns compact',
					body: 'If a column has many bookmarks, open Settings › Bookmark board and set Limit bookmarks shown at a time. In Board and Focus, the column keeps that many bookmarks visible and scrolls through the rest. All bookmarks stay loaded, so there is no Show more button. This setting is on by default at 16 bookmarks.',
					searchText:
						'limit bookmarks links render many column settings performance scroll pane compact long column all loaded default 16',
				},
				{
					title: 'Select several bookmarks',
					body: 'Use Select bookmarks beside bookmark search to turn selection mode on or off. You can also hold Alt (Option on Mac) and hover a bookmark to reveal its selection checkbox, or choose Select bookmark from its menu. In selection mode, click bookmarks or use Tab and Space to select them. Hold Shift and click, or press Shift+Space, to select every visible bookmark between the last selection and the current one. Clicking with Ctrl (Command on Mac) still opens a link in a new tab. The selection bar keeps Open, Move, Export, Share, Add to session…, and Delete actions inline. Drag selected bookmarks within the board or drop them onto a session to add them there. Clear bookmark selection clears the selection, and so does moving the selected bookmarks; Escape exits selection mode. Deleted bookmarks offer Undo and go to the trash bin.',
					searchText:
						'select multiple bulk bookmarks alt option shift range ctrl command checkbox drag move delete undo keyboard space escape',
				},
				{
					title: 'Find duplicate bookmarks',
					body: (
						<>
							Use the <MenuLocation label="Dashboard" /> at the top of the page
							and choose Find duplicate bookmarks to list web addresses saved
							more than once on the board, in any column. Each address shows its
							copies and the column each is in. The oldest copy is kept unless
							you choose another. Remove extra copies moves the rest to the
							trash bin, and Undo restores them. Nothing is removed until you
							choose it. Sessions are not checked, because the same address in
							two sessions is normal. Find duplicate bookmarks is greyed out
							while there are no bookmarks, and Share and export is greyed out
							while there are no bookmarks or sessions.
						</>
					),
					searchText:
						'find duplicate bookmarks cleanup remove extra copies same address url saved twice columns keep oldest undo trash bookmarks toolbar menu',
				},
				{
					title: 'Import or export bookmarks',
					body: (
						<>
							On the dashboard, use the <MenuLocation label="Dashboard" /> at
							the top of the page to import a file, your browser bookmarks, or
							text you paste, or to share and export bookmarks. Import reads
							JSON, browser bookmark HTML, CSV, Markdown, and plain URL lists,
							from a file or pasted into the dialog itself, and lets you skip or
							add duplicates again. With Columns from folders, bookmark folders
							become columns; folders with the same name merge, and links
							without a folder go in the first column. One column puts every
							link in a column you choose. Use a column’s menu to export that
							column or all bookmarks.
						</>
					),
					searchText:
						'share and export dashboard bookmarks toolbar menu import export back up share JSON HTML CSV markdown url list browser bookmarks paste text field what another app exported duplicates skip add again columns from folders one column',
				},
				{
					title: 'Save from YouTube, Reddit, Spotify, and other sites',
					body: (
						<>
							In Settings › Sources, choose Add a site, search for the site, and
							pick it: YouTube Watch later, Reddit saved, X bookmarks, Instagram
							saved, GitHub stars, Hacker News favorites, Stack Overflow
							bookmarks, dev.to reading list, Lobsters saved, Bluesky saved
							posts, SoundCloud likes, Spotify library, Letterboxd watchlist,
							IMDb watchlist, Goodreads Want to Read, Medium reading list, or
							Substack saved. The browser asks for access to that site only, and
							nothing runs there until you allow it. Only the sites you added
							are listed. Then, when you save something there, {PROJECT.name}{' '}
							bookmarks the same link in the site&apos;s own column, or in the
							one you choose under Save to. The first save creates the
							site&apos;s column with an icon and a color for that site, which
							you can rename and change like any column; saves keep going there.
							It also starts with the site&apos;s address in its websites (under
							Advanced in the Edit column dialog), so a page on that site you
							bookmark with the toolbar popup, the Bookmark this page shortcut,
							or the browser star goes there too, unless another column already
							lists that site. Remove the address to stop that. Each site has
							one such column on all your devices, even when two of them save at
							the same time. Add bookmark never starts on a site&apos;s column,
							so saves on a site do not change where your own bookmarks go. When
							you delete a site&apos;s column, {PROJECT.name} also offers to
							stop saving from that site, which removes the site as Remove does;
							without that, the next save there creates the column again. Undo
							brings the site back too, after asking for its access again. On
							the Android app, the column list says which site a column is saved
							from. It saves a video you add to Watch later, a Reddit post or
							comment, an X post you bookmark, an Instagram post or reel, a
							GitHub repository you star (titled with its name and description),
							a Hacker News story you favorite, a Stack Overflow question you
							bookmark, a dev.to article you save to your reading list, a
							Lobsters story you save, a Bluesky post you save, a track or
							playlist you like on SoundCloud, a song, album, playlist, show, or
							episode you save to your Spotify library in the web player, a film
							you add to your Letterboxd or IMDb watchlist, a book you mark Want
							to Read on Goodreads, a Medium story you bookmark, or a Substack
							post you save. Medium and Substack publications on their own
							domains are not covered. Posts from X, Instagram, and Bluesky are
							titled with the start of their text or caption. A Hacker News or
							Lobsters story is saved at the address it links to, with its
							discussion page in the note; a text post with no link is saved at
							its discussion page. Under Save to, under each added site, you can
							choose another column; if that column is deleted, saves go to the
							site&apos;s own column again until you choose one. A small notice
							in the page, in your {PROJECT.name} theme and accent color, offers
							Undo; press Tab to reach it. A link already in your bookmarks or
							in the trash bin is not saved again. {PROJECT.name} only watches
							for your own clicks on the site&apos;s save controls (and, on the
							saved pages listed below, reads the saved list shown there), reads
							the link from the page (and, on a site set to Save to{' '}
							{PROJECT.name} only, stops that click), and makes no network
							requests of its own; the bookmark syncs only if you connected your
							own server. It recognizes the English labels of those controls.
							The Bookmark button on X, Star on GitHub, and the save buttons on
							Stack Overflow and dev.to work in any language, and so do Like on
							SoundCloud, the save buttons on Spotify and IMDb, Want to Read on
							Goodreads, and the bookmark on Medium; the Share menu item on X
							and the save button on Bluesky work in English. If a site changes
							its page so {PROJECT.name} can no longer read it, nothing is saved
							and Settings says so. In a private window, saves are added only
							when private windows use the regular library. With your own sync
							server connected, the sites you added, their Save to column, and
							Save to {PROJECT.name} only reach your other browsers. Each
							browser still asks for its own access: a site added elsewhere
							shows On in another browser under Sources, and its row has Turn
							on, and the bookmarks page says so once. Remove asks first, then
							takes a site out of the list in every connected browser and gives
							its access back. Removing its access in one browser&apos;s
							extension settings stops it only there; Settings then says so next
							to the site and offers Allow again. To catch up on saves you made
							on your phone or before you added the site, use Open saved pages
							in Settings › Sources (or Open saved page on a site&apos;s row),
							or open the site&apos;s saved page yourself: your saved page on
							Reddit (new or old Reddit), Watch later on YouTube, your bookmarks
							on X, All posts or a collection under Saved on Instagram, or your
							own stars on GitHub. Open saved pages opens each added site that
							has access and a saved page reader in a background tab, grouped
							into a Saved pages tab group where the browser supports it;
							Instagram saved is skipped because its saved page address includes
							your username, so open it from your Instagram profile. Catch-up
							runs in background tabs once the page loads its list, though some
							sites load their list only when you switch to the tab. When some
							of the saved items it shows are not in {PROJECT.name}, they are
							added to the site&apos;s column in the order the site lists them,
							and a notice says how many, with Undo. The time to undo starts
							when you first see the notice, so a background tab you open later
							still offers it, for up to seven days. Under When a saved page has
							items {PROJECT.name} lacks, choose Ask first to be offered Add
							them and Not now instead; Not now keeps the notice quiet until
							something new appears there, and an item answered Not now is never
							added automatically. It counts only what the page has loaded, so
							scroll down, or go to the next page, for more; X keeps only the
							posts near the screen, so it counts those. Saved comments are
							included on old Reddit only. Someone else&apos;s GitHub stars are
							never offered. The other sites don&apos;t offer this yet. Hacker
							News, Letterboxd, Goodreads, and IMDb lists can be public, and
							telling your own list from someone else&apos;s has not been
							checked on a signed-in page. The saved pages of Stack Overflow,
							Lobsters, dev.to, Bluesky, SoundCloud, Spotify, Medium, and
							Substack have not been checked on a signed-in account with saves.
						</>
					),
					searchText:
						'sources settings add a site remove open saved pages open saved page background tabs tab group skipped username youtube watch later reddit saved posts comments x twitter bookmarks instagram reels github stars star repository hacker news hn favorite stack overflow bookmark question dev.to devto reading list lobsters bluesky soundcloud like spotify library letterboxd imdb watchlist goodreads want to read medium substack saved page catch up existing saves phone add them not now say how many undo add them automatically ask first save automatically site access permission column icon color undo private window trash delete column stop saving add bookmark default sync other browser on in another browser turn on',
				},
				{
					title: 'Keep saves off the site',
					body: (
						<>
							Settings › Sources lists each added site as one row. Open a row to
							see its options. When you save on the site offers two choices.
							Save on the site and in {PROJECT.name}, the default, lets the site
							save as usual and bookmarks the same link. Save to {PROJECT.name}{' '}
							only stops your click on the site&apos;s save control before the
							site sees it, so the item goes only into the site&apos;s column in{' '}
							{PROJECT.name} (or the one under Save to). The site&apos;s saved
							list won&apos;t include it, the button doesn&apos;t turn to saved,
							and the site can&apos;t use the save for its recommendations. To
							save only on the site, remove the site from Sources. The notice in
							the page offers Undo and Also save on the site, which passes the
							same click on to the site; press Tab to reach them. Notices stack
							in the corner, up to three, and each keeps its own Undo. Hold
							Shift as you click to save on the site and in {PROJECT.name} once.
							If {PROJECT.name} can&apos;t read which item you saved, or
							can&apos;t save it, the click goes on to the site, so a save is
							never lost. The site&apos;s own keyboard shortcuts still save
							there. {PROJECT.name} blocks no network requests, hides nothing on
							the site, and doesn&apos;t stop the site learning from anything
							else you do there. Items you saved on the site before stay saved
							there. Medium doesn&apos;t offer the choice: its bookmark button
							opens Medium&apos;s Save to list panel, and the page doesn&apos;t
							say whether the story is already in a list, so stopping the click
							would also stop you moving or removing it.
						</>
					),
					searchText:
						'keep saves off the site save to tablodge only youtube watch later x twitter reddit instagram github star hacker news favorite stack overflow dev.to reading list lobsters bluesky soundcloud like spotify library letterboxd imdb watchlist goodreads want to read substack medium bookmark save stop click shift also save on this site undo recommendations privacy sources',
				},
			],
			action: {
				label: 'Open bookmarks',
				href: 'newtab.html#bookmark-library',
				icon: Bookmark,
			},
		},
		{
			id: 'right-click',
			title: 'Right-click actions',
			icon: MousePointerClick,
			intro: `The action depends on what you right-click. Each browser menu groups ${PROJECT.name} actions under one item.`,
			keywords: [
				'context menu',
				'right click',
				'right-click',
				'link menu',
				'page menu',
				'selection menu',
				'toolbar menu',
				'tab menu',
			],
			entries: [
				{
					title: 'On a link',
					gesture: {label: 'Right-click a link', icon: Link2},
					body: 'Bookmark the link to a column or to a new one.',
					searchText: 'right-click link bookmark column',
				},
				{
					title: 'On an image or a video',
					gesture: {label: 'Right-click an image or a video', icon: ImageIcon},
					body: 'Bookmark image to and Bookmark video to save the address of the image, video, or sound to a column or a new one, titled with the site it was on. Nothing is downloaded. A video that streams (most video sites) has no address of its own, so its page is saved, with the page’s title. An address you already bookmarked, or one in the trash bin, is skipped: restore it from the trash bin instead. On sites such as YouTube the player covers the video, so the page menu appears: Bookmark this page to saves the watch page.',
					searchText:
						'right-click image picture photo video audio sound stream youtube bookmark image bookmark video address duplicate trash',
				},
				{
					title: 'On a PDF',
					gesture: {label: 'Right-click the PDF', icon: MousePointerClick},
					body: 'The browser’s PDF viewer shows the page menu, so Bookmark this page to saves the PDF. You can also right-click a link to a PDF, or use the toolbar button on the PDF’s tab.',
					searchText:
						'right-click pdf document viewer bookmark page link toolbar',
				},
				{
					title: 'On a page',
					gesture: {label: 'Right-click the page', icon: MousePointerClick},
					body: 'Bookmark the current page, send this tab to one of your ten most recent sessions or to a new session, keep a readable copy of the page, or save the selected tabs, this window, or the tabs in all windows.',
					searchText:
						'right-click page bookmark current tab send tab to session recent new session keep a copy whole window selected tabs all windows save',
				},
				{
					title: 'On selected text',
					gesture: {
						label: 'Select text, then right-click',
						icon: MousePointer2,
					},
					body: "Search your saved tabs and bookmarks for the selected words, or choose Save quote to keep the text in the note of the page's bookmark. A page with no bookmark gets one in the column Add bookmark would pick; a page already saved in a session keeps the quote in that link's notes. Each quote is followed by a link that opens the page scrolled to the passage and highlights it. Notes show that link as Go to passage; editing, copying, or exporting the note gives the full address. More quotes from the same page are added below, and a message on the page offers Undo. A note holds up to 10,000 characters, and a quote that does not fit is not saved.",
					searchText:
						'select text selection right-click search saved tabs bookmarks words save quote highlight passage go to passage note text fragment undo',
				},
				{
					title: `On the ${PROJECT.name} toolbar icon`,
					gesture: {
						label: `Right-click the ${PROJECT.name} icon`,
						icon: MousePointerClick,
					},
					body: 'Open the dashboard, open the side panel (where the browser has one), save this window, exclude the current site from saves, or open Help and Settings. The icon briefly shows a checkmark when an action finishes.',
					searchText:
						'right-click toolbar icon dashboard side panel sidebar save window exclude website site help settings checkmark done',
				},
				{
					title: 'On a tab in the tab strip',
					gesture: {label: 'Right-click a tab', icon: MousePointerClick},
					body: `In Firefox and in Chrome 150 or newer, the tab strip’s menu has the page actions too, and they act on the tab you right-clicked, even when it is not the active one. Save selected tabs saves your selected tabs when you right-click one of them, and only that tab otherwise. Older versions of Chrome do not show ${PROJECT.name} in this menu.`,
					searchText:
						'tab strip right-click tab firefox chrome 150 chromium edge brave bookmark this tab send to session save selected tabs window',
				},
			],
			action: {
				label: 'Choose right-click menus',
				href: 'options.html?q=Right-click+menus',
				icon: Settings2,
			},
		},
		{
			id: 'search-and-shortcuts',
			title: 'Search and shortcuts',
			icon: Search,
			intro: 'Find saved items and actions without browsing the whole page.',
			keywords: [
				'global search',
				'command palette',
				'finder',
				'hotkeys',
				'keys',
				'Ctrl K',
				'slash',
			],
			entries: [
				{
					title: 'Search the dashboard',
					body: 'Use the search field to find sessions and saved tabs by name or page details.',
					searchText:
						'search field dashboard sessions saved tabs name page details title url',
				},
				{
					title: 'Search operators',
					body: (
						<>
							The palette, both dashboard searches, and the Android app
							understand these operators beside plain words. Combine them
							freely.
							<ul className="mt-2 list-disc space-y-1 pl-5">
								<li>
									<Op>"exact phrase"</Op> matches the words in that order.
								</li>
								<li>
									<Op>-word</Op> leaves out results that contain the word, and{' '}
									<Op>-"two words"</Op> a phrase.
								</li>
								<li>
									<Op>site:github.com</Op> keeps links on that site and its
									subdomains.
								</li>
								<li>
									<Op>in:sessions</Op>, <Op>in:bookmarks</Op>, <Op>in:tabs</Op>{' '}
									(saved tabs), and <Op>in:open</Op> (open tabs) keep one kind
									of result.
								</li>
								<li>
									<Op>kind:image</Op>, <Op>kind:pdf</Op>, <Op>kind:repo</Op>,
									and the other automatic tags keep links of that kind, read
									from the address, even on a bookmark whose automatic tag you
									removed.
								</li>
								<li>
									<Op>tag:movie</Op> keeps bookmarks that show that tag,
									automatic or your own. Several <Op>tag:</Op> operators must
									all match; quote a tag with spaces: <Op>tag:"to read"</Op>.
								</li>
								<li>
									<Op>col:Work</Op> and <Op>folder:Work</Op> keep bookmarks in a
									column or sessions in a folder whose name contains the text.
									Quote a name with spaces: <Op>col:"Read later"</Op>.
								</li>
								<li>
									<Op>from:phone</Op> and <Op>from:computer</Op> keep what was
									saved on a phone or a computer, and{' '}
									<Op>from:"Work laptop"</Op> what was saved on a device whose
									name contains the text. Imported and older bookmarks have no
									device, so they are left out.
								</li>
								<li>
									<Op>after:2026-01-01</Op> keeps what was saved on or after
									that day, <Op>before:2026-06-01</Op> what was saved before it.
								</li>
							</ul>
							<p className="mt-2">
								Anything that is not a complete operator, such as a lone - or an
								unclosed quote, searches as plain words. The help button at the
								end of the palette's search field, and of the phone's search
								bar, shows a short version of this list.
							</p>
						</>
					),
					searchText:
						'operators advanced search exact phrase quotes exclude minus leave out site domain host in kind sessions bookmarks tabs open column col folder from device phone computer after before date day filter narrow query syntax tips kind image pdf video',
				},
				{
					title: 'Open the search palette',
					body: (
						<>
							On the dashboard, press <Key>Ctrl</Key> or <Key>⌘</Key> +{' '}
							<Key>K</Key> or <Key>F</Key>, or press <Key>/</Key> when you are
							not typing in a field. Search bookmarks, sessions, open tabs,
							commands, Settings, or the web. Your recent sessions are listed
							before you type. Choose one to restore it, or press{' '}
							<Key>Shift</Key> + <Key>Enter</Key> to reveal it on the dashboard
							instead. A restore that moves the session to the trash offers Undo
							in a toast. Type the name of a Settings section, such as Sync or
							Recovery &amp; backups, to open Settings there. Commands include
							Sync now, Back up now, Share bookmarks, Trash bin, and Save
							offline copy of this page (from the palette over a page). The
							palette lists the same commands everywhere; one that needs the
							dashboard opens it.
						</>
					),
					searchText:
						'dashboard ctrl command cmd meta k f find slash / search bookmarks sessions open tabs commands web palette recent sessions restore reveal shift enter settings section sync now back up backup share trash keep a copy',
				},
				{
					title: 'Open the palette from any page',
					body: (
						<>
							Press <Key>Ctrl</Key> + <Key>Shift</Key> + <Key>K</Key> (
							<Key>⌘</Key> + <Key>Shift</Key> + <Key>K</Key> on macOS) on any
							page, including pages that use <Key>Ctrl</Key> + <Key>K</Key>{' '}
							themselves and browser pages. The palette appears over the page
							you are on. Browser pages, the Web Store and the PDF viewer cannot
							show it there, so a small window opens on them instead. In
							Settings, Opening TabLodge, you can choose the window everywhere.
							Choosing a session restores it into the window you were in, and{' '}
							<Key>Ctrl</Key> or <Key>⌘</Key> + <Key>Enter</Key> restores it in
							a new window. Links and web searches open in that window&apos;s
							active tab. Press the shortcut again or <Key>Esc</Key> to close
							the palette. A palette window also closes when you click another
							window. With Remove restored tabs on, a restore that moves the
							session to the trash shows Undo on the page the palette was over,
							where TabLodge can show a message on it.
						</>
					),
					searchText:
						'any page global shortcut ctrl shift k command palette window in the current page overlay browser pages restore session new window open search palette close click away focus undo remove restored tabs trash message toast',
				},
				{
					title: 'Navigate results',
					body: (
						<>
							<Key>↑</Key> and <Key>↓</Key> move through results. Press{' '}
							<Key>Enter</Key> to open one, or <Key>Ctrl</Key> or <Key>⌘</Key> +{' '}
							<Key>Enter</Key> to open it in a new tab. Press <Key>Esc</Key> to
							close the palette. The bar under the results shows the keys for
							the highlighted result; the <Key>?</Key> button in the search
							field lists them all.
						</>
					),
					searchText:
						'up down arrows navigate results enter open ctrl command cmd meta new tab escape esc close palette keys help question mark',
				},
				{
					title: 'More actions for a result',
					body: (
						<>
							Press <Key>→</Key> on a session, bookmark, saved tab, or open tab
							(or right-click it) to see its other actions: restore a session
							here or in a new window, reveal it on the dashboard, open a link
							in a new tab, a new window, or a private window (not in Firefox),
							copy a link, open its page copy, switch to a tab, or close it.
							Type to filter the actions. Press <Key>←</Key> (at the start of
							the filter), <Key>Esc</Key>, or <Key>Backspace</Key> (with the
							filter empty) to go back to the results.
						</>
					),
					searchText:
						'more actions sub menu submenu right arrow left arrow context menu restore here new window reveal open private window incognito copy link page copy switch close tab filter back escape backspace breadcrumb palette',
				},
				{
					title: 'Search from the address bar',
					body: (
						<>
							Type <Key>tl</Key>, then press <Key>Space</Key> or <Key>Tab</Key>,
							and keep typing. Suggestions list open tabs, bookmarks, saved
							tabs, and sessions. <Key>Enter</Key> opens one, or <Key>Alt</Key>{' '}
							+ <Key>Enter</Key> opens it in a new tab. Pressing{' '}
							<Key>Enter</Key> on your own text searches the dashboard.
						</>
					),
					searchText:
						'address bar omnibox url bar keyword tl type space tab suggestions open tabs bookmarks saved tabs sessions enter alt new tab',
				},
				{
					title: 'Change keyboard shortcuts',
					body: (
						<>
							The suggested shortcuts are <Key>Alt</Key> + <Key>Shift</Key> +{' '}
							<Key>S</Key> to save tabs and <Key>Alt</Key> + <Key>Shift</Key> +{' '}
							<Key>D</Key> to bookmark this page, and <Key>Ctrl</Key> +{' '}
							<Key>Shift</Key> + <Key>K</Key> to open the search palette. Your
							browser can change these and assign keys to other actions.
						</>
					),
					searchText:
						'alt shift s save tabs alt shift d bookmark page ctrl shift k search palette browser configure customize shortcut side panel dashboard',
				},
			],
			action: {
				label: 'Configure shortcuts',
				href: SHORTCUTS_URL,
				icon: Keyboard,
			},
		},
		{
			id: 'data-and-recovery',
			title: 'Data and recovery',
			icon: Database,
			intro:
				'Sessions, bookmarks, and backups stay in this browser unless you export a copy or turn on sync.',
			keywords: [
				'privacy',
				'local storage',
				'backup',
				'crash recovery',
				'snapshots',
				'trash',
				'undo',
				'export data',
			],
			entries: [
				{
					title: 'Private windows',
					body: isFirefox
						? `${PROJECT.name} does not run in Firefox private windows: it cannot see their tabs, so it never saves them, and its pages are not available there.`
						: 'Enable Allow in Incognito in the browser’s extension settings. New private tabs redirect to the dashboard by default. Turn this off in Settings under Private windows to keep the browser’s page. You can also open the dashboard from the toolbar popup or its shortcut. On the first visit, choose the same library as regular windows, a separate saved library, or a separate temporary library. Change this later in Settings under Private windows. Private windows use their own accent color by default; change or turn it off there. Temporary data clears on browser restart, not when private windows close. Switching modes does not copy or delete libraries. A separate saved library always has a password, which private windows ask you to set before it opens. When your sync server already holds a private library, the first choice is its password, which becomes this library’s lock; you can keep the library only on this device with its own instead. With a server and no private library on it yet, the same screen has a Sync private windows switch, on by default. A device-only library that later turns sync on asks for the server’s password once, takes it as its own, and merges with the server’s. Change or remove it from Settings in a private window, or use Erase private data in Settings › Private windows (from a regular or private window) to start over. If you change the password on another synced device, an unlocked browser prompts you for the new password once (in a dashboard banner and under Settings › Private windows), and a locked browser asks for the old and new passwords once to update its lock; when offline, the old password still unlocks locally. It is encrypted on this device, private pages show a lock screen, and it locks again with Lock private windows now in the private window banner, after the idle time (5 minutes by default), when you lock your screen, when the last private window closes, and when the browser closes. A lost password cannot be recovered, and a short or number-only password is weak against copied profile files. Remove the lock before changing the storage mode. Automatic snapshots and backups do not run privately. Exported files remain on disk. A bookmark’s or saved tab’s menu, the side panel, and the search palette’s More actions also offer Open in a private window, which opens that link in a new private window; the browser may refuse it, for example when policy turns private windows off, and then says so.',
					searchText:
						'private incognito storage shared separate saved temporary restart dashboard first setup new tab redirect lock unlock pin password encrypt idle erase reset forgot banner',
				},
				...(isFirefox
					? []
					: [
							{
								title: 'Send to private storage',
								body: 'When private windows use a separate saved library, a link’s menu in a session or a bookmark column, and the bar above selected links, offer Send to private storage. It moves the link out of the regular library into the private library’s Sent from regular windows column, with its title, address, note, and tags; a saved tab’s pinned state, tab group, and split view are not kept, and a session left empty goes too. It skips the trash, which syncs, so your other devices see only a delete. The private library does not need to be unlocked: the link is encrypted on the way so that only the private library can read it, waits on this device, and arrives the next time a private window unlocks it, then syncs with the private library if that syncs. A bookmark column and a session have the same item in their menus and move whole, in one step with one Undo. A column keeps its name, color, icon, bookmark order, notes, and tags, and its bookmarks are added to the private column of the same name when there is one. A column that a site in Settings › Sources saves into sends its bookmarks and stays, empty, with its source on, and the toast says so. A session keeps its name, link order, and saved date, and arrives outside any folder. An empty column offers no item. Undo in the toast brings it back until the toast closes. A library set up before this version has to be unlocked in a private window once before regular windows can send to it. Snapshots and backups made before the send still hold the link. Erase private data also drops links still on their way.',
								searchText:
									'send to private storage move incognito separate saved library sent from regular windows column session hide link',
							},
						]),
				{
					title: 'Where data is stored',
					body: `${PROJECT.name} uses this browser’s extension storage. There are no accounts and no ${PROJECT.name} servers. Nothing leaves the browser unless you turn on sync with a server you run yourself. Exported files can contain page addresses, titles, and notes, so keep them private.`,
					searchText:
						'local browser extension storage accounts servers cloud sync privacy exported files addresses urls titles notes private',
				},
				{
					title: 'Sync between devices',
					body: `Run the ${PROJECT.name} sync server yourself, with Docker or on your own Cloudflare account (without a server, Settings under Sync walks you through it: Generate token makes and copies a token, and Deploy to Cloudflare sets the server up on your free Cloudflare account without installing anything), and connect each browser in Settings under Sync with the server address and its token. Sessions, saved tabs, folders, bookmark columns, bookmarks, excluded sites, and settings then stay the same on every connected browser, and a change shows up on the others within a moment while they are open. Edits to different items on different devices combine; when two devices change the same item at once, the later edit wins. Snapshots and backups do not sync, though their settings do. Sync settings in Settings under Sync is on by default; turn it off to keep this browser’s settings separate. Settings both apps share, such as removing tracking parameters and how links are shown, also reach the Android app. The theme, the accents, and the dashboard layout follow your other browsers and never change your phones. The device name, the server connection, and Copy backups to Downloads always stay on each device.${isFirefox ? '' : ' Private windows that use the regular library sync with it. A separate saved private library syncs only if you turn on Sync private windows in Settings from a private window (after you connect, Settings offers to open one); with a password it is encrypted before it leaves the browser, and other browsers need the same password to read it. A temporary private library never syncs.'} Changes made offline are sent when the server can be reached again. While sync is on, the sync icon in the dashboard header shows whether it is up to date, waiting to send changes, or unable to reach the server (while a sync runs it spins and turns the accent color). Its label says the state and ends with “Open Sync settings”, which is where it goes when you press it. The server stores your library in plain text, so only use one you trust. Disconnect stops syncing and keeps everything on this device.`,
					searchText:
						'sync server self hosted docker cloudflare devices computers token connect disconnect offline merge conflict',
				},
				{
					title: 'When the sync server needs an update',
					body: `Settings › Sync shows the server’s version. A server from before a feature keeps syncing everything else, and Settings › Sync lists what waits for the update, such as bookmark notes staying on this device. If the server and this browser speak different versions of sync, sync stops and says which one to update: the server, or ${PROJECT.name}. Nothing on this device changes meanwhile, and sync starts again after the update. While either problem lasts, a banner at the top of the dashboard says so. When sync has stopped, it stays until the server or the app is updated. When only features are missing, Dismiss hides it on this browser until the server reports another version or lacks a different set of features. The How to update the server link there opens the steps for Docker and Cloudflare.`,
					searchText:
						'sync server update old older version outdated incompatible protocol missing features notes trash icons previews shared pages',
				},
				{
					title: 'Export or import data',
					body: (
						<>
							Import and Share and export live in the{' '}
							<MenuLocation label="Dashboard" /> at the top of the page. Share
							and export lets you pick all bookmarks, all sessions (including
							archived sessions), or everything. Import takes a file, a shared
							page link, or text you paste into it, and pasted text reads as a
							file holding that text would, so Copy in Share and export comes
							back in with its links. Pasting goes straight to the review, with
							no button to press. TabLodge never reads your clipboard: text
							reaches Import only when you paste it yourself. Session import
							also reads exports from OneTab, Session Buddy, Tab Session
							Manager, and Toby. Bookmark import also reads a Raindrop.io export
							(CSV or HTML): its collections become columns, its tags come
							along, and its highlights are not imported. It also reads the JSON
							exports of Linkwarden (its collections become columns), Karakeep
							(its lists become columns), Omnivore (one metadata file from the
							ZIP at a time), wallabag, and Pinboard, and the bookmarks.csv that
							Mastodon exports (post addresses, without titles). These are read
							from each tool’s published format, not from real files, so the
							preview marks them best effort. A link’s note in Linkwarden,
							Karakeep, or Pinboard becomes its bookmark note, and tags from
							Linkwarden, Karakeep, wallabag, and Pinboard come along. The
							bookmarks HTML exports of Karakeep and Pinboard import as browser
							bookmark files. A session menu can export just that session in any
							format. In Share and export, one dropdown picks what to share and
							another picks the format, with Download and, for pages, Markdown,
							and plain links, Copy. Its Everything choice makes a full ZIP
							backup with settings, excluded sites, theme, snapshots, and the
							trash bin, and so does Export in Settings, which opens the same
							dialog on Everything. Import recognizes a full backup by itself;
							for other files, choose Bookmarks or Sessions. Open{' '}
							<a
								href="options.html?q=Data"
								className="font-medium text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary focus-visible:rounded-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
							>
								Data settings
							</a>{' '}
							to back up, import, or erase data. When you back up everything,
							you can protect the file with a password. Choose a password for
							anything sensitive: a short or number-only one is weak, because
							anyone with the file can try every guess. TabLodge cannot recover
							a lost password. Importing a protected file asks for it first, and
							a wrong entry changes nothing. Importing a file adds to what you
							have and skips links you already saved or have in the trash bin,
							so it does not bring back what you deleted. Importing a full
							backup asks whether to add it to the current data (the default;
							settings, snapshots, and the trash bin stay as they are) or to
							replace everything, and it offers Undo for a short time. The
							Android app makes and restores the same ZIP, with the same
							optional password; restoring there replaces its library and offers
							Undo.
						</>
					),
					searchText:
						'share and export sessions menu share all sessions archived individual session export onetab session buddy tab session manager toby bookmark toolbar menu import export paste text clipboard raindrop linkwarden karakeep hoarder omnivore wallabag pinboard mastodon merge add replace back up everything full backup ZIP settings excluded sites theme snapshots trash bin replace undo encrypt encrypted password protect PIN lost forgotten unlock',
				},
				{
					title: 'Recover after a browser crash',
					body: (
						<>
							Recent snapshots keep copies of open windows and can restore
							everything, one window, or save a copy as a session. On the
							dashboard, open them with the button beside session search and
							sort, from the Recent snapshots icon in the side panel header, or
							the dashboard search palette. Private windows never take
							snapshots, so these entry points are hidden there; save a session
							by hand instead. Crash detection is a best guess because browsers
							do not tell extensions when they shut down. Snapshots hold web
							pages only. Settings › Recovery &amp; backups turns them on or
							off, sets how often one joins the list (the latest state is also
							saved a few seconds after each tab change), and how many to keep.
						</>
					),
					searchText:
						'crash browser closed unexpectedly recovery recent snapshots restore all one window save as session session toolbar side panel search palette',
				},
				{
					title: 'Undo and the trash bin',
					body: (
						<>
							Deleted sessions, saved links, bookmarks, and columns stay in the
							trash until their retention period ends. Settings controls how
							long. With sync turned on, the trash is shared with your other
							devices, so you can restore on one what you deleted on another. On
							the dashboard, open it from the <MenuLocation label="Dashboard" />{' '}
							at the top of the page, or turn on Show Trash bin button in the
							header in Settings › Dashboard. You can also open the bin from the
							Trash bin icon in the side panel header or the search palette.
							Dashboard deletes, imports, actions that open many tabs, and
							closing duplicate tabs also offer Undo for a few seconds. Settings
							› Dashboard has Toast position, which moves these messages (and
							the notice Sources shows on a site, and the one after Save quote)
							to a corner or the top, and Messages stay, which makes them last
							twice as long or until you close them. Undo for a library change,
							such as a move, an import, or a save, is offered for just under
							two minutes; after that a message you keep open loses the button.
							Undo that restores from the trash bin has no such limit. Settings
							› Recovery &amp; backups has a Trash bin button too, and Empty
							trash bin at the bottom of the bin deletes everything in it for
							good. Deleting a bookmark, session, or column happens at once. To
							be asked first, turn on Ask before deleting in Settings › Recovery
							&amp; backups; the Android app follows it too. Delete column
							already asks when the column has bookmarks or a site source, and
							does not ask twice.
						</>
					),
					searchText:
						'toast position messages stay notification corner top bottom longer until dismissed undo two minutes deleted sessions saved links bookmarks columns trash bin retention dashboard header settings sessions menu bookmarks toolbar side panel search palette imports many tabs empty trash bin ask before deleting confirm delete confirmation',
				},
				{
					title: 'Automatic backups',
					body: `Optional automatic backups are off by default. They keep dated copies of sessions, bookmarks, and settings in the extension’s storage, and skip a day or week when nothing changed. Safety backups are also made before erasing data, large imports, and deleting many bookmarks. Back up now in Settings › Recovery & backups makes one at any time, and the Backups button there lists them all, each as a regular JSON export that Import can read. In that list, Restore replaces your sessions and bookmarks with a backup, keeps your current settings, and first saves a safety backup of what you have now; Add keeps what you have and adds only what is new. Each backup can also be downloaded or deleted, and Clear snapshots at the bottom removes every recent snapshot. Choose backup frequency, retention, and an optional Downloads copy in Settings. The Downloads copy is a dated JSON file in Downloads/${PROJECT.name}, asks for the browser’s optional Downloads permission when you turn it on, and is skipped for very large backups; download those from the list instead. Automatic and safety backups are not encrypted. Only a full backup ZIP that you export yourself can be protected with a password.`,
					searchText:
						'automatic backups off default dated copies sessions bookmarks settings safety backup before erase import delete frequency retention downloads permission back up now backups list add restore download clear snapshots storage used',
				},
			],
			action: {
				label: 'Open recovery settings',
				href: 'options.html?q=Recovery',
				icon: LifeBuoy,
			},
		},
		{
			id: 'settings',
			title: 'Settings',
			icon: Settings2,
			intro: `Tune how ${PROJECT.name} opens, saves, restores, and displays your library.`,
			keywords: [
				'preferences',
				'startup',
				'theme',
				'excluded websites',
				'site exclusions',
				'data settings',
				'dashboard width',
				'column layout',
				'full width',
			],
			entries: [
				{
					title: 'Find a setting',
					body: 'Use the search box at the top of Settings. Search by setting name or by what you want to change.',
					searchText:
						'search settings box find preference name behavior setting label',
				},
				{
					title: 'Common choices',
					body: `Set dashboard width, startup behavior, session sorting, and automatic archiving for sessions you have not opened in a while. The Archived folder appears when it contains sessions. Archive an active session with its card button or menu. Archived sessions leave active lists but remain available in that folder. On a window at least 1024 pixels wide, the folder selector can be a vertical list beside the sessions, like the Focus view of bookmarks. It turns into that list by itself once there are more than nine folders. The view button next to the Sessions search, or Settings › Session board › Session folder view, picks the list or the row of chips for good. A banner offers the list when the chips are showing with nine or more folders. Narrow windows always show chips. In Archived, use Move to folder… in the session menu to bring a session back. Choose up to five direct menu actions as session card quick actions: Archive, Delete, Share, Edit details, Move up, Move down, and Switch to this session. Archive is selected by default and Delete is off. Expanded cards keep enabled quick actions visible without hovering. Choose up to three direct menu actions as bookmark quick actions, including opening, copying, editing, deleting, and moving a bookmark or changing its order. Open in new tab is selected by default; Open in a private window is off by default and not available in Firefox. You can also set URL display, bookmark clicks, site exclusions, right-click menus, and whether to open ${PROJECT.name} after saving. Remove common tracking parameters, including the share tracking X, YouTube and Spotify add to links, when opening or copying saved links and when restoring sessions and snapshots. This leaves saved URLs unchanged and is off by default. Wider uses the full width on a 1080p screen and fits four columns. Full width fits as many columns as the screen can hold, while Narrower keeps the board to two columns. Choose Board or Focus as the bookmark view; Focus shows a column list and one open column. Set the bookmark column width, the most columns per row, and a compact density in Settings › Bookmark board. The theme follows your system by default. The accent color for buttons and focus rings starts as TabLodge’s own color. You can pick a preset, any custom color, or System, which follows your operating system’s accent color where it has one, and Reset brings the default back.`,
					searchText:
						'dashboard width narrow narrower default wider full width columns layout board focus view column list column width columns per row density compact comfortable startup behavior session sorting archive old sessions not opened days archive delete share export edit details move up move down switch session session card quick actions hover expanded menu Archived folder move to folder restore move back bookmark quick actions open in this tab open in new tab copy edit delete move to URL tracking parameters utm fbclid gclid site exclusions right-click menus open after save theme system light dark accent color',
				},
				{
					title: 'New tabs and startup',
					body: `In Chromium browsers, Use ${PROJECT.name} for new tabs shows the local new tab page; when it is off, choose what new tabs show instead: the browser’s page, a blank page, or a custom address. Focus search when opening a new tab opens the search palette there. Keep ${PROJECT.name} pinned and always open pins one ${PROJECT.name} tab in each window and keeps it open. Open ${PROJECT.name} when the browser starts opens the dashboard, or restores the newest session. When ${PROJECT.name} is already open, choose whether to switch to that tab or move it to this window.`,
					searchText:
						'new tab page fallback blank custom address browser page focus search palette auto focus keep pinned always open pin tab startup browser starts launch last session newest session already open switch move window dashboard behavior',
				},
				{
					title: 'Header buttons and addresses',
					body: 'Show Save this window button and Show Trash bin button in the header hide those two shortcuts on the dashboard; both actions stay in menus, the popup, and the search palette. Show URLs as picks domain only, full address, address instead of title, or nothing under bookmarks and saved tabs. Simplify addresses hides https://, http:// and www. in the dashboard, the bookmark board, the open tab statistics, and the duplicate bookmark list; the side panel and popup always show only the site name. Mark insecure (http) links puts an amber lock beside http addresses, and Also mark local addresses includes localhost and home network ones.',
					searchText:
						'header buttons save this window trash bin hide url display domain full url simplify addresses shorten hide https www side panel popup mark insecure http lock amber local localhost home network',
				},
				{
					title: 'Titles and split tabs when saving',
					body: 'Clean page titles removes notification counts such as (3) from the start of a title when you save tabs and bookmarks. When the active tab is in a split view, choose whether a save keeps both tabs or only the focused one. Unload background restored tabs asks the browser to free the memory of tabs restored in the background, and Only when restoring more than sets how many tabs a restore needs before it does.',
					searchText:
						'clean page titles notification counts unread split view save both focused tab unload background restored tabs discard memory only when restoring more than threshold single tabs',
				},
				{
					title: 'Clicks and pasting on the dashboard',
					body: 'When clicking a saved session link chooses between doing nothing, opening the link in this tab, and opening it in a new tab. Clicking a session title chooses between expanding or collapsing the session, opening its details, and restoring it. Show All in the bookmark list adds an All item that lists every bookmark, in the Focus view and on Android. Paste a link to add a bookmark opens Add bookmark when you paste a link on the dashboard outside a text field.',
					searchText:
						'click saved session link session title click action open this tab new tab expand collapse session details restore show all bookmark list focus view android paste link add bookmark clipboard ctrl v',
				},
				{
					title: 'Snapshot and backup counts',
					body: 'Add to the history every sets how often a crash-recovery snapshot joins Recent snapshots, and Snapshots to keep and Backups to keep set how many of each are kept before the oldest is dropped.',
					searchText:
						'snapshots to keep backups to keep how many count interval history recent snapshots automatic backups oldest dropped',
				},
				{
					title: 'Control saved data',
					body: 'Settings lets you back up or import data, erase sessions or bookmarks, restore defaults, and manage recovery data. Under Data, Statistics is a read-only summary: how many sessions and saved tabs you have, how many tabs are open, the ten open tabs you have not used for the longest, and a rough memory estimate. The estimate assumes about 100 MB per loaded tab and 5 MB per unloaded tab, so use the browser Task Manager (Shift+Esc) for real figures.',
					searchText:
						'sessions bookmarks data delete erase export restore defaults recovery settings statistics stats counts saved tabs open tabs oldest unused memory ram',
				},
			],
			action: {label: 'Open Settings', href: 'options.html', icon: Settings2},
		},
		{
			id: 'about',
			title: 'About and feedback',
			icon: CircleHelp,
			intro: `${PROJECT.name} is free and open source under the ${PROJECT.license} License. Version ${PROJECT.version}.`,
			keywords: [
				'about',
				'version',
				'website',
				'source code',
				'github',
				'report a bug',
				'issue',
				'license',
				'licences',
				'open source',
				'third party',
				'notices',
				'changelog',
				'release',
			],
			entries: [
				{
					title: 'Project links',
					body: 'Visit the project website, read the source, report a problem, check release notes, or view the license. Open source licences lists the third party code built into this extension, with each licence.',
					searchText:
						'website source code github report problem issue bug release notes changelog license licences open source third party notices',
				},
			],
		},
	];
	const projectLinks: Array<{
		icon: IconComponent;
		label: string;
		href: string;
	}> = [
		{icon: Globe, label: 'Website', href: PROJECT.websiteUrl},
		{icon: Code, label: 'Source code', href: PROJECT.repoUrl},
		{icon: Bug, label: 'Report an issue', href: PROJECT.issuesUrl},
		{icon: Tag, label: 'Releases and changelog', href: PROJECT.changelogUrl},
		{
			icon: Scale,
			label: `${PROJECT.license} License`,
			href: PROJECT.licenseUrl,
		},
		{
			icon: FileText,
			label: 'Open source licences',
			href: 'THIRD_PARTY_NOTICES.txt',
		},
	];
	const visibleSections = sections.flatMap((section) => {
		if (terms.length === 0) {
			return [{...section, visibleEntries: section.entries}];
		}

		const sectionText = [
			section.title,
			section.intro,
			...section.keywords,
		].join(' ');
		const sectionMatches = hasTerms(sectionText);
		const matchingEntries = section.entries.filter((entry) =>
			hasTerms(`${entry.title} ${entry.searchText}`),
		);
		if (!sectionMatches && matchingEntries.length === 0) {
			return [];
		}

		return [
			{
				...section,
				visibleEntries: sectionMatches ? section.entries : matchingEntries,
			},
		];
	});
	const matchingEntriesCount = visibleSections.reduce(
		(count, section) => count + section.visibleEntries.length,
		0,
	);

	return (
		<div className="mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-9 lg:grid lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-x-8">
			<div className="lg:col-span-2">
				<AppHeader active="help" />
			</div>
			<h2 className="mb-3 hidden text-sm font-semibold lg:col-start-1 lg:row-start-2 lg:-mt-3 lg:block">
				Browse topics
			</h2>
			<div
				role="search"
				className="relative -mt-3 mb-6 lg:col-start-2 lg:row-start-2"
			>
				<label htmlFor="help-search" className="sr-only">
					Search help
				</label>
				<Search
					className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
					aria-hidden="true"
				/>
				<Input
					id="help-search"
					type="text"
					value={query}
					placeholder="Search help"
					autoComplete="off"
					spellCheck={false}
					className="h-10 pl-9 pr-10"
					onChange={(event) => setQuery(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === 'Escape') {
							setQuery('');
						}
					}}
				/>
				{query && (
					<Button
						variant="ghost"
						size="icon"
						className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
						aria-label="Clear help search"
						onClick={() => setQuery('')}
					>
						<X className="h-4 w-4" aria-hidden="true" />
					</Button>
				)}
			</div>
			<p className="sr-only" role="status" aria-live="polite">
				{terms.length > 0
					? `${matchingEntriesCount} matching ${matchingEntriesCount === 1 ? 'answer' : 'answers'} in ${visibleSections.length} ${visibleSections.length === 1 ? 'topic' : 'topics'}`
					: ''}
			</p>

			<aside className="mb-4 self-start lg:sticky lg:top-5 lg:-mt-8 lg:mb-0 lg:col-start-1 lg:row-start-3">
				<nav
					aria-label="Help topics"
					className="flex flex-wrap gap-1.5 lg:flex-col lg:items-stretch"
				>
					{visibleSections.map(({id, title, icon: Icon}) => (
						<a
							key={id}
							href={`#${id}`}
							className="inline-flex min-h-9 items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
						>
							<Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
							{title}
						</a>
					))}
				</nav>
			</aside>

			<PageMain className="min-w-0 lg:col-start-2 lg:row-start-3">
				{visibleSections.length > 0 ? (
					<div>
						{visibleSections.map((section) => {
							const Icon = section.icon;
							return (
								<article
									key={section.id}
									id={section.id}
									className="scroll-mt-6 border-b border-border py-7 first:pt-0"
									aria-labelledby={`${section.id}-title`}
								>
									<header className="flex items-start gap-3">
										<span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
											<Icon className="h-5 w-5" aria-hidden="true" />
										</span>
										<div className="min-w-0">
											<h2
												id={`${section.id}-title`}
												className="text-xl font-semibold tracking-tight"
											>
												{section.title}
											</h2>
											<p className="mt-1 max-w-2xl leading-[1.7143] text-muted-foreground">
												{section.intro}
											</p>
										</div>
									</header>
									<div className="mt-4 divide-y divide-border border-t border-border sm:ml-13">
										{section.visibleEntries.map((entry) => (
											<div
												key={entry.title}
												className="grid gap-2 py-4 sm:grid-cols-[minmax(145px,0.34fr)_minmax(0,1fr)] sm:gap-5"
											>
												<div className="flex flex-wrap items-center gap-2">
													<h3 className="text-sm font-semibold">
														{entry.title}
													</h3>
													{entry.gesture && <GestureBadge {...entry.gesture} />}
												</div>
												<div className="max-w-3xl text-sm leading-[1.7143] text-muted-foreground">
													{entry.body}
												</div>
											</div>
										))}
									</div>
									{section.action && (
										<div className="mt-4 flex flex-wrap items-center gap-3 sm:ml-13">
											{section.action.href === SHORTCUTS_URL ? (
												<Button
													variant="outline"
													size="sm"
													onClick={async () => {
														setShortcutsFailed(!(await openShortcutsPage()));
													}}
												>
													<Keyboard className="h-4 w-4" aria-hidden="true" />
													{section.action.label}
													<ArrowUpRight
														className="h-4 w-4"
														aria-hidden="true"
													/>
												</Button>
											) : (
												<a
													href={section.action.href}
													className="inline-flex min-h-9 items-center gap-1.5 rounded-md text-sm font-medium text-primary hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
												>
													{section.action.icon && (
														<section.action.icon
															className="h-4 w-4"
															aria-hidden="true"
														/>
													)}
													{section.action.label}
													<ArrowUpRight
														className="h-4 w-4"
														aria-hidden="true"
													/>
												</a>
											)}
											{shortcutsFailed &&
												section.id === 'search-and-shortcuts' && (
													<p
														role="alert"
														className="text-xs text-muted-foreground"
													>
														Your browser did not open the shortcuts page.{' '}
														{SHORTCUTS_HINT}
													</p>
												)}
										</div>
									)}
									{section.id === 'about' && (
										<div className="mt-4 flex flex-wrap gap-2 sm:ml-13">
											{projectLinks.map(({icon: LinkIcon, label, href}) => (
												<Button key={label} asChild variant="outline" size="sm">
													<a
														href={href}
														target="_blank"
														rel="noopener noreferrer"
													>
														<LinkIcon className="h-4 w-4" aria-hidden="true" />
														{label}
														<ExternalLink
															className="h-3.5 w-3.5"
															aria-hidden="true"
														/>
													</a>
												</Button>
											))}
										</div>
									)}
									{terms.length === 0 && section.id === 'right-click' && (
										<p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground sm:ml-13">
											<Check className="h-4 w-4 shrink-0" aria-hidden="true" />
											Each menu location can be enabled separately.
										</p>
									)}
								</article>
							);
						})}
					</div>
				) : (
					<div className="rounded-lg border border-dashed border-border px-5 py-10 text-center">
						<Search
							className="mx-auto h-5 w-5 text-muted-foreground"
							aria-hidden="true"
						/>
						<h2 className="mt-3 font-semibold">No help topics found</h2>
						<p className="mt-1 text-sm text-muted-foreground">
							Try another word, or clear the search to browse all topics.
						</p>
						<Button
							className="mt-4"
							variant="outline"
							size="sm"
							onClick={() => setQuery('')}
						>
							Clear search
						</Button>
					</div>
				)}
			</PageMain>
		</div>
	);
}

createRoot(document.querySelector('#root')!).render(
	<ThemeProvider>
		<PrivateWindowAppearance>
			<TooltipProvider>
				<Help />
			</TooltipProvider>
		</PrivateWindowAppearance>
	</ThemeProvider>,
);
