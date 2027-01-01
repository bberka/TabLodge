import assert from 'node:assert/strict';
import {Hono} from 'hono';
import {test} from 'vite-plus/test';
import {MAX_BODY_BYTES} from '../src/api';
import {mountPrivateProxy} from '../src/private-proxy';

function proxy() {
	const fetched: Request[] = [];
	const app = new Hono();
	mountPrivateProxy(app, () => ({
		api: {
			fetch(request) {
				fetched.push(request);
				return Response.json({ok: true});
			},
		},
	}));
	return {app, fetched};
}

test('the private proxy refuses a body over the limit without reading it all', async () => {
	const {app, fetched} = proxy();
	let pulls = 0;
	const chunk = new Uint8Array(1024 * 1024);
	const body = new ReadableStream<Uint8Array>({
		pull(controller) {
			pulls += 1;
			controller.enqueue(chunk);
		},
	});
	const init: RequestInit & {duplex: 'half'} = {
		method: 'POST',
		headers: {
			Authorization: 'Bearer token',
			'Content-Type': 'application/json',
		},
		body,
		duplex: 'half',
	};
	const response = await app.request('/private/v1/changes', init);
	assert.equal(response.status, 413);
	assert.deepEqual(await response.json(), {
		error: 'too_large',
		maxBytes: MAX_BODY_BYTES,
	});
	assert.equal(fetched.length, 0);
	assert.ok(pulls <= 12, `read ${pulls} chunks`);
});

test('the private proxy refuses a stated Content-Length over the limit', async () => {
	const {app, fetched} = proxy();
	const response = await app.request('/private/v1/changes', {
		method: 'POST',
		headers: {
			Authorization: 'Bearer token',
			'Content-Type': 'application/json',
			'Content-Length': String(MAX_BODY_BYTES + 1),
		},
		body: '{}',
	});
	assert.equal(response.status, 413);
	assert.deepEqual(await response.json(), {
		error: 'too_large',
		maxBytes: MAX_BODY_BYTES,
	});
	assert.equal(fetched.length, 0);
});

test('the private proxy forwards a request under the limit without the prefix', async () => {
	const {app, fetched} = proxy();
	const response = await app.request('/private/v1/changes', {
		method: 'POST',
		headers: {
			Authorization: 'Bearer token',
			'Content-Type': 'application/json',
		},
		body: '{"changes":[]}',
	});
	assert.equal(response.status, 200);
	assert.equal(fetched.length, 1);
	assert.equal(new URL(fetched[0].url).pathname, '/v1/changes');
	assert.equal(await fetched[0].text(), '{"changes":[]}');
});
