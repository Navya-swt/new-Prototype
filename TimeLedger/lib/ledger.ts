import { createHash, randomUUID } from "node:crypto";
import type { Block, CategoryId, LogEntry, ModuleDef, Outcome } from "./types";

/** 链首的虚拟前序哈希 */
export const GENESIS_HASH = "0".repeat(64);

/**
 * 规范化摘要：字段顺序写死，避免 JSON 键序抖动导致校验失败。
 * 任何改动历史记录字段的行为，都会让后续哈希全部失配。
 */
function canonical(entry: Omit<LogEntry, "hash">): string {
  return JSON.stringify({
    seq: entry.seq,
    id: entry.id,
    blockId: entry.blockId,
    date: entry.date,
    moduleName: entry.moduleName,
    categoryId: entry.categoryId,
    title: entry.title,
    plannedStart: entry.plannedStart,
    plannedMinutes: entry.plannedMinutes,
    actualMinutes: entry.actualMinutes,
    outcome: entry.outcome,
    summary: entry.summary,
    humanDone: entry.humanDone ?? "",
    aiDone: entry.aiDone ?? "",
    reasons: entry.reasons,
    createdAt: entry.createdAt,
  });
}

export function hashOf(entry: Omit<LogEntry, "hash">): string {
  return createHash("sha256")
    .update(entry.prevHash)
    .update("\n")
    .update(canonical(entry))
    .digest("hex");
}

export interface AppendInput {
  block: Block;
  module: ModuleDef | undefined;
  categoryId: CategoryId;
  actualMinutes: number;
  outcome: Outcome;
  summary: string;
  humanDone?: string;
  aiDone?: string;
  reasons: string[];
  createdAt: number;
}

/** 在链尾追加一条不可变记录；prev 为空表示创世块 */
export function appendEntry(prev: LogEntry | undefined, input: AppendInput): LogEntry {
  const seq = (prev?.seq ?? 0) + 1;
  const entry: Omit<LogEntry, "hash"> = {
    seq,
    id: randomUUID(),
    blockId: input.block.id,
    date: input.block.date,
    moduleName: input.module?.name ?? "未分类",
    categoryId: input.categoryId,
    title: input.block.title,
    plannedStart: input.block.start,
    plannedMinutes: input.block.durationMinutes,
    actualMinutes: input.actualMinutes,
    outcome: input.outcome,
    summary: input.summary,
    humanDone: input.humanDone,
    aiDone: input.aiDone,
    reasons: input.reasons,
    createdAt: input.createdAt,
    prevHash: prev?.hash ?? GENESIS_HASH,
  };
  return { ...entry, hash: hashOf(entry) };
}

export interface ChainReport {
  valid: boolean;
  total: number;
  brokenAt?: number;
  reason?: string;
}

/** 逐条重算哈希并校验前后链接，任何一处被改动都会暴露 */
export function verifyChain(entries: LogEntry[]): ChainReport {
  let prevHash = GENESIS_HASH;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (entry.seq !== index + 1) {
      return { valid: false, total: entries.length, brokenAt: entry.seq, reason: "序号不连续" };
    }
    if (entry.prevHash !== prevHash) {
      return { valid: false, total: entries.length, brokenAt: entry.seq, reason: "前序哈希不匹配" };
    }
    if (entry.hash !== hashOf({ ...entry })) {
      return { valid: false, total: entries.length, brokenAt: entry.seq, reason: "记录内容被改动" };
    }
    prevHash = entry.hash;
  }
  return { valid: true, total: entries.length };
}
