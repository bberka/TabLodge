import {Readability} from '@mozilla/readability';
import type {PageCopy} from './copy-format';
import {composePageCopy, type ExtractedArticle} from './page-copy-walk';

export function extractPageCopy(
	document: Document,
	url: string,
	savedAt = Date.now(),
): PageCopy {
	let article: ExtractedArticle | null = null;
	try {
		article = new Readability<Node>(document, {
			serializer: (node) => node,
		}).parse();
	} catch {}

	return composePageCopy(document, url, savedAt, article);
}
