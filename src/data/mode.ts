/**
 * Preview mode: the app runs with local sample data and no sign-in, so it can be opened
 * anywhere (for example as a link on a phone) without a Supabase project.
 * Turned on at build time with EXPO_PUBLIC_DEMO=1.
 */
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
