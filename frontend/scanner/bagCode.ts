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
/** The most groups to join into one code ("3 943 28005" is three). */
const MAX_GROUPS = 4;

/** Letters that text recognition commonly reads in place of digits. */
const DIGIT_LOOKALIKES: Record<string, string> = {
  O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8',
};
/** Safer subset for the trailing characters, which may legitimately be letters. */
const TRAILING_LOOKALIKES: Record<string, string> = { O: '0', I: '1', L: '1' };
/** Character positions that must be digits: 1, 4, 5, 6, 7 (zero-based here). */
const DIGIT_POSITIONS = new Set([0, 3, 4, 5, 6]);

const DAY_MS = 24 * 60 * 60 * 1000;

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
  return parseCandidate(raw, today)?.match ?? null;
}

/** All valid codes found in `text`, best first. */
export function findBagCodes(text: string, today: Date = new Date()): BagCode[] {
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
        // UPCs print as groups like "0 28400 31041 3". Codes never have two
        // 5-digit groups in a row, so don't join across one.
        if (end > start && /^\d{5,}$/.test(groups[end - 1]) && /^\d{5,}$/.test(groups[end])) break;
        joined += groups[end];
        if (joined.length > MAX_LENGTH) break;
        if (joined.length < MIN_LENGTH) continue;
        const parsed = parseCandidate(joined, today);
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
   * check can't catch, so the UI should ask the user to double-check when false.
   */
  confident: boolean;
}

/**
 * Combine several readings of the same photo (for example, the photo run
 * through text recognition with different contrast settings) by voting on
 * each reading's best code.
 */
export function pickBagCode(readings: string[], today: Date = new Date()): CodeReading {
  const tally = new Map<string, { match: BagCode; votes: number }>();
  let best: { match: BagCode; votes: number } | null = null;

  for (const text of readings) {
    const match = findBagCode(text, today);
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

  const madeOn = findMadeOn(dayOfWeek, dayOfYear, today);
  if (!madeOn) return null;

  const code = chars.join('');
  return {
    match: { code, plantCode: code.slice(1, 3), dayOfWeek, dayOfYear, madeOn },
    corrections,
  };
}

/** The most recent date (this year or last) with this day of year and weekday. */
function findMadeOn(dayOfWeek: number, dayOfYear: number, today: Date): Date | null {
  const thisYear = today.getFullYear();
  // Allow one day of slack so time zones can't make today's bag look like it's from the future.
  const latest = Date.UTC(thisYear, today.getMonth(), today.getDate()) + DAY_MS;

  for (const year of [thisYear, thisYear - 1]) {
    const time = Date.UTC(year, 0, dayOfYear);
    const date = new Date(time);
    if (date.getUTCFullYear() !== year) continue; // day 366 in a non-leap year
    if (time > latest) continue;
    const isoWeekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
    if (isoWeekday === dayOfWeek) return date;
  }
  return null;
}
