// Extends app.json. EXPO_BASE_URL serves the web app under a sub-path,
// e.g. /recipe-orders on GitHub Pages. Empty for local development.
// The preview build (EXPO_PUBLIC_DEMO=1) is one self-contained page, so its routes
// are bundled in rather than loaded on demand.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL || '' },
  plugins:
    process.env.EXPO_PUBLIC_DEMO === '1'
      ? config.plugins.map((p) => (p === 'expo-router' ? ['expo-router', { asyncRoutes: false }] : p))
      : config.plugins,
});
