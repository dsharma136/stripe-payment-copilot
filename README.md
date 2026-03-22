# PaymentScope

A prototype demonstrating how AI can transform Stripe’s payment failure data from **descriptive analytics** into **prescriptive intelligence** — surfacing issuer patterns, geography, and card mix so teams can act, not just report.

Built as part of my application to **Stripe’s APM program**.

## What’s inside

- **Next.js** (App Router), **TypeScript**, **Tailwind CSS**
- Deterministic **synthetic failure data** (demo-friendly patterns: Germany / Visa debit, recurring insufficient funds, BR/IN velocity, Amex `do_not_honor`, etc.)
- **Recharts** dashboards and a **mock AI diagnostic** (pre-generated markdown with a short delay — no API keys required)

## Deploy on Vercel

- No environment variables are required for the demo.
- `next.config.ts` is minimal — connect the repo and deploy.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project structure (high level)

- `src/app/page.tsx` — server page; builds static data once at build time
- `src/components/Dashboard.tsx` — client dashboard UI
- `src/data/syntheticPayments.ts` — seeded mock failure events
- `src/app/api/diagnose/route.ts` — returns the canned diagnostic (simulated delay)

---

Prototype by Dhruv Sharma.
