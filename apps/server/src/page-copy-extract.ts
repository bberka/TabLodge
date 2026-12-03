import {parseHTML} from 'linkedom';
import type {PageCopy} from '../../extension/src/shared/copy-format';
import {extractPageCopy} from '../../extension/src/shared/page-extract';
import {fetchPage, type PreviewDeps} from './preview';

export async function fetchPageCopy(
	url: string,
	now: number,
	deps: PreviewDeps = {},
): Promise<PageCopy | undefined> {
	const page = await fetchPage(url, deps);
	if (!page) {
		return undefined;
	}

	const {document} = parseHTML(page.html);
	const copy = extractPageCopy(document, page.url, now);
	return copy.blocks.length > 0 ? copy : undefined;
}
