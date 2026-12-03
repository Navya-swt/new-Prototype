import { NextResponse } from "next/server";
import { resetState } from "@/lib/db";

export const dynamic = "force-dynamic";

/** 演示用：把账本重置为种子数据（现场连续演示时用） */
export async function POST() {
  const state = await resetState();
  return NextResponse.json({ state });
}
