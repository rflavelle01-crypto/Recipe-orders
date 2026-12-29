import { Platform } from 'react-native';

/** Visual tokens: docs/design/spec.md section 5, restyled to Apple's conventions in milestone 17. */
export const colour = {
  background: '#F2F2F7',
  surface: '#FFFFFF',
  ink: '#1C1C1E',
  muted: '#636366',
  border: '#E5E5EA',
  divider: '#E9E9EE',
  primary: '#1B7A3E',
  success: '#1B7A3E',
  successTint: '#E6F4EA',
  successText: '#17683A',
  amberTint: '#FFF4E0',
  amberBorder: '#FFF4E0',
  amberText: '#7A4300',
  error: '#C4291C',
  errorTint: '#FDECEA',
  infoTint: '#E8F1FD',
  infoText: '#0B4A8F',
  checkboxBorder: '#8A8A8E',
  focus: '#0A66D0',
  outline: '#D1D1D6',
  iconButtonBorder: '#E5E5EA',
  disabledBg: '#E5E5EA',
  scrim: 'rgba(0,0,0,0.4)',
  toastAccent: '#8FE0A8',
} as const;

/** The device's own font: San Francisco on Apple devices (agreed, milestone 17). */
export const SYSTEM_FONT = Platform.select({ web: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, system-ui, sans-serif', default: 'System' });

/**
 * Weights of the system font. `ui/Text` turns these into a real family and weight; `body` is the
 * family itself, so text boxes can use it directly.
 */
export const font = { display: 'system-bold-display', body: SYSTEM_FONT, medium: 'system-medium', semibold: 'system-semibold', bold: 'system-bold' } as const;

export const WEIGHT: Record<string, '500' | '600' | '700'> = { [font.display]: '700', [font.medium]: '500', [font.semibold]: '600', [font.bold]: '700' };

export const space = { screen: 20, section: 24 } as const;

export const radius = { card: 16, tonight: 20, sheet: 24, pill: 999 } as const;

export const minTarget = 44;

/** Text boxes: at least 16 px on the web, which stops iPhone Safari zooming in when one is tapped. */
export const inputFontSize = Platform.OS === 'web' ? 16 : 17;
