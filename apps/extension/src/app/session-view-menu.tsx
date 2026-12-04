import {LayoutGrid, PanelLeft, SlidersHorizontal} from 'lucide-react';
import type {SessionFolderView, SessionSort} from '../shared/types';
import {
	Button,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
	IconTooltip,
} from '../shared/ui';

export function SessionViewMenu({
	folderList,
	onFolderView,
	sort,
	sortOptions,
	onSort,
}: {
	folderList: boolean;
	onFolderView: (view: SessionFolderView) => void;
	sort: string;
	sortOptions: ReadonlyArray<readonly [value: SessionSort, label: string]>;
	onSort: (sort: string) => void;
}) {
	return (
		<DropdownMenu>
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
				<DropdownMenuLabel className="max-lg:hidden">View</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					className="max-lg:hidden"
					value={folderList ? 'list' : 'chips'}
					onValueChange={(next) => onFolderView(next as SessionFolderView)}
				>
					<DropdownMenuRadioItem value="chips">
						<LayoutGrid aria-hidden="true" />
						Folder chips
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="list">
						<PanelLeft aria-hidden="true" />
						Folder list
					</DropdownMenuRadioItem>
				</DropdownMenuRadioGroup>
				<DropdownMenuSeparator className="max-lg:hidden" />
				<DropdownMenuLabel>Sort</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={sort} onValueChange={onSort}>
					{sortOptions.map(([optionValue, optionLabel]) => (
						<DropdownMenuRadioItem key={optionValue} value={optionValue}>
							{optionLabel}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
