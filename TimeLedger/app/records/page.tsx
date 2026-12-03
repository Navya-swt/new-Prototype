import RecordLog from "@/components/RecordLog";
import { getState } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function RecordsPage() {
  const state = await getState();
  return <RecordLog initialRecords={state.records} />;
}
