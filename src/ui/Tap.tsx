import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colour } from './tokens';

type Props = Omit<PressableProps, 'style' | 'disabled'> & {
  style?: StyleProp<ViewStyle>;
  /** Disabled but still focusable and announced (aria-disabled), like the prototype. */
  disabled?: boolean;
  /** Tab bar / steps: aria-current. */
  current?: 'page' | 'step';
  /** A toggle button (Have / Gone): aria-pressed. */
  pressed?: boolean;
  /** A checkbox drawn as a button (regulars, shop list): role checkbox with aria-checked. */
  checked?: boolean;
};

/**
 * A real, labelled button with the design's focus ring (3 px #1F5FBF).
 * Every tappable thing in the app goes through this.
 */
export function Tap({ style, disabled, onPress, current, pressed, checked, accessibilityState, ...rest }: Props) {
  // react-native-web passes aria-pressed through; native reads accessibilityState.selected.
  const toggle = pressed !== undefined && Platform.OS === 'web' ? ({ 'aria-pressed': pressed } as object) : null;
  return (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled, ...(checked === undefined ? null : { checked }), ...(pressed === undefined ? null : { selected: pressed }) }}
      aria-checked={checked}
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
      {...toggle}
      {...rest}
    />
  );
}
