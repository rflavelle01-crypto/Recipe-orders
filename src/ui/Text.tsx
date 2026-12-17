import { Text as RNText, type TextProps } from 'react-native';

import { colour, font } from './tokens';

/** Body text: Inter 15 px, ink. */
export function Text({ style, ...rest }: TextProps) {
  return <RNText style={[{ fontFamily: font.body, fontSize: 15, color: colour.ink }, style]} {...rest} />;
}

/** Small uppercase label: 12–13 px, tracked, grey. */
export function Eyebrow({ style, size = 12, ...rest }: TextProps & { size?: 12 | 13 }) {
  return (
    <RNText
      style={[{ fontFamily: font.semibold, fontSize: size, letterSpacing: size * (size === 12 ? 0.06 : 0.05), textTransform: 'uppercase', color: colour.muted }, style]}
      {...rest}
    />
  );
}
