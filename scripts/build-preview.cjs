// Builds the preview: the web app with local sample data and no sign-in (EXPO_PUBLIC_DEMO=1),
// packed into one self-contained HTML file (code and fonts inlined), so it can be opened
// from any host or path, e.g. as a private claude.ai link on a phone.
// Run: node scripts/build-preview.cjs  →  dist-preview/index.html
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist-preview');
const tmp = path.join(out, 'export');
fs.rmSync(out, { recursive: true, force: true });

execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', tmp, '--clear'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    EXPO_OFFLINE: '1',
    EXPO_PUBLIC_DEMO: '1',
    // No backend or analytics in the preview, whatever .env says.
    EXPO_PUBLIC_SUPABASE_URL: '',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: '',
    EXPO_PUBLIC_POSTHOG_KEY: '',
    EXPO_PUBLIC_APP_URL: '',
    EXPO_BASE_URL: '',
  },
});

let html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');

// Inline every script the export references. Inside an inline script, "</script" would end it
// and "<!--" can switch the HTML parser into a mode where it never ends: escape both
// (they only occur inside strings and regular expressions, where the backslash is harmless).
const scripts = [];
html = html.replace(/<script src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
  scripts.push(fs.readFileSync(path.join(tmp, src.replace(/^\//, '')), 'utf8'));
  return '';
});
if (!scripts.length) throw new Error('No scripts found in the export');

// Fonts as data URIs, under the family names the app uses (src/ui/tokens.ts).
const fonts = {
  BricolageGrotesque_700Bold: '@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf',
  Inter_400Regular: '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf',
  Inter_500Medium: '@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf',
  Inter_600SemiBold: '@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf',
  Inter_700Bold: '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf',
};
const fontCss = Object.entries(fonts)
  .map(([family, file]) => {
    const b64 = fs.readFileSync(path.join(root, 'node_modules', file)).toString('base64');
    return `@font-face{font-family:${family};src:url(data:font/ttf;base64,${b64}) format("truetype");font-display:block}`;
  })
  .join('\n');

// Expo Router reads the address: start the preview at Home whatever path the host serves it from.
const boot = `try{if(location.pathname!=='/')history.replaceState(null,'','/')}catch(e){window.__previewPathError=String(e)}`;

const search =
  '<meta name="claude:search" content="A meal planner app preview for phones: browse and edit recipes with ingredients, servings and method steps. Mobile app screens with a bottom tab bar for Home, Tonight, Plan, Recipes and Usual week. Sample recipes are stored on this device." />';

html = html
  .replace(/<link rel="(apple-touch-icon|manifest)"[^>]*>\s*/g, '')
  .replace(/<title>[^<]*<\/title>/, () => `<title>Meal planner preview</title>\n    ${search}`)
  // Function replacements: the bundle contains `$&`-style sequences that a string replacement would expand.
  .replace('</head>', () => `<style>${fontCss}</style>\n<script>${boot}</script>\n</head>`)
  .replace('</body>', () => `${scripts.map((s) => `<script>${s.replace(/<\/script/gi, () => '<\\/script').replace(/<!--/g, () => '<\\!--')}</script>`).join('\n')}\n</body>`);

fs.writeFileSync(path.join(out, 'index.html'), html);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`dist-preview/index.html: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MB`);
