import { ExpensesView } from "@/components/ExpensesView";
import { isMonth, monthWindow } from "@/lib/month";
import { todayLocal } from "@/lib/present";
import { requireUser } from "@/server/access";
import { listExpenses } from "@/server/queries";

export const dynamic = "force-dynamic";

/** /?month=YYYY-MM shows that month; without it, the current month on the person's device. */
export default async function Home({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const month = isMonth(params.month) ? params.month : null;
  const expenses = await listExpenses(me.id, monthWindow(month));
  return <ExpensesView expenses={expenses} month={month} image={me.image} serverToday={todayLocal()} />;
}
