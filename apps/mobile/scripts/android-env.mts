import {spawnSync, type SpawnSyncOptions} from 'node:child_process';
import {existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import process from 'node:process';

const WINDOWS_BATCH = /\.(?:bat|cmd)$/i;

type Environment = Record<string, string | undefined>;

export function defaultAndroidSdkPaths(
	home = homedir(),
	env: Environment = process.env,
): string[] {
	return [
		...(env.LOCALAPPDATA ? [join(env.LOCALAPPDATA, 'Android', 'Sdk')] : []),
		join(home, 'Android', 'Sdk'),
		join(home, 'Library', 'Android', 'sdk'),
	];
}

export function findAndroidSdk(
	options: {
		env?: Environment;
		home?: string;
		exists?: (path: string) => boolean;
	} = {},
): string {
	const {env = process.env, home = homedir(), exists = existsSync} = options;
	const sdkRoot =
		env.ANDROID_HOME ??
		env.ANDROID_SDK_ROOT ??
		defaultAndroidSdkPaths(home, env).find((candidate) => exists(candidate));
	if (!sdkRoot) {
		throw new Error('Android SDK not found. Install it and set ANDROID_HOME.');
	}

	return sdkRoot;
}

export function executablePath(
	basePath: string,
	extension: '.exe' | '.bat' | '.cmd',
	platform: NodeJS.Platform = process.platform,
): string {
	return platform === 'win32' ? `${basePath}${extension}` : basePath;
}

export function adbPath(
	sdkRoot: string,
	platform: NodeJS.Platform = process.platform,
): string {
	return join(
		sdkRoot,
		'platform-tools',
		executablePath('adb', '.exe', platform),
	);
}

export function emulatorPath(
	sdkRoot: string,
	platform: NodeJS.Platform = process.platform,
): string {
	return join(
		sdkRoot,
		'emulator',
		executablePath('emulator', '.exe', platform),
	);
}

export function gradlewPath(
	androidDir: string,
	platform: NodeJS.Platform = process.platform,
): string {
	return join(androidDir, executablePath('gradlew', '.bat', platform));
}

export function pnpmCommand(
	platform: NodeJS.Platform = process.platform,
): string {
	return executablePath('pnpm', '.cmd', platform);
}

function quoteCmdArgument(argument: string): string {
	return `"${argument.replaceAll('"', '""')}"`;
}

export function commandInvocation(
	command: string,
	args: readonly string[],
	options: {platform?: NodeJS.Platform; comSpec?: string} = {},
): {command: string; args: string[]; windowsVerbatimArguments: boolean} {
	const {
		platform = process.platform,
		comSpec = process.env.ComSpec ?? 'cmd.exe',
	} = options;
	if (platform === 'win32' && WINDOWS_BATCH.test(command)) {
		const commandLine = [command, ...args]
			.map((argument) => quoteCmdArgument(argument))
			.join(' ');
		return {
			command: comSpec,
			args: ['/d', '/s', '/c', `"${commandLine}"`],
			windowsVerbatimArguments: true,
		};
	}

	return {command, args: [...args], windowsVerbatimArguments: false};
}

export function runCommandSync(
	command: string,
	args: readonly string[],
	options?: SpawnSyncOptions,
): void {
	const invocation = commandInvocation(command, args);
	const result = spawnSync(
		invocation.command,
		invocation.args,
		invocation.windowsVerbatimArguments
			? {...options, windowsVerbatimArguments: true}
			: options,
	);
	if (result.error) {
		throw result.error;
	}

	if (result.status !== 0) {
		throw new Error(
			`${command} exited with code ${result.status ?? 'unknown'}`,
		);
	}
}

export function parseRunningEmulatorSerial(
	adbDevicesOutput: string,
): string | undefined {
	return /^(emulator-\d+)\s+device\r?$/m.exec(adbDevicesOutput)?.[1];
}

export function parseFirstAvd(listAvdsOutput: string): string | undefined {
	return listAvdsOutput
		.split(/\r?\n/)
		.map((line) => line.trim())
		.find(Boolean);
}
