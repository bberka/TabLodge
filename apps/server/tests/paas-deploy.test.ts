import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vite-plus/test';

const serverDirectory = join(import.meta.dirname, '..');
const repoRoot = join(serverDirectory, '..', '..');

const EXPECTED_IMAGE = 'ghcr.io/bberka/tablodge-sync:latest';
const EXPECTED_PORT = '8787';
const EXPECTED_DATA_DIR = '/data';
const EXPECTED_HEALTH_PATH = '/health';
const EXPECTED_TOKEN_VAR = 'TABLODGE_SYNC_TOKEN';

type TomlValue = string | number | boolean;
type TomlTable = Record<string, TomlValue>;

function parseTomlValue(raw: string): TomlValue {
	const value = raw.trim();
	if (value.startsWith('"') && value.endsWith('"')) {
		return JSON.parse(value) as string;
	}

	if (value === 'true') {
		return true;
	}

	if (value === 'false') {
		return false;
	}

	if (/^-?\d+$/.test(value)) {
		return Number(value);
	}

	throw new Error(`Unsupported TOML value: ${value}`);
}

function parseSimpleToml(source: string): {
	root: TomlTable;
	tables: Record<string, TomlTable>;
	arrays: Record<string, TomlTable[]>;
} {
	const root: TomlTable = {};
	const tables: Record<string, TomlTable> = {};
	const arrays: Record<string, TomlTable[]> = {};
	let current: TomlTable = root;

	for (const [index, rawLine] of source.split(/\r?\n/).entries()) {
		const line = rawLine.trim();
		if (line === '' || line.startsWith('#')) {
			continue;
		}

		const arrayMatch = /^\[\[([\w\-.]+)\]\]$/.exec(line);
		if (arrayMatch) {
			const name = arrayMatch[1];
			arrays[name] ??= [];
			const item: TomlTable = {};
			arrays[name].push(item);
			current = item;
			continue;
		}

		const tableMatch = /^\[([\w\-.]+)\]$/.exec(line);
		if (tableMatch) {
			const name = tableMatch[1];
			tables[name] ??= {};
			current = tables[name];
			continue;
		}

		const assignMatch = /^("[^"]+"|[\w-]+)\s*=\s*(.+)$/.exec(line);
		if (!assignMatch) {
			throw new Error(`Invalid TOML syntax on line ${index + 1}: ${line}`);
		}

		const rawKey = assignMatch[1];
		const key = rawKey.startsWith('"')
			? (JSON.parse(rawKey) as string)
			: rawKey;
		current[key] = parseTomlValue(assignMatch[2]);
	}

	return {root, tables, arrays};
}

test('Dockerfile and compose.https.yaml match the shared PaaS contract', () => {
	const dockerfile = readFileSync(join(serverDirectory, 'Dockerfile'), 'utf8');
	assert.match(
		dockerfile,
		new RegExp(String.raw`DATA_DIR=${EXPECTED_DATA_DIR}\b`),
	);
	assert.match(dockerfile, new RegExp(String.raw`PORT=${EXPECTED_PORT}\b`));
	assert.match(
		dockerfile,
		new RegExp(String.raw`VOLUME ${EXPECTED_DATA_DIR}\b`),
	);
	assert.match(dockerfile, new RegExp(String.raw`EXPOSE ${EXPECTED_PORT}\b`));
	assert.match(
		dockerfile,
		new RegExp(String.raw`\+ '${EXPECTED_HEALTH_PATH}'`),
	);

	const composeHttps = readFileSync(
		join(serverDirectory, 'compose.https.yaml'),
		'utf8',
	);
	assert.ok(composeHttps.includes(EXPECTED_IMAGE));
	assert.ok(composeHttps.includes(`:${EXPECTED_DATA_DIR}`));
	assert.ok(composeHttps.includes(EXPECTED_TOKEN_VAR));
});

test('render.yaml configures the published image, /data disk, /health check, and token prompt', () => {
	const renderPath = join(repoRoot, 'render.yaml');
	assert.ok(existsSync(renderPath));
	const content = readFileSync(renderPath, 'utf8');

	assert.equal(content.includes('\t'), false);
	assert.match(content, /^services:\s*$/m);
	assert.match(content, /^\s+- type: web\s*$/m);
	assert.match(content, /^\s+runtime: image\s*$/m);
	assert.match(
		content,
		new RegExp(String.raw`^\s+url: ${EXPECTED_IMAGE}\s*$`, 'm'),
	);
	assert.match(content, /^\s+plan: starter\s*$/m);
	assert.match(content, /^\s+numInstances: 1\s*$/m);
	assert.match(
		content,
		new RegExp(
			String.raw`^\s+healthCheckPath: ${EXPECTED_HEALTH_PATH}\s*$`,
			'm',
		),
	);
	assert.match(
		content,
		new RegExp(String.raw`^\s+mountPath: ${EXPECTED_DATA_DIR}\s*$`, 'm'),
	);
	assert.match(content, /^\s+sizeGB: 1\s*$/m);
	assert.match(
		content,
		new RegExp(String.raw`key: PORT\n\s+value: "${EXPECTED_PORT}"`),
	);
	assert.match(
		content,
		new RegExp(String.raw`key: DATA_DIR\n\s+value: ${EXPECTED_DATA_DIR}`),
	);
	assert.match(
		content,
		new RegExp(String.raw`key: ${EXPECTED_TOKEN_VAR}\n\s+sync: false`),
	);
	assert.doesNotMatch(
		content,
		new RegExp(String.raw`key: ${EXPECTED_TOKEN_VAR}\n\s+value:`),
	);
});

test('apps/server/fly.toml configures the published image, /data volume, HTTPS, and /health check', () => {
	const flyPath = join(serverDirectory, 'fly.toml');
	assert.ok(existsSync(flyPath));
	const content = readFileSync(flyPath, 'utf8');
	const parsed = parseSimpleToml(content);

	assert.equal('app' in parsed.root, false);
	assert.equal(parsed.tables.build?.image, EXPECTED_IMAGE);
	assert.equal(parsed.tables.env?.DATA_DIR, EXPECTED_DATA_DIR);
	assert.equal(parsed.tables.env?.PORT, EXPECTED_PORT);
	assert.equal(
		Object.hasOwn(parsed.tables.env ?? {}, EXPECTED_TOKEN_VAR),
		false,
	);
	assert.equal(
		parsed.tables.http_service?.internal_port,
		Number(EXPECTED_PORT),
	);
	assert.equal(parsed.tables.http_service?.force_https, true);
	assert.equal(parsed.tables.mounts?.destination, EXPECTED_DATA_DIR);
	assert.equal(typeof parsed.tables.mounts?.source, 'string');
	assert.ok((parsed.tables.mounts?.source as string).length > 0);

	const checks = parsed.arrays['http_service.checks'] ?? [];
	assert.equal(checks.length, 1);
	assert.equal(checks[0]?.path, EXPECTED_HEALTH_PATH);
	assert.equal(checks[0]?.method, 'GET');
});

test('apps/server/railway.toml configures Dockerfile build and /health check without hardcoded secrets', () => {
	const railwayPath = join(serverDirectory, 'railway.toml');
	assert.ok(existsSync(railwayPath));
	const content = readFileSync(railwayPath, 'utf8');
	const parsed = parseSimpleToml(content);

	assert.equal(parsed.tables.build?.builder, 'DOCKERFILE');
	const dockerfilePath = parsed.tables.build?.dockerfilePath;
	assert.equal(dockerfilePath, 'apps/server/Dockerfile');
	assert.ok(existsSync(join(repoRoot, dockerfilePath)));
	assert.equal(parsed.tables.deploy?.healthcheckPath, EXPECTED_HEALTH_PATH);
	assert.equal(content.includes(`${EXPECTED_TOKEN_VAR}=`), false);
});
