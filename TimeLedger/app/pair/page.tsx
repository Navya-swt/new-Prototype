import PairBoard from "@/components/PairBoard";
import { getState } from "@/lib/db";
import { dateKeyOf } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function PairPage() {
  const state = await getState();
  return <PairBoard initialState={state} initialDate={dateKeyOf()} />;
}
