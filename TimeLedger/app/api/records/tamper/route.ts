import { NextResponse } from "next/server";
import { verifyChain } from "@/lib/ledger";
import { updateState } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * 演示专用：把第 #1 条记录的结论改掉，但不重算哈希。
 * 用来现场证明"改历史 => 链校验立刻失败"。
 */
export async function POST() {
  let tampered = false;
  const state = await updateState((draft) => {
    const target = draft.records[0];
    if (!target) return draft;
    target.summary = `${target.summary}（现场演示：这条结论被人改过）`;
    tampered = true;
    return draft;
  });

  return NextResponse.json({
    tampered,
    state,
    chain: verifyChain(state.records),
  });
}
