import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native';

import type { Photo } from './backend';

/** Wide enough to read a printed page, small enough to upload quickly. */
const MAX_WIDTH = 1600;

export const CAMERA_OFF = { title: 'Camera access is off', message: 'To take a photo of a cookbook page, turn on Camera for Meal planner in Settings.' };

/** iOS: the system's own choice between the camera and the photo library. */
function askSource(): Promise<'camera' | 'library' | null> {
  return new Promise((resolve) =>
    ActionSheetIOS.showActionSheetWithOptions({ options: ['Take photo', 'Choose from library', 'Cancel'], cancelButtonIndex: 2 }, (i) =>
      resolve(i === 0 ? 'camera' : i === 1 ? 'library' : null),
    ),
  );
}

/**
 * "Take or choose a photo". On the web, the photo picker (a phone's browser offers the camera
 * too). On iOS, the system asks: camera or library.
 * Returns a resized JPEG, or null if nothing was picked.
 */
export async function pickCookbookPhoto(): Promise<Photo | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false };
  let picked: ImagePicker.ImagePickerResult;
  if (Platform.OS === 'ios') {
    const source = await askSource();
    if (!source) return null;
    if (source === 'camera') {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) {
        Alert.alert(CAMERA_OFF.title, CAMERA_OFF.message, [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => void Linking.openSettings() }]);
        return null;
      }
      picked = await ImagePicker.launchCameraAsync(options);
    } else picked = await ImagePicker.launchImageLibraryAsync(options);
  } else picked = await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return { uri: saved.uri, mimeType: 'image/jpeg' };
}
