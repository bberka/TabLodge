const FETCH_TIMEOUT_MS = 6000;
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 256 * 1024;
export const MAX_ICON_BYTES = 128 * 1024;
export const MAX_IMAGE_BYTES = 512 * 1024;
const IMAGE_TYPES = new Set([
	'image/png',
	'image/jpeg',
	'image/gif',
	'image/webp',
	'image/x-icon',
	'image/vnd.microsoft.icon',
]);
const USER_AGENT = 'Mozilla/5.0 (compatible; TabLodge link preview)';

export type Preview = {
	title?: string;
	description?: string;
	image?: string;
};

export type PreviewDeps = {
	fetch?: typeof fetch;
	resolve?: (host: string) => Promise<string[]>;
};

function privateIpv4(a: number, b: number): boolean {
	return (
		a === 0 ||
		a === 10 ||
		a === 127 ||
		(a === 100 && b >= 64 && b <= 127) ||
		(a === 169 && b === 254) ||
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 168) ||
		(a === 192 && b === 0) ||
		a >= 224
	);
}

function ipv6Groups(text: string): number[] | undefined {
	const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
	let hex = text;
	if (dotted) {
		const octets = dotted[1].split('.').map(Number);
		if (octets.some((octet) => octet > 255)) {
			return undefined;
		}

		const [a = 0, b = 0, c = 0, d = 0] = octets;
		hex = `${text.slice(0, -dotted[1].length)}${(a * 256 + b).toString(16)}:${(c * 256 + d).toString(16)}`;
	}

	const halves = hex.split('::');
	if (halves.length > 2) {
		return undefined;
	}

	const parse = (part: string) =>
		part === ''
			? []
			: part
					.split(':')
					.map((group) =>
						/^[0-9a-f]{1,4}$/.test(group) ? Number.parseInt(group, 16) : NaN,
					);
	const left = parse(halves[0] ?? '');
	const right = halves.length === 2 ? parse(halves[1] ?? '') : [];
	if ([...left, ...right].some((group) => Number.isNaN(group))) {
		return undefined;
	}

	if (halves.length === 1) {
		return left.length === 8 ? left : undefined;
	}

	const missing = 8 - left.length - right.length;
	return missing < 0
		? undefined
		: [...left, ...Array.from({length: missing}, () => 0), ...right];
}

export function isPrivateAddress(address: string): boolean {
	const text = address.toLowerCase().replaceAll(/^\[|\]$/g, '');
	const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text);
	if (v4) {
		const [a = 0, b = 0] = v4.slice(1).map(Number);
		return privateIpv4(a, b);
	}

	if (text.includes(':')) {
		const groups = ipv6Groups(text);
		if (groups) {
			const mapped =
				groups.slice(0, 5).every((group) => group === 0) &&
				groups[5] === 0xff_ff;
			const compatible = groups.slice(0, 6).every((group) => group === 0);
			if (mapped || compatible) {
				const hi = groups[6] ?? 0;
				return privateIpv4(Math.floor(hi / 256), hi % 256);
			}
		}

		return (
			text === '::' ||
			text === '::1' ||
			/^f[cd]/.test(text) ||
			/^fe[89ab]/.test(text)
		);
	}

	return false;
}

function isIpLiteral(host: string) {
	return /^\[.*\]$/.test(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host);
}

export async function allowedUrl(
	text: string,
	deps: PreviewDeps = {},
): Promise<URL | undefined> {
	let url: URL;
	try {
		url = new URL(text);
	} catch {
		return undefined;
	}

	if (!(url.protocol === 'https:' || url.protocol === 'http:')) {
		return undefined;
	}

	if (url.username || url.password) {
		return undefined;
	}

	const host = url.hostname.toLowerCase();
	if (
		host === 'localhost' ||
		host.endsWith('.localhost') ||
		host.endsWith('.local') ||
		host.endsWith('.internal') ||
		!(host.includes('.') || host.includes(':'))
	) {
		return undefined;
	}

	if (isIpLiteral(host)) {
		return isPrivateAddress(host) ? undefined : url;
	}

	if (deps.resolve) {
		try {
			const addresses = await deps.resolve(host);
			if (
				addresses.length === 0 ||
				addresses.some((address) => isPrivateAddress(address))
			) {
				return undefined;
			}
		} catch {
			return undefined;
		}
	}

	return url;
}

async function guardedFetch(
	start: URL,
	deps: PreviewDeps,
	accept: string,
): Promise<{response: Response; url: URL} | undefined> {
	const send = deps.fetch ?? fetch;
	let url = start;
	for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
		let response: Response;
		try {
			response = await send(url, {
				redirect: 'manual',
				signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
				headers: new Headers({accept, 'user-agent': USER_AGENT}),
			});
		} catch {
			return undefined;
		}

		if (response.status >= 300 && response.status < 400) {
			const location = response.headers.get('location');
			await response.body?.cancel();
			if (!location) {
				return undefined;
			}

			const next = await allowedUrl(new URL(location, url).href, deps);
			if (!next) {
				return undefined;
			}

			url = next;
			continue;
		}

		return response.ok ? {response, url} : undefined;
	}

	return undefined;
}

async function readLimited(
	response: Response,
	max: number,
): Promise<Uint8Array | undefined> {
	const reader = response.body?.getReader();
	if (!reader) {
		return undefined;
	}

	const parts: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const {done, value} = await reader.read();
		if (done) {
			break;
		}

		total += value.length;
		if (total > max) {
			await reader.cancel();
			return undefined;
		}

		parts.push(value);
	}

	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const part of parts) {
		bytes.set(part, offset);
		offset += part.length;
	}

	return bytes;
}

async function readHtml(response: Response): Promise<string | undefined> {
	const reader = response.body?.getReader();
	if (!reader) {
		return undefined;
	}

	const decoder = new TextDecoder();
	let text = '';
	let total = 0;
	while (total < MAX_HTML_BYTES) {
		const {done, value} = await reader.read();
		if (done) {
			break;
		}

		total += value.length;
		text += decoder.decode(value, {stream: true});
		if (/<\/head>/i.test(text)) {
			break;
		}
	}

	await reader.cancel().catch(() => undefined);
	return text;
}

function attributes(tag: string): Record<string, string> {
	const found: Record<string, string> = {};
	for (const match of tag.matchAll(
		/([\w\-:]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g,
	)) {
		found[(match[1] ?? '').toLowerCase()] = decodeEntities(
			match[2] ?? match[3] ?? match[4] ?? '',
		);
	}

	return found;
}

function decodeEntities(text: string) {
	return text
		.replaceAll('&amp;', '&')
		.replaceAll('&quot;', '"')
		.replaceAll('&#39;', "'")
		.replaceAll('&apos;', "'")
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>');
}

export type PageMeta = {
	title?: string;
	description?: string;
	image?: string;
	icon?: string;
};

export function readPageMeta(html: string, base: URL): PageMeta {
	const head = html.split(/<\/head>/i, 1)[0] ?? html;
	const meta = new Map<string, string>();
	const icons: Array<{rank: number; href: string}> = [];
	for (const [tag] of head.matchAll(/<(?:meta|link)\b[^>]*>/gi)) {
		const attrs = attributes(tag);
		if (tag.toLowerCase().startsWith('<meta')) {
			const key = (attrs.property ?? attrs.name ?? '').toLowerCase();
			if (key && attrs.content && !meta.has(key)) {
				meta.set(key, attrs.content);
			}
		} else if (attrs.href) {
			const rel = new Set((attrs.rel ?? '').toLowerCase().split(/\s+/));
			if (rel.has('icon')) {
				icons.push({rank: 1, href: attrs.href});
			} else if (rel.has('apple-touch-icon')) {
				icons.push({rank: 2, href: attrs.href});
			}
		}
	}

	const absolute = (value: string | undefined) => {
		if (!value) {
			return undefined;
		}

		try {
			const url = new URL(value, base);
			return url.protocol === 'https:' || url.protocol === 'http:'
				? url.href
				: undefined;
		} catch {
			return undefined;
		}
	};

	const title =
		meta.get('og:title') ??
		meta.get('twitter:title') ??
		(/<title[^>]*>([^<]*)<\/title>/i.exec(head)?.[1]
			? decodeEntities(/<title[^>]*>([^<]*)<\/title>/i.exec(head)![1].trim())
			: undefined);
	return {
		title: title?.slice(0, 200) || undefined,
		description:
			(
				meta.get('og:description') ??
				meta.get('twitter:description') ??
				meta.get('description')
			)?.slice(0, 400) || undefined,
		image: absolute(meta.get('og:image') ?? meta.get('twitter:image')),
		icon: absolute(icons.toSorted((a, b) => a.rank - b.rank)[0]?.href),
	};
}

async function imageBytes(
	url: URL,
	max: number,
	deps: PreviewDeps,
): Promise<{bytes: Uint8Array; type: string} | undefined> {
	const found = await guardedFetch(url, deps, 'image/*');
	if (!found) {
		return undefined;
	}

	const type = (found.response.headers.get('content-type') ?? '')
		.split(';', 1)[0]
		.trim()
		.toLowerCase();
	const declared = Number(found.response.headers.get('content-length') ?? 0);
	if (!IMAGE_TYPES.has(type) || declared > max) {
		await found.response.body?.cancel();
		return undefined;
	}

	const bytes = await readLimited(found.response, max);
	return bytes && bytes.length > 0 ? {bytes, type} : undefined;
}

function dataUrl(image: {bytes: Uint8Array; type: string}) {
	let binary = '';
	for (let index = 0; index < image.bytes.length; index += 0x80_00) {
		binary += String.fromCodePoint(
			...image.bytes.subarray(index, index + 0x80_00),
		);
	}

	// eslint-disable-next-line no-restricted-globals -- btoa exists in Node and Workers; Buffer does not in Workers.
	return `data:${image.type};base64,${btoa(binary)}`;
}

export async function fetchPreview(
	text: string,
	deps: PreviewDeps = {},
): Promise<Preview | undefined> {
	const start = await allowedUrl(text, deps);
	if (!start) {
		return undefined;
	}

	const found = await guardedFetch(start, deps, 'text/html');
	if (!found) {
		return undefined;
	}

	const type = found.response.headers.get('content-type') ?? '';
	if (!/html|xml/i.test(type)) {
		await found.response.body?.cancel();
		return undefined;
	}

	const html = await readHtml(found.response);
	if (html === undefined) {
		return undefined;
	}

	const meta = readPageMeta(html, found.url);
	const imageUrl = meta.image ? await allowedUrl(meta.image, deps) : undefined;
	const image = imageUrl
		? await imageBytes(imageUrl, MAX_IMAGE_BYTES, deps)
		: undefined;
	return {
		title: meta.title,
		description: meta.description,
		image: image ? dataUrl(image) : undefined,
	};
}

export async function fetchIcon(
	host: string,
	deps: PreviewDeps = {},
): Promise<{bytes: Uint8Array; type: string} | undefined> {
	const home = await allowedUrl(`https://${host}/`, deps);
	if (!home) {
		return undefined;
	}

	const candidates: URL[] = [];
	const page = await guardedFetch(home, deps, 'text/html');
	if (page && /html/i.test(page.response.headers.get('content-type') ?? '')) {
		const html = await readHtml(page.response);
		const linked = html ? readPageMeta(html, page.url).icon : undefined;
		const url = linked ? await allowedUrl(linked, deps) : undefined;
		if (url) {
			candidates.push(url);
		}
	} else {
		await page?.response.body?.cancel();
	}

	candidates.push(new URL('/favicon.ico', home));
	for (const url of candidates) {
		const image = await imageBytes(url, MAX_ICON_BYTES, deps);
		if (image) {
			return image;
		}
	}

	return undefined;
}
