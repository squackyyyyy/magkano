import { ExpensesView } from "@/components/ExpensesView";
import { SetAccount } from "@/components/SetAccount";
import { isOwnerEmail } from "@/lib/owner";
import { isMonth, monthWindow } from "@/lib/month";
import { todayLocal } from "@/lib/present";
import { cleanTag } from "@/lib/tags";
import { requireUser } from "@/server/access";
import { listExpenses, listTagExpenses, listTags } from "@/server/queries";

export const dynamic = "force-dynamic";

/**
 * /?month=YYYY-MM shows that month; without it, the current month on the person's device.
 * /?tag=… shows everything with that tag, whatever the month.
 */
export default async function Home({ searchParams }: { searchParams: Promise<{ month?: string | string[]; tag?: string | string[] }> }) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const month = isMonth(params.month) ? params.month : null;
  const asked = typeof params.tag === "string" ? cleanTag(params.tag) : "";
  const [expenses, tags] = await Promise.all([asked ? listTagExpenses(me.id, asked) : listExpenses(me.id, monthWindow(month)), listTags(me.id)]);
  // The heading uses the tag's own spelling, not the address's.
  const tag = asked ? (expenses[0]?.tag ?? asked) : null;
  return (
    <>
      <SetAccount id={me.id} isOwner={isOwnerEmail(me.email)} />
      <ExpensesView expenses={expenses} tags={tags} month={month} tag={tag} image={me.image} serverToday={todayLocal()} />
    </>
  );
}
