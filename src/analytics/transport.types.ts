export type Props = Record<string, string | number | boolean>;

export type Transport = {
  start(key: string): void;
  capture(event: string, props: Props): void;
  stop(): void;
};

export const POSTHOG_HOST = 'https://eu.i.posthog.com';
