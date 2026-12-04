"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BlockDialog, { type BlockSavePatch } from "./BlockDialog";
import DayTimeline, { type BlockPatch } from "./DayTimeline";
import ModuleDialog from "./ModuleDialog";
import ModuleLibrary from "./ModuleLibrary";
import ProgressRing from "./ProgressRing";
import RecordDialog from "./RecordDialog";
import TopBar from "./TopBar";
import WeekStrip from "./WeekStrip";
import type {
  Block,
  CategoryId,
  LedgerState,
  ModuleDef,
  Outcome,
} from "@/lib/types";
import { CATEGORY_MAP, OUTCOME_LABEL } from "@/lib/types";
import { shortHash } from "@/lib/format";
import {
  addDays,
  dateKeyOf,
  dayStartMs,
  formatDuration,
  formatDurationShort,
  monthDayLabel,
  msToClock,
  relativeDayLabel,
  weekdayLabel,
} from "@/lib/time";

interface PlannerProps {
  initialState: LedgerState;
  initialDate: string;
}

type ToastTone = "ok" | "warn" | "err";
interface ToastState {
  id: number;
  text: string;
  tone: ToastTone;
  action?: { label: string; run: () => void };
}

export default function Planner({ initialState, initialDate }: PlannerProps) {
  const [state, setState] = useState<LedgerState>(initialState);
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [recordTarget, setRecordTarget] = useState<Block | null>(null);
  const [editTarget, setEditTarget] = useState<Block | null>(null);
  const [moduleDialog, setModuleDialog] = useState<{ module: ModuleDef | null } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [notifyPermission, setNotifyPermission] = useState<NotificationPermission | "unsupported">(
    "default",
  );
  const [resetting, setResetting] = useState(false);
  const seenRef = useRef<Set<string>>(new Set());
  const primedRef = useRef(false);
  const stateRef = useRef<LedgerState>(state);
  stateRef.current = state;
  /** 拖动开始前的几何位置，用于保存失败时回滚 */
  const dragOriginRef = useRef<Map<string, { start: number; durationMinutes: number }>>(new Map());

  const notify = useCallback(
    (text: string, tone: ToastTone = "ok", action?: ToastState["action"]) => {
      setToast({ id: Date.now(), text, tone, action });
    },
    [],
  );

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof Notification === "undefined") {
      setNotifyPermission("unsupported");
      return;
    }
    setNotifyPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.action ? 7000 : 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const call = useCallback(
    async (url: string, init?: RequestInit): Promise<LedgerState | null> => {
      try {
        const response = await fetch(url, {
          ...init,
          headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
        });
        const data = (await response.json().catch(() => ({}))) as {
          state?: LedgerState;
          error?: string;
        };
        if (!response.ok) {
          notify(data.error ?? `请求失败（${response.status}）`, "err");
          return null;
        }
        if (data.state) setState(data.state);
        return data.state ?? null;
      } catch {
        notify("连不上本地服务，确认 npm run dev 还在运行", "err");
        return null;
      }
    },
    [notify],
  );

  const todayKey = dateKeyOf(nowMs ?? Date.now());
  const moduleMap = useMemo(
    () => new Map<string, ModuleDef>(state.modules.map((module) => [module.id, module])),
    [state.modules],
  );

  const dayBlocks = useMemo(
    () => state.blocks.filter((block) => block.date === selectedDate).sort((a, b) => a.start - b.start),
    [state.blocks, selectedDate],
  );

  const dayRecords = useMemo(
    () => state.records.filter((record) => record.date === selectedDate),
    [state.records, selectedDate],
  );

  const usage = useMemo(() => {
    const counter: Record<string, number> = {};
    for (const block of state.blocks) {
      counter[block.moduleId] = (counter[block.moduleId] ?? 0) + 1;
    }
    return counter;
  }, [state.blocks]);

  /** 已经结束、还没记账的块（含往日欠账） */
  const pendingRecords = useMemo(() => {
    if (nowMs == null) return [];
    const offset = nowMs - dayStartMs(todayKey);
    return state.blocks
      .filter((block) => {
        if (block.status !== "planned") return false;
        if (block.date < todayKey) return true;
        if (block.date > todayKey) return false;
        return block.start + block.durationMinutes * 60_000 <= offset;
      })
      .sort((a, b) => (a.date === b.date ? a.start - b.start : a.date < b.date ? -1 : 1));
  }, [state.blocks, nowMs, todayKey]);

  /** 进入提醒窗口的事项 */
  const upcoming = useMemo(() => {
    if (nowMs == null) return [];
    const offset = nowMs - dayStartMs(todayKey);
    return state.blocks
      .filter((block) => block.date === todayKey && block.status === "planned" && block.remindBefore > 0)
      .map((block) => ({ block, minutesUntil: (block.start - offset) / 60_000 }))
      .filter((item) => item.minutesUntil > 0 && item.minutesUntil <= item.block.remindBefore)
      .sort((a, b) => a.minutesUntil - b.minutesUntil);
  }, [state.blocks, nowMs, todayKey]);

  const upcomingKey = upcoming.map((item) => item.block.id).join("|");
  const clockReady = nowMs != null;

  useEffect(() => {
    if (!clockReady) return;
    if (!primedRef.current) {
      // 首次取到真实时钟：把已经在提醒窗口里的项标记为“已知”，避免开场就弹一堆提示
      primedRef.current = true;
      upcoming.forEach((item) => seenRef.current.add(item.block.id));
      return;
    }
    for (const item of upcoming) {
      if (seenRef.current.has(item.block.id)) continue;
      seenRef.current.add(item.block.id);
      const minutes = Math.max(1, Math.round(item.minutesUntil));
      notify(`「${item.block.title}」${minutes} 分钟后开始`, "warn");
      if (notifyPermission === "granted") {
        try {
          new Notification("时间账本 · 即将开始", {
            body: `${item.block.title} · ${msToClock(item.block.start)} 开始`,
            tag: item.block.id,
          });
        } catch {
          /* 通知失败不影响站内提示 */
        }
      }
    }
  }, [clockReady, upcoming, upcomingKey, notifyPermission, notify]);

  const dayPlanned = dayBlocks.reduce((sum, block) => sum + block.durationMinutes, 0);
  const dayRecorded = dayRecords.reduce((sum, record) => sum + record.actualMinutes, 0);
  const coverage = dayPlanned > 0 ? Math.min(100, Math.round((dayRecorded / dayPlanned) * 100)) : 0;
  const doneCount = dayRecords.filter((record) => record.outcome === "done").length;
  const completionRate = dayRecords.length > 0 ? Math.round((doneCount / dayRecords.length) * 100) : 0;

  const createBlock = useCallback(
    async (moduleId: string, startMs: number) => {
      const moduleDef = moduleMap.get(moduleId);
      if (!moduleDef) return;
      const next = await call("/api/blocks", {
        method: "POST",
        body: JSON.stringify({
          date: selectedDate,
          moduleId,
          start: startMs,
          durationMinutes: moduleDef.defaultMinutes,
        }),
      });
      if (next) {
        notify(`已排入 ${relativeDayLabel(selectedDate, todayKey)} · ${moduleDef.name}`, "ok");
      }
    },
    [call, moduleMap, notify, selectedDate, todayKey],
  );

  const changeBlock = useCallback(
    async (id: string, patch: BlockPatch, commit: boolean) => {
      if (!commit) {
        // 第一次收到这个块的"拖动中"更新时，先把原位记下来
        if (!dragOriginRef.current.has(id)) {
          const current = stateRef.current.blocks.find((block) => block.id === id);
          if (current) {
            dragOriginRef.current.set(id, {
              start: current.start,
              durationMinutes: current.durationMinutes,
            });
          }
        }
        setState((current) => ({
          ...current,
          blocks: current.blocks.map((block) => (block.id === id ? { ...block, ...patch } : block)),
        }));
        return;
      }

      const origin = dragOriginRef.current.get(id);
      dragOriginRef.current.delete(id);

      const revert = () => {
        if (!origin) return;
        setState((current) => ({
          ...current,
          blocks: current.blocks.map((block) =>
            block.id === id
              ? { ...block, start: origin.start, durationMinutes: origin.durationMinutes }
              : block,
          ),
        }));
      };

      try {
        const response = await fetch("/api/blocks", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, ...patch }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          state?: LedgerState;
          error?: string;
        };
        if (!response.ok || !data.state) {
          revert();
          notify(data.error ?? "保存失败，已恢复原位", "err");
          return;
        }
        setState(data.state);
      } catch {
        revert();
        notify("连不上本地服务，已恢复原位", "err");
      }
    },
    [notify],
  );

  const handleBlockClick = useCallback(
    (block: Block) => {
      if (block.status === "recorded") return;
      const overdue = pendingRecords.some((item) => item.id === block.id);
      if (overdue) setRecordTarget(block);
      else setEditTarget(block);
    },
    [pendingRecords],
  );

  const submitRecord = useCallback(
    async (payload: {
      outcome: Outcome;
      actualMinutes: number;
      summary: string;
      reasons: string[];
      humanDone?: string;
      aiDone?: string;
    }) => {
      if (!recordTarget) return "没有选中的时间块";
      try {
        const response = await fetch("/api/records", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ blockId: recordTarget.id, ...payload }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          state?: LedgerState;
          error?: string;
        };
        if (!response.ok || !data.state) return data.error ?? "写入失败，请重试";
        setState(data.state);
        setRecordTarget(null);
        const head = data.state.records[data.state.records.length - 1];
        notify(head ? `已记账 · 指纹 ${shortHash(head.hash)}` : "已记账", "ok");
        return null;
      } catch {
        return "连不上本地服务，确认 npm run dev 还在运行";
      }
    },
    [notify, recordTarget],
  );

  const saveBlock = useCallback(
    async (patch: BlockSavePatch) => {
      if (!editTarget) return "没有选中的时间块";
      const next = await call("/api/blocks", {
        method: "PATCH",
        body: JSON.stringify({
          id: editTarget.id,
          title: patch.title,
          durationMinutes: patch.durationMinutes,
          remindBefore: patch.remindBefore,
          collaboration: patch.collaboration,
        }),
      });
      if (!next) return "保存失败";
      setEditTarget(null);
      return null;
    },
    [call, editTarget],
  );

  const restoreBlock = useCallback(
    async (block: Block) => {
      const next = await call("/api/blocks", {
        method: "POST",
        body: JSON.stringify({
          date: block.date,
          moduleId: block.moduleId,
          title: block.title,
          start: block.start,
          durationMinutes: block.durationMinutes,
          remindBefore: block.remindBefore,
          collaboration: block.collaboration ?? null,
        }),
      });
      if (next) notify("已恢复这个时间块", "ok");
    },
    [call, notify],
  );

  const deleteBlock = useCallback(async () => {
    if (!editTarget) return "没有选中的时间块";
    const removed = editTarget;
    try {
      const response = await fetch(`/api/blocks?id=${encodeURIComponent(removed.id)}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as {
        state?: LedgerState;
        error?: string;
      };
      if (!response.ok || !data.state) return data.error ?? "删除失败";
      setState(data.state);
      setEditTarget(null);
      notify(`「${removed.title}」已移除`, "warn", {
        label: "撤销",
        run: () => {
          void restoreBlock(removed);
        },
      });
      return null;
    } catch {
      return "连不上本地服务";
    }
  }, [editTarget, notify, restoreBlock]);

  const saveModule = useCallback(
    async (payload: { name: string; categoryId: CategoryId; defaultMinutes: number }) => {
      const editing = moduleDialog?.module ?? null;
      try {
        const response = await fetch("/api/modules", {
          method: editing ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(editing ? { id: editing.id, ...payload } : payload),
        });
        const data = (await response.json().catch(() => ({}))) as {
          state?: LedgerState;
          error?: string;
        };
        if (!response.ok || !data.state) return data.error ?? "保存失败";
        setState(data.state);
        setModuleDialog(null);
        notify(editing ? "模块已更新" : `模块「${payload.name}」已创建`, "ok");
        return null;
      } catch {
        return "连不上本地服务";
      }
    },
    [moduleDialog, notify],
  );

  const deleteModule = useCallback(async () => {
    const editing = moduleDialog?.module;
    if (!editing) return "没有选中的模块";
    try {
      const response = await fetch(`/api/modules?id=${encodeURIComponent(editing.id)}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as {
        state?: LedgerState;
        error?: string;
      };
      if (!response.ok || !data.state) return data.error ?? "删除失败";
      setState(data.state);
      setModuleDialog(null);
      notify("模块已删除", "warn");
      return null;
    } catch {
      return "连不上本地服务";
    }
  }, [moduleDialog, notify]);

  const resetDemo = useCallback(async () => {
    setResetting(true);
    const next = await call("/api/reset", { method: "POST" });
    setResetting(false);
    if (next) {
      setSelectedDate(dateKeyOf());
      notify("演示数据已重置", "ok");
    }
  }, [call, notify]);

  const requestNotify = useCallback(async () => {
    if (typeof Notification === "undefined") {
      notify("这个浏览器不支持桌面通知", "err");
      return;
    }
    const permission = await Notification.requestPermission();
    setNotifyPermission(permission);
    if (permission === "granted") {
      try {
        new Notification("提醒已开启", { body: "事项开始前，我会在这里叫你。" });
      } catch {
        /* ignore */
      }
      notify("桌面提醒已开启", "ok");
    } else {
      notify("没有拿到通知权限，站内提示仍然可用", "warn");
    }
  }, [notify]);

  const recentRecords = dayRecords.slice(-3).reverse();

  return (
    <div className="app">
      <TopBar
        active="plan"
        note={`${monthDayLabel(selectedDate)} · ${weekdayLabel(selectedDate)}`}
        right={
          <>
            <button
              type="button"
              className={`bell${upcoming.length > 0 ? " has-dot" : ""}`}
              title={
                notifyPermission === "granted" ? "桌面提醒已开启" : "开启桌面提醒"
              }
              onClick={requestNotify}
            >
              <span aria-hidden>◔</span>
              {upcoming.length > 0 && <em>{upcoming.length}</em>}
            </button>
            <button type="button" className="btn ghost small" onClick={resetDemo} disabled={resetting}>
              {resetting ? "重置中…" : "重置演示数据"}
            </button>
          </>
        }
      />

      <WeekStrip
        todayKey={todayKey}
        selectedKey={selectedDate}
        blocks={state.blocks}
        modules={state.modules}
        onSelect={setSelectedDate}
      />

      <main className="workspace">
        <ModuleLibrary
          modules={state.modules}
          usage={usage}
          onEdit={(module) => setModuleDialog({ module })}
        />

        <section className="panel day-panel">
          <header className="panel-head day-head">
            <div className="day-nav">
              <button
                type="button"
                className="icon-btn"
                title="前一天"
                onClick={() => setSelectedDate(addDays(selectedDate, -1))}
              >
                ‹
              </button>
              <div>
                <h2>
                  {relativeDayLabel(selectedDate, todayKey)} · {monthDayLabel(selectedDate)}
                </h2>
                <p className="panel-sub">{weekdayLabel(selectedDate)} · 06:00–24:00 · 15 分钟吸附</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                title="后一天"
                onClick={() => setSelectedDate(addDays(selectedDate, 1))}
              >
                ›
              </button>
              {selectedDate !== todayKey && (
                <button
                  type="button"
                  className="btn ghost tiny"
                  onClick={() => setSelectedDate(todayKey)}
                >
                  回到今天
                </button>
              )}
            </div>
            <div className="day-meta">
              <span className="metaitem">
                <b>{dayBlocks.length}</b> 项
              </span>
              <span className="metaitem">
                <b>{formatDurationShort(dayPlanned)}</b> 计划
              </span>
              <span className={`metaitem${pendingRecords.length > 0 ? " is-alert" : ""}`}>
                <b>{pendingRecords.length}</b> 待记录
              </span>
            </div>
          </header>

          <DayTimeline
            blocks={dayBlocks}
            modules={state.modules}
            dateKey={selectedDate}
            todayKey={todayKey}
            nowMs={nowMs}
            onCreate={createBlock}
            onChange={changeBlock}
            onBlockClick={handleBlockClick}
          />
        </section>

        <aside className="right-rail">
          <section className="panel rail-card">
            <header className="panel-head">
              <div>
                <h2>提醒</h2>
                <p className="panel-sub">提前预告 · 到点别忘记账</p>
              </div>
              {notifyPermission !== "granted" && notifyPermission !== "unsupported" && (
                <button type="button" className="btn ghost tiny" onClick={requestNotify}>
                  开启通知
                </button>
              )}
            </header>

            <div className="rail-section">
              <h3 className="rail-label">即将开始</h3>
              {upcoming.length === 0 ? (
                <p className="empty">接下来没有进入提醒窗口的事项。</p>
              ) : (
                <ul className="rail-list">
                  {upcoming.map((item) => {
                    const module = moduleMap.get(item.block.moduleId);
                    const color = module ? CATEGORY_MAP[module.categoryId].color : "#A9A49B";
                    return (
                      <li key={item.block.id} className="rail-item">
                        <span className="rail-dot" style={{ background: color }} />
                        <div className="rail-main">
                          <p className="rail-title">{item.block.title}</p>
                          <p className="rail-meta">
                            {msToClock(item.block.start)} 开始 · 还有{" "}
                            {Math.max(1, Math.round(item.minutesUntil))} 分钟
                          </p>
                        </div>
                        <span className="rail-tag is-soon">即将</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="rail-section">
              <h3 className="rail-label">
                待记账
                {pendingRecords.length > 0 && <em className="rail-count">{pendingRecords.length}</em>}
              </h3>
              {pendingRecords.length === 0 ? (
                <p className="empty">没有欠账。保持这个节奏。</p>
              ) : (
                <ul className="rail-list">
                  {pendingRecords.slice(0, 5).map((block) => {
                    const module = moduleMap.get(block.moduleId);
                    const color = module ? CATEGORY_MAP[module.categoryId].color : "#A9A49B";
                    return (
                      <li key={block.id} className="rail-item">
                        <span className="rail-dot" style={{ background: color }} />
                        <div className="rail-main">
                          <p className="rail-title">{block.title}</p>
                          <p className="rail-meta">
                            {relativeDayLabel(block.date, todayKey)} ·{" "}
                            {msToClock(block.start)}–{msToClock(block.start + block.durationMinutes * 60_000)}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn tiny"
                          onClick={() => setRecordTarget(block)}
                        >
                          记账
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section className="panel rail-card">
            <header className="panel-head">
              <div>
                <h2>{relativeDayLabel(selectedDate, todayKey)}概览</h2>
                <p className="panel-sub">计划 vs 实际</p>
              </div>
            </header>
            <div className="rail-ring">
              <ProgressRing
                percent={coverage}
                label="已记账"
                caption={`${formatDurationShort(dayRecorded)} / ${formatDurationShort(dayPlanned)}`}
              />
            </div>
            <dl className="rail-stats">
              <div>
                <dt>计划</dt>
                <dd>{formatDuration(dayPlanned)}</dd>
              </div>
              <div>
                <dt>已记账</dt>
                <dd>{formatDuration(dayRecorded)}</dd>
              </div>
              <div>
                <dt>完成率</dt>
                <dd>{dayRecords.length > 0 ? `${completionRate}%` : "—"}</dd>
              </div>
              <div>
                <dt>人机合作</dt>
                <dd>{dayBlocks.filter((block) => block.collaboration).length} 块</dd>
              </div>
            </dl>
          </section>

          <section className="panel rail-card is-flex">
            <header className="panel-head">
              <div>
                <h2>最近记录</h2>
                <p className="panel-sub">只读 · 带哈希指纹</p>
              </div>
              <a className="link" href="/records">
                全部 →
              </a>
            </header>
            {recentRecords.length === 0 ? (
              <p className="empty">这天还没有记录。块结束后点「记账」，写下实际发生了什么。</p>
            ) : (
              <ul className="rail-list is-plain">
                {recentRecords.map((record) => (
                  <li key={record.id} className="rail-record">
                    <div className="rail-record-top">
                      <span className="rail-title">{record.title}</span>
                      <span className={`outcome outcome-${record.outcome}`}>
                        {OUTCOME_LABEL[record.outcome]}
                      </span>
                    </div>
                    <div className="rail-record-meta">
                      <span className="mono">{msToClock(record.plannedStart)}</span>
                      <span className="dim">
                        {formatDurationShort(record.actualMinutes)} / {formatDurationShort(record.plannedMinutes)}
                      </span>
                      <span className="mono hash">{shortHash(record.hash)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </main>

      {recordTarget && (
        <RecordDialog
          block={recordTarget}
          moduleDef={moduleMap.get(recordTarget.moduleId)}
          onClose={() => setRecordTarget(null)}
          onSubmit={submitRecord}
        />
      )}

      {editTarget && (
        <BlockDialog
          block={editTarget}
          moduleDef={moduleMap.get(editTarget.moduleId)}
          onClose={() => setEditTarget(null)}
          onSave={saveBlock}
          onDelete={deleteBlock}
        />
      )}

      {moduleDialog && (
        <ModuleDialog
          module={moduleDialog.module}
          onClose={() => setModuleDialog(null)}
          onSave={saveModule}
          onDelete={moduleDialog.module?.custom ? deleteModule : undefined}
        />
      )}

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">
          <span>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                toast.action?.run();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
