import * as ImagePicker from 'expo-image-picker';

/**
 * Opens the photo library (a file picker on web) and returns the chosen
 * photo's URI, or null if the user cancels.
 *
 * On web, call this directly from a button press: browsers block file pickers
 * that aren't opened by a click.
 */
export async function pickPhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
  });
  return !result.canceled && result.assets.length > 0 ? result.assets[0].uri : null;
}
