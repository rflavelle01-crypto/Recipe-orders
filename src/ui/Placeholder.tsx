import { Text } from './Text';
import { colour } from './tokens';

/** Temporary body for shell screens. Removed as each screen is built. */
export function Placeholder({ milestone }: { milestone: number }) {
  return <Text style={{ color: colour.muted, fontSize: 14 }}>{`Built in milestone ${milestone}.`}</Text>;
}
