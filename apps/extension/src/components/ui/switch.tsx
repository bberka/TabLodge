import * as React from 'react';
import * as SwitchPrimitives from '@radix-ui/react-switch';
import {cn} from '@/lib/utils';

const Switch = React.forwardRef<
	React.ComponentRef<typeof SwitchPrimitives.Root>,
	React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root> & {
		readOnly?: boolean;
	}
>(({className, readOnly = false, onClick, onCheckedChange, ...props}, ref) => (
	<SwitchPrimitives.Root
		className={cn(
			'tn-switch peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-[background-color,opacity] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-readonly:cursor-not-allowed aria-readonly:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input',
			className,
		)}
		{...props}
		ref={ref}
		aria-readonly={readOnly || undefined}
		onClick={(event) => {
			onClick?.(event);
			if (readOnly) {
				event.preventDefault();
			}
		}}
		onCheckedChange={readOnly ? undefined : onCheckedChange}
	>
		<SwitchPrimitives.Thumb
			className={cn(
				'pointer-events-none block h-5 w-5 rounded-full border border-border bg-background ring-0 transition-transform',
			)}
		/>
	</SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export {Switch};
