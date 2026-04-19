# eVote Backend (AWS)

Express + JWT backend for online voting using:

- DynamoDB for users, elections, candidates, and votes
- S3 for candidate image storage

## 1. Environment

Create a `.env` file (copy from `.env.example`):

```env
PORT=4000
AWS_REGION=ap-south-1
JWT_SECRET=replace-with-a-strong-secret
JWT_EXPIRES_IN=7d

ADMIN_EMAILS=sd22.rsr@gmail.com

ELECTIONS_TABLE=evote-elections
CANDIDATES_TABLE=evote-candidates
VOTES_TABLE=evote-votes
USERS_TABLE=evote-users

S3_BUCKET=evote-candidate-images
```

Also configure AWS credentials for your machine (AWS CLI profile or environment variables).

For production EC2 deployment steps, see [../DEPLOY_EC2.md](../DEPLOY_EC2.md).

### AWS credentials setup (required)

Use one of the following options:

1. AWS CLI profile (recommended)

```bash
aws configure
```

Set:

- AWS Access Key ID
- AWS Secret Access Key
- Default region: `ap-south-1`

2. `.env` variables in backend

```env
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_SESSION_TOKEN=your_session_token_if_any
```

If credentials are missing, API calls that touch DynamoDB/S3 will fail with:
`AWS credentials are missing...`

For production CORS, set `CORS_ORIGINS` in `.env` (comma separated).

## 2. DynamoDB table schemas (required)

Create these tables in region `ap-south-1`:

### `evote-elections`

- Partition key: `electionId` (String)

### `evote-candidates`

- Partition key: `candidateId` (String)

### `evote-votes`

- Partition key: `voteId` (String)

### `evote-users`

- Partition key: `userId` (String)

Note:
This backend stores relational fields (`electionId`, `voterId`, `email`) as normal attributes and uses filtered scans for lookups. For larger scale production workloads, add GSIs for `email`, `electionId`, and `(electionId, voterId)` patterns.

## 3. S3 bucket

Create bucket:

- Name: `evote-candidate-images`
- Region: `ap-south-1`

Ensure IAM permissions for app credentials include:

- `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `Query`, `Scan`, `BatchWriteItem`
- `s3:PutObject`

## 4. Install and run

```bash
npm install
npm run dev
```

Optional credential check:

```bash
aws sts get-caller-identity
```

Health check:

- `GET /health`

## 5. Business rules implemented

- Admin email is hardcoded via `ADMIN_EMAILS`
- Admin can create elections and close elections
- Admin cannot vote
- Voter can vote once per election, for exactly one candidate
- Voting disabled after election close
- Results are only available after election close
- Both admin and voter can view closed election results

## 6. API endpoints

Base URL: `http://localhost:4000`

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me` (Bearer token)

Register/Login body:

```json
{
  "name": "User Name",
  "email": "user@example.com",
  "password": "secret123"
}
```

### Uploads (admin only)

- `POST /api/uploads/candidate-image`
  - form-data: `image` (file)
  - returns `imageUrl`

### Elections

- `GET /api/elections` (public, optional bearer for `hasVoted`)
- `GET /api/elections/:electionId` (public, optional bearer)
- `POST /api/elections` (admin only)
- `POST /api/elections/:electionId/vote` (voter only)
- `POST /api/elections/:electionId/close` (admin only)
- `GET /api/elections/:electionId/results` (available only after close)

Create election body:

```json
{
  "name": "College President Election",
  "description": "Vote for your president",
  "candidates": [
    {
      "name": "Candidate A",
      "imageUrl": "https://..."
    },
    {
      "name": "Candidate B",
      "imageUrl": "https://..."
    }
  ]
}
```

Vote body:

```json
{
  "candidateId": "candidate-uuid"
}
```

## 7. Notes for frontend

- Confirmation dialog for vote should be implemented in frontend before calling vote API
- Use `hasVoted` from election list/details to disable voting UI
- Show results UI only when election status is `closed`
