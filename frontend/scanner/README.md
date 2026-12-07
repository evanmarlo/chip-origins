# Camera scanner

Reads the manufacturing code off a chip bag with the camera (or from a photo) and hands it back as a string. Works on Android, iOS and web.

## Using it

`App.tsx` shows `ScanWidget` above the manual code input: a card with **Take a photo** and **Upload a photo**. Either one opens the scanner full screen, and `onCode` is called as soon as a code is read:

```tsx
import ScanWidget from './scanner/ScanWidget';

<ScanWidget onCode={handleScannedCode} />
```

`App.tsx` puts the code in the text box and looks it up right away. `onCode` also receives the parsed details (`plantCode`, `madeOn`, …) as a second argument if you want them.

To use the scanner as its own screen instead (for example with Expo Router), render `CodeScanner` directly. It takes `onCode`, `onCancel`, and optionally `initialPhotoUri` to read a photo instead of opening the camera.

## Files

| File | What it does |
|---|---|
| `ScanWidget.tsx` | Home-screen card with "Take a photo" and "Upload a photo", a "Where's the code?" example, plus the full-screen scanner modal |
| `example-bag.jpg` | Example photo with the code circled, shown by "Where's the code?" (a 900 px copy of the original to keep the app small) |
| `CodeScanner.tsx` | Camera, permissions, photo picker, result screens |
| `pickPhoto.ts` | Opens the photo library (a file picker on web) |
| `cameraProblem.ts`, `cameraProblem.web.ts` | Explains why the camera didn't turn on (permission blocked, camera in use, no camera, `http://` page) |
| `bagCode.ts` | Finds and validates the code in recognized text, and votes across readings |
| `focusArea.ts` | Works out which part of the photo was inside the on-screen guide box |
| `readText.ts` | Text recognition on phones (ML Kit on Android, Apple Vision on iOS, via `expo-text-extractor`) |
| `readText.web.ts` | Text recognition in the browser (PaddleOCR models run by ONNX Runtime, via `esearch-ocr`) |
| `scanner.test.mjs` | Tests for `bagCode.ts` and `focusArea.ts` |

## How it finds the code

Text recognition returns everything on the bag: prices, dates, UPCs. `bagCode.ts` joins neighboring groups on each line (codes are often printed as `3 943 28005` or `6 35 1 324 39`), fixes common letter/digit mix-ups, and keeps only candidates whose first digit (day of the week) matches characters 5–7 (day of the year) on a date this year or last. That check rejects most misreads, but not mistakes in the plant code.

Codes from older bags are accepted only when the best-by date printed above the code (`22 FEB 2022`, or `MAY 8` on older bags) falls 5 weeks to 8 months after it, and only for a clean 9-character read. Over enough years any weekday digit matches some year, so the weekday check alone would let through junk like the 1-800 number on the back of the bag.

On web, a camera photo is read twice: the part inside the guide box (enlarged), then the whole photo. Uploaded photos are read whole. Photos are scaled to about 1800 px wide first, which enlarges small images (up to 4x) and shrinks big phone photos so they read faster. If the two readings disagree, the first one with a code wins.

Web used Tesseract.js at first, but Tesseract is made for scanned documents and read only 3 of our 7 test images. PaddleOCR is made for text in photos and read all 7, including a creased bag, a tilted code and a 480×640 web image.

The scanner hands the code to the app as soon as it has one; there's no confirm step. If it can't read any code, it says so and offers to try again. The code also lands in the text box, so a misread can be corrected by hand.

## Running it

**Phones need a development build.** `expo-text-extractor` has native code, so text recognition doesn't work in Expo Go. The rest of the app still runs in Expo Go: the scanner shows an error message instead of crashing. To build:

- Android, locally: `npx expo run:android` (needs Android Studio and a phone or emulator)
- Android or iOS, in the cloud: `npx eas-cli@latest build --profile development` (needs a free Expo account; iPhone builds from Windows have to go through EAS)

The iOS simulator has no camera, so test on a real phone. "Choose photo" works on simulators and emulators.

**Web:** `npx expo start --web`. Notes:

- The first scan downloads ONNX Runtime and the PaddleOCR models (about 19 MB) from the jsDelivr CDN, so it needs a network connection and takes a few seconds longer. The browser caches them after that. The photo itself never leaves the browser.
- A scan takes about 3 seconds once the models are loaded. The models run in a background thread, so the page stays responsive.
- Browsers only allow the camera on `https://` or `localhost`. Opening the dev server from a phone over your local network (`http://192.168…`) blocks the camera, though "Choose photo" still works.
- Laptop webcams usually can't focus on something as close as a bag code. "Choose photo" with a close-up taken on a phone works better.

## Tests

From the `frontend` folder (needs Node 22.18 or newer):

```bash
node --test scanner/scanner.test.mjs
```

## Known limits

- Web text recognition has been tested on 7 images of 4 bags (three are crops of the same photo), plus 4 simulated camera shots. All read correctly, but that's not many bags. With no confirm step, a misread plant code would show the wrong factory. Phone text recognition (ML Kit / Apple Vision) hasn't been tested on a device yet.
- Codes don't include the year. Bags from this year or last are recognized from the code alone; older bags need the best-by date in the photo too.
