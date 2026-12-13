import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colour } from './tokens';

type Props = Omit<PressableProps, 'style' | 'disabled'> & {
  style?: StyleProp<ViewStyle>;
  /** Disabled but still focusable and announced (aria-disabled), like the prototype. */
  disabled?: boolean;
  /** Tab bar / steps: aria-current. */
  current?: 'page' | 'step';
};

/**
 * A real, labelled button with the design's focus ring (3 px #1F5FBF).
 * Every tappable thing in the app goes through this.
 */
export function Tap({ style, disabled, onPress, current, accessibilityState, ...rest }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      aria-disabled={disabled || undefined}
      aria-current={current}
      onPress={(e) => {
        if (!disabled) onPress?.(e);
      }}
      style={(state) => [
        style,
        Platform.OS === 'web' && (state as { focused?: boolean }).focused
          ? ({ outlineStyle: 'solid', outlineWidth: 3, outlineColor: colour.focus, outlineOffset: 2 } as ViewStyle)
          : null,
        !disabled && state.pressed ? { opacity: 0.85 } : null,
      ]}
      {...rest}
    />
  );
}
