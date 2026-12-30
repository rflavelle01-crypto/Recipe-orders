import { TOAST_FRESH_MS, useToast } from '../toast';

afterEach(() => {
  useToast.getState().clear();
  jest.restoreAllMocks();
});

test('changing screen clears an earlier message, but not one shown with the change', () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(10_000);
  useToast.getState().show('Shop finished');
  useToast.getState().left();
  expect(useToast.getState().text).toBe('Shop finished');
  now.mockReturnValue(10_000 + TOAST_FRESH_MS + 1);
  useToast.getState().left();
  expect(useToast.getState().text).toBe('');
});
