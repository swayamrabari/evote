# Deploy eVote on AWS EC2

This guide deploys:

- Backend API on `127.0.0.1:3000`
- Frontend static build via Nginx on port `80`
- Nginx reverse proxy from `/api/*` to backend

## 1. Create EC2 instance

- AMI: Ubuntu 22.04 LTS
- Instance type: t2.micro or above
- Security Group inbound:
  - `22` (SSH)
  - `80` (HTTP)
  - `443` (HTTPS, optional)

## 2. Install dependencies

```bash
sudo apt update
sudo apt install -y git nginx curl
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

## 3. Clone project

```bash
sudo mkdir -p /var/www
sudo chown -R $USER:$USER /var/www
git clone <YOUR_REPO_URL> /var/www/evote
cd /var/www/evote
```

## 4. Backend setup

```bash
cd /var/www/evote/backend
npm install
cp .env.example .env
nano .env
```

Required backend `.env` values:

- `JWT_SECRET`
- `ADMIN_EMAILS`
- table names and `S3_BUCKET`
- AWS credentials (or use `aws configure` on the EC2 instance)
- `CORS_ORIGINS` should include your frontend URL (for example `http://<EC2_PUBLIC_IP>`)

## 5. Frontend setup

```bash
cd /var/www/evote/frontend
npm install
cp .env.production.example .env.production
npm run build
```

With the provided setup, leave `VITE_API_BASE_URL` empty in `.env.production`.
Nginx proxies `/api` to backend, so frontend and backend work on one domain.

## 6. Start backend (choose one)

### Option A: systemd (recommended)

```bash
sudo cp /var/www/evote/deploy/ec2/evote-backend.service /etc/systemd/system/evote-backend.service
sudo systemctl daemon-reload
sudo systemctl enable evote-backend
sudo systemctl start evote-backend
sudo systemctl status evote-backend
```

### Option B: PM2

```bash
sudo npm install -g pm2
cd /var/www/evote/backend
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

## 7. Configure Nginx

```bash
sudo cp /var/www/evote/deploy/ec2/nginx-evote.conf /etc/nginx/sites-available/evote
sudo ln -s /etc/nginx/sites-available/evote /etc/nginx/sites-enabled/evote
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx
```

## 8. Verify

- API health: `http://<EC2_PUBLIC_IP>/health`
- Frontend app: `http://<EC2_PUBLIC_IP>/`

## 9. Update deployment later

```bash
cd /var/www/evote
git pull
cd backend && npm install
cd ../frontend && npm install && npm run build
sudo systemctl restart evote-backend
sudo systemctl restart nginx
```

## 10. Optional HTTPS

Use Certbot after DNS points to EC2:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx
```
