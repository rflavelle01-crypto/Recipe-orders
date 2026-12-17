import { Platform } from 'react-native';

/** Visual tokens: docs/design/spec.md section 5. */
export const colour = {
  background: '#F4F5F1',
  surface: '#FFFFFF',
  ink: '#1B1F1D',
  muted: '#5B635F',
  border: '#E2E4DE',
  divider: '#EEF0EB',
  primary: '#B93A12',
  success: '#2E6A4E',
  successTint: '#E7F0EA',
  successText: '#1F4A36',
  amberTint: '#FDF0D2',
  amberBorder: '#F0DCA8',
  amberText: '#4A3304',
  error: '#A32D0C',
  errorTint: '#FBE4DA',
  infoTint: '#DCE8F7',
  infoText: '#183B66',
  darkChip: '#2E3431',
  checkboxBorder: '#858C87',
  focus: '#1F5FBF',
  // From the prototype markup
  outline: '#C9CDC5',
  iconButtonBorder: '#DADDD5',
  disabledBg: '#E2E4DE',
  scrim: 'rgba(27,31,29,0.45)',
  toastAccent: '#F7C1AB',
} as const;

export const font = {
  display: 'BricolageGrotesque_700Bold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const space = { screen: 20, section: 24 } as const;

export const radius = { card: 16, tonight: 20, sheet: 24, pill: 999 } as const;

export const minTarget = 44;

/**
 * Text boxes: the prototype's 15 px, except on the web, where 16 px stops iPhone Safari zooming
 * the page in when a box is tapped (agreed, milestone 8).
 */
export const inputFontSize = Platform.OS === 'web' ? 16 : 15;
