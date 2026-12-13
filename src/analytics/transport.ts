// Native (iOS) transport: posthog-react-native.
import PostHog from 'posthog-react-native';

import { POSTHOG_HOST, type Props, type Transport } from './transport.types';

let client: PostHog | null = null;

export const transport: Transport = {
  start(key) {
    if (client) return;
    client = new PostHog(key, { host: POSTHOG_HOST, captureAppLifecycleEvents: false, personProfiles: 'never' });
  },
  capture(event, props: Props) {
    client?.capture(event, props);
  },
  stop() {
    void client?.optOut();
    client = null;
  },
};
