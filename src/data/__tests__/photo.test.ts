import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Platform } from 'react-native';

import { CAMERA_OFF, pickCookbookPhoto } from '@/data/photo';

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));
const mockRender = { saveAsync: jest.fn(async () => ({ uri: 'file:///small.jpg' })) };
const mockContext = { resize: jest.fn(), renderAsync: jest.fn(async () => mockRender) };
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: { manipulate: jest.fn(() => mockContext) }, SaveFormat: { JPEG: 'jpeg' } }));

const picker = ImagePicker as jest.Mocked<typeof ImagePicker>;
const big = { canceled: false, assets: [{ uri: 'file:///page.jpg', width: 4032, height: 3024 }] } as unknown as ImagePicker.ImagePickerResult;
let choice = 0;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation((_o, cb) => cb(choice));
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  picker.launchCameraAsync.mockResolvedValue(big);
  picker.launchImageLibraryAsync.mockResolvedValue(big);
  picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true } as ImagePicker.CameraPermissionResponse);
});

test('runs on iOS in these tests', () => expect(Platform.OS).toBe('ios'));

test('iOS: Take photo uses the camera, and the photo is shrunk to 1600 px JPEG', async () => {
  choice = 0;
  expect(await pickCookbookPhoto()).toEqual({ uri: 'file:///small.jpg', mimeType: 'image/jpeg' });
  expect(ActionSheetIOS.showActionSheetWithOptions).toHaveBeenCalledWith(expect.objectContaining({ options: ['Take photo', 'Choose from library', 'Cancel'] }), expect.any(Function));
  expect(picker.launchCameraAsync).toHaveBeenCalled();
  expect(mockContext.resize).toHaveBeenCalledWith({ width: 1600 });
  expect(mockRender.saveAsync).toHaveBeenCalledWith({ compress: 0.8, format: 'jpeg' });
});

test('iOS: Choose from library uses the library', async () => {
  choice = 1;
  await pickCookbookPhoto();
  expect(picker.launchImageLibraryAsync).toHaveBeenCalled();
  expect(picker.launchCameraAsync).not.toHaveBeenCalled();
});

test('iOS: Cancel, or cancelling the picker, gives nothing', async () => {
  choice = 2;
  expect(await pickCookbookPhoto()).toBeNull();
  choice = 1;
  picker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null } as ImagePicker.ImagePickerResult);
  expect(await pickCookbookPhoto()).toBeNull();
});

test('iOS: camera access off says how to turn it on', async () => {
  choice = 0;
  picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false } as ImagePicker.CameraPermissionResponse);
  expect(await pickCookbookPhoto()).toBeNull();
  expect(Alert.alert).toHaveBeenCalledWith(CAMERA_OFF.title, CAMERA_OFF.message, expect.any(Array));
  expect(picker.launchCameraAsync).not.toHaveBeenCalled();
});

test('a small photo is not enlarged', async () => {
  choice = 1;
  picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///s.jpg', width: 1200, height: 900 }] } as unknown as ImagePicker.ImagePickerResult);
  await pickCookbookPhoto();
  expect(mockContext.resize).not.toHaveBeenCalled();
});
