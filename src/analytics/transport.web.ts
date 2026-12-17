// Web transport: posthog-js. Only started after consent.
import { posthog } from 'posthog-js';

import { POSTHOG_HOST, type Props, type Transport } from './transport.types';

// Strip anything that could carry a URL or free text.
const URL_PROPS = ['$current_url', '$pathname', '$referrer', '$referring_domain', '$initial_current_url', '$initial_referrer', '$initial_pathname', '$initial_referring_domain', '$host'];

let started = false;

export const transport: Transport = {
  start(key) {
    if (started) return;
    started = true;
    posthog.init(key, {
      api_host: POSTHOG_HOST,
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      person_profiles: 'never',
      persistence: 'localStorage',
      before_send: (event) => {
        if (!event) return null;
        for (const k of URL_PROPS) {
          delete event.properties[k];
          if (event.$set_once) delete event.$set_once[k];
        }
        return event;
      },
    });
  },
  capture(event, props: Props) {
    if (started) posthog.capture(event, props);
  },
  stop() {
    if (!started) return;
    posthog.opt_out_capturing();
    posthog.reset();
    started = false;
  },
};
