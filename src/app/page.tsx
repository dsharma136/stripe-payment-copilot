import { generateSyntheticData } from "@/data/syntheticPayments";
import { Dashboard } from "@/components/Dashboard";

/** Synthetic data is computed once at build time (static page) for fast loads. */
export const dynamic = "force-static";

export default function Page() {
  const failures = generateSyntheticData();
  return <Dashboard failures={failures} />;
}
