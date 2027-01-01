import {type Hono} from 'hono';
import {bodyLimit} from 'hono/body-limit';
import {MAX_BODY_BYTES, PRIVATE_PREFIX, problem} from './api';

type PrivateLibrary = {
	api: {fetch: (request: Request) => Response | Promise<Response>};
};

export function mountPrivateProxy(
	app: Hono,
	privateLibrary: () => PrivateLibrary,
) {
	app.all(
		`${PRIVATE_PREFIX}/*`,
		bodyLimit({
			maxSize: MAX_BODY_BYTES,
			onError: (c) =>
				c.json(problem('too_large', {maxBytes: MAX_BODY_BYTES}), 413),
		}),
		async (c) => {
			const url = new URL(c.req.url);
			url.pathname = url.pathname.slice(PRIVATE_PREFIX.length);
			const {method} = c.req;
			return privateLibrary().api.fetch(
				new Request(url, {
					method,
					headers: c.req.raw.headers,
					body:
						method === 'GET' || method === 'HEAD'
							? undefined
							: await c.req.arrayBuffer(),
				}),
			);
		},
	);
}
