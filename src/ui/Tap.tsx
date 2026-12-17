import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colour } from './tokens';

type Props = Omit<PressableProps, 'style' | 'disabled' | 'ref'> & {
  style?: StyleProp<ViewStyle>;
  /** Disabled but still focusable and announced (aria-disabled), like the prototype. */
  disabled?: boolean;
  /** Tab bar / steps: aria-current. */
  current?: 'page' | 'step';
  /** A toggle button (Have / Gone): aria-pressed. */
  pressed?: boolean;
  /** A checkbox drawn as a button (regulars, shop list): role checkbox with aria-checked. */
  checked?: boolean;
  /** Announced and drawn as unavailable, but a tap still runs (Shop's "Online · Coming soon"). */
  unavailable?: boolean;
};

/**
 * A real, labelled button with the design's focus ring (3 px #1F5FBF).
 * Every tappable thing in the app goes through this.
 */
export function Tap({ style, disabled, onPress, current, pressed, checked, unavailable, accessibilityState, onFocus, onBlur, ...rest }: Props) {
  // react-native-web passes aria-pressed through; native reads accessibilityState.selected.
  const toggle = pressed !== undefined && Platform.OS === 'web' ? ({ 'aria-pressed': pressed } as object) : null;

  // On web, Pressable writes its own aria-disabled (from its `disabled`, which we don't pass so the
  // button stays focusable) over ours. Set the attribute on the element itself instead.
  const node = useRef<HTMLElement | null>(null);
  const off = !!disabled || !!unavailable;
  // The focus ring is for keyboard users: the browser's :focus-visible says whether this focus
  // came from the keyboard rather than a tap or click.
  const [ring, setRing] = useState(false);
  useEffect(() => {
    const el = node.current;
    if (Platform.OS !== 'web' || !el?.setAttribute) return;
    if (off) el.setAttribute('aria-disabled', 'true');
    else el.removeAttribute('aria-disabled');
  }, [off]);
  return (
    <Pressable
      ref={(v) => {
        node.current = v as unknown as HTMLElement | null;
      }}
      accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled || !!unavailable, ...(checked === undefined ? null : { checked }), ...(pressed === undefined ? null : { selected: pressed }) }}
      aria-checked={checked}
      aria-disabled={disabled || unavailable || undefined}
      aria-current={current}
      onPress={(e) => {
        if (!disabled) onPress?.(e);
      }}
      onFocus={(e) => {
        const el = node.current as (HTMLElement & { matches?: (q: string) => boolean }) | null;
        setRing(Platform.OS === 'web' && !!el?.matches?.(':focus-visible'));
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setRing(false);
        onBlur?.(e);
      }}
      style={(state) => [
        style,
        Platform.OS === 'web' && ring && (state as { focused?: boolean }).focused
          ? ({ outlineStyle: 'solid', outlineWidth: 3, outlineColor: colour.focus, outlineOffset: 2 } as ViewStyle)
          : null,
        !disabled && state.pressed ? { opacity: 0.85 } : null,
      ]}
      {...toggle}
      {...rest}
    />
  );
}
