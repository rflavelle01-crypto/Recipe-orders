import { ideaTerm, ideaUrl } from '@/domain';

test('the search box starts with what was typed, or two foods at home', () => {
  expect(ideaTerm(' halloumi ', ['Penne'])).toBe('halloumi');
  expect(ideaTerm('', ['Chorizo ring', 'Penne', 'Baby spinach'])).toBe('chorizo ring penne');
  expect(ideaTerm('', [])).toBe('');
});

test('each site’s search address, with awkward characters kept safe', () => {
  expect(ideaUrl('google', 'mac & cheese')).toBe('https://www.google.com/search?q=mac%20%26%20cheese%20recipe');
  expect(ideaUrl('bbc_good_food', 'mac & cheese')).toBe('https://www.bbcgoodfood.com/search?q=mac%20%26%20cheese');
  expect(ideaUrl('bbc_good_food', ' ')).toBe('https://www.bbcgoodfood.com/search?q=easy%20weeknight%20dinners');
});
