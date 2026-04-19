# eVote Frontend

React frontend for the AWS-backed online voting system.

## Features

- JWT login/register
- Role-aware dashboard
  - Admin: create elections, upload candidate images to S3, close elections
  - Voter: vote once for one candidate in ongoing elections
- Vote confirmation modal before final submit
- Closed elections show results to all users
- Responsive layout for desktop and mobile

## Environment

Create `.env` from `.env.example`:

```env
VITE_API_BASE_URL=http://localhost:4000
```

For production build on EC2, use `.env.production` from `.env.production.example`.
When using nginx reverse proxy (`/api` -> backend), keep `VITE_API_BASE_URL` empty.

## Run

```bash
npm install
npm run dev
```

Open app at `http://localhost:5173`.

## Backend dependency

Make sure backend is running at your configured API URL.

Default expected backend base:

- `http://localhost:4000`

Full EC2 deployment guide: [../DEPLOY_EC2.md](../DEPLOY_EC2.md)
