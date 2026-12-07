/**
 * Read the text in a photo on Android and iOS, on the device: Google ML Kit on
 * Android and Apple Vision on iOS, through expo-text-extractor.
 *
 * The web version lives in readText.web.ts. Metro picks the right file for
 * each platform, so web never loads this one and vice versa.
 */
import type { FocusArea } from './focusArea';

const TEXT_RECOGNITION_UNAVAILABLE =
  "Text recognition isn't available in this build of the app. It needs a development " +
  "build (it doesn't work in Expo Go). You can still type the code instead.";

/**
 * Yields readings of the text in the image at `uri`, each one a string of
 * lines. Phones give one reading of the whole photo; ML Kit and Apple Vision
 * cope with the extra text, so `focus` (used on web) is ignored here.
 */
export async function* readText(uri: string, focus?: FocusArea): AsyncGenerator<string> {
  let extractor: typeof import('expo-text-extractor');
  try {
    // Loaded on first use rather than at the top of the file: Expo Go doesn't
    // include this native module, and importing it eagerly would crash the
    // whole app there instead of just this feature.
    extractor = await import('expo-text-extractor');
  } catch {
    throw new Error(TEXT_RECOGNITION_UNAVAILABLE);
  }
  if (!extractor.isSupported) {
    throw new Error(TEXT_RECOGNITION_UNAVAILABLE);
  }

  // Android returns blocks that can span several lines, iOS returns lines.
  const blocks = await extractor.extractTextFromImage(uri);
  yield blocks.join('\n');
}
