This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

Next.js on Vercel needs no extra framework config. The Next.js preset build command is `next build`, which would skip Prisma Client generation and the database migrations. [`vercel.json`](vercel.json) sets the build command to `npm run build`: `prisma migrate deploy`, then `prisma generate`, then `next build`. The generated client is gitignored, so it has to be created on every build.

The Prisma Postgres integration sets `DATABASE_URL` (direct, used by migrations) and `DATABASE_URL_POOLED` (used by the app, with `DATABASE_URL` as the fallback). A deploy creates the tables. Signup fails until that deploy finishes.

Production domains stay public when Deployment Protection is Standard Protection (preview URLs can still ask for a Vercel login). All Deployments protection puts a Vercel login in front of the production URL. Leave that off.
