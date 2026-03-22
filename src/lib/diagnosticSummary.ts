import {
  DATA_ANCHOR_END_SEC,
  getDayOffsetFromCreated,
  type SyntheticPaymentFailure,
} from "@/data/syntheticPayments";
import {
  buildDashboardStats,
  fakeAttemptsForFailures,
} from "@/lib/dashboardMetrics";

export type DiagnosticSummary = {
  meta: {
    generatedAtIso: string;
    windowDays: number;
    anchorDateUtc: string;
  };
  totals: {
    failureCount: number;
    estimatedVolumeUsd: number;
    overallDeclineRate: number;
    totalEstimatedAttempts: number;
  };
  weekOverWeek: {
    current7d: { failures: number; estimatedAttempts: number; declineRate: number };
    prior7d: { failures: number; estimatedAttempts: number; declineRate: number };
    deltaDeclineRatePp: number;
  };
  failureCountsByDeclineReason: Record<string, number>;
  failureCountsByCardBrand: Record<string, number>;
  failureCountsByCardType: Record<string, number>;
  byCountry: Array<{
    countryCode: string;
    countryName: string;
    failures: number;
    estimatedAttempts: number;
    modeledDeclineRateOverall: number;
    weekOverWeekChangeInDeclineRatePp: number;
  }>;
  dailyFailures: Array<{ dateLabel: string; dayOffset: number; failures: number }>;
  recurringVsOneTime: {
    recurringFailureCount: number;
    oneTimeFailureCount: number;
    recurringShareOfFailures: number;
    insufficientFundsWhenRecurring: number;
    insufficientFundsWhenOneTime: number;
    insufficientFundsRateWhenRecurring: number;
    insufficientFundsRateWhenOneTime: number;
  };
  patternSignals: {
    germanyVisaDebitFailuresLast7Days: number;
    germanyVisaDebitFailuresDays7to29: number;
    germanyVisaDebitShareOfFailuresInLast7Days: number;
    cardVelocityExceededBrazil: number;
    cardVelocityExceededIndia: number;
    cardVelocityExceededOtherCountries: number;
    genericDeclineCount: number;
    genericDeclineShare: number;
    amexDoNotHonorCount: number;
    nonAmexDoNotHonorCount: number;
    failuresLast5Days: number;
    failuresPrior25Days: number;
    last5DayShareOfAllFailures: number;
  };
};

function emptyDeclineRecord(): Record<string, number> {
  return {
    generic_decline: 0,
    insufficient_funds: 0,
    lost_card: 0,
    stolen_card: 0,
    expired_card: 0,
    incorrect_cvc: 0,
    processing_error: 0,
    do_not_honor: 0,
    card_velocity_exceeded: 0,
    fraudulent: 0,
  };
}

export function buildDiagnosticSummary(
  failures: SyntheticPaymentFailure[],
): DiagnosticSummary {
  const stats = buildDashboardStats(failures);

  let totalAttempts = 0;
  const failuresByDay = new Array<number>(30).fill(0);
  for (const p of failures) {
    const d = getDayOffsetFromCreated(p.created);
    failuresByDay[d] += 1;
  }
  for (let d = 0; d < 30; d++) {
    totalAttempts += fakeAttemptsForFailures(failuresByDay[d] ?? 0, d * 7919);
  }

  let failCur = 0;
  let failPrev = 0;
  let attCur = 0;
  let attPrev = 0;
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

  const declineBy: Record<string, number> = emptyDeclineRecord();
  const brandBy: Record<string, number> = {};
  const typeBy: Record<string, number> = {};

  let recurringFails = 0;
  let oneTimeFails = 0;
  let ifRecurring = 0;
  let ifOneTime = 0;

  let gvdLast7 = 0;
  let gvdOlder = 0;
  let failsLast7 = 0;

  let velBr = 0;
  let velIn = 0;
  let velOther = 0;

  let amexDnh = 0;
  let otherDnh = 0;

  let last5 = 0;
  let prior25 = 0;

  for (const p of failures) {
    const d = getDayOffsetFromCreated(p.created);
    declineBy[p.decline_code] = (declineBy[p.decline_code] ?? 0) + 1;
    brandBy[p.card_brand] = (brandBy[p.card_brand] ?? 0) + 1;
    typeBy[p.card_type] = (typeBy[p.card_type] ?? 0) + 1;

    if (p.is_recurring) {
      recurringFails += 1;
      if (p.decline_code === "insufficient_funds") ifRecurring += 1;
    } else {
      oneTimeFails += 1;
      if (p.decline_code === "insufficient_funds") ifOneTime += 1;
    }

    const gvd =
      p.card_country === "DE" &&
      p.card_brand === "visa" &&
      p.card_type === "debit";
    if (gvd) {
      if (d <= 6) gvdLast7 += 1;
      else gvdOlder += 1;
    }

    if (d <= 6) failsLast7 += 1;

    if (p.decline_code === "card_velocity_exceeded") {
      if (p.card_country === "BR") velBr += 1;
      else if (p.card_country === "IN") velIn += 1;
      else velOther += 1;
    }

    if (p.decline_code === "do_not_honor") {
      if (p.card_brand === "amex") amexDnh += 1;
      else otherDnh += 1;
    }

    if (d < 5) last5 += 1;
    else prior25 += 1;
  }

  const n = failures.length || 1;
  const genericCount = declineBy.generic_decline ?? 0;

  return {
    meta: {
      generatedAtIso: new Date().toISOString(),
      windowDays: 30,
      anchorDateUtc: new Date(DATA_ANCHOR_END_SEC * 1000).toISOString(),
    },
    totals: {
      failureCount: stats.totalFailures,
      estimatedVolumeUsd: stats.totalUsdCents / 100,
      overallDeclineRate: stats.overallDeclineRate,
      totalEstimatedAttempts: totalAttempts,
    },
    weekOverWeek: {
      current7d: {
        failures: failCur,
        estimatedAttempts: attCur,
        declineRate: attCur > 0 ? failCur / attCur : 0,
      },
      prior7d: {
        failures: failPrev,
        estimatedAttempts: attPrev,
        declineRate: attPrev > 0 ? failPrev / attPrev : 0,
      },
      deltaDeclineRatePp: stats.wowChangePp,
    },
    failureCountsByDeclineReason: declineBy,
    failureCountsByCardBrand: brandBy,
    failureCountsByCardType: typeBy,
    byCountry: stats.geoRows.map((r) => ({
      countryCode: r.code,
      countryName: r.name,
      failures: r.failures,
      estimatedAttempts: r.attempts,
      modeledDeclineRateOverall: r.declineRate,
      weekOverWeekChangeInDeclineRatePp: r.weekChangePp,
    })),
    dailyFailures: stats.trend.map((t) => ({
      dateLabel: t.label,
      dayOffset: t.dayOffset,
      failures: t.failures,
    })),
    recurringVsOneTime: {
      recurringFailureCount: recurringFails,
      oneTimeFailureCount: oneTimeFails,
      recurringShareOfFailures: recurringFails / n,
      insufficientFundsWhenRecurring: ifRecurring,
      insufficientFundsWhenOneTime: ifOneTime,
      insufficientFundsRateWhenRecurring:
        recurringFails > 0 ? ifRecurring / recurringFails : 0,
      insufficientFundsRateWhenOneTime:
        oneTimeFails > 0 ? ifOneTime / oneTimeFails : 0,
    },
    patternSignals: {
      germanyVisaDebitFailuresLast7Days: gvdLast7,
      germanyVisaDebitFailuresDays7to29: gvdOlder,
      germanyVisaDebitShareOfFailuresInLast7Days:
        failsLast7 > 0 ? gvdLast7 / failsLast7 : 0,
      cardVelocityExceededBrazil: velBr,
      cardVelocityExceededIndia: velIn,
      cardVelocityExceededOtherCountries: velOther,
      genericDeclineCount: genericCount,
      genericDeclineShare: genericCount / n,
      amexDoNotHonorCount: amexDnh,
      nonAmexDoNotHonorCount: otherDnh,
      failuresLast5Days: last5,
      failuresPrior25Days: prior25,
      last5DayShareOfAllFailures: last5 / n,
    },
  };
}
