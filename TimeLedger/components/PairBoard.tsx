"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import TopBar from "./TopBar";
import type { AiStep, Block, LedgerState, ModuleDef } from "@/lib/types";
import { CATEGORY_MAP, STEP_TEMPLATES } from "@/lib/types";
import {
  advanceSteps,
  createStep,
  elapsedLabel,
  resetSteps,
  runningStep,
  startSteps,
  stepProgress,
} from "@/lib/steps";
import { dateKeyOf, formatDurationShort, monthDayLabel, msToClock } from "@/lib/time";

interface PairBoardProps {
  initialState: LedgerState;
  initialDate: string;
}

type Toast = { id: number; text: string; tone: "ok" | "warn" | "err" } | null;

export default function PairBoard({ initialState, initialDate }: PairBoardProps) {
  const [state, setState] = useState<LedgerState>(initialState);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [runningIds, setRunningIds] = useState<string[]>([]);
  const [toast, setToast] = useState<Toast>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const blocksRef = useRef<Block[]>(state.blocks);
  const timersRef = useRef<Map<string, number>>(new Map());

  blocksRef.current = state.blocks;

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearInterval(timer));
      timers.clear();
    };
  }, []);

  const moduleMap = useMemo(
    () => new Map<string, ModuleDef>(state.modules.map((module) => [module.id, module])),
    [state.modules],
  );

  const pairBlocks = useMemo(
    () =>
      state.blocks
        .filter((block) => block.date === initialDate && block.collaboration)
        .sort((a, b) => a.start - b.start),
    [state.blocks, initialDate],
  );

  const totals = useMemo(() => {
    let done = 0;
    let total = 0;
    let running = 0;
    for (const block of pairBlocks) {
      const progress = stepProgress(block.collaboration?.steps);
      done += progress.done;
      total += progress.total;
      if (runningStep(block.collaboration?.steps)) running += 1;
    }
    return { done, total, running };
  }, [pairBlocks]);

  const patchSteps = useCallback(async (block: Block, steps: AiStep[]) => {
      if (!block.collaboration) return;
      try {
        const response = await fetch("/api/blocks", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: block.id,
            collaboration: { ...block.collaboration, steps },
          }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          state?: LedgerState;
          error?: string;
        };
        if (!response.ok || !data.state) {
          setToast({ id: Date.now(), text: data.error ?? "保存失败", tone: "err" });
          return;
        }
        setState(data.state);
      } catch {
        setToast({ id: Date.now(), text: "连不上本地服务", tone: "err" });
      }
    }, []);

  const advance = useCallback(
    async (block: Block) => {
      if (!block.collaboration) return;
      setPendingId(block.id);
      await patchSteps(block, advanceSteps(block.collaboration.steps));
      setPendingId(null);
    },
    [patchSteps],
  );

  const stopAuto = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearInterval(timer);
      timersRef.current.delete(id);
    }
    setRunningIds((current) => current.filter((item) => item !== id));
  }, []);

  const toggleRun = useCallback(
    (block: Block) => {
      if (!block.collaboration) return;
      if (timersRef.current.has(block.id)) {
        stopAuto(block.id);
        return;
      }
      setRunningIds((current) => [...current, block.id]);
      const timer = window.setInterval(async () => {
        const fresh = blocksRef.current.find((item) => item.id === block.id);
        const steps = fresh?.collaboration?.steps;
        if (!fresh || !steps) {
          stopAuto(block.id);
          return;
        }
        const hasWork = steps.some((step) => step.status === "queued" || step.status === "running");
        if (!hasWork) {
          stopAuto(block.id);
          setToast({ id: Date.now(), text: "这组步骤跑完了", tone: "ok" });
          return;
        }
        const next = steps.some((step) => step.status === "running")
          ? advanceSteps(steps)
          : startSteps(steps);
        await patchSteps(fresh, next);
      }, 2400);
      timersRef.current.set(block.id, timer);
    },
    [patchSteps, stopAuto],
  );

  const resetBlock = useCallback(
    (block: Block) => {
      if (!block.collaboration) return;
      stopAuto(block.id);
      void patchSteps(block, resetSteps(block.collaboration.steps));
    },
    [patchSteps, stopAuto],
  );

  const addStep = useCallback(
    (block: Block, template: (typeof STEP_TEMPLATES)[number]) => {
      if (!block.collaboration) return;
      const steps = [...block.collaboration.steps, createStep(template)];
      void patchSteps(block, steps);
    },
    [patchSteps],
  );

  const todayKey = dateKeyOf(nowMs ?? Date.now());

  return (
    <div className="app">
      <TopBar
        active="pair"
        note={`${monthDayLabel(initialDate)} · ${pairBlocks.length} 个合作块`}
        right={
          <Link href="/" className="btn ghost small">
            ← 回到日程
          </Link>
        }
      />

      <main className="pair-main">
        <section className="panel pair-hero">
          <div>
            <h1>人机合作 · 分工看板</h1>
            <p>
              同一段时间里，你写你的，AI 跑它的。左边写人类要交付什么，右边是 AI
              正在执行的步骤——从步骤库里直接拉取，点「自动执行」就能看到它一步步跑。
            </p>
          </div>
          <div className="pair-hero-stats">
            <div>
              <strong>{pairBlocks.length}</strong>
              <span>合作块</span>
            </div>
            <div>
              <strong>
                {totals.done}/{totals.total}
              </strong>
              <span>步骤完成</span>
            </div>
            <div>
              <strong>{totals.running}</strong>
              <span>正在执行</span>
            </div>
          </div>
        </section>

        {pairBlocks.length === 0 ? (
          <section className="panel empty-panel">
            <h2>今天还没有人机合作块</h2>
            <p>
              去日程页，双击一个时间块 → 打开「人机合作」开关，填上你负责的部分和 AI
              负责的部分，保存后回到这里就能编排步骤。
            </p>
            <Link href="/" className="btn primary">
              去日程页设置
            </Link>
          </section>
        ) : (
          <div className="pair-grid">
            {pairBlocks.map((block) => {
              const collab = block.collaboration!;
              const module = moduleMap.get(block.moduleId);
              const color = module ? CATEGORY_MAP[module.categoryId].color : "#A9A49B";
              const progress = stepProgress(collab.steps);
              const running = runningStep(collab.steps);
              const isRunning = runningIds.includes(block.id);
              return (
                <article
                  key={block.id}
                  className="panel pair-card"
                  style={{ ["--c" as string]: color } as React.CSSProperties}
                >
                  <header className="pair-card-head">
                    <div>
                      <span className="pair-time">
                        {msToClock(block.start)}–{msToClock(block.start + block.durationMinutes * 60_000)} ·{" "}
                        {formatDurationShort(block.durationMinutes)}
                      </span>
                      <h3>{block.title}</h3>
                    </div>
                    <div className="pair-progress">
                      <span className="pair-progress-num">
                        {progress.done}/{progress.total}
                      </span>
                      <span className="pair-progress-label">步骤</span>
                    </div>
                  </header>

                  <div className="pair-columns">
                    <section className="pair-col is-human">
                      <h4>
                        <span className="pair-badge">你</span>
                        人类分工
                      </h4>
                      <p className="pair-task">{collab.humanTask || "还没写你负责什么"}</p>
                      <p className="pair-output">
                        <span>产出</span>
                        {collab.humanOutput || "—"}
                      </p>
                      <div className="human-note">
                        这一段你不需要盯着 AI：它跑它的，你写你的，结束时一起记账。
                      </div>
                    </section>

                    <section className="pair-col is-ai">
                      <h4>
                        <span className="pair-badge is-ai">AI</span>
                        执行流
                        {running && <em className="live-dot">正在调用</em>}
                      </h4>
                      <p className="pair-task">{collab.aiTask || "还没写 AI 负责什么"}</p>

                      {collab.steps.length === 0 ? (
                        <p className="pair-empty">还没有步骤。从下面拉取几个吧。</p>
                      ) : (
                        <ol className="steps">
                          {collab.steps.map((step, index) => (
                            <li key={step.id} className={`step is-${step.status}`}>
                              <span className="step-index">{index + 1}</span>
                              <span className="step-name">{step.name}</span>
                              <span className="step-tool">
                                {step.status === "running" ? `正在调用 ${step.tool}` : step.tool}
                              </span>
                              {step.status === "running" && nowMs != null && (
                                <span className="step-elapsed">{elapsedLabel(step.startedAt, nowMs)}</span>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}

                      <div className="step-pool">
                        <span className="pool-label">拉取步骤</span>
                        <div className="pool-chips">
                          {STEP_TEMPLATES.map((template) => (
                            <button
                              key={template.name}
                              type="button"
                              className="pool-chip"
                              onClick={() => addStep(block, template)}
                            >
                              ＋ {template.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pair-actions">
                        <button
                          type="button"
                          className="btn primary small"
                          onClick={() => advance(block)}
                          disabled={pendingId === block.id || collab.steps.length === 0}
                        >
                          推进一步
                        </button>
                        <button
                          type="button"
                          className="btn ghost small"
                          onClick={() => toggleRun(block)}
                          disabled={collab.steps.length === 0}
                        >
                          {isRunning ? "停止自动执行" : "自动执行"}
                        </button>
                        <button
                          type="button"
                          className="btn ghost small"
                          onClick={() => resetBlock(block)}
                          disabled={collab.steps.length === 0}
                        >
                          重置步骤
                        </button>
                      </div>
                    </section>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <p className="pair-foot">
          今天共 {pairBlocks.length} 个合作块 ·{" "}
          {nowMs != null && todayKey === initialDate ? "按真实时间推进" : "查看历史日期"}
        </p>
      </main>

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}
