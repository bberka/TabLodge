import {
	ArrowUpRight,
	Copy,
	ExternalLink,
	FolderInput,
	FolderLock,
	History,
	Image,
	ImageOff,
	Pencil,
	Trash2,
	VenetianMask,
} from 'lucide-react';

export const ACTION_ICONS = {
	openHere: ArrowUpRight,
	openNew: ExternalLink,
	openPrivate: VenetianMask,
	copy: Copy,
	archiveCopy: History,
	savedImage: Image,
	deleteImage: ImageOff,
	edit: Pencil,
	remove: Trash2,
	move: FolderInput,
	sendPrivate: FolderLock,
} as const;
