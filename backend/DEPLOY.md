# Deploying the backend on EC2

The frontend defaults to `http://<ec2-public-ip>:8000/api`, so gunicorn listens on port 8000.

## One-time setup
```bash
git clone https://github.com/evanmarlo/chip-origins && cd chip-origins/backend
python3 -m venv ~/myvenv && source ~/myvenv/bin/activate
pip install -r requirements.txt
cp .env.example .env && nano .env
```
In `.env` set:
- `SECRET_KEY` to a long random value: `python -c "import secrets; print(secrets.token_urlsafe(50))"`
- `DEBUG=False`
- `ALLOWED_HOSTS=<ec2-public-ip>,<domain if any>`
- `CORS_ALLOWED_ORIGINS=<where the Expo web app is served, e.g. https://chip-origins.expo.app>`
- `CORS_ALLOWED_ORIGIN_REGEXES=^https://chip-origins--[a-z0-9]+\.expo\.app$` (EAS Hosting preview deploys, whose address changes every deploy)

```bash
python manage.py migrate
python manage.py load_plants
python manage.py collectstatic --noinput
python manage.py createsuperuser        # optional, for /admin/
```

## Run it
Quick check: `gunicorn config.wsgi:application --bind 0.0.0.0:8000`

Keep it running (survives logout and reboot):
```bash
sudo cp deploy/chip-origins.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now chip-origins
sudo systemctl status chip-origins
```
**Open port 8000** in the instance's EC2 Security Group (inbound TCP 8000), or nothing outside the box can connect.

## Updating after a merge
```bash
cd ~/chip-origins && git pull
cd backend && source ~/myvenv/bin/activate
pip install -r requirements.txt && python manage.py migrate && python manage.py collectstatic --noinput
sudo systemctl restart chip-origins
```

## Port 80 (nginx)
nginx forwards port 80 to gunicorn, so the API also works on networks that block port 8000
(`http://<ec2-public-ip>/api/`). Port 8000 keeps working. Allow port 80 in the Security Group.
```bash
sudo apt-get install -y nginx
sudo cp deploy/nginx-chip-origins.conf /etc/nginx/sites-available/chip-origins
sudo ln -sf /etc/nginx/sites-available/chip-origins /etc/nginx/sites-enabled/chip-origins
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl reload nginx
```

## Smoke test
```bash
curl http://<ec2-public-ip>:8000/api/factories/
curl -X POST http://<ec2-public-ip>:8000/api/scans/ -H 'Content-Type: application/json' -d '{"code":"6462307xx"}'
```

## Later / optional
- `.env` and `db.sqlite3` are never committed; back up the database file.
- HTTPS: add a certificate to the nginx config and listen on port 443, then set `HTTPS=True`.
- Move to RDS by changing `DATABASES` in `settings.py` if SQLite is not enough.

## HTTPS for the API with a Cloudflare tunnel
The website on EAS Hosting is served over `https://`, and browsers block it from calling an `http://` API.
A Cloudflare quick tunnel gives Django a temporary `https://<random>.trycloudflare.com` address.

Install `cloudflared` on the EC2 instance (once):
```bash
curl -L https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-archive-keyring.gpg >/dev/null
echo "deb [signed-by=/usr/share/keyrings/cloudflare-archive-keyring.gpg] https://pkg.cloudflare.com/cloudflared $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt update && sudo apt install -y cloudflared
```

Server `.env` (once; then `sudo systemctl restart chip-origins`):
- `ALLOWED_HOSTS=localhost,127.0.0.1,.trycloudflare.com,<ec2-public-ip>` (the leading dot matches any tunnel address)
- `CORS_ALLOWED_ORIGINS=https://chip-origins.expo.app`
- `CORS_ALLOWED_ORIGIN_REGEXES=^https://chip-origins--[a-z0-9]+\.expo\.app$` (preview deploys)
- Leave `HTTPS` off: the tunnel reaches gunicorn over plain HTTP, and `HTTPS=True` would redirect forever.

Start the tunnel (gunicorn is already listening on port 8000 through the systemd service):
```bash
cloudflared tunnel --url http://localhost:8000
```
It prints the `https://<random>.trycloudflare.com` address. Keep it running (a second SSH session or `tmux`).
The address is new every time the tunnel starts, so the website has to be redeployed with it (below).

Check from your laptop: `curl https://<random>.trycloudflare.com/api/factories/`

## Frontend website (EAS Hosting)
The web version of the Expo app is hosted by EAS Hosting at `https://chip-origins.expo.app`
(Expo project `chip-origins`, ID in `frontend/app.json`). The API address is built into the site when it's
exported, from `EXPO_PUBLIC_API_URL`, so set it in `frontend/.env` first (see `frontend/.env.example`):
```bash
EXPO_PUBLIC_API_URL=https://<random>.trycloudflare.com/api
```
Then, from `frontend/`:
```bash
npx eas-cli@latest login      # once per machine, with an Expo account that's on the project
npm run deploy:web            # preview deploy: new https://chip-origins--<id>.expo.app URL each time
npm run deploy:web:prod       # production deploy: https://chip-origins.expo.app
```

## Demo day (EC2 normally stopped)
1. Start the instance and SSH in. Check `sudo systemctl status chip-origins` shows gunicorn running.
2. Run `cloudflared tunnel --url http://localhost:8000` and copy the `https://...trycloudflare.com` address.
3. On your laptop, put that address (plus `/api`) in `frontend/.env` and run `npm run deploy:web:prod` from `frontend/`.
4. Open `https://chip-origins.expo.app`. Stop the tunnel and the instance after the demo.
