import type { DiagnosticSummary } from "@/lib/diagnosticSummary";

export const maxDuration = 30;

const HARDCODED_DIAGNOSTIC_MARKDOWN = `## Executive Summary

Your payment infrastructure is experiencing a significant uptick in decline rates, rising from 4.2% to 6.8% over the past 5 days. The primary driver is a sharp spike in Visa debit card failures originating from Germany, combined with elevated insufficient funds rates on recurring payments. Immediate action on these two fronts could recover an estimated $12,400/month in lost revenue.

## Key Findings

1. **Germany/Visa Debit Spike (+38% week-over-week):** Visa debit card declines in Germany surged from ~8% to ~45% over the past 7 days, concentrated on generic_decline codes. This pattern is consistent with an issuer-side fraud threshold adjustment — likely a major German issuer (e.g., Deutsche Bank or DKB) tightening automated fraud rules. This single segment accounts for 31% of your total decline increase.

2. **Recurring Payment Failures (12.4% insufficient_funds rate):** Your subscription payments have a significantly higher insufficient_funds rate than one-time payments (12.4% vs 3.1%). This suggests many customers have outdated payment methods or are being charged on suboptimal days relative to their cash flow cycles.

3. **Brazil & India Velocity Blocks:** Both markets show elevated card_velocity_exceeded declines (Brazil: 9.2%, India: 7.8%), indicating issuer-side transaction frequency limits are being triggered. This is common for international merchants processing high-volume micro-transactions in these regions.

4. **Amex Do-Not-Honor Concentration:** American Express cards account for only 11% of your volume but 24% of do_not_honor declines, suggesting Amex's risk models may be flagging your merchant category or transaction patterns.

## Recommended Actions

1. **Enable Network Tokens for German Visa transactions** — Network tokenization replaces raw card numbers with issuer-approved tokens, which typically bypass fraud threshold filters. Expected impact: 2-4% authorization rate improvement in the DE/Visa segment, recovering ~$5,200/month.

2. **Implement Smart Retry timing for recurring payments** — Schedule retries for insufficient_funds declines to align with common payroll deposit dates (1st, 15th, last day of month). Consider adding a 3-day grace period before hard-failing subscriptions. Expected recovery: ~$4,800/month.

3. **Reduce transaction velocity in BR/IN** — Batch or throttle payment attempts in Brazil and India to stay under issuer velocity limits. Alternatively, implement local payment methods (PIX for Brazil, UPI for India) which bypass card network velocity restrictions entirely.

4. **Review Amex merchant category code** — Contact Amex to verify your MCC is correctly assigned. An incorrect MCC can trigger elevated risk scoring. Also consider enabling Amex's Enhanced Authorization data sharing to improve approval rates.`;

const SIMULATED_DELAY_MS = 2000;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const summary = (body as { summary?: DiagnosticSummary }).summary;
  if (!summary || typeof summary !== "object") {
    return Response.json(
      { error: "Request body must include a `summary` object." },
      { status: 400 },
    );
  }

  await new Promise((resolve) => setTimeout(resolve, SIMULATED_DELAY_MS));

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(HARDCODED_DIAGNOSTIC_MARKDOWN));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
