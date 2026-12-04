import { NextResponse } from "next/server";
import { appendEntry, verifyChain } from "@/lib/ledger";
import { getState, updateState } from "@/lib/db";
import { dayStartMs } from "@/lib/time";
import type { Outcome } from "@/lib/types";

export const dynamic = "force-dynamic";

const OUTCOMES: Outcome[] = ["done", "partial", "missed"];

export async function GET() {
  const state = await getState();
  return NextResponse.json({ records: state.records, chain: verifyChain(state.records) });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  if (typeof body.blockId !== "string") {
    return NextResponse.json({ error: "缺少时间块" }, { status: 400 });
  }
  if (summary.length < 2) {
    return NextResponse.json({ error: "请写下这段时间具体完成了什么" }, { status: 400 });
  }
  if (summary.length > 600) {
    return NextResponse.json({ error: "记录请控制在 600 字内" }, { status: 400 });
  }
  const outcome = (body.outcome ?? "done") as Outcome;
  if (!OUTCOMES.includes(outcome)) {
    return NextResponse.json({ error: "完成情况取值非法" }, { status: 400 });
  }

  const result: { failure: { status: number; message: string } | null } = { failure: null };

  const state = await updateState((draft) => {
    const target = draft.blocks.find((block) => block.id === body.blockId);
    if (!target) {
      result.failure = { status: 404, message: "时间块不存在" };
      return draft;
    }
    if (target.status === "recorded") {
      result.failure = { status: 409, message: "这个时间块已经记过账了，账本不可重写" };
      return draft;
    }
    const endAt = dayStartMs(target.date) + target.start + target.durationMinutes * 60_000;
    if (endAt > Date.now() + 60_000) {
      result.failure = { status: 409, message: "这段时间还没结束，结束后才能记录结果" };
      return draft;
    }

    const actual = Number(body.actualMinutes);
    const actualMinutes = Number.isFinite(actual)
      ? Math.max(0, Math.min(600, Math.round(actual)))
      : target.durationMinutes;
    const reasons = Array.isArray(body.reasons)
      ? body.reasons.filter((reason): reason is string => typeof reason === "string").slice(0, 4)
      : [];
    const humanDone = typeof body.humanDone === "string" ? body.humanDone.trim().slice(0, 200) : undefined;
    const aiDone = typeof body.aiDone === "string" ? body.aiDone.trim().slice(0, 200) : undefined;

    const module = draft.modules.find((item) => item.id === target.moduleId);
    const entry = appendEntry(draft.records[draft.records.length - 1], {
      block: target,
      module,
      categoryId: module?.categoryId ?? "create",
      actualMinutes,
      outcome,
      summary,
      humanDone,
      aiDone,
      reasons,
      createdAt: Date.now(),
    });

    draft.records.push(entry);
    target.status = "recorded";
    target.recordId = entry.id;
    return draft;
  });

  if (result.failure) {
    return NextResponse.json({ error: result.failure.message }, { status: result.failure.status });
  }
  return NextResponse.json({ state, chain: verifyChain(state.records) });
}
