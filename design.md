# Chip Origins

# Phase 1: Project Planning
## Project Overview
An app to find out which factory a Frito-lay bag of chips was manufactured in.
Problem: some batches of chips are worse than others
Target users: Frito-lay consumers

Main features:
- Take picture of chips, output factory location and factory's rating
- Community ratings, users ranks chips from 1-5
- Enter a code manually

Minimum viable product: enter code manually

How to measure success: works when scanning in random grocery store

# Phase 2: Requirements & Analysis
What must users be able to do?
- Access to use camera

What data will app collect and store?
- Collect photos from camera
- Collect manual codes
- Factory information
- Factory ratings

Optional user accounts
- Accounts can see past bags/ratings
- Recommendation based on past chips

No external APIs
Scanning images and turning them into text will use an Expo library

Accounts have to be secure.
Biggest performance requirement is that the factory output is correct.
For usability, we will keep it simple and easy to use.

# Phase 3: System Design
- Home page
  - Click here to open camera app
  - Or click here to enter code manually
- About page
  - Explains what the app is
  - Frequently asked questions
- Account page
  - Past chip bags
  - User ratings
  - Recommendations
- Ratings page
  - Shows rating of chips from each factory

## Bag Code Format
Each bag has a manufacturing code printed on the front, top right, next to the "Guaranteed Fresh" date.
Most codes are 9 characters long. The 2nd and 3rd characters are the plant code, which we look up in plant_codes.csv.

Example: `6462307xx` (Lay's Classic, made Nov 2, 2024)

| Position | Example | Meaning |
|---|---|---|
| 1 | `6` | Day of the week, Monday = 1 (Nov 2, 2024 was a Saturday) |
| 2–3 | `46` | Plant code (46 = Vancouver, WA) |
| 4 | `2` | Unknown, always 1–3 in examples, maybe production line or shift |
| 5–7 | `307` | Day of the year (day 307 = Nov 2) |
| 8–9 | `xx` | Unknown |

Notes:
- Frito-Lay doesn't publish this format. We worked it out from codes in public recall notices (2020 and 2024), checking the plant against where the bags were sold. The plant code and dates matched every example. Positions 4 and 8–9 are guesses.
- Plant codes can be letters (for example `AG` and `TC`). These show up on variety packs, which use an 11-character code such as `2AG22100546`.
- Codes are not always 9 characters, so the app should read characters 2–3 rather than require a fixed length.

Database tables
Chip Codes Table
- Factory Location
- Code

Ratings Table
- Factory Location
- Rating number

Past Scans
- Type of chip
- Code
- Rating
- User

User
- ID
- Name
- email

Using Django and Expo

Architecture:

Will look into Expo libraries for converting images into text.
