import { NextResponse } from "next/server";
import { verifyChain } from "@/lib/ledger";
import { getState } from "@/lib/db";

export const dynamic = "force-dynamic";

/** 校验整条哈希链，返回第一处断裂位置 */
export async function GET() {
  const state = await getState();
  const report = verifyChain(state.records);
  return NextResponse.json({
    ...report,
    head: state.records[state.records.length - 1]?.hash ?? null,
  });
}
