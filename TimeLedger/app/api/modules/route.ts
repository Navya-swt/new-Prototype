import { NextResponse } from "next/server";
import { updateState } from "@/lib/db";
import { uid } from "@/lib/steps";
import { DAY_END_MINUTE, DAY_START_MINUTE, clamp } from "@/lib/time";
import { CATEGORIES, type CategoryId, type ModuleDef } from "@/lib/types";

export const dynamic = "force-dynamic";

const CATEGORY_IDS = new Set<string>(CATEGORIES.map((category) => category.id));

function text(value: unknown, limit = 40): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function minutes(value: unknown): number {
  const raw = Number(value);
  if (!Number.isFinite(raw)) return 45;
  return Math.round(clamp(raw, 5, DAY_END_MINUTE - DAY_START_MINUTE));
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }

  const name = text(body.name, 20);
  const categoryId = typeof body.categoryId === "string" && CATEGORY_IDS.has(body.categoryId)
    ? (body.categoryId as CategoryId)
    : "create";
  if (!name) return NextResponse.json({ error: "给模块起个名字" }, { status: 400 });

  let duplicate = false;
  const state = await updateState((draft) => {
    if (draft.modules.some((module) => module.name === name)) {
      duplicate = true;
      return draft;
    }
    const created: ModuleDef = {
      id: uid("mod"),
      name,
      categoryId,
      defaultMinutes: minutes(body.defaultMinutes),
      custom: true,
    };
    draft.modules.push(created);
    return draft;
  });

  if (duplicate) return NextResponse.json({ error: "已经有同名模块了" }, { status: 409 });
  return NextResponse.json({ state });
}

export async function PATCH(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求体不是合法 JSON" }, { status: 400 });
  }
  if (typeof body.id !== "string") {
    return NextResponse.json({ error: "缺少模块 id" }, { status: 400 });
  }

  let missing = false;
  const state = await updateState((draft) => {
    const target = draft.modules.find((module) => module.id === body.id);
    if (!target) {
      missing = true;
      return draft;
    }
    const name = text(body.name, 20);
    if (name) target.name = name;
    if (typeof body.categoryId === "string" && CATEGORY_IDS.has(body.categoryId)) {
      target.categoryId = body.categoryId as CategoryId;
    }
    if (body.defaultMinutes !== undefined) {
      target.defaultMinutes = minutes(body.defaultMinutes);
    }
    return draft;
  });

  if (missing) return NextResponse.json({ error: "模块不存在" }, { status: 404 });
  return NextResponse.json({ state });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少模块 id" }, { status: 400 });

  const result: { failure: { status: number; message: string } | null } = { failure: null };
  const state = await updateState((draft) => {
    const target = draft.modules.find((module) => module.id === id);
    if (!target) {
      result.failure = { status: 404, message: "模块不存在" };
      return draft;
    }
    if (!target.custom) {
      result.failure = { status: 409, message: "内置模块不能删除，可以改名" };
      return draft;
    }
    const used = draft.blocks.filter((block) => block.moduleId === id).length;
    if (used > 0) {
      result.failure = { status: 409, message: `这个模块下还有 ${used} 个日程块，先清空再删` };
      return draft;
    }
    draft.modules = draft.modules.filter((module) => module.id !== id);
    return draft;
  });

  if (result.failure) {
    return NextResponse.json({ error: result.failure.message }, { status: result.failure.status });
  }
  return NextResponse.json({ state });
}
