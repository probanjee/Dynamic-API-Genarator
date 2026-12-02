# APIForge

APIForge is a visual API architecture workbench for designing REST endpoints and JSON schemas, configuring middleware, running automated security checks, testing mock payloads, and exporting OpenAPI 3.0 specifications alongside FastAPI and Express.js scaffolds.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 7, Tailwind CSS v4, Radix UI, Lucide icons, TanStack React Query, tRPC client
- **Backend**: Node.js, Express 4, tRPC v11, SuperJSON, Jose JWT sessions, Vercel serverless adapter (`api/index.ts`)
- **Database & Auth**: MongoDB (`mongodb` official Node.js driver) with scrypt password hashing and HTTP-only JWT session cookies

## Getting Started

### Prerequisites

- Node.js 20+
- `pnpm`
- A MongoDB connection string (`MONGODB_URI`)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and set your MongoDB URI and JWT secret:

```env
PORT=3000
NODE_ENV=development
JWT_SECRET=replace-with-a-long-random-secret
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=apiforge
```

### 3. Initialize MongoDB collections & indexes

```bash
pnpm run db:setup
```

### 4. Run development server

```bash
pnpm run dev
```

Open `http://localhost:3000/` in your browser. You can sign up for a MongoDB-backed account or click **Open demo workspace** to explore the workbench locally.

## Scripts

- `pnpm run dev` — Starts the Express + Vite development server
- `pnpm run build` — Builds the client into `dist/public` and bundles the server into `dist/index.js`
- `pnpm start` — Runs the compiled production server
- `pnpm run check` — Runs `tsc --noEmit`
- `pnpm test` — Runs the Vitest suite
