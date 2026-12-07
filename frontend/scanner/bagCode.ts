/**
 * Find a Frito-Lay manufacturing code in text read from a photo of a bag.
 *
 * Code format (see design.md), e.g. `394328005`:
 *   char 1     day of the week the bag was made, Monday = 1
 *   chars 2-3  plant code (can include letters, e.g. `8U`, `AG`)
 *   char 4     unknown, always a digit
 *   chars 5-7  day of the year the bag was made
 *   chars 8+   unknown (most codes are 9 characters; variety packs use 11)
 *
 * Text recognition reads a lot of other text from a bag (prices, dates, UPCs),
 * and it often splits the code into groups ("3943 28005"). So we try runs of
 * neighboring groups on each line and keep only candidates whose weekday digit
 * matches their day of the year in a recent year. That check rejects most
 * misread digits as well as numbers that aren't codes.
 *
 * Older bags are accepted too, but only when the best-by date printed above
 * the code ("22 FEB 2022", or "MAY 8" on older bags) comes a few weeks to
 * months after it: over enough years, any weekday digit would match some year,
 * so the weekday check alone proves nothing. This also keeps out the phone
 * number on the back of the bag, which can look like an old code.
 *
 * Kept free of React Native imports so it can be tested with plain Node.
 */

export interface BagCode {
  /** Cleaned-up code, e.g. "394328005". */
  code: string;
  /** Characters 2-3, e.g. "94". */
  plantCode: string;
  /** Character 1, Monday = 1 ... Sunday = 7. */
  dayOfWeek: number;
  /** Characters 5-7. */
  dayOfYear: number;
  /** Date the bag was made, as a UTC midnight Date. */
  madeOn: Date;
}

const MIN_LENGTH = 8;
const MAX_LENGTH = 11;
/** The most groups to join into one code ("3 943 28005" is three, "6 35 1 324 39" five). */
const MAX_GROUPS = 5;

/** Letters that text recognition commonly reads in place of digits. */
const DIGIT_LOOKALIKES: Record<string, string> = {
  O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8',
};
/** Safer subset for the trailing characters, which may legitimately be letters. */
const TRAILING_LOOKALIKES: Record<string, string> = { O: '0', I: '1', L: '1' };
/** Character positions that must be digits: 1, 4, 5, 6, 7 (zero-based here). */
const DIGIT_POSITIONS = new Set([0, 3, 4, 5, 6]);

const DAY_MS = 24 * 60 * 60 * 1000;

/** A best-by date printed on the bag. `month` is 0-11; older bags leave out the year. */
export interface BestByDate {
  month: number;
  day: number;
  year?: number;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_NAME = new RegExp(MONTHS.join('|'));
/**
 * Days from when a bag is made to its best-by date, for checking older codes.
 * The bags we've seen range from 86 to 97 days; 5 weeks to 8 months leaves
 * room for products that keep longer or shorter (an estimate, not data).
 */
const MIN_SHELF_DAYS = 35;
const MAX_SHELF_DAYS = 240;
/** How many years back to try for a best-by date without a year ("MAY 8"). */
const MAX_BAG_AGE_YEARS = 15;

interface Candidate {
  match: BagCode;
  corrections: number;
  groups: number;
  order: number;
}

/**
 * Check one candidate string. Returns null unless it has the right shape and
 * its weekday digit matches its day of the year in this year or last year,
 * on a date that isn't in the future.
 */
export function parseBagCode(raw: string, today: Date = new Date()): BagCode | null {
  return parseCandidate(raw, today, [])?.match ?? null;
}

/** All valid codes found in `text`, best first. */
export function findBagCodes(text: string, today: Date = new Date()): BagCode[] {
  return findCodes(text, today, findBestByDates(text));
}

/**
 * Best-by dates in `text`, like "22 FEB 2022", "12JAN2027", "MAY 8" or
 * "FEB 22 2022". Used to accept codes from bags older than last year.
 */
export function findBestByDates(text: string): BestByDate[] {
  const upper = text.toUpperCase();
  const month = `(${MONTHS.join('|')})`;
  const num = '[0-9OIL]'; // digits, plus letters often read in place of them
  // (Starts with a plain group rather than a lookbehind, which older phone
  // JavaScript engines don't support.)
  const dayFirst = new RegExp(
    `(?:^|[^0-9A-Z])(${num}{1,2})[ \\t]*${month}(?:[ \\t]*(${num}{4}))?(?![0-9])`,
    'g',
  );
  const monthFirst = new RegExp(
    `(?:^|[^A-Z])${month}[ \\t]*(${num}{1,2})(?![0-9])(?:[ \\t,]*(${num}{4})(?![0-9]))?`,
    'g',
  );

  const dates: BestByDate[] = [];
  const add = (monthName: string, dayText: string, yearText: string | undefined) => {
    const day = Number(fixDigits(dayText));
    const year = yearText ? Number(fixDigits(yearText)) : undefined;
    if (!(day >= 1 && day <= 31)) return;
    dates.push({
      month: MONTHS.indexOf(monthName),
      day,
      // A misread year is no use for checking the code; treat it as missing.
      ...(year !== undefined && year >= 2000 && year <= 2100 ? { year } : {}),
    });
  };
  for (const [, day, monthName, year] of upper.matchAll(dayFirst)) add(monthName, day, year);
  for (const [, monthName, day, year] of upper.matchAll(monthFirst)) add(monthName, day, year);
  return dates;
}

function fixDigits(text: string): string {
  return text.replace(/O/g, '0').replace(/[IL]/g, '1');
}

function findCodes(text: string, today: Date, bestBys: BestByDate[]): BagCode[] {
  const candidates: Candidate[] = [];
  let order = 0;

  for (const line of text.split(/\r?\n/)) {
    const groups = line
      .toUpperCase()
      .split(/\s+/)
      .map((group) => group.replace(/[^A-Z0-9]/g, ''))
      .filter((group) => group.length > 0);

    for (let start = 0; start < groups.length; start++) {
      let joined = '';
      for (let end = start; end < groups.length && end < start + MAX_GROUPS; end++) {
        // Best-by dates ("2 FEB 2027") can pass as codes once B is read as 8.
        // Codes never contain a month name.
        if (MONTH_NAME.test(groups[end])) break;
        // UPCs print as groups like "0 28400 31041 3". Codes never have two
        // 5-digit groups in a row, so don't join across one.
        if (end > start && /^\d{5,}$/.test(groups[end - 1]) && /^\d{5,}$/.test(groups[end])) break;
        joined += groups[end];
        if (joined.length > MAX_LENGTH) break;
        if (joined.length < MIN_LENGTH) continue;
        const parsed = parseCandidate(joined, today, bestBys);
        if (parsed) {
          candidates.push({ ...parsed, groups: end - start + 1, order: order++ });
        }
      }
    }
  }

  candidates.sort(
    (a, b) =>
      a.corrections - b.corrections ||
      Math.abs(a.match.code.length - 9) - Math.abs(b.match.code.length - 9) ||
      a.groups - b.groups ||
      a.order - b.order,
  );

  const seen = new Set<string>();
  const results: BagCode[] = [];
  for (const { match } of candidates) {
    if (!seen.has(match.code)) {
      seen.add(match.code);
      results.push(match);
    }
  }
  return results;
}

/** The most likely code in `text`, or null if there isn't one. */
export function findBagCode(text: string, today: Date = new Date()): BagCode | null {
  return findBagCodes(text, today)[0] ?? null;
}

export interface CodeReading {
  /** The code most readings agreed on, or null if none had a code. */
  match: BagCode | null;
  /** How many readings found exactly this code. */
  votes: number;
  /**
   * True when enough readings agree: two, or one if there was only one
   * reading. A single reading can misread the plant code in ways the weekday
   * check can't catch. (The scanner currently uses the best match either way.)
   */
  confident: boolean;
}

/**
 * Combine several readings of the same photo (for example, the photo run
 * through text recognition with different contrast settings) by voting on
 * each reading's best code. A best-by date read in any reading counts for all
 * of them, since one reading may get the date and another the code.
 */
export function pickBagCode(readings: string[], today: Date = new Date()): CodeReading {
  const tally = new Map<string, { match: BagCode; votes: number }>();
  let best: { match: BagCode; votes: number } | null = null;
  const bestBys = readings.flatMap((text) => findBestByDates(text));

  for (const text of readings) {
    const match = findCodes(text, today, bestBys)[0] ?? null;
    if (!match) continue;
    const entry = tally.get(match.code) ?? { match, votes: 0 };
    entry.votes++;
    tally.set(match.code, entry);
    // Ties go to whichever code was read first.
    if (!best || entry.votes > best.votes) best = entry;
  }

  const needed = Math.min(2, readings.length);
  return {
    match: best?.match ?? null,
    votes: best?.votes ?? 0,
    confident: best !== null && best.votes >= needed,
  };
}

function parseCandidate(
  raw: string,
  today: Date,
  bestBys: BestByDate[],
): { match: BagCode; corrections: number } | null {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < MIN_LENGTH || cleaned.length > MAX_LENGTH) return null;

  let corrections = 0;
  const chars = cleaned.split('').map((char, index) => {
    if (index === 1 || index === 2) return char; // plant code: letters allowed
    const table = DIGIT_POSITIONS.has(index) ? DIGIT_LOOKALIKES : TRAILING_LOOKALIKES;
    const fixed = table[char];
    if (fixed !== undefined) {
      corrections++;
      return fixed;
    }
    return char;
  });

  for (const index of DIGIT_POSITIONS) {
    if (!/[0-9]/.test(chars[index])) return null;
  }

  const dayOfWeek = Number(chars[0]);
  const dayOfYear = Number(chars.slice(4, 7).join(''));
  if (dayOfWeek < 1 || dayOfWeek > 7 || dayOfYear < 1 || dayOfYear > 366) return null;

  // The best-by check for older bags is weaker than the weekday check, so it
  // only applies to clean reads of the usual 9 characters. Otherwise text like
  // "3 1/4 OZ (92.1 g)" passes once "OZ" is read as "02", and so does the end
  // of a code ("35132439" out of "6 35 1 324 39").
  const cleanRead = corrections === 0 && chars.length === 9;
  const madeOn = findMadeOn(dayOfWeek, dayOfYear, today, cleanRead ? bestBys : []);
  if (!madeOn) return null;

  const code = chars.join('');
  return {
    match: { code, plantCode: code.slice(1, 3), dayOfWeek, dayOfYear, madeOn },
    corrections,
  };
}

/**
 * When the bag was made: the most recent date this year or last with this day
 * of year and weekday. Failing that, an older date that fits a best-by date
 * printed on the bag.
 */
function findMadeOn(
  dayOfWeek: number,
  dayOfYear: number,
  today: Date,
  bestBys: BestByDate[],
): Date | null {
  const thisYear = today.getFullYear();
  // Allow one day of slack so time zones can't make today's bag look like it's from the future.
  const latest = Date.UTC(thisYear, today.getMonth(), today.getDate()) + DAY_MS;

  /** The date in `year`, if it exists, isn't in the future and has the right weekday. */
  const madeIn = (year: number): number | null => {
    const time = Date.UTC(year, 0, dayOfYear);
    const date = new Date(time);
    if (date.getUTCFullYear() !== year) return null; // day 366 in a non-leap year
    if (time > latest) return null;
    const isoWeekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
    return isoWeekday === dayOfWeek ? time : null;
  };

  for (const year of [thisYear, thisYear - 1]) {
    const time = madeIn(year);
    if (time !== null) return new Date(time);
  }

  for (const bestBy of bestBys) {
    // Try the printed year first, then every recent year, most recent first:
    // older bags leave the year out, and text recognition often misreads it
    // (2022 as 2027). The day and month do the checking.
    const recentYears = Array.from({ length: MAX_BAG_AGE_YEARS + 1 }, (_, i) => thisYear + 1 - i);
    const years = bestBy.year !== undefined ? [bestBy.year, ...recentYears] : recentYears;
    for (const year of years) {
      const due = Date.UTC(year, bestBy.month, bestBy.day);
      for (const madeYear of [year, year - 1]) {
        const time = madeIn(madeYear);
        if (time === null) continue;
        const shelfDays = (due - time) / DAY_MS;
        if (shelfDays >= MIN_SHELF_DAYS && shelfDays <= MAX_SHELF_DAYS) return new Date(time);
      }
    }
  }
  return null;
}
