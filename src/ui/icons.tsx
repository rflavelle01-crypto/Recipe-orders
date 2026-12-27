// Stroke icons, copied from the prototype's inline SVGs.
import { Platform } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { size?: number; color: string; strokeWidth?: number };

// Icons are decorative: the control around them carries the label.
const hidden =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const);

const base = (size: number, color: string, sw: number) =>
  ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: sw, strokeLinecap: 'round', strokeLinejoin: 'round', ...hidden }) as const;

export const HomeIcon = ({ size = 24, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M3 11l9-7 9 7" /><Path d="M5 10v10h14V10" /><Path d="M10 20v-6h4v6" /></Svg>
);
export const TonightIcon = ({ size = 24, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Circle cx="12" cy="13" r="6" /><Path d="M3 4v6a2 2 0 002 2V20" /><Path d="M5 4v4" /><Path d="M21 4c-1.5 1-2 3-2 5s1 3 2 3v8" /></Svg>
);
export const PlanIcon = ({ size = 24, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Rect x="3" y="5" width="18" height="16" rx="3" /><Path d="M3 10h18M8 3v4M16 3v4" /></Svg>
);
export const RecipesIcon = ({ size = 24, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z" /><Path d="M4 21V5" /><Path d="M8 7h7M8 11h5" /></Svg>
);
export const UsualIcon = ({ size = 24, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M17 2l4 4-4 4" /><Path d="M3 11V9a3 3 0 013-3h15" /><Path d="M7 22l-4-4 4-4" /><Path d="M21 13v2a3 3 0 01-3 3H3" /></Svg>
);
export const StockIcon = ({ size = 24, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M3 7l9-4 9 4-9 4z" /><Path d="M3 7v10l9 4 9-4V7" /><Path d="M12 11v10" /></Svg>
);
export const ShopIcon = ({ size = 24, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M3 4h2l2.4 11.2a2 2 0 002 1.6h7.7a2 2 0 002-1.5L21 8H6.2" /><Circle cx="10" cy="20" r="1.4" /><Circle cx="17" cy="20" r="1.4" /></Svg>
);
export const SetupIcon = ({ size = 24, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><Circle cx="16" cy="6" r="2" /><Circle cx="10" cy="12" r="2" /><Circle cx="18" cy="18" r="2" /></Svg>
);
export const BackIcon = ({ size = 20, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M15 18l-6-6 6-6" /></Svg>
);
export const PlusIcon = ({ size = 16, color, strokeWidth = 2.4 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M12 5v14M5 12h14" /></Svg>
);
export const ArrowIcon = ({ size = 18, color, strokeWidth = 2.2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M5 12h14M13 6l6 6-6 6" /></Svg>
);
export const CloseIcon = ({ size = 18, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M6 6l12 12M18 6L6 18" /></Svg>
);
export const ChevronIcon = ({ size = 18, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M9 6l6 6-6 6" /></Svg>
);
export const PeopleIcon = ({ size = 20, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Circle cx="9" cy="8" r="3.5" /><Path d="M2.5 20a6.5 6.5 0 0113 0" /><Path d="M16 4.6a3.5 3.5 0 010 6.8" /><Path d="M18.5 14.2a6.5 6.5 0 013 5.8" /></Svg>
);
export const SearchIcon = ({ size = 18, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Circle cx="11" cy="11" r="7" /><Path d="M20 20l-4-4" /></Svg>
);
export const TrashIcon = ({ size = 18, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M4 7h16" /><Path d="M10 11v6M14 11v6" /><Path d="M6 7l1 13h10l1-13" /><Path d="M9 7V4h6v3" /></Svg>
);
export const UpIcon = ({ size = 18, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M6 15l6-6 6 6" /></Svg>
);
export const DownIcon = ({ size = 18, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M6 9l6 6 6-6" /></Svg>
);
export const PersonIcon = ({ size = 13, color, strokeWidth = 2.2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Circle cx="12" cy="8" r="4" /><Path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></Svg>
);
/** "No meal needed": a carrier bag. */
export const BagIcon = ({ size = 22, color, strokeWidth = 1.8 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M5 8h14l-1.5 12h-11z" /><Path d="M9 8V6a3 3 0 016 0v2" /></Svg>
);
export const TickIcon = ({ size = 14, color, strokeWidth = 3 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M5 12l5 5L20 7" /></Svg>
);
/** The Gaps footer: the weekly loop starts again. */
export const RepeatIcon = ({ size = 20, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M21 12a9 9 0 11-3-6.7" /><Path d="M21 4v5h-5" /></Svg>
);
export const BoxIcon = ({ size = 20, color, strokeWidth = 2 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M4 7l8-4 8 4v10l-8 4-8-4z" /><Path d="M4 7l8 4 8-4M12 11v10" /></Svg>
);
export const CameraIcon = ({ size = 40, color, strokeWidth = 1.6 }: P) => (
  <Svg {...base(size, color, strokeWidth)}><Path d="M4 8h3l2-3h6l2 3h3v11H4z" /><Circle cx="12" cy="13" r="3.5" /></Svg>
);
