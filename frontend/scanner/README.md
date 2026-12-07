# Camera scanner

Reads the manufacturing code off a chip bag with the camera (or from a photo) and hands it back as a string. Works on Android, iOS and web.

## Using it

`App.tsx` shows `ScanWidget` above the manual code input: a card with **Take a photo** and **Upload a photo**. Either one opens the scanner full screen, and `onCode` is called after the user confirms the code:

```tsx
import ScanWidget from './scanner/ScanWidget';

<ScanWidget onCode={handleScannedCode} />
```

`App.tsx` puts the code in the text box and looks it up right away. `onCode` also receives the parsed details (`plantCode`, `madeOn`, …) as a second argument if you want them.

To use the scanner as its own screen instead (for example with Expo Router), render `CodeScanner` directly. It takes `onCode`, `onCancel`, and optionally `initialPhotoUri` to read a photo instead of opening the camera.

## Files

| File | What it does |
|---|---|
| `ScanWidget.tsx` | Home-screen card with "Take a photo" and "Upload a photo", plus the full-screen scanner modal |
| `CodeScanner.tsx` | Camera, permissions, photo picker, result screens |
| `pickPhoto.ts` | Opens the photo library (a file picker on web) |
| `bagCode.ts` | Finds and validates the code in recognized text, and votes across readings |
| `focusArea.ts` | Works out which part of the photo was inside the on-screen guide box |
| `readText.ts` | Text recognition on phones (ML Kit on Android, Apple Vision on iOS, via `expo-text-extractor`) |
| `readText.web.ts` | Text recognition in the browser (Tesseract.js) |
| `scanner.test.mjs` | Tests for `bagCode.ts` and `focusArea.ts` |

## How it finds the code

Text recognition returns everything on the bag: prices, dates, UPCs. `bagCode.ts` joins neighboring groups on each line (codes are often printed as `3 943 28005`), fixes common letter/digit mix-ups, and keeps only candidates whose first digit (day of the week) matches characters 5–7 (day of the year) on a recent date. That check rejects most misreads, but not mistakes in the plant code, so:

- On web, the photo is read up to four times with different contrast and blur, and a code only counts as found when two readings agree. Otherwise the scanner shows its best guess and asks the user to check it against the bag.
- The result screen always shows the photo and highlights the plant code, so the user can compare.

## Running it

**Phones need a development build.** `expo-text-extractor` has native code, so text recognition doesn't work in Expo Go. The rest of the app still runs in Expo Go: the scanner shows an error message instead of crashing. To build:

- Android, locally: `npx expo run:android` (needs Android Studio and a phone or emulator)
- Android or iOS, in the cloud: `npx eas-cli@latest build --profile development` (needs a free Expo account; iPhone builds from Windows have to go through EAS)

The iOS simulator has no camera, so test on a real phone. "Choose photo" works on simulators and emulators.

**Web:** `npx expo start --web`. Notes:

- The first scan downloads Tesseract's engine and English data (a few MB) from the jsDelivr CDN, so it needs a network connection. The photo itself never leaves the browser.
- Browsers only allow the camera on `https://` or `localhost`. Opening the dev server from a phone over your local network (`http://192.168…`) blocks the camera, though "Choose photo" still works.
- Laptop webcams usually can't focus on something as close as a bag code. "Choose photo" with a close-up taken on a phone works better.

## Tests

From the `frontend` folder (needs Node 22.18 or newer):

```bash
node --test scanner/scanner.test.mjs
```

## Known limits

- Tesseract (web) misreads dot-matrix print unless the code is large and sharp. In testing, close-ups read correctly, while whole-bag photos and distant shots were often unreadable or flagged for checking. Phone text recognition (ML Kit / Apple Vision) hasn't been tested on a device yet.
- Codes don't include the year, so the scanner assumes the bag was made in the past 12–24 months.
