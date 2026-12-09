import {execFileSync, spawn} from 'node:child_process';
import process from 'node:process';
import {
	adbPath,
	emulatorPath,
	findAndroidSdk,
	parseFirstAvd,
	parseRunningEmulatorSerial,
} from './android-env.mts';

const sdkRoot = findAndroidSdk();
const adb = adbPath(sdkRoot);
const emulator = emulatorPath(sdkRoot);
const args = process.argv.slice(2);

function runningSerial(): string | undefined {
	const out = execFileSync(adb, ['devices'], {encoding: 'utf8'});
	return parseRunningEmulatorSerial(out);
}

if (args.includes('--stop')) {
	const running = runningSerial();
	if (running) {
		execFileSync(adb, ['-s', running, 'emu', 'kill']);
		console.log(`Stopped ${running}`);
	} else {
		console.log('No emulator running');
	}

	process.exitCode = 0;
} else {
	let serial = runningSerial();
	if (serial) {
		console.log(`Reusing ${serial}`);
	} else {
		const avdFlag = args.indexOf('--avd');
		const avd =
			avdFlag === -1
				? parseFirstAvd(
						execFileSync(emulator, ['-list-avds'], {encoding: 'utf8'}),
					)
				: args[avdFlag + 1];
		if (!avd) {
			throw new Error('No AVD found. Create one in Android Studio.');
		}

		spawn(
			emulator,
			[
				'-avd',
				avd,
				...(args.includes('--headless') ? ['-no-window'] : []),
				'-no-audio',
				'-gpu',
				'swiftshader_indirect',
			],
			{
				detached: true,
				stdio: 'ignore',
			},
		).unref();
		execFileSync(adb, ['wait-for-device']);
		const deadline = Date.now() + 5 * 60_000;
		while (Date.now() < deadline) {
			serial = runningSerial();
			if (
				serial &&
				execFileSync(
					adb,
					['-s', serial, 'shell', 'getprop', 'sys.boot_completed'],
					{
						encoding: 'utf8',
					},
				).trim() === '1'
			) {
				break;
			}

			await new Promise((resolve) => {
				setTimeout(resolve, 2000);
			});
		}

		if (!serial) {
			throw new Error('The emulator did not finish booting in 5 minutes.');
		}
	}

	console.log(`Emulator ready: ${serial}`);
}
