import {hostIsExcluded} from '../../../../extension/src/shared/excluded-sites';
import {extractUrl, hostOf} from '../../library/store-shape';

export const LINK_FORMAT_PROBLEM =
	'Enter a web address that starts with http:// or https://.';
export const EXCLUDED_SHARE_PROBLEM =
	'This website is in your excluded websites, so it is not saved.';
export const MANAGE_EXCLUDED_LABEL = 'Manage excluded websites';

export type LinkCheck = {
	url: string | undefined;
	host: string | undefined;
	problem: string | undefined;
	saveBlocked: boolean;
	canManageExcluded: boolean;
};

export function checkLink(
	text: string,
	entries: readonly string[],
	editing: boolean,
): LinkCheck {
	const url = extractUrl(text);
	const host = url === undefined ? undefined : hostOf(url);
	if (text.length > 0 && url === undefined) {
		return {
			url,
			host,
			problem: LINK_FORMAT_PROBLEM,
			saveBlocked: true,
			canManageExcluded: false,
		};
	}

	if (!editing && host !== undefined && hostIsExcluded(host, entries)) {
		return {
			url,
			host,
			problem: EXCLUDED_SHARE_PROBLEM,
			saveBlocked: true,
			canManageExcluded: true,
		};
	}

	return {
		url,
		host,
		problem: undefined,
		saveBlocked: url === undefined,
		canManageExcluded: false,
	};
}

export function shouldResumeSave(
	pending: boolean,
	tab: string,
	booted: boolean,
): boolean {
	return pending && booted && tab === 'bookmarks';
}
