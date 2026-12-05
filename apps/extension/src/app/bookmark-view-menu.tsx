import {LayoutGrid, PanelLeft, SlidersHorizontal} from 'lucide-react';
import {useState} from 'react';
import {tagCounts} from '../shared/bookmark-tags';
import {BOOKMARK_SORT_OPTIONS} from '../shared/bookmark-rules';
import {parseSearchQuery, toggleTagFilter} from '../shared/search-query';
import type {Bookmark, BookmarkBoardView, BookmarkSort} from '../shared/types';
import {
	Button,
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
	IconTooltip,
	ScrollArea,
} from '../shared/ui';

export function BookmarkViewMenu({
	bookmarks,
	search,
	onSearch,
	sort,
	onSort,
	view,
	onView,
}: {
	bookmarks: ReadonlyArray<Pick<Bookmark, 'url' | 'tags' | 'hiddenKinds'>>;
	search: string;
	onSearch: (search: string) => void;
	sort: BookmarkSort;
	onSort: (sort: BookmarkSort) => void;
	view: BookmarkBoardView;
	onView: (view: BookmarkBoardView) => void;
}) {
	const [open, setOpen] = useState(false);
	const counts = open ? tagCounts(bookmarks) : [];
	const activeTags = parseSearchQuery(search).tags;
	return (
		<DropdownMenu open={open} onOpenChange={setOpen}>
			<IconTooltip label="View">
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon"
						className="h-8 w-8"
						aria-label="View"
					>
						<SlidersHorizontal />
					</Button>
				</DropdownMenuTrigger>
			</IconTooltip>
			<DropdownMenuContent align="end" className="w-56">
				<DropdownMenuLabel>View</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					value={view}
					onValueChange={(next) => onView(next as BookmarkBoardView)}
				>
					<DropdownMenuRadioItem value="board">
						<LayoutGrid aria-hidden="true" />
						Board view
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="focus">
						<PanelLeft aria-hidden="true" />
						Focus view
					</DropdownMenuRadioItem>
				</DropdownMenuRadioGroup>
				<DropdownMenuSeparator />
				<DropdownMenuLabel>Sort</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					value={sort}
					onValueChange={(next) => onSort(next as BookmarkSort)}
				>
					{BOOKMARK_SORT_OPTIONS.map(([optionValue, optionLabel]) => (
						<DropdownMenuRadioItem key={optionValue} value={optionValue}>
							{optionLabel}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
				<DropdownMenuSeparator />
				<DropdownMenuLabel>Filter by tag</DropdownMenuLabel>
				{counts.length === 0 ? (
					<DropdownMenuItem disabled>No tags yet</DropdownMenuItem>
				) : (
					<ScrollArea type="auto" viewportClassName="max-h-72">
						{counts.map(({tag, count}) => (
							<DropdownMenuCheckboxItem
								key={tag}
								checked={activeTags.includes(tag)}
								onSelect={(event) => {
									event.preventDefault();
								}}
								onCheckedChange={() => {
									onSearch(toggleTagFilter(search, tag));
								}}
							>
								<span className="min-w-0 flex-1 truncate">{tag}</span>
								<span className="ml-2 text-xs tabular-nums text-muted-foreground">
									{count}
								</span>
							</DropdownMenuCheckboxItem>
						))}
					</ScrollArea>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
