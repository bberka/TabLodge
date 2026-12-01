import {useEffect, useRef, useSyncExternalStore} from 'react';
import {
	Animated,
	Pressable,
	StyleSheet,
	Text,
	useColorScheme,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {holdCopySweep} from '../library/page-copies';
import {useLinkSettings} from '../library/use-link-settings';
import {usePreferences} from '../settings/preferences';
import {
	toastMs,
	type ToastDuration,
} from '../../../extension/src/shared/toast-prefs';
import {ROOM_FOR_BUTTONS} from './floating-actions';
import {motion} from './motion';
import {snackbarPlacement} from './snackbar-placement';
import {useBarSpace} from './tab-bar';
import {useColors, useShape} from './theme';

type Snack = {
	id: number;
	message: string;
	actionLabel?: string;
	onAction?: () => void;
	onClose?: () => void;
};

let current: Snack | undefined;
let counter = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let duration: ToastDuration = 'default';
const listeners = new Set<() => void>();

const emit = () => {
	for (const listener of listeners) {
		listener();
	}
};

function close(): void {
	const closing = current;
	current = undefined;
	closing?.onClose?.();
}

export function showSnack(
	message: string,
	action?: {
		label: string;
		run: () => void | Promise<void>;
		closed?: () => void;
	},
): void {
	counter += 1;
	close();
	const release = action && holdCopySweep();
	current = {
		id: counter,
		message,
		actionLabel: action?.label,
		onAction: action?.run,
		onClose() {
			release?.();
			action?.closed?.();
		},
	};
	clearTimeout(timer);
	const ms = toastMs(5000, duration);
	if (ms !== undefined) {
		timer = setTimeout(() => {
			close();
			emit();
		}, ms);
	}

	emit();
}

function dismiss() {
	clearTimeout(timer);
	close();
	emit();
}

export function SnackbarHost() {
	const colors = useColors();
	const {messagePosition} = usePreferences();
	const links = useLinkSettings(true);
	useEffect(() => {
		duration = links.toastDuration;
	}, [links.toastDuration]);
	const barSpace = useBarSpace();
	const shape = useShape();
	const insets = useSafeAreaInsets();
	const snack = useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		() => current,
	);
	const shown = useRef(new Animated.Value(0)).current;
	const lastRef = useRef<Snack | undefined>(undefined);
	if (snack) {
		lastRef.current = snack;
	}

	useEffect(() => {
		Animated.timing(shown, {
			toValue: snack ? 1 : 0,
			duration: motion(180),
			useNativeDriver: true,
		}).start();
	}, [snack, shown]);

	const actionColor =
		useColorScheme() === 'dark' ? colors.accent : colors.accentSoft;
	const view = snack ?? lastRef.current;
	if (!view) {
		return null;
	}

	const placement = snackbarPlacement(messagePosition, {
		insetTop: insets.top,
		barSpace,
		buttonsRoom: ROOM_FOR_BUTTONS,
	});

	return (
		<Animated.View
			pointerEvents={snack ? 'box-none' : 'none'}
			accessibilityLiveRegion="polite"
			style={[
				styles.wrap,
				{
					...placement.edge,
					opacity: shown,
					transform: [
						{
							translateY: shown.interpolate({
								inputRange: [0, 1],
								outputRange: [placement.slideFrom, 0],
							}),
						},
					],
				},
			]}
		>
			<Animated.View
				style={[
					styles.bar,
					{
						backgroundColor: '#322f3a',
						borderRadius: shape.ios ? 14 : 8,
					},
				]}
			>
				<Pressable
					accessibilityRole="button"
					accessibilityHint="Dismisses the message"
					style={styles.messageArea}
					onPress={dismiss}
				>
					<Text style={styles.message}>{view.message}</Text>
				</Pressable>
				{view.actionLabel && (
					<Pressable
						accessibilityRole="button"
						style={styles.action}
						onPress={() => {
							view.onAction?.();
							dismiss();
						}}
					>
						<Text style={[styles.actionLabel, {color: actionColor}]}>
							{view.actionLabel}
						</Text>
					</Pressable>
				)}
			</Animated.View>
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	wrap: {position: 'absolute', left: 12, right: 12},
	bar: {
		minHeight: 48,
		flexDirection: 'row',
		alignItems: 'center',
		paddingLeft: 16,
		elevation: 6,
	},
	messageArea: {flex: 1},
	message: {color: '#ffffff', fontSize: 14, paddingVertical: 12},
	action: {
		minHeight: 48,
		minWidth: 64,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 16,
	},
	actionLabel: {fontWeight: '700', fontSize: 14},
});
