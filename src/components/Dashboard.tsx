"use client";

import type { SyntheticPaymentFailure } from "@/data/syntheticPayments";
import {
  buildDashboardStats,
  formatUsd,
  type DashboardStats,
} from "@/lib/dashboardMetrics";
import { buildDiagnosticSummary } from "@/lib/diagnosticSummary";
import { getDeclineExplanation } from "@/lib/declineExplanations";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const ACCENT = "#635BFF";
const MUTED = "rgba(255, 255, 255, 0.5)";
const GRID = "rgba(255, 255, 255, 0.06)";
const POSITIVE = "#34D399";
const NEGATIVE = "#F87171";

const PIE_COLORS = [
  "#635BFF",
  "#00D4AA",
  "#FFB020",
  "#FF5C8A",
  "#7C3AED",
  "#38BDF8",
];

function ClientChart({
  height,
  children,
}: {
  height: number;
  children: ReactNode;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className="w-full min-w-0" style={{ height }}>
      {ready ? (
        children
      ) : (
        <div
          className="h-full w-full animate-pulse rounded-lg bg-white/[0.04]"
          aria-hidden
        />
      )}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 text-sm text-white/55" aria-live="polite">
      <span className="font-medium text-[#635BFF]">Analyzing patterns</span>
      <span className="inline-flex gap-0.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#635BFF]"
            style={{ animationDelay: `${i * 160}ms` }}
          />
        ))}
      </span>
    </div>
  );
}

const markdownComponents = {
  h1: (props: { children?: ReactNode }) => (
    <h3 className="mt-6 first:mt-0 text-lg font-semibold text-white">
      {props.children}
    </h3>
  ),
  h2: (props: { children?: ReactNode }) => (
    <h3 className="mt-6 first:mt-0 text-lg font-semibold text-white">
      {props.children}
    </h3>
  ),
  h3: (props: { children?: ReactNode }) => (
    <h4 className="mt-5 text-base font-semibold text-white/95">{props.children}</h4>
  ),
  p: (props: { children?: ReactNode }) => (
    <p className="mt-3 text-sm leading-relaxed text-white/75 first:mt-0">{props.children}</p>
  ),
  ul: (props: { children?: ReactNode }) => (
    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-white/75">{props.children}</ul>
  ),
  ol: (props: { children?: ReactNode }) => (
    <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-white/75">{props.children}</ol>
  ),
  li: (props: { children?: ReactNode }) => (
    <li className="leading-relaxed marker:text-[#635BFF]">{props.children}</li>
  ),
  strong: (props: { children?: ReactNode }) => (
    <strong className="font-semibold text-white">{props.children}</strong>
  ),
  a: (props: { href?: string; children?: ReactNode }) => (
    <a
      href={props.href}
      className="font-medium text-[#7C7DFF] underline decoration-white/20 underline-offset-2 hover:text-white"
      target="_blank"
      rel="noopener noreferrer"
    >
      {props.children}
    </a>
  ),
  pre: (props: { children?: ReactNode }) => (
    <pre className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/35 p-4 text-left text-xs leading-relaxed text-white/85">
      {props.children}
    </pre>
  ),
  code: (props: { children?: ReactNode; className?: string }) => {
    const inline = !props.className;
    return inline ? (
      <code className="rounded bg-white/10 px-1.5 py-0.5 text-[0.85em] text-emerald-200/95">
        {props.children}
      </code>
    ) : (
      <code className="font-mono text-[0.9em] text-white/90">{props.children}</code>
    );
  },
};

function StarSparkleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M12 2l1.2 5.2L18 8.5l-4.8 1.3L12 15l-1.2-5.2L6 8.5l4.8-1.3L12 2zM6 14l.8 2.8L9.5 18l-2.7 1.2L6 22l-.8-2.8L2.5 18l2.7-1.2L6 14zm12 0l.8 2.8 2.7 1.2-2.7 1.2-.8 2.8-.8-2.8-2.7-1.2 2.7-1.2.8-2.8z" />
    </svg>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { value?: number; name?: string; color?: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/10 bg-[#0f2d4d]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
      <p className="mb-1 font-medium text-white/90">{label}</p>
      {payload.map((p) => (
        <p key={String(p.name)} className="text-white/75">
          <span className="inline-block h-2 w-2 rounded-full align-middle mr-2" style={{ background: p.color }} />
          {p.name}: <span className="font-medium text-white">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

function DeclineReasonTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: { reason: string; label: string; count: number };
    value?: number;
  }>;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const explanation = getDeclineExplanation(row.reason);
  return (
    <div className="max-w-xs rounded-lg border border-white/10 bg-[#0f2d4d]/98 px-3 py-2.5 text-xs shadow-xl backdrop-blur-md">
      <p className="font-mono text-[11px] font-medium text-[#C4BFFF]">{row.reason}</p>
      <p className="mt-1.5 leading-relaxed text-white/80">{explanation}</p>
      <p className="mt-2 border-t border-white/10 pt-2 text-white/50">
        Count: <span className="font-medium tabular-nums text-white">{row.count}</span>
      </p>
    </div>
  );
}

function PaymentScopeMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="32" height="32" rx="8" fill="rgba(255,255,255,0.08)" />
      <path
        d="M8 22V10l4 6 4-8 4 6 4-6v12"
        stroke="#635BFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="9" r="2" fill="#00D4AA" />
    </svg>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  trend,
}: {
  title: string;
  value: string;
  subtitle?: string;
  trend?: { label: string; positive: boolean };
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03] p-5 shadow-[0_8px_32px_rgba(0,0,0,0.25)] backdrop-blur-md transition hover:border-white/[0.12]">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#635BFF]/[0.07] to-transparent opacity-0 transition group-hover:opacity-100" />
      <p className="text-xs font-medium uppercase tracking-wider text-white/45">
        {title}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-white tabular-nums">
        {value}
      </p>
      {subtitle ? (
        <p className="mt-1 text-sm text-white/40">{subtitle}</p>
      ) : null}
      {trend ? (
        <p
          className={`mt-3 inline-flex items-center gap-1.5 text-sm font-medium tabular-nums ${
            trend.positive ? "text-emerald-400" : "text-rose-400"
          }`}
        >
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: trend.positive ? POSITIVE : NEGATIVE }}
          />
          {trend.label}
        </p>
      ) : null}
    </div>
  );
}

export function Dashboard({ failures }: { failures: SyntheticPaymentFailure[] }) {
  const diagnosticSummary = useMemo(
    () => buildDiagnosticSummary(failures),
    [failures],
  );

  const stats: DashboardStats = useMemo(
    () => buildDashboardStats(failures),
    [failures],
  );

  const diagnosticSectionRef = useRef<HTMLElement>(null);

  const [diagnoseLoading, setDiagnoseLoading] = useState(false);
  const [diagnoseError, setDiagnoseError] = useState<string | null>(null);
  const [diagnoseMarkdown, setDiagnoseMarkdown] = useState("");
  const [diagnoseCompletedAt, setDiagnoseCompletedAt] = useState<string | null>(
    null,
  );

  const runDiagnose = useCallback(async () => {
    setDiagnoseLoading(true);
    setDiagnoseError(null);
    setDiagnoseMarkdown("");
    setDiagnoseCompletedAt(null);
    try {
      const res = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: diagnosticSummary }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        const msg =
          errJson && typeof errJson === "object" && "error" in errJson
            ? String((errJson as { error: string }).error)
            : await res.text();
        throw new Error(msg || `Request failed (${res.status})`);
      }
      if (!res.body) throw new Error("Empty response body.");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setDiagnoseMarkdown(acc);
      }
      setDiagnoseCompletedAt(new Date().toISOString());
    } catch (e) {
      setDiagnoseError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setDiagnoseLoading(false);
    }
  }, [diagnosticSummary]);

  useEffect(() => {
    if (!diagnoseCompletedAt) return;
    const el = diagnosticSectionRef.current;
    if (!el) return;
    const id = requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(id);
  }, [diagnoseCompletedAt]);

  const {
    totalFailures,
    totalUsdCents,
    overallDeclineRate,
    wowChangePp,
    topDecline,
    trend,
    declineReasons,
    brandSlices,
    geoRows,
  } = stats;

  const wowIsImprovement = wowChangePp <= 0;

  return (
    <div className="min-h-screen bg-[#0A2540] text-white">
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 80% 50% at 50% -20%, rgba(99,91,255,0.35), transparent), radial-gradient(ellipse 60% 40% at 100% 0%, rgba(0,212,170,0.12), transparent), radial-gradient(ellipse 50% 80% at 0% 100%, rgba(99,91,255,0.12), transparent)",
        }}
      />
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.06]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          mixBlendMode: "overlay",
        }}
      />
      <nav className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#0A2540]/85 backdrop-blur-md">
        <div className="relative mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8 lg:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-[#635BFF] shadow-inner">
              <PaymentScopeMark className="h-9 w-9" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold tracking-tight text-white">
                PaymentScope
              </p>
              <p className="truncate text-xs text-white/50">
                AI-Powered Payment Failure Intelligence
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-100/95">
            Prototype
          </span>
        </div>
      </nav>
      <div className="relative mx-auto max-w-[1360px] px-5 py-8 pb-12 sm:px-8 lg:px-10">
        <header className="mb-10 flex flex-col gap-2 border-b border-white/[0.06] pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#635BFF]">
              Dashboard
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Decline intelligence
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/50">
              Live snapshot of authorization failures across your stack — tuned
              for issuer patterns, geography, and card mix.
            </p>
          </div>
          <div className="mt-4 text-right sm:mt-0">
            <p className="text-xs text-white/35">Rolling window</p>
            <p className="text-sm font-medium text-white/70">Last 30 days</p>
          </div>
        </header>

        {/* Top stats */}
        <section className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Failed payments"
            value={totalFailures.toLocaleString()}
            subtitle={formatUsd(totalUsdCents) + " volume (est. USD)"}
          />
          <StatCard
            title="Overall decline rate"
            value={`${(overallDeclineRate * 100).toFixed(2)}%`}
            subtitle="Failed / attempted authorizations"
          />
          <StatCard
            title="WoW change (rate)"
            value={`${wowChangePp >= 0 ? "+" : ""}${wowChangePp.toFixed(2)} pp`}
            subtitle="Current vs prior 7 days"
            trend={{
              label: wowIsImprovement
                ? "Improving vs prior week"
                : "Elevated vs prior week",
              positive: wowIsImprovement,
            }}
          />
          <StatCard
            title="Top decline reason"
            value={topDecline.label}
            subtitle={`${topDecline.count.toLocaleString()} occurrences`}
          />
        </section>

        {/* Trend */}
        <section className="mb-10 rounded-xl border border-white/[0.08] bg-white/[0.03] p-6 shadow-[0_8px_40px_rgba(0,0,0,0.2)] backdrop-blur-md">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Daily failure volume
              </h2>
              <p className="text-sm text-white/45">
                Count of failed charges by day — note the recent uptick.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-white/40">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: ACCENT }}
              />
              Failures
            </div>
          </div>
          <ClientChart height={300}>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="failFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={ACCENT} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: MUTED, fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: GRID }}
                  interval={4}
                />
                <YAxis
                  tick={{ fill: MUTED, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={36}
                />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="failures"
                  name="Failures"
                  stroke={ACCENT}
                  strokeWidth={2}
                  fill="url(#failFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </ClientChart>
        </section>

        {/* Breakdown */}
        <section className="mb-10 grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-6 backdrop-blur-md">
            <h2 className="text-lg font-semibold text-white">Decline reasons</h2>
            <p className="mb-4 text-sm text-white/45">
              Distribution of network decline codes.
            </p>
            <ClientChart height={320}>
              <ResponsiveContainer width="100%" height={320}>
                <BarChart
                  layout="vertical"
                  data={declineReasons}
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid stroke={GRID} strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: MUTED, fontSize: 11 }}
                    axisLine={{ stroke: GRID }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={118}
                    tick={{ fill: MUTED, fontSize: 10 }}
                    tickFormatter={(v: string) =>
                      v.length > 18 ? v.slice(0, 16) + "…" : v
                    }
                  />
                  <Tooltip content={<DeclineReasonTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Bar dataKey="count" name="Count" radius={[0, 4, 4, 0]}>
                    {declineReasons.map((_, i) => (
                      <Cell
                        key={i}
                        fill={PIE_COLORS[i % PIE_COLORS.length]!}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ClientChart>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-6 backdrop-blur-md">
            <h2 className="text-lg font-semibold text-white">Card brand mix</h2>
            <p className="mb-2 text-sm text-white/45">
              Share of failures by card network.
            </p>
            <ClientChart height={320}>
              <ResponsiveContainer width="100%" height={320}>
                <PieChart>
                  <Pie
                    data={brandSlices}
                    dataKey="count"
                    nameKey="brand"
                    cx="50%"
                    cy="50%"
                    innerRadius={68}
                    outerRadius={96}
                    paddingAngle={2}
                    stroke="rgba(10,37,64,0.9)"
                    strokeWidth={2}
                  >
                    {brandSlices.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend
                    verticalAlign="middle"
                    align="right"
                    layout="vertical"
                    formatter={(value) => (
                      <span className="text-xs capitalize text-white/80">
                        {value}
                      </span>
                    )}
                  />
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </ClientChart>
          </div>
        </section>

        {/* Geo table */}
        <section className="mb-12 rounded-xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-md overflow-hidden">
          <div className="border-b border-white/[0.06] px-6 py-5">
            <h2 className="text-lg font-semibold text-white">
              Geographic heatmap
            </h2>
            <p className="text-sm text-white/45">
              Decline rates by country, sorted by severity. Rows highlighted when
              the rate jumped vs the prior week.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] bg-white/[0.02] text-xs font-semibold uppercase tracking-wider text-white/40">
                  <th className="px-6 py-3">Country</th>
                  <th className="px-4 py-3 text-right tabular-nums">Total attempts</th>
                  <th className="px-4 py-3 text-right tabular-nums">Failures</th>
                  <th className="px-4 py-3 text-right tabular-nums">Decline rate</th>
                  <th className="px-6 py-3 text-right tabular-nums">
                    WoW change (pp)
                  </th>
                </tr>
              </thead>
              <tbody>
                {geoRows.map((row) => (
                  <tr
                    key={row.code}
                    className={`border-b border-white/[0.04] transition hover:bg-white/[0.03] ${
                      row.highlight
                        ? "bg-rose-500/[0.07] ring-1 ring-inset ring-rose-400/20"
                        : ""
                    }`}
                  >
                    <td className="px-6 py-3.5">
                      <span className="font-medium text-white">{row.name}</span>
                      <span className="ml-2 text-xs text-white/35">{row.code}</span>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-white/75">
                      {row.attempts.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-white/90">
                      {row.failures.toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="tabular-nums font-medium text-white">
                        {(row.declineRate * 100).toFixed(2)}%
                      </span>
                    </td>
                    <td
                      className={`px-6 py-3.5 text-right font-medium tabular-nums ${
                        row.weekChangePp > 0.5
                          ? "text-rose-400"
                          : row.weekChangePp < -0.5
                            ? "text-emerald-400"
                            : "text-white/60"
                      }`}
                    >
                      {row.weekChangePp >= 0 ? "+" : ""}
                      {row.weekChangePp.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* AI CTA */}
        <section className="relative overflow-hidden rounded-2xl border border-[#635BFF]/25 bg-gradient-to-br from-[#635BFF]/[0.12] via-transparent to-[#00D4AA]/[0.06] px-6 py-12 text-center shadow-[0_24px_80px_rgba(0,0,0,0.35)] sm:px-12">
          <div className="pointer-events-none absolute -left-20 top-0 h-64 w-64 rounded-full bg-[#635BFF]/20 blur-3xl" />
          <div className="relative mx-auto max-w-lg">
            <div className="mb-4 flex justify-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-[#635BFF] shadow-inner">
                <StarSparkleIcon className="h-7 w-7" />
              </span>
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
              Turn this dashboard into a written diagnosis
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/50">
              Summarize spikes, segment by issuer and geography, and suggest next
              steps from your aggregated metrics.
            </p>
            <button
              type="button"
              onClick={runDiagnose}
              disabled={diagnoseLoading}
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-full bg-[#635BFF] px-8 py-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(99,91,255,0.45)] transition hover:bg-[#5851EA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#635BFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A2540] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <StarSparkleIcon className="h-4 w-4 opacity-90" />
              {diagnoseLoading ? "Generating…" : "Generate AI Diagnostic"}
            </button>
          </div>
        </section>

        {(diagnoseLoading || diagnoseError || diagnoseMarkdown) && (
          <section
            ref={diagnosticSectionRef}
            className="relative mx-auto mt-10 max-w-[900px] scroll-mt-28"
          >
            <div
              className="relative rounded-2xl p-[1px] shadow-[0_0_60px_rgba(99,91,255,0.18)]"
              style={{
                background:
                  "linear-gradient(135deg, rgba(99,91,255,0.85), rgba(0,212,170,0.35), rgba(99,91,255,0.35))",
              }}
            >
              <div className="rounded-[15px] bg-[#071a2e]/95 backdrop-blur-xl">
                <div className="border-b border-white/[0.06] px-6 py-4 sm:px-8">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        AI Diagnostic Brief
                      </span>
                      <span className="rounded-full border border-[#635BFF]/30 bg-[#635BFF]/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#C4BFFF]">
                        AI-POWERED
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      {diagnoseMarkdown && !diagnoseLoading ? (
                        <button
                          type="button"
                          onClick={runDiagnose}
                          className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/85 transition hover:border-white/25 hover:bg-white/[0.1]"
                        >
                          Regenerate
                        </button>
                      ) : null}
                      {diagnoseCompletedAt ? (
                        <time
                          className="text-xs tabular-nums text-white/40"
                          dateTime={diagnoseCompletedAt}
                        >
                          {new Date(diagnoseCompletedAt).toLocaleString(undefined, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </time>
                      ) : diagnoseLoading ? (
                        <span className="text-xs text-white/35">Generating…</span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="px-6 py-6 sm:px-8 sm:py-8">
                  {diagnoseLoading && !diagnoseMarkdown ? (
                    <div className="space-y-4">
                      <TypingIndicator />
                      <div className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-white/[0.06]">
                        <div className="h-full w-full animate-pulse rounded-full bg-gradient-to-r from-[#635BFF]/30 via-[#635BFF] to-[#635BFF]/30" />
                      </div>
                      <p className="text-xs text-white/35">
                        Analyzing aggregated decline metrics (no raw card data).
                      </p>
                    </div>
                  ) : null}
                  {diagnoseError ? (
                    <p className="text-sm text-rose-400">{diagnoseError}</p>
                  ) : null}
                  {diagnoseMarkdown ? (
                    <div className="max-w-none text-left">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={markdownComponents}
                      >
                        {diagnoseMarkdown}
                      </ReactMarkdown>
                      {diagnoseLoading ? (
                        <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-[#635BFF]" />
                      ) : null}
                      <p className="mt-8 border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-white/45">
                        This diagnostic was generated by AI analysis of
                        aggregated payment data.
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
      <footer className="border-t border-white/[0.06] bg-[#071a2e]/40 py-8 text-center text-sm text-white/45">
        <p>
          Built by{" "}
          <span className="text-white/75">Dhruv Sharma</span> — Prototype for Stripe
          APM Application.{" "}
          <a
            href="https://www.linkedin.com/in/dhruvvsharma1/"
            className="font-medium text-[#635BFF] transition hover:text-[#7C7DFF] hover:underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            LinkedIn
          </a>
        </p>
      </footer>
    </div>
  );
}
