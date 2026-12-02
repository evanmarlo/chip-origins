# Chip Origins backend

Django + Django REST Framework API. The frontend (Expo) talks to it over JSON.

## Setup
```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py load_plants      # loads ../plant_codes.csv (safe to re-run)
python manage.py runserver
python manage.py test             # run before every push
```

## Where things live
| File | What it's for |
|---|---|
| `origins/parsing.py` | Bag code -> plant code/date. No Django, easy to test. **Camera/OCR: call `parse_code()` on the text you read.** |
| `origins/models.py` | `Factory`, `Rating`, `Scan` (users are Django's built-in `User`) |
| `origins/views.py`, `urls.py` | API endpoints |
| `plant_codes.csv` (repo root) | Source of truth for plants. Edit it, then re-run `load_plants`. |

## API (all under `/api/`)
| Method & path | Auth | Body | Returns |
|---|---|---|---|
| `POST lookup/` | optional | `{"code": "6462307xx", "chip_type": "optional"}` | `{code, day_of_week, day_of_year, factory:{plant_code, location, average_rating, rating_count}}`. 400 bad code, 404 unknown plant. Saves a Scan if logged in. |
| `GET factories/` | none | | all factories with average ratings |
| `POST ratings/` | token | `{"plant_code": "46", "score": 1-5}` | the rating |
| `GET me/scans/` | token | | the user's past scans (paginated off by default) |
| `POST auth/register/` | none | `{username, email, password}` | `{token}` |
| `POST auth/login/` | none | `{username, password}` | `{token}` |

Send the token as `Authorization: Token <token>`.

## Notes
- Some plants in `plant_codes.csv` have no location yet; lookup returns them with an empty `location`. Fill in the CSV as we learn more.
- Ratings are per factory (one row per rating, average computed), not per chip type yet.
- `DEBUG`, `SECRET_KEY` and CORS in `config/settings.py` are dev defaults; change before deploying.
