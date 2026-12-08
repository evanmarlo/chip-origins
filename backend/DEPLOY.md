# Putting Chip Origins online

## How it fits together

Our app has two parts that live in two different places:

```
  Website (frontend)                       API (backend)
  https://chip-origins.expo.app   ───▶   Django on our EC2 server
  hosted by Expo (EAS Hosting)             reached through a Cloudflare tunnel
  always online                            only online while we turn it on
```

- **The website** is hosted by Expo. It stays online even when the EC2 server is off.
  With the server off, the page loads and can read a code from a photo, but it can't
  look up factories, log in, or save ratings.
- **The API** is our Django server on EC2. We keep EC2 stopped to save money and start it for demos.
- **The tunnel** gives Django an `https://` address. The website is on `https://`, and browsers
  refuse to let an `https://` page talk to a plain `http://` server. The tunnel fixes that.
  Each time the tunnel starts it gets a **new random address**, so the website has to be
  updated with it (Part 3).

There are two jobs:
- **Server person:** the teammate with the EC2 instance (Parts 1 and 3A).
- **Website person:** anyone in the `evanmands-team` Expo account (Parts 2 and 3B).

---

## Part 1: Set up the server (server person, only once)

Do these steps on the EC2 instance (connect with SSH).

> **Server already set up before Dec 8?** You don't need all of Part 1. Just do this once:
> 1. Get the new CORS settings: `cd ~/chip-origins && git pull`
> 2. In `backend/.env`, change or add only these three lines (see step 2 below for what they mean).
>    Keep every other line, especially `SECRET_KEY` and `DB_PATH`. If you also reach Django by the
>    server's IP, keep that IP in `ALLOWED_HOSTS` too (ours: `3.147.37.109,localhost,...`).
>    ```
>    ALLOWED_HOSTS=localhost,127.0.0.1,.trycloudflare.com
>    CORS_ALLOWED_ORIGINS=https://chip-origins.expo.app,http://localhost:8081
>    CORS_ALLOWED_ORIGIN_REGEXES=^https://chip-origins--[a-z0-9]+\.expo\.app$
>    ```
> 3. Restart Django: `sudo systemctl restart chip-origins`
> 4. If `cloudflared --version` says "command not found", do step 5 below.
>
> Then go to Part 3.

### 0. Put your name on your commits
Commits made on the server show up on GitHub as "ubuntu" unless git knows who you are.
Run this once, with the email on your GitHub account, so your work is credited to you:
```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

### 1. Get the code and install Python packages
```bash
cd ~
git clone https://github.com/evanmarlo/chip-origins
cd chip-origins/backend
python3 -m venv ~/myvenv          # makes a private Python environment
source ~/myvenv/bin/activate      # turns it on (your prompt now starts with "(myvenv)")
pip install -r requirements.txt   # installs Django and friends
```
If you already have the repo, run `git pull` inside `~/chip-origins` instead of `git clone`.

### 2. Create the `.env` settings file
`.env` holds the server's private settings. It's never committed to GitHub.
```bash
cp .env.example .env
nano .env
```
On a **new** server, replace everything in it with this (keep each value on one line).
If `.env` already exists, don't replace it: edit only the lines that differ. Replacing it drops
`DB_PATH`, and Django then quietly switches to a new, empty database.
```
SECRET_KEY=paste-a-long-random-value-here
DEBUG=False
ALLOWED_HOSTS=localhost,127.0.0.1,.trycloudflare.com
CORS_ALLOWED_ORIGINS=https://chip-origins.expo.app,http://localhost:8081
CORS_ALLOWED_ORIGIN_REGEXES=^https://chip-origins--[a-z0-9]+\.expo\.app$
```
To make a `SECRET_KEY`, run this and paste what it prints:
```bash
python -c "import secrets; print(secrets.token_urlsafe(50))"
```
Save in nano with **Ctrl+O**, **Enter**, then exit with **Ctrl+X**.

What these mean:
| Setting | What it does |
|---|---|
| `SECRET_KEY` | Django uses it to sign login tokens. Keep it private. |
| `DEBUG=False` | Hides detailed error pages from the public. |
| `ALLOWED_HOSTS` | Addresses Django answers to. `.trycloudflare.com` (with the dot) covers every tunnel address. |
| `CORS_ALLOWED_ORIGINS` | Websites allowed to call our API: the hosted site, and Expo running on a laptop (`localhost:8081`). |
| `CORS_ALLOWED_ORIGIN_REGEXES` | Also allows Expo's preview copies of the site, whose addresses look like `chip-origins--abc123.expo.app`. |

### 3. Set up the database
```bash
python manage.py migrate                  # creates the database tables
python manage.py load_plants              # loads the factory list from plant_codes.csv
python manage.py collectstatic --noinput  # gathers files for the /admin/ pages
python manage.py createsuperuser          # optional: a login for /admin/
```

### 4. Keep Django running in the background
This makes Django start by itself whenever the server turns on, so on demo day you don't have to start it.
```bash
sudo cp deploy/chip-origins.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now chip-origins
sudo systemctl status chip-origins
```
You should see **active (running)** in green. Press **q** to get your prompt back.

The service file assumes the code is at `/home/ubuntu/chip-origins` and the Python environment
is at `/home/ubuntu/myvenv` (the paths from step 1). If yours are different, edit
`deploy/chip-origins.service` to match before copying it.

### 5. Install the Cloudflare tunnel tool
These are the commands from HW4:
```bash
curl -L https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-archive-keyring.gpg >/dev/null
echo "deb [signed-by=/usr/share/keyrings/cloudflare-archive-keyring.gpg] https://pkg.cloudflare.com/cloudflared $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt update
sudo apt install -y cloudflared
```

---

## Part 2: Set up your laptop to update the website (website person, only once)

You need Node.js and the code on your laptop.
```bash
cd chip-origins/frontend
npm install
npx eas-cli@latest login     # sign in to your Expo account
```
Your Expo account has to be a member of the **evanmands-team** account on expo.dev.
If it isn't, ask a teammate who owns it to invite you.

---

## Part 3: Demo day

### 3A. Server person
1. **Start the instance** in the AWS console (EC2 > Instances > select it > Instance state > Start).
2. **Connect with SSH.** Our instance has an Elastic IP, so its address stays `3.147.37.109`.
   (Without an Elastic IP, the public IP changes every time the instance starts.)
3. **Check Django is running:**
   ```bash
   sudo systemctl status chip-origins
   ```
   Look for **active (running)**. Press **q** to exit.
4. **Start the tunnel:**
   ```bash
   cloudflared tunnel --url http://localhost:8000
   ```
   After a few seconds it prints a box with an address like
   `https://some-random-words.trycloudflare.com`. **Leave this window open.**
   Closing it, or pressing Ctrl+C, stops the tunnel.
5. **Test it** by opening this in your browser:
   `https://some-random-words.trycloudflare.com/api/factories/`
   You should see the list of factories.
6. **Send the address to the website person** (for example in the Teams chat).

### 3B. Website person
1. In `frontend/`, create a file named `.env` (or edit it if it exists) with this one line,
   using the tunnel address plus `/api` at the end:
   ```
   EXPO_PUBLIC_API_URL=https://some-random-words.trycloudflare.com/api
   ```
   This file stays on your laptop. It's never committed.
2. Rebuild and upload the website:
   ```bash
   npm run deploy:web:prod
   ```
   It takes about a minute and ends with **Production URL https://chip-origins.expo.app**.
3. Open https://chip-origins.expo.app and try a code like `6462307xx`.
   It should show Vancouver, WA.

### After the demo
- Server person: press **Ctrl+C** in the tunnel window, then stop the instance in the AWS console.
- The website stays online. It just can't reach the API until the next time you do Part 3.

---

## When something goes wrong

On the website, press **F12** (or right-click > Inspect) and open the **Console** tab to see the error.

| What you see | What it means | Fix |
|---|---|---|
| Console says **Mixed Content** | The website was built with an `http://` address | Check `frontend/.env` has the `https://` tunnel address, then run `npm run deploy:web:prod` again |
| Console says **blocked by CORS policy** | Django doesn't allow the website's address | Check `CORS_ALLOWED_ORIGINS` in the server's `.env`, then restart Django (below) |
| `/api/factories/` shows **Bad Request (400)** | Django doesn't accept the tunnel address | Check `ALLOWED_HOSTS` has `.trycloudflare.com` (with the dot), then restart Django |
| Website worked, then stopped | The tunnel was closed or the instance stopped | Do Part 3 again. The tunnel address will be new, so redeploy the website too |
| Tunnel shows **502 Bad Gateway** | The tunnel is up but Django isn't running | Run `sudo systemctl status chip-origins`. If it isn't running, see the logs below |
| `deploy:web:prod` says not logged in or no permission | Your Expo account can't access the project | Run `npx eas-cli@latest login`, and ask to be added to `evanmands-team` |

Useful server commands:
```bash
sudo systemctl restart chip-origins      # restart Django (needed after editing .env)
sudo journalctl -u chip-origins -n 50    # show Django's last 50 log lines
```

---

## Updating the server after code changes
When new backend code is merged on GitHub:
```bash
cd ~/chip-origins && git pull
cd backend && source ~/myvenv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py collectstatic --noinput
sudo systemctl restart chip-origins
```
When frontend code changes, the website person runs `npm run deploy:web:prod` again.

---

## Optional extras (not needed for the demo)
- **Preview copies of the website:** `npm run deploy:web` uploads a test copy at a new
  `https://chip-origins--<id>.expo.app` address, without changing the main site.
- **Reaching Django by IP without the tunnel:** open port 8000 in the instance's Security Group
  (inbound TCP 8000), then use `http://<ec2-public-ip>:8000/api/`. This only works from Expo
  running on a laptop or phone, not from the hosted `https://` website.
- **nginx on port 80:** `deploy/nginx-chip-origins.conf` lets Django answer on port 80 for networks
  that block port 8000. Setup steps are in the comments at the top of that file. The tunnel doesn't need it.
- **Backups:** the database is the file named by `DB_PATH` in `backend/.env`. On our server that's
  `~/chip-origins-data/db.sqlite3` (without `DB_PATH` it would be `backend/db.sqlite3`).
  It isn't on GitHub, so copy it somewhere safe.
