import { useLocalSearchParams } from 'expo-router';

import { ShopScreen } from '@/features/shop/ShopScreen';

/** `/shop?from=link`: opened from the link "Send to shopper" sends. */
export default function ShopRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <ShopScreen fromLink={from === 'link'} />;
}
