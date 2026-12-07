/**
 * Read the text in a photo in the browser with PaddleOCR, a text recognizer
 * made for photos (signs, packaging), run by ONNX Runtime in WebAssembly.
 * Recognition runs in the browser; the photo never leaves the device. The
 * phone version lives in readText.ts.
 *
 * The first scan downloads the runtime and models (about 19 MB) from the
 * jsDelivr CDN, so it needs a network connection and takes a few extra
 * seconds. The browser caches them after that.
 *
 * This replaced Tesseract.js, which is made for scanned documents: on our 7
 * test images Tesseract read 3 codes and PaddleOCR all 7.
 */
import type { init as initOcr } from 'esearch-ocr';

import type { FocusArea } from './focusArea';

type Engine = Awaited<ReturnType<typeof initOcr>>;
type Ort = Parameters<typeof initOcr>[0]['ort'];

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ORT_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
/** Hash of ort.min.js above, so the browser refuses a changed file. */
const ORT_INTEGRITY = 'sha384-Gcu8U60SCeoyIiwfPwFy+eRexUuRRE9UYEXcm6vLDFVkGxcB1kk/gTv9FKTgoA6h';
/** PaddleOCR v4 models converted to ONNX, published on npm by the Guten OCR project. */
const MODELS_URL = 'https://cdn.jsdelivr.net/npm/@gutenye/ocr-models@1.4.2/assets/';

/**
 * Photos are scaled to about this width before reading: small ones are
 * enlarged (a code in a 480 px web image is only a few pixels tall) and big
 * ones shrunk, which is faster and read just as well in testing.
 */
const TARGET_WIDTH = 1800;
const MAX_ENLARGE = 4;

let enginePromise: Promise<Engine> | null = null;

/** Loads the recognizer on first use and reuses it for later scans. */
function getEngine(): Promise<Engine> {
  if (!enginePromise) {
    enginePromise = startEngine().catch((error: unknown) => {
      enginePromise = null; // let the next scan try again
      console.warn('Text recognition failed to load', error);
      throw new Error(
        "Couldn't load text recognition. Check your internet connection and try again.",
      );
    });
  }
  return enginePromise;
}

async function startEngine(): Promise<Engine> {
  // ONNX Runtime comes from the CDN as a plain script instead of being
  // bundled with the app: it loads its own WebAssembly files, which the app's
  // bundler can't handle.
  const ort = (await loadScript(`${ORT_URL}ort.min.js`, ORT_INTEGRITY, 'ort')) as Ort;
  ort.env.wasm.wasmPaths = ORT_URL;
  // Run the models in a background thread. Otherwise the page freezes for a
  // few seconds per photo, and the spinner and Cancel button stop working.
  ort.env.wasm.proxy = true;

  const [{ init }, dictionary] = await Promise.all([
    import('esearch-ocr'),
    fetchText(`${MODELS_URL}ppocr_keys_v1.txt`),
  ]);
  return init({
    ort,
    det: { input: `${MODELS_URL}ch_PP-OCRv4_det_infer.onnx` },
    rec: { input: `${MODELS_URL}ch_PP-OCRv4_rec_infer.onnx`, decodeDic: dictionary },
  });
}

/**
 * Yields readings of the text in the image at `uri` (a data:, blob: or http
 * URL). With `focus` (the area under the camera's guide box), that part is
 * read first, enlarged, since a code held far away is small in the whole
 * frame. Then the whole photo, which also covers a bag held closer than the
 * box.
 */
export async function* readText(uri: string, focus?: FocusArea): AsyncGenerator<string> {
  const engine = await getEngine();
  const image = await loadImage(uri);
  const { naturalWidth: width, naturalHeight: height } = image;

  if (focus) {
    yield await readRegion(engine, image, {
      x: focus.x * width,
      y: focus.y * height,
      width: focus.width * width,
      height: focus.height * height,
    });
  }
  yield await readRegion(engine, image, { x: 0, y: 0, width, height });
}

async function readRegion(engine: Engine, image: HTMLImageElement, region: Region): Promise<string> {
  if (region.width < 1 || region.height < 1) return '';
  const scale = Math.min(MAX_ENLARGE, TARGET_WIDTH / region.width);
  const { src, parragraphs } = await engine.ocr(toCanvas(image, region, scale));
  // Each piece of text found, one per line, plus the paragraphs they make up,
  // which rejoin a code found in two pieces ("1713" and "22510").
  return [...src, ...parragraphs].map((item) => item.text).join('\n');
}

function loadScript(src: string, integrity: string, globalName: string): Promise<unknown> {
  const globals = window as unknown as Record<string, unknown>;
  if (globals[globalName]) return Promise.resolve(globals[globalName]);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.integrity = integrity;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve(globals[globalName]);
    script.onerror = () => reject(new Error(`Couldn't load ${src}`));
    document.head.appendChild(script);
  });
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't load ${url} (${response.status})`);
  return response.text();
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
  canvas.width = Math.max(1, Math.round(region.width * scale));
  canvas.height = Math.max(1, Math.round(region.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available in this browser.');
  // The default, fastest scaling loses the fine dots of the printed code.
  context.imageSmoothingQuality = 'high';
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
