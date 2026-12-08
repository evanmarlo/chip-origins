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
- `CORS_ALLOWED_ORIGINS=<where the Expo web app is served, e.g. http://localhost:8081>`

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
