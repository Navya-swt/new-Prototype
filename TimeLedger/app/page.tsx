import Planner from "@/components/Planner";
import { getState } from "@/lib/db";
import { dateKeyOf } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const state = await getState();
  return <Planner initialState={state} initialDate={dateKeyOf()} />;
}
