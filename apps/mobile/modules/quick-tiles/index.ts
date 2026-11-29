import {requireOptionalNativeModule} from 'expo';

type QuickTilesModule = {
	clipboardText: () => Promise<string | null>;
	launchedByIntent: () => boolean;
};

const native = requireOptionalNativeModule<QuickTilesModule>('QuickTiles');

export function launchedByIntent(): boolean {
	return native?.launchedByIntent() ?? false;
}

export async function readClipboard(): Promise<string> {
	return (await native?.clipboardText()) ?? '';
}
