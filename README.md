# Chip Origins

Some bags of chips are better than others. Chip Origins tells you **which Frito-Lay factory made your bag**:
take a photo of the code printed on the bag (or type it in) and the app shows the plant's location
and how other people have rated chips from that factory.

**Live site:** https://chip-origins.expo.app

> The website is always online. The lookup server runs on our EC2 instance, which we turn on for demos
> to save money. When it's off, the site loads and can read a code from a photo, but can't look it up.

## Features

- **Scan the bag:** take a photo, or upload one, and the app reads the manufacturing code with text recognition (OCR).
- **Type the code** if you'd rather not use the camera.
- **See where it was made:** the plant's city, state and country.
- **Factory directory:** every known plant, with its average rating.
- **Accounts and ratings:** sign up, log in, and rate a factory from 1 to 5. You can change your rating later.

## How the bag code works

Frito-Lay bags have a code printed on the front, near the "Guaranteed Fresh" date, such as `6462307xx`:

| Characters | Example | Meaning |
|---|---|---|
| 1 | `6` | Day of the week (Monday = 1) |
| 2–3 | `46` | **Plant code** (46 = Vancouver, WA) |
| 4 | `2` | Unknown |
| 5–7 | `307` | Day of the year (307 = Nov 2) |
| 8–9 | `xx` | Unknown |

Frito-Lay doesn't publish this format. We worked it out by comparing codes in public recall notices with
where the recalled bags were sold. The plant list is in [`plant_codes.csv`](plant_codes.csv), and some
plants' locations are still unknown. More detail is in [`design.md`](design.md).

## How scanning works (PaddleOCR)

On the website, the code is read with **[PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)**, an open-source
text recognizer made for text in photos (signs, packaging, labels) rather than scanned pages.
It runs entirely **in the browser**: the photo never leaves your device, and only the code it finds is sent to our server.

PaddleOCR works in two steps, each done by its own model:
1. **Detection** finds where text is in the photo and draws a box around each piece.
2. **Recognition** reads the characters in each box and gives a confidence score from 0 to 1.

From photo to factory:

| Step | What happens | Where |
|---|---|---|
| 1. Photo | Take one with the camera (lining the code up in a guide box), or upload one | [`CodeScanner.tsx`](frontend/scanner/CodeScanner.tsx) |
| 2. Resize | Scale the photo to about 1800 px wide. Small images are enlarged up to 4×, since a code in a 480 px image is only a few pixels tall | [`readText.web.ts`](frontend/scanner/readText.web.ts) |
| 3. Read | PaddleOCR finds and reads every piece of text on the bag: brand, best-by date, code, calories… | [`readText.web.ts`](frontend/scanner/readText.web.ts) |
| 4. Find the code | Pick out the manufacturing code: join pieces read separately (`6 15 1 260 93`), fix letter/digit mix-ups (`O` → `0`), and keep only codes whose weekday digit matches their day of the year | [`bagCode.ts`](frontend/scanner/bagCode.ts) |
| 5. Look it up | Send the code to the API (`POST /api/scans/`) and show the factory | [`factorySlice.ts`](frontend/store/factorySlice.ts) |

A camera photo is read twice, first just the guide box (enlarged), then the whole photo, and the first reading that contains a code wins.

**Under the hood**
- **Models:** PaddleOCR's PP-OCRv4 detection and recognition models, converted to the ONNX format
  (from the [`@gutenye/ocr-models`](https://www.npmjs.com/package/@gutenye/ocr-models) package).
- **Engine:** [`esearch-ocr`](https://www.npmjs.com/package/esearch-ocr) runs the models with
  ONNX Runtime Web (WebAssembly), in a background thread so the page doesn't freeze.
- **Download:** the first scan downloads the runtime and models (about 19 MB) from the jsDelivr CDN, which
  takes a few seconds. The browser caches them, and later scans take about 3 seconds. The runtime file is
  checked against a known hash, so the browser refuses a file that's been changed.

**On phones** the app uses the text recognizer built into the phone instead (Google ML Kit on Android,
Apple Vision on iOS, through `expo-text-extractor`). It needs no download, then hands its text to the same `bagCode.ts`.

**Limits:** we've tested on 7 photos of 4 bags, plus 4 simulated camera shots. Phone recognition
hasn't been tested on a real device yet. There's no confirm step, so a misread plant code would show the
wrong factory; the code also appears in the text box, so it can be corrected by hand.
More detail is in the [scanner README](frontend/scanner/README.md).

## How it's built

```
Phone app or website (Expo)  ──HTTPS──▶  Cloudflare tunnel  ──▶  Django REST API on AWS EC2  ──▶  SQLite
hosted on EAS Hosting                                             (gunicorn, systemd)
```

| Part | Technology |
|---|---|
| Frontend | [Expo](https://expo.dev) (React Native + React Native Web), TypeScript |
| State and network requests | Redux Toolkit: a store with `factory` and `auth` slices; thunks for API calls |
| Text recognition | Phones: `expo-text-extractor` (ML Kit on Android, Apple Vision on iOS). Web: PaddleOCR models via `esearch-ocr` |
| Backend | Django 6.1 + Django REST Framework, token authentication |
| Database | SQLite |
| Hosting | Website on EAS Hosting, API on AWS EC2, HTTPS through a Cloudflare tunnel |

## Repository layout

| Path | What's there |
|---|---|
| [`frontend/`](frontend/) | The Expo app. [`App.tsx`](frontend/App.tsx) is the home screen; [`screens/`](frontend/screens/) holds the directory, login and rating screens |
| [`frontend/scanner/`](frontend/scanner/) | Camera, photo upload and text recognition. Its [README](frontend/scanner/README.md) explains how the code is found in the photo |
| [`frontend/store/`](frontend/store/), [`frontend/auth/`](frontend/auth/) | Redux store, slices and thunks |
| [`backend/`](backend/) | The Django API. Its [README](backend/README.md) lists every endpoint |
| [`backend/origins/`](backend/origins/) | Models, views, URL routes, code parsing and tests |
| [`backend/DEPLOY.md`](backend/DEPLOY.md) | How to run it on EC2 and put the website online |
| [`ocr_example/`](ocr_example/) | A sample photo and the raw text-recognition result, showing what the scanner works with |
| [`plant_codes.csv`](plant_codes.csv) | Plant code → location table, loaded into the database |
| [`design.md`](design.md) | Original planning and design notes |

## Running it on your computer

### Backend (Django)
Needs Python 3.12 or newer.
```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env              # for local work, keep DEBUG=True
python manage.py migrate          # create the database
python manage.py load_plants      # load plant_codes.csv
python manage.py runserver        # API at http://localhost:8000/api/
```

### Frontend (Expo)
Needs Node.js.
```bash
cd frontend
npm install
echo "EXPO_PUBLIC_API_URL=http://localhost:8000/api" > .env   # point the app at your local backend
npm run web                       # opens the website at http://localhost:8081
```
`npm start` runs it for phones too. Text recognition on a phone needs a development build, because
Expo Go doesn't include it. The [scanner README](frontend/scanner/README.md) explains how to make one.

### Tests
From the top folder of the repo:
```bash
(cd backend && python manage.py test)                   # API and code-parsing tests
(cd frontend && node --test scanner/scanner.test.mjs)   # scanner tests (Node 22.18+)
(cd frontend && npx tsc --noEmit)                       # type check
```

## API

All endpoints are under `/api/`. Endpoints marked "login" need an `Authorization: Token <token>` header.

| Method | Endpoint | What it does |
|---|---|---|
| `POST` | `/scans/` | Look up a bag code. Saves it to your history if you're logged in |
| `GET` | `/scans/` | Your past lookups (login) |
| `GET` | `/factories/` | All factories with average ratings |
| `POST` | `/ratings/` | Rate a factory 1–5 (login) |
| `GET`, `PUT` | `/ratings/<plant_code>/` | See or change your rating of a factory (login) |
| `POST` | `/auth/register/`, `/auth/login/` | Create an account or log in; returns a token |

Request and response details are in [`backend/README.md`](backend/README.md).