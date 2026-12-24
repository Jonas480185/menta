import { redirect } from "next/navigation";
import { weekStartOf } from "@/domain/weekly-review";
import { todayInTimezone } from "@/lib/dates";
import { getServiceContext } from "@/server/auth/context";

/** Stable address for links that mean "this week". */
export default async function CurrentWeekPage() {
  const ctx = await getServiceContext();
  redirect(`/progress/week/${weekStartOf(todayInTimezone(ctx.timezone))}`);
}
