/**
 * Read the text in a photo in the browser with Tesseract.js. Recognition runs
 * in the browser; the photo never leaves the device. The phone version lives
 * in readText.ts.
 *
 * Tesseract often misreads the dotted print of bag codes (9 as 0, 5 as 8), and
 * which digits it gets wrong changes with contrast and blur. So we read
 * several cleaned-up versions of the photo and let the scanner vote
 * (pickBagCode in bagCode.ts). It stops early once two readings agree.
 *
 * Tesseract.js downloads its engine and English language data (a few MB) from
 * the jsDelivr CDN the first time it runs, so the first scan needs a network
 * connection and takes a few extra seconds. The browser caches the files after
 * that.
 */
import type { Worker } from 'tesseract.js';

import type { FocusArea } from './focusArea';

type ImageVersion = () => HTMLCanvasElement;

let workerPromise: Promise<Worker> | null = null;

/** Starts one Tesseract worker on first use and reuses it for later scans. */
function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = import('tesseract.js')
      .then(({ createWorker }) => createWorker('eng'))
      .catch((error: unknown) => {
        workerPromise = null; // let the next scan try again
        console.warn('Tesseract failed to load', error);
        throw new Error(
          "Couldn't load text recognition. Check your internet connection and try again.",
        );
      });
  }
  return workerPromise;
}

/**
 * Yields readings of the text in the image at `uri` (a data:, blob: or http
 * URL), one per cleaned-up version of the image, best-performing first.
 * With `focus` (the area under the camera's guide box), only that part of the
 * photo is read, enlarged so small print is big enough for Tesseract.
 */
export async function* readText(uri: string, focus?: FocusArea): AsyncGenerator<string> {
  const worker = await getWorker();
  const image = await loadImage(uri);

  const whole: Region = { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
  const region: Region = focus
    ? {
        x: focus.x * image.naturalWidth,
        y: focus.y * image.naturalHeight,
        width: focus.width * image.naturalWidth,
        height: focus.height * image.naturalHeight,
      }
    : whole;
  if (region.width < 1 || region.height < 1) return;

  // Enlarge small regions toward ~1600 px wide (at most 3x); leave big photos
  // alone. Tuned on a handful of test photos; worth revisiting with more bags.
  const scale = Math.min(3, Math.max(1, 1600 / region.width));

  const versions: ImageVersion[] = [
    () => blur(grayscaleStretched(toCanvas(image, region, scale))),
    () => toCanvas(image, region, scale),
    () => grayscaleStretched(toCanvas(image, region, scale)),
  ];
  if (focus) {
    // If the user held the bag closer than the box, the crop cuts the code
    // off. Fall back to the whole photo.
    versions.push(() => blur(grayscaleStretched(toCanvas(image, whole, 1))));
  } else if (region.width < 1600) {
    // A stronger blur on a 2x copy helps small camera frames but only slows
    // down full-size phone photos.
    versions.push(() => blur(grayscaleStretched(toCanvas(image, region, 2)), 2));
  }

  for (const version of versions) {
    const { data } = await worker.recognize(version());
    yield data.text;
  }
}

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function loadImage(uri: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = uri;
  await image.decode();
  return image;
}

/** Draws `region` of the image onto a new canvas, scaled by `scale`. */
function toCanvas(image: HTMLImageElement, region: Region, scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(region.width * scale);
  canvas.height = Math.round(region.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available in this browser.');
  context.drawImage(
    image,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return canvas;
}

/** Grayscale, then stretch contrast so the darkest 1% is black and the lightest 1% white. */
function grayscaleStretched(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const context = canvas.getContext('2d')!;
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data;
  const pixelCount = pixels.length / 4;
  const gray = new Uint8ClampedArray(pixelCount);
  const histogram = new Array<number>(256).fill(0);

  for (let i = 0; i < pixelCount; i++) {
    const value = Math.round(
      0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2],
    );
    gray[i] = value;
    histogram[value]++;
  }

  const low = percentile(histogram, pixelCount * 0.01);
  const high = Math.max(low + 1, percentile(histogram, pixelCount * 0.99));
  const range = high - low;

  for (let i = 0; i < pixelCount; i++) {
    const value = ((gray[i] - low) * 255) / range;
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = value;
  }
  context.putImageData(imageData, 0, 0);
  return canvas;
}

function percentile(histogram: number[], target: number): number {
  let count = 0;
  for (let value = 0; value < 256; value++) {
    count += histogram[value];
    if (count >= target) return value;
  }
  return 255;
}

/**
 * Box blur on a grayscale canvas. A slight blur joins the dots of dot-matrix
 * print into solid strokes, which Tesseract reads more reliably.
 */
function blur(canvas: HTMLCanvasElement, radius = 1): HTMLCanvasElement {
  const { width, height } = canvas;
  const context = canvas.getContext('2d')!;
  const imageData = context.getImageData(0, 0, width, height);
  const pixels = imageData.data;
  const source = new Float32Array(width * height);
  for (let i = 0; i < source.length; i++) source[i] = pixels[i * 4];

  const horizontal = boxPass(source, width, height, radius, 1, width);
  const result = boxPass(horizontal, height, width, radius, width, 1);

  for (let i = 0; i < result.length; i++) {
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = result[i];
  }
  context.putImageData(imageData, 0, 0);
  return canvas;
}

/**
 * One direction of a box blur. `step` moves along a row (or column) and
 * `lineStep` moves to the next one, so the same code handles both directions.
 */
function boxPass(
  source: Float32Array,
  length: number,
  lines: number,
  radius: number,
  step: number,
  lineStep: number,
): Float32Array {
  const output = new Float32Array(source.length);
  for (let line = 0; line < lines; line++) {
    const base = line * lineStep;
    for (let i = 0; i < length; i++) {
      let sum = 0;
      let count = 0;
      for (let k = Math.max(0, i - radius); k <= Math.min(length - 1, i + radius); k++) {
        sum += source[base + k * step];
        count++;
      }
      output[base + i * step] = sum / count;
    }
  }
  return output;
}
