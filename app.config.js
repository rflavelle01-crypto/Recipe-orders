// Extends app.json. EXPO_BASE_URL serves the web app under a sub-path,
// e.g. /recipe-orders on GitHub Pages. Empty for local development.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL || '' },
});
