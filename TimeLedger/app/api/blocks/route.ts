import { NextResponse } from "next/server";
import { updateState } from "@/lib/db";
import { uid } from "@/lib/steps";
import {
  DAY_END_MINUTE,
  DAY_START_MINUTE,
  MIN_BLOCK_MINUTES,
  clamp,
  dateKeyOf,
  snapMinutes,
} from "@/lib/time";
import type { AiStep, Block, Collaboration, StepStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const STEP_STATUS: StepStatus[] = ["queued", "running", "done"];

function text(value: unknown, limit = 200): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function sanitizeStep(input: unknown): AiStep | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const name = text(raw.name, 60);
  if (!name) return null;
  const status = STEP_STATUS.includes(raw.status as StepStatus) ? (raw.status as StepStatus) : "queued";
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 80) : uid("step"),
    name,
    tool: text(raw.tool, 40) || "run",
    status,
    startedAt: typeof raw.startedAt === "number" ? raw.startedAt : undefined,
    endedAt: typeof raw.endedAt === "number" ? raw.endedAt : undefined,
  };
}

export function sanitizeCollaboration(input: unknown): Collaboration | null {
  if (input === null) return null;
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const steps = Array.isArray(raw.steps)
    ? raw.steps.slice(0, 30).map(sanitizeStep).filter((step): step is AiStep => Boolean(step))
    : [];
  const humanTask = text(raw.humanTask);
  const aiTask = text(raw.aiTask);
  if (!humanTask && !aiTask && steps.length === 0) return null;
  return {
    humanTask,
    humanOutput: text(raw.humanOutput),
    aiTask,
    steps,
  };
}

function sanitizeStart(start: unknown, duration: number): number {
  const minutes = Number(start) / 60_000;
  const clamped = clamp(snapMinutes(minutes), DAY_START_MINUTE, DAY_END_MINUTE - duration);
  return Math.round(clamped) * 60_000;
}

function sanitizeDuration(value: unknown, moduleDefault: number): number {
  const raw = Number(value);
  const base = Number.isFinite(raw) && raw > 0 ? raw : moduleDefault;
  const snapped = Math.max(MIN_BLOCK_MINUTES, snapMinutes(base));
  return Math.min(snapped, DAY_END_MINUTE - DAY_START_MINUTE);
}

function sanitizeRemind(value: unknown): number {
  const raw = Number(value);
  if (!Number.isFinite(raw)) return 15;
  return Math.round(clamp(raw, 0, 120));
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const result: { failure: { status: number; message: string } | null; created?: Block } = {
    failure: null,
  };

  const state = await updateState((draft) => {
    const module = draft.modules.find((item) => item.id === body.moduleId);
    if (!module) {
      result.failure = { status: 400, message: "模块不存在" };
      return draft;
    }
    const duration = sanitizeDuration(body.durationMinutes, module.defaultMinutes);
    const date = typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : dateKeyOf();

    const created: Block = {
      id: uid("blk"),
      date,
      moduleId: module.id,
      title: text(body.title, 80) || module.name,
      start: sanitizeStart(body.start, duration),
      durationMinutes: duration,
      status: "planned",
      remindBefore: sanitizeRemind(body.remindBefore),
      createdAt: Date.now(),
    };
    const collaboration = sanitizeCollaboration(body.collaboration);
    if (collaboration) created.collaboration = collaboration;

    draft.blocks.push(created);
    result.created = created;
    return draft;
  });

  if (result.failure) {
    return NextResponse.json({ error: result.failure.message }, { status: result.failure.status });
  }
  return NextResponse.json({ state, block: result.created });
}

export async function PATCH(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }
  if (typeof body.id !== "string") {
    return NextResponse.json({ error: "缺少块 id" }, { status: 400 });
  }

  const result: { failure: { status: number; message: string } | null } = { failure: null };

  const state = await updateState((draft) => {
    const target = draft.blocks.find((item) => item.id === body.id);
    if (!target) {
      result.failure = { status: 404, message: "时间块不存在" };
      return draft;
    }
    if (target.status === "recorded") {
      result.failure = { status: 409, message: "已记账的时间块不可修改" };
      return draft;
    }
    if (body.durationMinutes !== undefined) {
      target.durationMinutes = sanitizeDuration(body.durationMinutes, target.durationMinutes);
    }
    if (body.start !== undefined) {
      target.start = sanitizeStart(body.start, target.durationMinutes);
    }
    if (body.title !== undefined) {
      target.title = text(body.title, 80) || target.title;
    }
    if (body.remindBefore !== undefined) {
      target.remindBefore = sanitizeRemind(body.remindBefore);
    }
    if ("collaboration" in body) {
      const collaboration = sanitizeCollaboration(body.collaboration);
      if (collaboration) target.collaboration = collaboration;
      else delete target.collaboration;
    }
    return draft;
  });

  if (result.failure) {
    return NextResponse.json({ error: result.failure.message }, { status: result.failure.status });
  }
  return NextResponse.json({ state });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少块 id" }, { status: 400 });

  let blocked = false;
  const state = await updateState((draft) => {
    const target = draft.blocks.find((item) => item.id === id);
    if (target?.status === "recorded") {
      blocked = true;
      return draft;
    }
    draft.blocks = draft.blocks.filter((item) => item.id !== id);
    return draft;
  });

  if (blocked) {
    return NextResponse.json({ error: "已记账的时间块不可删除：账本只增不减" }, { status: 409 });
  }
  return NextResponse.json({ state });
}
