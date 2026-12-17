import {
  fetchableUrl,
  isoMinutes,
  plainText,
  recipeFromHtml,
  recipeFromPhotoReply,
  servingsFrom,
  stepsFrom,
} from '../../../supabase/functions/_shared/recipe-source';

const page = (ld: unknown, extra = '') =>
  `<html><head><title>x</title>${extra}<script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`;

describe('reading a recipe page', () => {
  test('a schema.org Recipe inside @graph, with sections of steps', () => {
    const html = page({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebPage', name: 'Katsu' },
        {
          '@type': ['Recipe'],
          name: 'Chicken katsu curry &amp; rice',
          recipeYield: ['4', '4 servings'],
          prepTime: 'PT15M',
          cookTime: 'PT25M',
          recipeIngredient: ['300g chicken thighs', '<b>80g</b> panko&nbsp;breadcrumbs', ''],
          recipeInstructions: [
            { '@type': 'HowToSection', name: 'Chicken', itemListElement: [{ '@type': 'HowToStep', text: 'Coat the chicken.' }, { '@type': 'HowToStep', text: 'Bake for 20 minutes.' }] },
            { '@type': 'HowToStep', text: '<p>Serve with rice.</p>' },
          ],
        },
      ],
    });
    expect(recipeFromHtml(html, 'https://example.com/katsu')).toEqual({
      name: 'Chicken katsu curry & rice',
      servings: 4,
      minutes: 40,
      ingredients: [{ text: '300g chicken thighs' }, { text: '80g panko breadcrumbs' }],
      steps: ['Coat the chicken.', 'Bake for 20 minutes.', 'Serve with rice.'],
      url: 'https://example.com/katsu',
    });
  });

  test('a broken block is skipped and the next one read; instructions as one string', () => {
    const html =
      '<script type="application/ld+json">{ not json</script>' +
      page({ '@type': 'Recipe', name: 'Soup', recipeYield: 'Serves 2-3', totalTime: 'PT1H15M', recipeIngredient: ['1 leek'], recipeInstructions: '1. Chop.\n2. Simmer.' });
    expect(recipeFromHtml(html)).toMatchObject({ name: 'Soup', servings: 2, minutes: 75, steps: ['Chop.', 'Simmer.'] });
  });

  test('no recipe on the page', () => {
    expect(recipeFromHtml(page({ '@type': 'Article', name: 'Ten dinners' }))).toBeNull();
    expect(recipeFromHtml('<html>nothing</html>')).toBeNull();
    expect(recipeFromHtml(page({ '@type': 'Recipe', name: 'No ingredients', recipeIngredient: [] }))).toBeNull();
  });

  test('helpers', () => {
    expect(isoMinutes('PT40M')).toBe(40);
    expect(isoMinutes('P0DT1H')).toBe(60);
    expect(isoMinutes('PT')).toBeNull();
    expect(isoMinutes('40 mins')).toBeNull();
    expect(servingsFrom('Makes 12')).toBe(12);
    expect(servingsFrom(undefined)).toBeNull();
    expect(plainText('Crème&#32;fra&#xEE;che &deg;C')).toBe('Crème fraîche °C');
    expect(stepsFrom({ '@type': 'HowToStep', name: 'Only a name' })).toEqual(['Only a name']);
  });
});

describe('only public web pages are fetched', () => {
  test.each([
    'https://www.bbcgoodfood.com/recipes/katsu',
    'http://example.co.uk/a?b=c',
    'https://93.184.216.34/recipe',
    'https://[2606:4700::1111]/',
  ])('%s', (u) => {
    expect(fetchableUrl(u)).not.toBeNull();
  });
  test.each([
    'ftp://example.com/x',
    'file:///etc/passwd',
    'http://localhost/',
    'http://127.0.0.1/',
    'http://10.0.0.5/',
    'http://172.20.1.1/',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data',
    'http://100.100.1.1/',
    'http://0.0.0.0/',
    'http://2130706433/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fd00::1]/',
    'http://intranet/',
    'http://db.internal/',
    'http://printer.local/',
    'https://user:pass@example.com/',
    'https://example.com:8443/',
    'not a url',
  ])('%s is refused', (u) => {
    expect(fetchableUrl(u)).toBeNull();
  });
});

describe('reading the model’s reply for a photo', () => {
  const good = {
    found: true,
    name: 'Chicken & leek pie',
    servings: 4,
    minutes: 60,
    ingredients: [
      { text: '600g chicken thighs', name: 'chicken thighs', quantity: 600, unit: 'g' },
      { text: '2 leeks', name: 'leeks', quantity: 2, unit: null },
      { text: '', name: '', quantity: null, unit: null },
    ],
    steps: ['Brown the chicken.', ' '],
  };
  test('a recipe', () => {
    expect(recipeFromPhotoReply(good)).toEqual({
      name: 'Chicken & leek pie',
      servings: 4,
      minutes: 60,
      ingredients: [
        { text: '600g chicken thighs', name: 'chicken thighs', quantity: 600, unit: 'g' },
        { text: '2 leeks', name: 'leeks', quantity: 2, unit: null },
      ],
      steps: ['Brown the chicken.'],
    });
  });
  test.each([
    ['nothing', null],
    ['no recipe found', { ...good, found: false }],
    ['no name', { ...good, name: '' }],
    ['no ingredients', { ...good, ingredients: [] }],
    ['wrong shape', { ...good, ingredients: 'flour' }],
  ])('%s', (_, reply) => {
    expect(recipeFromPhotoReply(reply)).toBeNull();
  });
  test('odd values are dropped, not trusted', () => {
    const r = recipeFromPhotoReply({ ...good, servings: -2, minutes: 'an hour', ingredients: [{ text: 'x'.repeat(900), quantity: 'two' }] });
    expect(r).toMatchObject({ servings: null, minutes: null });
    expect(r!.ingredients[0]!.text).toHaveLength(500);
    expect(r!.ingredients[0]!.quantity).toBeNull();
  });
});
