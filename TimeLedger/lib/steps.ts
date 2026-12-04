import type { AiStep, StepTemplate } from "./types";

/** 前后端通用的 id 生成：浏览器与 Node 都可用 */
export function uid(prefix = ""): string {
  const source = globalThis.crypto;
  const raw =
    source && typeof source.randomUUID === "function"
      ? source.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}-${raw}` : raw;
}

export function createStep(template: StepTemplate, now = Date.now()): AiStep {
  return {
    id: uid("step"),
    name: template.name,
    tool: template.tool,
    status: "queued",
    startedAt: now,
  };
}

export function runningStep(steps: AiStep[] | undefined): AiStep | undefined {
  return steps?.find((step) => step.status === "running");
}

export function nextQueuedStep(steps: AiStep[] | undefined): AiStep | undefined {
  return steps?.find((step) => step.status === "queued");
}

/** 当前应该展示的步骤：正在执行 > 下一个排队 > 最后完成 */
export function activeStep(steps: AiStep[] | undefined): AiStep | undefined {
  return runningStep(steps) ?? nextQueuedStep(steps) ?? steps?.[steps.length - 1];
}

export function stepProgress(steps: AiStep[] | undefined): {
  done: number;
  total: number;
  percent: number;
} {
  const list = steps ?? [];
  const done = list.filter((step) => step.status === "done").length;
  const total = list.length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** 推进一个步骤：running → done，下一个 queued → running */
export function advanceSteps(steps: AiStep[] | undefined, now = Date.now()): AiStep[] {
  const list = (steps ?? []).map((step) => ({ ...step }));
  const running = list.find((step) => step.status === "running");
  if (running) {
    running.status = "done";
    running.endedAt = now;
    const next = list.find((step) => step.status === "queued");
    if (next) {
      next.status = "running";
      next.startedAt = now;
    }
    return list;
  }
  const next = list.find((step) => step.status === "queued");
  if (next) {
    next.status = "running";
    next.startedAt = now;
  }
  return list;
}

export function resetSteps(steps: AiStep[] | undefined, now = Date.now()): AiStep[] {
  return (steps ?? []).map((step) => ({
    ...step,
    status: "queued" as const,
    startedAt: now,
    endedAt: undefined,
  }));
}

/** 未开始执行、但已有步骤时，把第一步置为 running */
export function startSteps(steps: AiStep[] | undefined, now = Date.now()): AiStep[] {
  const list = (steps ?? []).map((step) => ({ ...step }));
  if (list.some((step) => step.status === "running")) return list;
  const next = list.find((step) => step.status === "queued");
  if (next) {
    next.status = "running";
    next.startedAt = now;
  }
  return list;
}

export function elapsedLabel(startedAt: number | undefined, now: number): string {
  if (!startedAt) return "";
  const seconds = Math.max(0, Math.round((now - startedAt) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m${String(seconds % 60).padStart(2, "0")}s`;
}

/** 单个步骤的模拟执行时长：到点自动进入下一步 */
export const STEP_DURATION_MS = 6000;

/**
 * 按时间校正步骤状态。
 * 不依赖前端定时器：只要记下 startedAt，离开页面再回来也能算出"这几步早该跑完了"。
 * 返回新的数组与是否发生变化，调用方据此决定要不要写回服务端。
 */
export function normalizeSteps(
  steps: AiStep[] | undefined,
  now = Date.now(),
): { steps: AiStep[]; changed: boolean } {
  const list = (steps ?? []).map((step) => ({ ...step }));
  let changed = false;

  for (let guard = 0; guard < list.length; guard += 1) {
    const running = list.find((step) => step.status === "running");
    if (!running) break;
    const startedAt = running.startedAt ?? now;
    if (now - startedAt < STEP_DURATION_MS) break;

    running.status = "done";
    running.endedAt = startedAt + STEP_DURATION_MS;
    const next = list.find((step) => step.status === "queued");
    if (next) {
      next.status = "running";
      next.startedAt = running.endedAt;
      next.endedAt = undefined;
    }
    changed = true;
  }

  return { steps: list, changed };
}

/** 开始执行：把第一个排队步骤置为 running */
export function beginSteps(steps: AiStep[] | undefined, now = Date.now()): AiStep[] {
  const list = (steps ?? []).map((step) => ({ ...step }));
  if (list.some((step) => step.status === "running")) return list;
  const next = list.find((step) => step.status === "queued");
  if (next) {
    next.status = "running";
    next.startedAt = now;
    next.endedAt = undefined;
  }
  return list;
}

/** 暂停：把当前执行中的步骤退回排队，保留进度 */
export function pauseSteps(steps: AiStep[] | undefined, now = Date.now()): AiStep[] {
  return (steps ?? []).map((step) =>
    step.status === "running"
      ? { ...step, status: "queued" as const, startedAt: now, endedAt: undefined }
      : step,
  );
}
