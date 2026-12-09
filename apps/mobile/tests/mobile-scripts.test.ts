import assert from 'node:assert/strict';
import {join} from 'node:path';
import {test} from 'vite-plus/test';
import {
	adbPath,
	commandInvocation,
	defaultAndroidSdkPaths,
	emulatorPath,
	findAndroidSdk,
	gradlewPath,
	parseFirstAvd,
	parseRunningEmulatorSerial,
	pnpmCommand,
} from '../scripts/android-env.mts';

test('defaultAndroidSdkPaths includes LOCALAPPDATA alongside Linux and macOS SDK locations', () => {
	assert.deepEqual(
		defaultAndroidSdkPaths('/home/dev', {
			LOCALAPPDATA: String.raw`C:\Users\dev\AppData\Local`,
		}),
		[
			join(String.raw`C:\Users\dev\AppData\Local`, 'Android', 'Sdk'),
			join('/home/dev', 'Android', 'Sdk'),
			join('/home/dev', 'Library', 'Android', 'sdk'),
		],
	);
	assert.deepEqual(defaultAndroidSdkPaths('/home/dev', {}), [
		join('/home/dev', 'Android', 'Sdk'),
		join('/home/dev', 'Library', 'Android', 'sdk'),
	]);
});

test('findAndroidSdk prefers env vars and falls back to existing default paths', () => {
	const localSdk = join(
		String.raw`C:\Users\dev\AppData\Local`,
		'Android',
		'Sdk',
	);
	assert.equal(
		findAndroidSdk({
			env: {
				ANDROID_HOME: '/custom/sdk',
				LOCALAPPDATA: String.raw`C:\Users\dev\AppData\Local`,
			},
			home: '/home/dev',
			exists: () => false,
		}),
		'/custom/sdk',
	);
	assert.equal(
		findAndroidSdk({
			env: {ANDROID_SDK_ROOT: '/fallback/sdk'},
			home: '/home/dev',
			exists: () => false,
		}),
		'/fallback/sdk',
	);
	assert.equal(
		findAndroidSdk({
			env: {LOCALAPPDATA: String.raw`C:\Users\dev\AppData\Local`},
			home: '/home/dev',
			exists: (candidate) => candidate === localSdk,
		}),
		localSdk,
	);
	assert.throws(
		() => findAndroidSdk({env: {}, home: '/home/dev', exists: () => false}),
		/Android SDK not found/,
	);
});

test('executable helpers add Windows extensions on win32 and omit them elsewhere', () => {
	assert.equal(
		adbPath('/sdk', 'win32'),
		join('/sdk', 'platform-tools', 'adb.exe'),
	);
	assert.equal(adbPath('/sdk', 'linux'), join('/sdk', 'platform-tools', 'adb'));
	assert.equal(
		emulatorPath('/sdk', 'win32'),
		join('/sdk', 'emulator', 'emulator.exe'),
	);
	assert.equal(
		emulatorPath('/sdk', 'darwin'),
		join('/sdk', 'emulator', 'emulator'),
	);
	assert.equal(
		gradlewPath('/android', 'win32'),
		join('/android', 'gradlew.bat'),
	);
	assert.equal(gradlewPath('/android', 'linux'), join('/android', 'gradlew'));
	assert.equal(pnpmCommand('win32'), 'pnpm.cmd');
	assert.equal(pnpmCommand('linux'), 'pnpm');
});

test('commandInvocation wraps Windows batch files via ComSpec with verbatim quoting', () => {
	assert.deepEqual(
		commandInvocation(
			String.raw`C:\repo path\android\gradlew.bat`,
			['assembleRelease', '-PreactNativeArchitectures=arm64-v8a'],
			{platform: 'win32', comSpec: String.raw`C:\Windows\System32\cmd.exe`},
		),
		{
			command: String.raw`C:\Windows\System32\cmd.exe`,
			args: [
				'/d',
				'/s',
				'/c',
				String.raw`""C:\repo path\android\gradlew.bat" "assembleRelease" "-PreactNativeArchitectures=arm64-v8a""`,
			],
			windowsVerbatimArguments: true,
		},
	);
	assert.deepEqual(
		commandInvocation(String.raw`C:\sdk\platform-tools\adb.exe`, ['devices'], {
			platform: 'win32',
		}),
		{
			command: String.raw`C:\sdk\platform-tools\adb.exe`,
			args: ['devices'],
			windowsVerbatimArguments: false,
		},
	);
	assert.deepEqual(
		commandInvocation('/android/gradlew', ['assembleRelease'], {
			platform: 'linux',
		}),
		{
			command: '/android/gradlew',
			args: ['assembleRelease'],
			windowsVerbatimArguments: false,
		},
	);
});

test('emulator parsers handle CRLF and LF output', () => {
	assert.equal(
		parseRunningEmulatorSerial(
			'List of devices attached\r\nemulator-5554\tdevice\r\n\r\n',
		),
		'emulator-5554',
	);
	assert.equal(
		parseRunningEmulatorSerial(
			'List of devices attached\nemulator-5556\tdevice\n',
		),
		'emulator-5556',
	);
	assert.equal(
		parseRunningEmulatorSerial(
			'List of devices attached\r\nemulator-5554\toffline\r\n',
		),
		undefined,
	);
	assert.equal(
		parseFirstAvd('\r\nPixel_8_API_35\r\nPixel_7\r\n'),
		'Pixel_8_API_35',
	);
	assert.equal(parseFirstAvd('Pixel_8_API_35\n'), 'Pixel_8_API_35');
	assert.equal(parseFirstAvd('\r\n  \r\n'), undefined);
});
