// Tests for the scanner logic (bagCode.ts, focusArea.ts). Run from the frontend folder with:
//   node --test scanner/scanner.test.mjs
// (Node 22.18+ runs the TypeScript files directly. This file is plain JavaScript
// so the app's TypeScript check doesn't complain about the ".ts" import.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBagCode, findBagCodes, parseBagCode, pickBagCode } from './bagCode.ts';
import { guideBoxToPhoto } from './focusArea.ts';

const day = (iso) => new Date(`${iso}T12:00:00`);
const isoDate = (date) => date.toISOString().slice(0, 10);

// Codes from FDA recall notices and real bags, with the day they were made.
// `today` is set near each code's date because codes don't include the year.
const KNOWN_CODES = [
  { code: '766310622', today: '2023-05-04', plant: '66', madeOn: '2023-04-16' }, // Lay's, Killingly CT
  { code: '225335014', today: '2021-01-21', plant: '25', madeOn: '2020-12-15' }, // Ruffles, Topeka KS (made last year)
  { code: '373205510', today: '2021-05-04', plant: '73', madeOn: '2021-02-24' }, // Ruffles, Jonesboro AR
  { code: '465218037', today: '2023-07-18', plant: '65', madeOn: '2023-06-29' }, // Doritos, Kirkwood NY
  { code: '471106504', today: '2025-03-26', plant: '71', madeOn: '2025-03-06' }, // Tostitos, Charlotte NC
  { code: '38U301414', today: '2026-03-03', plant: '8U', madeOn: '2026-01-14' }, // Miss Vickie's, letter in plant code
  { code: '5AG12270205', today: '2020-08-24', plant: 'AG', madeOn: '2020-08-14' }, // 11-character multipack code
  { code: '55432514MH', today: '2023-11-08', plant: '54', madeOn: '2023-09-08' }, // 10 characters
  { code: '34631762', today: '2020-08-21', plant: '46', madeOn: '2020-06-24' }, // 8 characters
  { code: '65M127902', today: '2019-02-04', plant: '5M', madeOn: '2018-10-06' }, // Stacy's
  { code: '494128808', today: '2026-12-06', plant: '94', madeOn: '2026-10-15' }, // Dinamita bags bought in Utah
  { code: '794330508', today: '2026-12-06', plant: '94', madeOn: '2026-11-01' },
  { code: '294229304', today: '2026-12-06', plant: '94', madeOn: '2026-10-20' },
  { code: '394328005', today: '2026-12-06', plant: '94', madeOn: '2026-10-07' },
];

for (const { code, today, plant, madeOn } of KNOWN_CODES) {
  test(`parses ${code}`, () => {
    const match = parseBagCode(code, day(today));
    assert.ok(match, `${code} should be valid`);
    assert.equal(match.code, code);
    assert.equal(match.plantCode, plant);
    assert.equal(isoDate(match.madeOn), madeOn);
  });
}

const DEC_2026 = day('2026-12-06');

test('finds the code in text Tesseract read from a cropped bag photo', () => {
  const text = 'ANDY\n2.79\n\n3943 28005\n68  (0A48';
  const match = findBagCode(text, DEC_2026);
  assert.equal(match?.code, '394328005');
  assert.equal(match?.plantCode, '94');
});

test('finds the code in text Tesseract read from the full bag photo', () => {
  assert.equal(findBagCode('\\ Hor a 3943 28005', DEC_2026)?.code, '394328005');
});

test('joins a code printed in three groups', () => {
  const match = findBagCode('2711 152 05', day('2016-06-15'));
  assert.equal(match?.code, '271115205');
  assert.equal(isoDate(match.madeOn), '2016-05-31');
});

test('prefers the 9-character code over joining it with the number after it', () => {
  const text = 'GUARANTEED FRESH\n20 MAY 2025\n471106504 18 13:45';
  assert.equal(findBagCode(text, day('2025-03-26'))?.code, '471106504');
});

test('finds a code among the other text on a bag', () => {
  const text = [
    'BEST IF USED BY',
    '12JAN2027',
    '2.79',
    '3 943 280O5', // letter O read in place of a zero
    '68 06:48',
    'NET WT. CONTENIDO NETO 3 1/4 OZ. (92.1 g)',
    '0 28400 31041 3',
  ].join('\n');
  const matches = findBagCodes(text, DEC_2026);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].code, '394328005');
});

test('fixes letters read in place of digits', () => {
  assert.equal(findBagCode('3943Z8005', DEC_2026)?.code, '394328005');
});

test('rejects a code whose weekday digit does not match its day of year', () => {
  assert.equal(parseBagCode('594328005', DEC_2026), null); // Oct 7, 2026 is a Wednesday (3), not 5
  assert.equal(findBagCode('S94328005', DEC_2026), null); // S read as 5: still the wrong weekday
});

test('rejects dates in the future', () => {
  // Oct 15, 2026 hasn't happened yet on Oct 1, and Oct 15, 2025 was a Wednesday, not a Thursday.
  assert.equal(parseBagCode('494128808', day('2026-10-01')), null);
});

test('ignores best-by dates, prices, and UPCs', () => {
  assert.equal(findBagCode('BEST IF USED BY\n12JAN2027\n2.79\n0 28400 31041 3', DEC_2026), null);
});

test('returns null for empty text', () => {
  assert.equal(findBagCode('', DEC_2026), null);
});

test('does not join UPC groups into a code', () => {
  // "39432 80051" would otherwise join into 3943280051, which passes the weekday check.
  assert.equal(findBagCode('0 39432 80051 2', DEC_2026), null);
});

// Readings Tesseract produced from one close-up photo with different contrast settings.
test('voting picks the code most readings agree on', () => {
  const result = pickBagCode(['Ny 304328006 / i 88 0648', 'es 394328005', '5 3.943 28005'], DEC_2026);
  assert.equal(result.match?.code, '394328005');
  assert.equal(result.votes, 2);
  assert.equal(result.confident, true);
});

test('voting is not confident when readings disagree on the plant code', () => {
  const result = pickBagCode(['304328008', '394328005', 'no code here'], DEC_2026);
  assert.equal(result.votes, 1);
  assert.equal(result.confident, false);
});

test('a single reading is enough when it is the only one (phones)', () => {
  const result = pickBagCode(['BEST IF USED BY\n12JAN2027\n2.79\n3943 28005\n68 06:48'], DEC_2026);
  assert.equal(result.match?.code, '394328005');
  assert.equal(result.confident, true);
});

test('maps the guide box onto a landscape photo shown in a portrait view', () => {
  // 1280x720 frame in a 430x900 view: scaled 1.25x to 1600x900, 585 px cut off each side.
  const view = { width: 430, height: 900 };
  const box = { x: 32, y: 380, width: 366, height: 140 };
  const area = guideBoxToPhoto(view, box, { width: 1280, height: 720 }, 0);
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
  near(area.x, (32 + 585) / 1.25 / 1280);
  near(area.width, 366 / 1.25 / 1280);
  near(area.y, 380 / 1.25 / 720);
  near(area.height, 140 / 1.25 / 720);
});

test('the guide box margin is clamped to the photo', () => {
  const area = guideBoxToPhoto({ width: 400, height: 400 }, { x: 0, y: 0, width: 400, height: 400 }, { width: 800, height: 800 });
  assert.deepEqual(area, { x: 0, y: 0, width: 1, height: 1 });
});

test('voting finds nothing when no reading has a code', () => {
  const result = pickBagCode(['DORITOS', 'DINAMITA'], DEC_2026);
  assert.equal(result.match, null);
  assert.equal(result.confident, false);
});
