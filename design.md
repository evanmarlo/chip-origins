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
