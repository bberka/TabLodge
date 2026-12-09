import {copyFileSync, mkdirSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';
import {
	adbPath,
	findAndroidSdk,
	gradlewPath,
	pnpmCommand,
	runCommandSync,
} from './android-env.mts';

const mobileDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const androidDir = join(mobileDir, 'android');
const outputApk = join(
	androidDir,
	'app/build/outputs/apk/release/app-release.apk',
);
const copiedApk = join(mobileDir, 'dist/tablodge-local.apk');
const args = new Set(process.argv.slice(2));

const sdkRoot = findAndroidSdk();
process.env.ANDROID_HOME = sdkRoot;
process.env.ANDROID_SDK_ROOT = sdkRoot;
const abis = args.has('--all-abis') ? 'arm64-v8a,armeabi-v7a' : 'arm64-v8a';

function run(command: string, commandArgs: string[], cwd: string) {
	console.log(`\n> ${command} ${commandArgs.join(' ')}`);
	runCommandSync(command, commandArgs, {cwd, stdio: 'inherit'});
}

run(
	pnpmCommand(),
	['exec', 'expo', 'prebuild', '--platform', 'android', '--no-install'],
	mobileDir,
);
run(process.execPath, ['scripts/licences.mts', '--native'], mobileDir);
run(
	gradlewPath(androidDir),
	['assembleRelease', '-x', 'lint', `-PreactNativeArchitectures=${abis}`],
	androidDir,
);

mkdirSync(dirname(copiedApk), {recursive: true});
copyFileSync(outputApk, copiedApk);
console.log(`\nAPK ready: ${copiedApk}`);

if (args.has('--install')) {
	run(adbPath(sdkRoot), ['install', '-r', copiedApk], mobileDir);
} else {
	console.log(
		'Install it with: adb install -r apps/mobile/dist/tablodge-local.apk (or copy the file to the phone).',
	);
}
