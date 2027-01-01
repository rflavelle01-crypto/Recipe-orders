import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { onTrack } from '@/analytics';
import { setBackend, type Backend } from '@/data';
import { ImportError, type Photo } from '@/data/backend';
import { demoBackend, resetDemoBackend } from '@/data/demoBackend';
import { DEMO_LINK_IMPORT, DEMO_PHOTO_IMPORT } from '@/data/demoImports';
import { pickCookbookPhoto } from '@/data/photo';
import { draftFromImport, type RawRecipe } from '@/domain';
import { LINK_RECIPE, PHOTO_RECIPE } from '@/domain/seed/prototype';
import { RecipesScreen } from '@/features/recipes/RecipesScreen';
import { useRecipes } from '@/recipes/store';
import { cookbookPhotos } from '@/soon/ready';
import { useSoon } from '@/soon/store';
import { useToast } from '@/ui/toast';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true }));
jest.mock('@/data/photo', () => ({ pickCookbookPhoto: jest.fn() }));
const pick = pickCookbookPhoto as jest.MockedFunction<typeof pickCookbookPhoto>;

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = () => render(<SafeAreaProvider initialMetrics={metrics}><RecipesScreen /></SafeAreaProvider>);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

let events: [string, unknown][] = [];
let off = () => {};
let importLink: jest.Mock<Promise<RawRecipe>, [string]>;
let importPhoto: jest.Mock<Promise<RawRecipe>, [Photo]>;
const PHOTO: Photo = { uri: 'file:///page.jpg', mimeType: 'image/jpeg' };

beforeEach(async () => {
  cookbookPhotos.ready = true; // off in the app for now: see "coming soon"
  await AsyncStorage.clear();
  resetDemoBackend();
  useSoon.getState().reset();
  importLink = jest.fn(async (_url: string) => DEMO_LINK_IMPORT);
  importPhoto = jest.fn(async (_p: Photo) => DEMO_PHOTO_IMPORT);
  setBackend({ ...demoBackend, importLink, importPhoto } as Backend);
  useRecipes.getState().reset();
  useToast.getState().clear();
  pick.mockReset();
  pick.mockResolvedValue(PHOTO);
  events = [];
  off = onTrack((e, p) => events.push([e, p]));
});
afterEach(() => off());

async function openAdd() {
  await wrap();
  await screen.findByText('8 recipes');
  await press(/^New/);
  expect(screen.getByText('Add a recipe')).toBeTruthy();
}

test('the sample imports land on the prototype’s drafts', async () => {
  const k = await demoBackend.loadKitchen();
  const link = draftFromImport(DEMO_LINK_IMPORT, k.cat, 'link');
  expect(link.unmatched).toEqual([]);
  expect(link.draft).toMatchObject({ ...LINK_RECIPE, id: null, sourceUrl: DEMO_LINK_IMPORT.url });
  const photo = draftFromImport(DEMO_PHOTO_IMPORT, k.cat, 'photo');
  expect(photo.unmatched).toEqual([]);
  expect(photo.draft).toMatchObject({ ...PHOTO_RECIPE, id: null });
});

test('Add a recipe offers three ways in, in the prototype’s order', async () => {
  await openAdd();
  expect(screen.getByRole('button', { name: /Paste a link.*From any recipe website/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Photo of a cookbook page.*We read the ingredients and method/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Write your own.*Family recipes and favourites/ })).toBeTruthy();
});

test('a cookbook photo is coming soon, and can be asked for', async () => {
  cookbookPhotos.ready = false;
  await openAdd();
  expect(screen.queryByRole('button', { name: /We read the ingredients and method/ })).toBeNull();
  expect(screen.getByRole('button', { name: /Write your own/ })).toBeTruthy();
  await press('Request photo of a cookbook page');
  expect(await screen.findByText('Coming soon. You’ve asked for this.')).toBeTruthy();
  expect(await demoBackend.requestedFeatures()).toEqual(['cookbook_photo']);
  expect(events).toContainEqual(['feature_requested', { feature: 'cookbook_photo' }]);
  expect(pick).not.toHaveBeenCalled();
});

test('link: empty and bad links are caught before anything is fetched', async () => {
  await openAdd();
  await press(/Paste a link/);
  expect(screen.getByText('Import from a link')).toBeTruthy();
  expect(screen.getByText('Works with most recipe sites, e.g. BBC Good Food.')).toBeTruthy();
  await press('Import recipe');
  expect(screen.getByText('Paste a recipe link first.')).toBeTruthy();
  expect(screen.getByLabelText('Recipe link').props['aria-invalid']).toBe(true);
  await fireEvent.changeText(screen.getByLabelText('Recipe link'), 'katsu curry');
  expect(screen.getByText('Works with most recipe sites, e.g. BBC Good Food.')).toBeTruthy(); // typing clears it
  await press('Import recipe');
  expect(screen.getByText('That doesn’t look like a link. It should start with https://')).toBeTruthy();
  expect(importLink).not.toHaveBeenCalled();
  expect(events).toEqual([
    ['recipe_import_failed', { method: 'link', reason: 'invalid_url' }],
    ['recipe_import_failed', { method: 'link', reason: 'invalid_url' }],
  ]);
});

test('link: a good import opens an unsaved draft with the review note', async () => {
  await openAdd();
  await press(/Paste a link/);
  await fireEvent.changeText(screen.getByLabelText('Recipe link'), ' https://www.bbcgoodfood.com/recipes/chicken-katsu-curry ');
  await press('Import recipe');
  expect(importLink).toHaveBeenCalledWith('https://www.bbcgoodfood.com/recipes/chicken-katsu-curry');
  expect(await screen.findByRole('heading', { name: 'Chicken katsu curry' })).toBeTruthy();
  expect(screen.getByText('Imported from the link. Check the amounts, then add it.')).toBeTruthy();
  expect(screen.queryByText(/Not matched/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Add recipe' })).toBeTruthy();
  expect(useRecipes.getState().recipes).toHaveLength(8); // nothing saved yet
  expect(events).toEqual([
    ['recipe_import_started', { method: 'link' }],
    ['recipe_import_succeeded', { method: 'link', ingredients: 6, unmatched: 0 }],
  ]);
});

test('link: unmatched lines are listed for review', async () => {
  importLink.mockResolvedValue({ ...DEMO_LINK_IMPORT, ingredients: [...DEMO_LINK_IMPORT.ingredients, { text: '2 tbsp truffle oil' }, { text: '1 sheet kombu' }] });
  await openAdd();
  await press(/Paste a link/);
  await fireEvent.changeText(screen.getByLabelText('Recipe link'), 'https://example.com/katsu');
  await press('Import recipe');
  expect(await screen.findByText('Not matched: 2 tbsp truffle oil and 1 sheet kombu. Add them with + Add ingredient if you need them.')).toBeTruthy();
  expect(events.at(-1)).toEqual(['recipe_import_succeeded', { method: 'link', ingredients: 6, unmatched: 2 }]);
});

test('link: a failure says why, keeps the link, and Import recipe retries', async () => {
  importLink.mockRejectedValueOnce(new ImportError('no_recipe_found'));
  await openAdd();
  await press(/Paste a link/);
  await fireEvent.changeText(screen.getByLabelText('Recipe link'), 'https://example.com/blog');
  await press('Import recipe');
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByText('We couldn’t find a recipe on that page. Try another link, or write it in yourself.')).toBeTruthy();
  expect(screen.getByLabelText('Recipe link').props.value).toBe('https://example.com/blog');
  expect(useRecipes.getState().draft).toBeNull();
  await press('Import recipe');
  expect(await screen.findByRole('heading', { name: 'Chicken katsu curry' })).toBeTruthy();
  expect(events.map((e) => e[0])).toEqual(['recipe_import_started', 'recipe_import_failed', 'recipe_import_started', 'recipe_import_succeeded']);
  expect(events[1]).toEqual(['recipe_import_failed', { method: 'link', reason: 'no_recipe_found' }]);
});

test('link: busy state, and a late answer after closing is dropped', async () => {
  let finish: (r: RawRecipe) => void = () => {};
  importLink.mockImplementation(() => new Promise((r) => { finish = r; }));
  await openAdd();
  await press(/Paste a link/);
  await fireEvent.changeText(screen.getByLabelText('Recipe link'), 'https://example.com/katsu');
  await press('Import recipe');
  expect(screen.getByRole('button', { name: 'Importing…' })).toBeDisabled?.();
  await press('Importing…');
  expect(importLink).toHaveBeenCalledTimes(1);
  await act(async () => useRecipes.getState().closeSheet());
  await act(async () => finish(DEMO_LINK_IMPORT));
  expect(useRecipes.getState().draft).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Chicken katsu curry' })).toBeNull();
});

test('photo: reads the page into a cookbook draft', async () => {
  await openAdd();
  await press(/Photo of a cookbook page/);
  expect(screen.getByText('From a cookbook')).toBeTruthy();
  expect(screen.getByText('Photograph the page flat, in good light.')).toBeTruthy();
  await press('Take or choose a photo');
  expect(importPhoto).toHaveBeenCalledWith(PHOTO);
  expect(await screen.findByRole('heading', { name: 'Chicken & leek pie' })).toBeTruthy();
  expect(screen.getByText('Read from your photo. Check every amount before saving.')).toBeTruthy();
  expect(useRecipes.getState().draft).toMatchObject({ source: 'cookbook', base: 4, time: '1 hr' });
  expect(events).toEqual([
    ['recipe_import_started', { method: 'photo' }],
    ['recipe_import_succeeded', { method: 'photo', ingredients: 5, unmatched: 0 }],
  ]);
});

test('photo: cancelling the picker starts nothing', async () => {
  pick.mockResolvedValue(null);
  await openAdd();
  await press(/Photo of a cookbook page/);
  await press('Take or choose a photo');
  expect(importPhoto).not.toHaveBeenCalled();
  expect(events).toEqual([]);
  expect(screen.getByText('From a cookbook')).toBeTruthy();
});

test('photo: an unreadable page says why and can be retried', async () => {
  importPhoto.mockRejectedValueOnce(new ImportError('unreadable_photo'));
  await openAdd();
  await press(/Photo of a cookbook page/);
  await press('Take or choose a photo');
  expect(await screen.findByText('We couldn’t read a recipe in that photo. Try again with the page flat and in good light.')).toBeTruthy();
  expect(useRecipes.getState().draft).toBeNull();
  expect(events.at(-1)).toEqual(['recipe_import_failed', { method: 'photo', reason: 'unreadable_photo' }]);
  await press('Take or choose a photo');
  expect(await screen.findByRole('heading', { name: 'Chicken & leek pie' })).toBeTruthy();
});

test('an unexpected error reads as the general message', async () => {
  importLink.mockRejectedValueOnce(new Error('boom'));
  await openAdd();
  await press(/Paste a link/);
  await fireEvent.changeText(screen.getByLabelText('Recipe link'), 'https://example.com/katsu');
  await press('Import recipe');
  expect(await screen.findByText('Something went wrong. Try again.')).toBeTruthy();
  expect(events.at(-1)).toEqual(['recipe_import_failed', { method: 'link', reason: 'unknown' }]);
});

test('saving an imported draft keeps its link and adds it to the list', async () => {
  await openAdd();
  await press(/Paste a link/);
  await fireEvent.changeText(screen.getByLabelText('Recipe link'), 'https://www.bbcgoodfood.com/recipes/chicken-katsu-curry');
  await press('Import recipe');
  await screen.findByRole('heading', { name: 'Chicken katsu curry' });
  await press('Add recipe');
  const saved = useRecipes.getState().recipes.find((r) => r.name === 'Chicken katsu curry');
  expect(saved).toMatchObject({ source: 'imported' });
  expect(screen.queryByText(/Not matched/)).toBeNull();
});
