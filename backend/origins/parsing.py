"""Parse Frito-Lay bag manufacturing codes.

Format (reverse-engineered, see design.md): for a code like ``6462307xx``
  char 1     day of week (Monday = 1)
  chars 2-3  plant code
  char 4     unknown
  chars 5-7  day of year
  chars 8-9  unknown
Codes are not always 9 characters (variety packs use 11), so only the plant
code is required; the date is best-effort.
"""
import re
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Optional


class InvalidCode(ValueError):
    pass


@dataclass(frozen=True)
class ParsedCode:
    raw: str
    plant_code: str
    day_of_week: Optional[int]
    day_of_year: Optional[int]


def normalize(raw: str) -> str:
    """Uppercase and strip whitespace/dashes so OCR or typed input compares cleanly."""
    return re.sub(r'[\s-]+', '', raw or '').upper()


def parse_code(raw: str) -> ParsedCode:
    code = normalize(raw)
    if len(code) < 3 or not code.isalnum():
        raise InvalidCode('Code must be at least 3 letters/digits.')
    dow = int(code[0]) if code[0] in '1234567' else None
    doy = int(code[4:7]) if len(code) >= 7 and code[4:7].isdigit() else None
    if doy is not None and not 1 <= doy <= 366:
        doy = None
    return ParsedCode(raw=code, plant_code=code[1:3], day_of_week=dow, day_of_year=doy)


def manufacture_date(parsed: ParsedCode, year: int) -> Optional[date]:
    """Date for the code in `year`, or None if the day-of-year or weekday doesn't fit.

    The code has no year, so the caller supplies one. The weekday check guards
    against misreads: a mismatch means the code (or the year) is probably wrong.
    """
    if parsed.day_of_year is None:
        return None
    try:
        d = date(year, 1, 1) + timedelta(days=parsed.day_of_year - 1)
    except (ValueError, OverflowError):
        return None
    if d.year != year:
        return None
    if parsed.day_of_week is not None and d.isoweekday() != parsed.day_of_week:
        return None
    return d
