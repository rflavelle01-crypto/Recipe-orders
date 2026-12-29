import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { colour, font, SYSTEM_FONT, WEIGHT } from './tokens';

/** Turns the weights in `font` into the system font at that weight. */
function resolve(style: TextProps['style']): TextStyle {
  const s = StyleSheet.flatten(style) ?? {};
  const weight = s.fontFamily ? WEIGHT[s.fontFamily] : undefined;
  if (!weight) return s;
  return { ...s, fontFamily: SYSTEM_FONT, fontWeight: weight, ...(s.fontFamily === font.display ? { letterSpacing: s.letterSpacing ?? -0.4 } : null) };
}

/** Body text: the system font, 16 px, ink. */
export function Text({ style, ...rest }: TextProps) {
  return <RNText style={resolve([{ fontFamily: font.body, fontSize: 16, color: colour.ink }, style])} {...rest} />;
}

/** A small label over a title (12), or a section's heading (13). */
export function Eyebrow({ style, size = 12, ...rest }: TextProps & { size?: 12 | 13 }) {
  const base = size === 13 ? { fontFamily: font.semibold, fontSize: 18, color: colour.ink } : { fontFamily: font.medium, fontSize: 14, color: colour.muted };
  return <RNText style={resolve([base, style])} {...rest} />;
}
