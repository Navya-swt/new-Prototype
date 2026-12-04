import { promises as fs } from "node:fs";
import path from "node:path";
import type { LedgerState } from "./types";
import { createSeedState } from "./seed";

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const VERSION = 2;

/** 单进程内的串行锁：读写都排队，避免并发写坏账本 */
let queue: Promise<unknown> = Promise.resolve();

function withLock<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

async function readRaw(): Promise<LedgerState | null> {
  try {
    const text = await fs.readFile(DB_FILE, "utf8");
    const parsed = JSON.parse(text) as LedgerState;
    if (!parsed || parsed.version !== VERSION) return null;
    if (!Array.isArray(parsed.blocks) || !Array.isArray(parsed.records) || !Array.isArray(parsed.modules)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function writeRaw(state: LedgerState): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
  await fs.rename(tmp, DB_FILE);
}

async function load(): Promise<LedgerState> {
  const existing = await readRaw();
  if (existing) return existing;
  const seed = createSeedState();
  await writeRaw(seed);
  return seed;
}

export function getState(): Promise<LedgerState> {
  return withLock(load);
}

export function updateState(
  mutate: (state: LedgerState) => LedgerState | Promise<LedgerState>,
): Promise<LedgerState> {
  return withLock(async () => {
    const current = await load();
    const next = await mutate(structuredClone(current));
    await writeRaw(next);
    return next;
  });
}

export function resetState(): Promise<LedgerState> {
  return withLock(async () => {
    const fresh = createSeedState();
    await writeRaw(fresh);
    return fresh;
  });
}
