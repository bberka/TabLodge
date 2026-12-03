import {Readability} from '@mozilla/readability';
import {parseHTML} from 'linkedom';
import type {PageCopy} from '../../extension/src/shared/copy-format';
import {
	composePageCopy,
	type ExtractedArticle,
} from '../../extension/src/shared/page-copy-walk';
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
	let article: ExtractedArticle | null = null;
	try {
		article = new Readability<Node>(document, {
			serializer: (node) => node,
		}).parse();
	} catch {}

	const copy = composePageCopy(document, page.url, now, article);
	return copy.blocks.length > 0 ? copy : undefined;
}
