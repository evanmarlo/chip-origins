# OCR example

What PaddleOCR returns when the scanner reads a chip bag, and how the app turns that into a factory code.

| File | What it is |
|---|---|
| `doritos-bag.jpg` | The input: a 480×640 photo of a Doritos Nacho Cheese bag |
| `paddle-result.json` | PaddleOCR's complete result for that photo, saved as JSON so it can be read |

The app never saves this result. `engine.ocr()` in [`frontend/scanner/readText.web.ts`](../frontend/scanner/readText.web.ts) returns it as a JavaScript object in memory, and the app uses it straight away. The `.json` file here exists only to show what that object contains.

## How it was made

- **Same library and models as the app:** `esearch-ocr` 8.5.2 running the PaddleOCR v4 ONNX models from `@gutenye/ocr-models` 1.4.2.
- **Same preparation as an uploaded photo:** the image was scaled to 1800 px wide (3.75× here) with high-quality smoothing, then read whole.
- **One difference:** it ran in Node with `onnxruntime-node` instead of in a browser with `onnxruntime-web`. The models and code are the same, so the output should match what the app sees, or come very close.
- **Coordinates:** all `box` values are pixels in the enlarged 1800×2400 image, not the original photo.

## Structure

```text
{
  src:         [ Item, ... ]   // each piece of text found, roughly top to bottom
  parragraphs: [ Item, ... ]   // the same text grouped into paragraphs ("NACHO" + "CHEESE" → "NACHO CHEESE")
  columns: [                   // how the text was grouped into columns before paragraphs
    {
      src:         [ Item, ... ],  // the pieces in this column
      outerBox:    Box,            // the area the column covers
      parragraphs: [ { src: [ Item, ... ], parse: Item }, ... ]  // parse = the joined paragraph
    }
  ],
  readingDir: { inline: "lr", block: "tb" },  // text runs left→right, lines run top→bottom
  angle: { reading: { inline, block }, angle }, // how tilted the text is, in degrees (0.8° here)
  docDir: 0                                     // page rotation, in degrees
}

Item = {
  text:  "615126093",                               // what was read
  mean:  0.9958,                                    // confidence from 0 to 1
  box:   [[853,1612],[1201,1619],[1200,1699],[852,1692]], // corners: top-left, top-right, bottom-right, bottom-left
  style: { bg: [37,0,0], text: [218,255,255] }      // background and text color (RGB)
}
```

The library's own spelling is `parragraphs`, with two r's.

## What was read from this photo

| `text` | `mean` | On the bag |
|---|---|---|
| `BRAND` | 0.81 | |
| `NACHO` | 0.92 | |
| `CHEESE` | 0.98 | |
| `MRANTEEDERE` | 0.84 | "GUARANTEED FRESH", partly hidden by glare |
| `NTILPRINTED DOE` | 0.92 | "UNTIL PRINTED DATE" |
| `27DEC2022` | 1.00 | Best-by date |
| `615126093` | 1.00 | **The manufacturing code**, printed as `6 15 1 260 93` |
| `066` | 1.00 | |
| `14:18` | 0.94 | Time stamp |
| `150` | 1.00 | |
| `CALORIES` | 1.00 | |
| `PER PKG` | 0.96 | |

## What the app does with it

**Step 1.** `readRegion()` in `readText.web.ts` keeps only the `text` of each item. It takes `src` followed by `parragraphs` and joins them, one per line:

```js
[...result.src, ...result.parragraphs].map((item) => item.text).join('\n');
```

The paragraphs are included because they rejoin a code that was read in two pieces.

**Step 2.** [`frontend/scanner/bagCode.ts`](../frontend/scanner/bagCode.ts) searches that text for a valid code:

```js
{ code: '615126093', plantCode: '15', dayOfWeek: 6, dayOfYear: 260, madeOn: 2022-09-17 }
```

- **Plant 15** is Frankfort East, IN.
- The first digit (6 = Saturday) matches day 260 of 2022, which was Saturday, Sept 17.
- The bag is older than last year, so the weekday check alone wouldn't accept it. It's accepted because the best-by date `27DEC2022` was also read, and it falls 101 days after the manufacture date. That's inside the 35–240-day shelf life `bagCode.ts` allows.

Everything else in the result (`mean`, `box`, `style`, `columns`, `angle`) goes unused by the app.
