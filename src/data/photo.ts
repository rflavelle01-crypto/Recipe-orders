import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { Photo } from './backend';

/** Wide enough to read a printed page, small enough to upload quickly. */
const MAX_WIDTH = 1600;

/**
 * "Take or choose a photo": the photo library (on a phone's browser this also offers the camera).
 * Returns a resized JPEG, or null if nothing was picked.
 */
export async function pickCookbookPhoto(): Promise<Photo | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return { uri: saved.uri, mimeType: 'image/jpeg' };
}
