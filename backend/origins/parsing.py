
"""Parse Frito-Lay bag manufacturing codes.

Supports:
- Direct 2-character plant codes, such as 01
- Standard manufacturing codes, such as 6462307xx
- Longer codes, including 11-character variety-pack codes

Standard format:
  char 1     day of week (Monday = 1)
  chars 2-3  plant code
  char 4     unknown
  chars 5-7  day of year
  chars 8-9  unknown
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
    """Uppercase and remove whitespace and dashes."""
    return re.sub(r'[\s-]+', '', raw or '').upper()


def parse_code(raw: str) -> ParsedCode:
    code = normalize(raw)

    if not code.isalnum() or len(code) < 2:
        raise InvalidCode(
            'Code must contain at least 2 letters/digits.'
        )

    # Direct factory lookup using a 2-character plant code.
    if len(code) == 2:
        return ParsedCode(
            raw=code,
            plant_code=code,
            day_of_week=None,
            day_of_year=None,
        )

    # Standard manufacturing code parsing.
    dow = int(code[0]) if code[0] in '1234567' else None

    doy = (
        int(code[4:7])
        if len(code) >= 7 and code[4:7].isdigit()
        else None
    )

    if doy is not None and not 1 <= doy <= 366:
        doy = None

    return ParsedCode(
        raw=code,
        plant_code=code[1:3],
        day_of_week=dow,
        day_of_year=doy,
    )


def manufacture_date(
    parsed: ParsedCode,
    year: int
) -> Optional[date]:
    """Return the manufacturing date when valid."""
    if parsed.day_of_year is None:
        return None

    try:
        d = date(year, 1, 1) + timedelta(
            days=parsed.day_of_year - 1
        )
    except (ValueError, OverflowError):
        return None

    if d.year != year:
        return None

    if (
        parsed.day_of_week is not None
        and d.isoweekday() != parsed.day_of_week
    ):
        return None

    return d
