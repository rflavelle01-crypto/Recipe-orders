// Accessibility audit of the preview build (milestone 8): axe (WCAG 2.2 A/AA + best practice) and
// 44 px targets on every screen and sheet, keyboard use of sheets, and 320 px reflow.
// Run: npm run build:preview && npm run a11y   (needs Playwright with Chromium)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const FILE = path.join(__dirname, '..', 'dist-preview', 'index.html');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
// axe joins the separate text blocks inside a button without spaces ("Nothing plannedTap to add
// a dinner"), so a label that contains every visible word in order is still reported. The Week
// step's day buttons need their label: the day name sits outside the button.
const KNOWN = [{ id: 'label-content-name-mismatch', selector: 'ul[aria-label="Dinners this week"]' }];

const problems = [];
const server = http.createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(fs.readFileSync(FILE)));

async function main() {
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const btn = (name, exact) => page.getByRole('button', { name, exact });
  const tab = (name) => page.getByRole('button', { name: new RegExp(`^${name}(,|$)`) });

  async function audit(state) {
    await page.waitForTimeout(400);
    await page.addScriptTag({ content: AXE });
    const found = await page.evaluate(
      async ({ tags, known }) => {
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: tags } });
        return r.violations.flatMap((v) =>
          v.nodes
            .filter((n) => !known.some((k) => k.id === v.id && document.querySelector(n.target.join(' '))?.closest(k.selector)))
            .map((n) => `${v.id}: ${n.target.join(' ')}`),
        );
      },
      { tags: TAGS, known: KNOWN },
    );
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('button, [role=button], [role=checkbox], [role=tab], a[href], input, textarea')]
        .filter((el) => !el.closest('[aria-hidden=true]'))
        .map((el) => [el, el.getBoundingClientRect()])
        .filter(([, b]) => b.width && b.height && (b.width < 44 || b.height < 44))
        .map(([el, b]) => `target ${Math.round(b.width)}×${Math.round(b.height)}: ${el.getAttribute('aria-label') || el.textContent.trim().slice(0, 40)}`),
    );
    for (const p of [...found, ...small]) problems.push(`${state}: ${p}`);
    console.log(`${found.length + small.length ? '✗' : '✓'} ${state}`);
  }

  await page.goto(`http://localhost:${server.address().port}/`);
  await page.getByText('Home', { exact: true }).first().waitFor({ timeout: 30000 });
  await audit('Home');
  await tab('Tonight').click();
  await audit('Tonight');
  await btn(/^(Swap|Choose) tonight/).click();
  await audit('Tonight picker');
  await page.keyboard.press('Escape');

  await tab('Plan').click();
  await page.getByText("What's at home?").waitFor();
  await audit('Plan: stock take');
  const groups = page.getByRole('group', { name: /^Do you have the / });
  for (let i = 0; i < (await groups.count()); i++) await groups.nth(i).getByRole('button').first().click();
  await btn('Next: plan the week').click();
  await audit('Plan: week, empty');
  await page.getByRole('button', { name: /^Monday: / }).first().click();
  await audit('Plan: meal picker');
  await page.keyboard.press('Escape');
  await btn('Load usual week').click();
  await audit('Plan: week, usual loaded');
  await page.getByRole('button', { name: /^Confirm week/ }).click();
  await page.getByRole('heading', { name: 'Shop', exact: true }).waitFor();
  await audit('Plan: shop');
  const boxes = page.getByRole('checkbox');
  for (let i = 0; i < (await boxes.count()); i++) if (!/^(Coconut milk|Limes)/.test(await boxes.nth(i).getAttribute('aria-label'))) await boxes.nth(i).click();
  await page.getByRole('button', { name: /^Finish shop/ }).click();
  await page.getByRole('heading', { name: 'Anything missing?' }).waitFor();
  await audit('Plan: gaps');
  await page.getByRole('button', { name: 'Swap meal' }).first().click();
  await audit('Plan: swap picker');
  await page.keyboard.press('Escape');

  await tab('Recipes').click();
  await audit('Recipes');
  // Keyboard: a sheet takes focus, keeps it, closes on Escape and gives it back.
  await btn(/^New/).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog', { name: 'Add a recipe' }).waitFor();
  await audit('Add a recipe');
  const inSheet = await page.evaluate(() => !!document.activeElement.closest('[role=dialog]'));
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
  const kept = await page.evaluate(() => !!document.activeElement.closest('[role=dialog]'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const back = await page.evaluate(() => (document.activeElement.textContent || '').trim());
  if (!inSheet || !kept || back !== 'New') problems.push(`keyboard: into sheet ${inSheet}, kept ${kept}, focus back on "${back}"`);
  await btn(/^New/).click();
  await btn(/Paste a link/).click();
  await btn('Import recipe').click();
  await audit('Import from a link, error');
  await page.keyboard.press('Escape');
  await btn(/^New/).click();
  await btn(/Photo of a cookbook page/).click();
  await audit('From a cookbook');
  await btn('Take or choose a photo').click();
  await page.getByRole('heading', { name: 'Chicken & leek pie' }).waitFor();
  await audit('Editor, imported draft');
  await btn('+ Add ingredient').click();
  await audit('Add ingredient');
  await page.keyboard.press('Escape');
  await btn('Back').click();
  await audit('Unsaved changes');
  await page.getByRole('dialog').getByRole('button', { name: /Discard/ }).click();
  await tab('Usual').click();
  await audit('Usual');

  // 320 px wide (WCAG 1.4.10): nothing runs off the side.
  await page.setViewportSize({ width: 320, height: 640 });
  for (const t of ['Home', 'Tonight', 'Plan', 'Recipes', 'Usual']) {
    await tab(t).click();
    await page.waitForTimeout(300);
    const over = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length);
    if (over) problems.push(`320 px ${t}: ${over} elements past the right edge`);
  }
  await browser.close();
}

main()
  .catch((e) => problems.push(`script: ${e.message.split('\n')[0]}`))
  .finally(() => {
    server.close();
    if (problems.length) {
      console.log(`\n${problems.length} problem(s):\n${problems.map((p) => `- ${p}`).join('\n')}`);
      process.exit(1);
    }
    console.log('\nNo accessibility problems found.');
  });
