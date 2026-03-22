/** Fixed clock so data is identical across renders and environments. */
export const DATA_ANCHOR_END_SEC = Math.floor(
  Date.UTC(2026, 2, 21, 23, 59, 59) / 1000,
);

/** Map `created` unix seconds to day bucket 0 (newest) … 29 (oldest) in the 30-day window. */
export function getDayOffsetFromCreated(created: number): number {
  const raw = Math.floor((DATA_ANCHOR_END_SEC - created) / 86400);
  return Math.max(0, Math.min(29, raw));
}

const SYNTHETIC_DATA_SEED = 0x737472_7065; // "strpe" — stable default seed

const DECLINE_CODES = [
  "generic_decline",
  "insufficient_funds",
  "lost_card",
  "stolen_card",
  "expired_card",
  "incorrect_cvc",
  "processing_error",
  "do_not_honor",
  "card_velocity_exceeded",
  "fraudulent",
] as const;

export type DeclineCode = (typeof DECLINE_CODES)[number];

export type CardBrand = "visa" | "mastercard" | "amex" | "discover";
export type CardType = "debit" | "credit" | "prepaid";
export type Currency = "usd" | "eur" | "gbp";
export type RiskLevel = "normal" | "elevated" | "highest";

export type SyntheticPaymentFailure = {
  id: string;
  created: number;
  amount: number;
  currency: Currency;
  status: "failed";
  decline_code: DeclineCode;
  card_brand: CardBrand;
  card_type: CardType;
  card_country: string;
  network_decline_code: string;
  risk_level: RiskLevel;
  is_recurring: boolean;
  customer_id: string;
};

const CARD_COUNTRIES = [
  "US",
  "DE",
  "GB",
  "FR",
  "JP",
  "BR",
  "IN",
  "CA",
  "AU",
  "MX",
] as const;

const NETWORK_CODES_BY_DECLINE: Record<DeclineCode, readonly string[]> = {
  generic_decline: ["05", "N7", "82", "59", "62"],
  insufficient_funds: ["51", "61", "R0", "R1"],
  lost_card: ["41", "43", "2000"],
  stolen_card: ["43", "200", "181"],
  expired_card: ["54", "82", "N7"],
  incorrect_cvc: ["63", "N7", "82"],
  processing_error: ["91", "96", "78"],
  do_not_honor: ["05", "57", "59", "62"],
  card_velocity_exceeded: ["65", "R0", "62"],
  fraudulent: ["59", "63", "78"],
};

const BRANDS: readonly CardBrand[] = [
  "visa",
  "mastercard",
  "amex",
  "discover",
];

function mulberry32(seed: number) {
  return function next() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInt(next: () => number, min: number, max: number) {
  return min + Math.floor(next() * (max - min + 1));
}

function pick<T>(next: () => number, arr: readonly T[]): T {
  return arr[Math.floor(next() * arr.length)]!;
}

function weightedPick<T extends string>(
  next: () => number,
  entries: readonly { value: T; weight: number }[],
): T {
  const total = entries.reduce((s, e) => s + e.weight, 0);
  let r = next() * total;
  for (const e of entries) {
    r -= e.weight;
    if (r <= 0) return e.value;
  }
  return entries[entries.length - 1]!.value;
}

function randomAlnum(next: () => number, len: number) {
  const chars =
    "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[randomInt(next, 0, chars.length - 1)]!;
  return s;
}

/** Day offset 0 = newest day in the 30-day window (same calendar day as anchor). */
function pickDayOffsetWithUptick(next: () => number): number {
  let total = 0;
  const weights: number[] = [];
  for (let d = 0; d < 30; d++) {
    const w = d < 5 ? 4 : 1;
    weights.push(w);
    total += w;
  }
  let r = next() * total;
  for (let d = 0; d < 30; d++) {
    r -= weights[d]!;
    if (r <= 0) return d;
  }
  return 29;
}

function shuffleInPlace<T>(arr: T[], rand: () => number) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
}

function createdTimestampForDay(next: () => number, dayOffset: number): number {
  const dayStart = DATA_ANCHOR_END_SEC - (dayOffset + 1) * 86400 + 1;
  const dayEnd = DATA_ANCHOR_END_SEC - dayOffset * 86400;
  return randomInt(next, dayStart, dayEnd);
}

function buildCustomerPool(next: () => number, size: number): string[] {
  const pool: string[] = [];
  for (let i = 0; i < size; i++) {
    pool.push(`cus_${randomAlnum(next, 14)}`);
  }
  return pool;
}

/** Skewed index so some customers appear in many failures. */
function pickCustomerIndex(next: () => number, poolSize: number): number {
  const u = next();
  const bias = u * u;
  return Math.min(poolSize - 1, Math.floor(bias * poolSize));
}

function assignDeclineCode(
  next: () => number,
  brand: CardBrand,
  country: string,
  isRecurring: boolean,
): DeclineCode {
  if (next() < 0.4) {
    return "generic_decline";
  }

  const nonGeneric = DECLINE_CODES.filter((c) => c !== "generic_decline");

  const base: Record<string, number> = {
    insufficient_funds: 1.15,
    lost_card: 0.35,
    stolen_card: 0.35,
    expired_card: 0.55,
    incorrect_cvc: 0.7,
    processing_error: 0.45,
    do_not_honor: brand === "amex" ? 1.35 : 0.55,
    card_velocity_exceeded:
      country === "BR" || country === "IN" ? 2.4 : 0.45,
    fraudulent: 0.5,
  };

  if (isRecurring) {
    base.insufficient_funds = (base.insufficient_funds ?? 0) * 2.35;
  }

  const entries = nonGeneric.map((value) => ({
    value,
    weight: base[value] ?? 1,
  }));

  return weightedPick(next, entries);
}

function assignRiskLevel(next: () => number, decline: DeclineCode): RiskLevel {
  if (decline === "fraudulent" || decline === "stolen_card") {
    return next() < 0.55 ? "highest" : next() < 0.5 ? "elevated" : "normal";
  }
  if (decline === "card_velocity_exceeded" || decline === "do_not_honor") {
    return weightedPick(next, [
      { value: "normal", weight: 1 },
      { value: "elevated", weight: 1.1 },
      { value: "highest", weight: 0.35 },
    ]);
  }
  return weightedPick(next, [
    { value: "normal", weight: 2.2 },
    { value: "elevated", weight: 0.75 },
    { value: "highest", weight: 0.15 },
  ]);
}

function networkCodeFor(
  next: () => number,
  decline: DeclineCode,
): string {
  const list = NETWORK_CODES_BY_DECLINE[decline];
  return pick(next, list);
}

function currencyForCountry(next: () => number, country: string): Currency {
  if (country === "DE" || country === "FR") {
    return next() < 0.72 ? "eur" : next() < 0.85 ? "usd" : "gbp";
  }
  if (country === "GB") {
    return next() < 0.78 ? "gbp" : next() < 0.92 ? "usd" : "eur";
  }
  return weightedPick(next, [
    { value: "usd", weight: 2.4 },
    { value: "eur", weight: 0.55 },
    { value: "gbp", weight: 0.35 },
  ]);
}

const COUNT = 2000;
const CUSTOMER_POOL_SIZE = 200;

/**
 * Deterministic mock Stripe payment **failure** rows for analytics / copilot demos.
 * Uses {@link SYNTHETIC_DATA_SEED} so output is stable across renders.
 */
export function generateSyntheticData(): SyntheticPaymentFailure[] {
  const next = mulberry32(SYNTHETIC_DATA_SEED);
  const customers = buildCustomerPool(next, CUSTOMER_POOL_SIZE);

  type Draft = Omit<
    SyntheticPaymentFailure,
    "decline_code" | "network_decline_code" | "risk_level" | "currency"
  > & { dayOffset: number };

  const drafts: Draft[] = [];

  for (let i = 0; i < COUNT; i++) {
    const dayOffset = pickDayOffsetWithUptick(next);

    const isRecurring = next() < 0.3;
    const customer_id = customers[pickCustomerIndex(next, CUSTOMER_POOL_SIZE)]!;

    const card_brand = pick(next, BRANDS);
    const card_type = weightedPick(next, [
      { value: "debit", weight: 1.1 },
      { value: "credit", weight: 1.35 },
      { value: "prepaid", weight: 0.35 },
    ]);
    const card_country = pick(next, CARD_COUNTRIES);

    const created = createdTimestampForDay(next, dayOffset);

    drafts.push({
      id: `pi_${randomAlnum(next, 24)}`,
      created,
      amount: randomInt(next, 500, 50_000),
      status: "failed",
      card_brand,
      card_type,
      card_country,
      is_recurring: isRecurring,
      customer_id,
      dayOffset,
    });
  }

  const weekly = drafts.filter((d) => d.dayOffset <= 6);
  const visaDebitDeInWeek = Math.round(weekly.length * 0.45);
  shuffleInPlace(weekly, next);
  for (let i = 0; i < visaDebitDeInWeek; i++) {
    const d = weekly[i]!;
    d.card_brand = "visa";
    d.card_type = "debit";
    d.card_country = "DE";
  }

  const result: SyntheticPaymentFailure[] = drafts.map((d) => {
    const decline_code = assignDeclineCode(
      next,
      d.card_brand,
      d.card_country,
      d.is_recurring,
    );
    const risk_level = assignRiskLevel(next, decline_code);
    const network_decline_code = networkCodeFor(next, decline_code);
    const currency = currencyForCountry(next, d.card_country);

    const { dayOffset, ...rest } = d;
    void dayOffset;
    return {
      ...rest,
      currency,
      decline_code,
      network_decline_code,
      risk_level,
    };
  });

  result.sort((a, b) => b.created - a.created);
  return result;
}
