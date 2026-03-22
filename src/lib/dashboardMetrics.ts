import {
  DATA_ANCHOR_END_SEC,
  getDayOffsetFromCreated,
  type DeclineCode,
  type SyntheticPaymentFailure,
} from "@/data/syntheticPayments";

const METRICS_SEED = 0x64617368; // "dash" — deterministic fake attempts

function mulberry32(seed: number) {
  return function next() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fake payment volume so decline rate = failures / attempts. */
export function fakeAttemptsForFailures(
  failures: number,
  seedSalt: number,
): number {
  if (failures === 0) return 0;
  const next = mulberry32(METRICS_SEED + seedSalt);
  const targetRate = 0.02 + next() * 0.09; // 2–11%
  return Math.max(failures, Math.ceil(failures / targetRate));
}

export function amountToUsdCents(p: SyntheticPaymentFailure): number {
  const v = p.amount;
  if (p.currency === "usd") return v;
  if (p.currency === "eur") return Math.round(v * 1.08);
  return Math.round(v * 1.27);
}

export function formatUsd(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatDayLabel(dayOffset: number): string {
  const ms = (DATA_ANCHOR_END_SEC - dayOffset * 86400) * 1000;
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

const COUNTRY_NAMES: Record<string, string> = {
  US: "United States",
  DE: "Germany",
  GB: "United Kingdom",
  FR: "France",
  JP: "Japan",
  BR: "Brazil",
  IN: "India",
  CA: "Canada",
  AU: "Australia",
  MX: "Mexico",
};

export type TrendPoint = { label: string; failures: number; dayOffset: number };

export type DeclineReasonRow = { reason: DeclineCode; label: string; count: number };

export type BrandSlice = { brand: string; count: number };

export type GeoRow = {
  code: string;
  name: string;
  attempts: number;
  failures: number;
  declineRate: number;
  weekChangePp: number;
  highlight: boolean;
};

export type DashboardStats = {
  totalFailures: number;
  totalUsdCents: number;
  overallDeclineRate: number;
  wowChangePp: number;
  topDecline: { code: DeclineCode; label: string; count: number };
  trend: TrendPoint[];
  declineReasons: DeclineReasonRow[];
  brandSlices: BrandSlice[];
  geoRows: GeoRow[];
};

export function countryCodeHash(code: string): number {
  let h = 0;
  for (let i = 0; i < code.length; i++) {
    h = (h * 31 + code.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function buildDashboardStats(
  failures: SyntheticPaymentFailure[],
): DashboardStats {
  const totalFailures = failures.length;
  const totalUsdCents = failures.reduce((s, p) => s + amountToUsdCents(p), 0);

  const failuresByDay = new Array<number>(30).fill(0);
  const failuresCwByCountry: Record<string, number> = {};
  const failuresPwByCountry: Record<string, number> = {};

  for (const p of failures) {
    const d = getDayOffsetFromCreated(p.created);
    failuresByDay[d] = (failuresByDay[d] ?? 0) + 1;
    const c = p.card_country;
    if (d <= 6) failuresCwByCountry[c] = (failuresCwByCountry[c] ?? 0) + 1;
    if (d >= 7 && d <= 13) {
      failuresPwByCountry[c] = (failuresPwByCountry[c] ?? 0) + 1;
    }
  }

  let totalAttempts = 0;
  for (let d = 0; d < 30; d++) {
    totalAttempts += fakeAttemptsForFailures(failuresByDay[d] ?? 0, d * 7919);
  }
  const overallDeclineRate = totalAttempts > 0 ? totalFailures / totalAttempts : 0;

  let attCur = 0;
  let failCur = 0;
  let attPrev = 0;
  let failPrev = 0;
  for (let d = 0; d < 30; d++) {
    const f = failuresByDay[d] ?? 0;
    const a = fakeAttemptsForFailures(f, d * 7919);
    if (d <= 6) {
      failCur += f;
      attCur += a;
    } else if (d >= 7 && d <= 13) {
      failPrev += f;
      attPrev += a;
    }
  }
  const rateCur = attCur > 0 ? failCur / attCur : 0;
  const ratePrev = attPrev > 0 ? failPrev / attPrev : 0;
  const wowChangePp = (rateCur - ratePrev) * 100;

  const declineCounts = new Map<DeclineCode, number>();
  for (const p of failures) {
    declineCounts.set(
      p.decline_code,
      (declineCounts.get(p.decline_code) ?? 0) + 1,
    );
  }
  let topCode: DeclineCode = "generic_decline";
  let topCount = 0;
  for (const [code, n] of declineCounts) {
    if (n > topCount) {
      topCount = n;
      topCode = code;
    }
  }

  const trend: TrendPoint[] = [];
  for (let i = 0; i < 30; i++) {
    const dayOffset = 29 - i;
    trend.push({
      dayOffset,
      label: formatDayLabel(dayOffset),
      failures: failuresByDay[dayOffset] ?? 0,
    });
  }

  const declineReasons: DeclineReasonRow[] = [...declineCounts.entries()]
    .map(([reason, count]) => ({
      reason,
      count,
      label: reason.replace(/_/g, " "),
    }))
    .sort((a, b) => b.count - a.count);

  const brandCounts = new Map<string, number>();
  for (const p of failures) {
    brandCounts.set(p.card_brand, (brandCounts.get(p.card_brand) ?? 0) + 1);
  }
  const brandSlices: BrandSlice[] = [...brandCounts.entries()]
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => b.count - a.count);

  const codes = new Set<string>();
  for (const p of failures) codes.add(p.card_country);

  const geoRows: GeoRow[] = [];
  for (const code of codes) {
    const fTotal = failures.filter((p) => p.card_country === code).length;
    const attempts = fakeAttemptsForFailures(fTotal, countryCodeHash(code));
    const declineRate = attempts > 0 ? fTotal / attempts : 0;

    const fCw = failuresCwByCountry[code] ?? 0;
    const fPw = failuresPwByCountry[code] ?? 0;
    const aCw = fakeAttemptsForFailures(fCw, countryCodeHash(code) + 10_007);
    const aPw = fakeAttemptsForFailures(fPw, countryCodeHash(code) + 17_003);
    const rCw = aCw > 0 ? fCw / aCw : 0;
    const rPw = aPw > 0 ? fPw / aPw : 0;
    const weekChangePp = (rCw - rPw) * 100;

    const highlight = weekChangePp >= 1.25;

    geoRows.push({
      code,
      name: COUNTRY_NAMES[code] ?? code,
      attempts,
      failures: fTotal,
      declineRate,
      weekChangePp,
      highlight,
    });
  }

  geoRows.sort((a, b) => b.declineRate - a.declineRate);

  return {
    totalFailures,
    totalUsdCents,
    overallDeclineRate,
    wowChangePp,
    topDecline: {
      code: topCode,
      label: topCode.replace(/_/g, " "),
      count: topCount,
    },
    trend,
    declineReasons,
    brandSlices,
    geoRows,
  };
}
