"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Block, ModuleDef } from "@/lib/types";
import { CATEGORY_MAP } from "@/lib/types";
import { variantTone } from "@/lib/color";
import { computeLanes } from "@/lib/layout";
import { runningStep, stepProgress } from "@/lib/steps";
import {
  DAY_END_MINUTE,
  DAY_START_MINUTE,
  MIN_BLOCK_MINUTES,
  PX_PER_MINUTE,
  WINDOW_MINUTES,
  clamp,
  dayStartMs,
  formatClock,
  formatDurationShort,
  minutesToTop,
  msToClock,
  snapMinutes,
  topToMinutes,
} from "@/lib/time";

export interface BlockPatch {
  start?: number;
  durationMinutes?: number;
}

interface DayTimelineProps {
  blocks: Block[];
  modules: ModuleDef[];
  dateKey: string;
  todayKey: string;
  nowMs: number | null;
  onCreate: (moduleId: string, startMs: number) => void;
  onChange: (id: string, patch: BlockPatch, commit: boolean) => void;
  onBlockClick: (block: Block) => void;
}

type DragMode = "move" | "resize";

interface DragState {
  mode: DragMode;
  id: string;
  pointerStartY: number;
  lastClientY: number;
  originStart: number;
  originDuration: number;
  moved: boolean;
  lastStart: number;
  lastDuration: number;
  scrollStart: number;
}

const HOURS = Array.from(
  { length: (DAY_END_MINUTE - DAY_START_MINUTE) / 60 + 1 },
  (_, index) => DAY_START_MINUTE + index * 60,
);

function cut(value: string, max = 18): string {
  if (!value) return "";
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export default function DayTimeline({
  blocks,
  modules,
  dateKey,
  todayKey,
  nowMs,
  onCreate,
  onChange,
  onBlockClick,
}: DayTimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const rafRef = useRef<number | null>(null);
  const scrolledRef = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropMinute, setDropMinute] = useState<number | null>(null);

  const moduleMap = new Map(modules.map((module) => [module.id, module]));
  const isToday = dateKey === todayKey;

  /** 同类事项依次给一点明度偏移，叠在一起也能分清 */
  const toneByBlock = useMemo(() => {
    const tones = new Map<string, string>();
    const counters = new Map<string, number>();
    for (const block of blocks) {
      const module = moduleMap.get(block.moduleId);
      const base = module ? CATEGORY_MAP[module.categoryId].color : "#A9A49B";
      const index = counters.get(base) ?? 0;
      counters.set(base, index + 1);
      tones.set(block.id, variantTone(base, index));
    }
    return tones;
  }, [blocks, modules]);

  /** 每块的分类原色（不压暗），用于底色和左侧色条 */
  const colorByBlock = useMemo(() => {
    const colors = new Map<string, string>();
    for (const block of blocks) {
      const module = moduleMap.get(block.moduleId);
      colors.set(block.id, module ? CATEGORY_MAP[module.categoryId].color : "#A9A49B");
    }
    return colors;
  }, [blocks, modules]);
  /** 重叠的块并排摆放；同一簇共用同一底色（取时长最长那件的颜色） */
  const { placements, toneById, shareById } = useMemo(() => {
    const lanes = computeLanes(
      blocks.map((block) => ({
        id: block.id,
        start: block.start,
        end: block.start + block.durationMinutes * 60_000,
      })),
    );

    const repByCluster = new Map<string, string>();
    for (const block of blocks) {
      const placement = lanes.get(block.id);
      if (!placement) continue;
      const currentId = repByCluster.get(placement.clusterId);
      if (!currentId) {
        repByCluster.set(placement.clusterId, block.id);
        continue;
      }
      const current = blocks.find((item) => item.id === currentId);
      if (current && block.durationMinutes > current.durationMinutes) {
        repByCluster.set(placement.clusterId, block.id);
      }
    }

    const tones = new Map<string, string>();
    const shares = new Map<string, string>();
    for (const block of blocks) {
      const placement = lanes.get(block.id);
      const repId = placement ? repByCluster.get(placement.clusterId) ?? block.id : block.id;
      tones.set(block.id, toneByBlock.get(repId) ?? toneByBlock.get(block.id) ?? "#A9A49B");
      shares.set(block.id, colorByBlock.get(repId) ?? colorByBlock.get(block.id) ?? "#A9A49B");
    }

    return { placements: lanes, toneById: tones, shareById: shares };
  }, [blocks, colorByBlock, toneByBlock]);
  const nowOffset = isToday && nowMs != null ? nowMs - dayStartMs(dateKey) : null;
  const nowMinute = nowOffset == null ? null : nowOffset / 60_000;

  const needsRecord = (block: Block): boolean => {
    if (block.status !== "planned") return false;
    const end = block.start + block.durationMinutes * 60_000;
    if (block.date < todayKey) return true;
    if (!isToday) return false;
    return nowOffset != null && end <= nowOffset;
  };

  useEffect(() => {
    if (nowMinute == null || scrolledRef.current) return;
    const element = scrollRef.current;
    if (!element) return;
    scrolledRef.current = true;
    const nowTop = minutesToTop(nowMinute) - 150;
    const firstStart =
      blocks.length > 0 ? Math.min(...blocks.map((block) => block.start / 60_000)) : null;
    const firstTop = firstStart != null ? minutesToTop(firstStart) - 18 : nowTop;
    element.scrollTop = Math.max(0, Math.min(nowTop, firstTop));
    // 只在首次拿到"现在"时定位，之后交给用户滚动
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowMinute]);

  const minuteFromClientY = (clientY: number): number | null => {
    const element = trackRef.current;
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    const raw = topToMinutes(clientY - rect.top);
    return clamp(snapMinutes(raw), DAY_START_MINUTE, DAY_END_MINUTE - MIN_BLOCK_MINUTES);
  };

  const startDrag = (event: React.PointerEvent<HTMLElement>, block: Block, mode: DragMode) => {
    if (block.status === "recorded") return;
    event.preventDefault();
    event.stopPropagation();

    dragRef.current = {
      mode,
      id: block.id,
      pointerStartY: event.clientY,
      lastClientY: event.clientY,
      originStart: block.start / 60_000,
      originDuration: block.durationMinutes,
      moved: false,
      lastStart: block.start,
      lastDuration: block.durationMinutes,
      scrollStart: scrollRef.current?.scrollTop ?? 0,
    };
    setDraggingId(block.id);

    const applyDrag = () => {
      const drag = dragRef.current;
      if (!drag) return;
      // 拖动过程中容器可能被自动滚屏滚动，位移要把滚动量算进去
      const scrollDelta = (scrollRef.current?.scrollTop ?? 0) - drag.scrollStart;
      const dy = drag.lastClientY - drag.pointerStartY + scrollDelta;
      if (!drag.moved && Math.abs(dy) < 4) return;
      drag.moved = true;

      if (drag.mode === "move") {
        const minute = clamp(
          snapMinutes(drag.originStart + dy / PX_PER_MINUTE),
          DAY_START_MINUTE,
          DAY_END_MINUTE - drag.originDuration,
        );
        const start = minute * 60_000;
        if (start !== drag.lastStart) {
          drag.lastStart = start;
          onChange(drag.id, { start }, false);
        }
      } else {
        const duration = clamp(
          snapMinutes(drag.originDuration + dy / PX_PER_MINUTE),
          MIN_BLOCK_MINUTES,
          DAY_END_MINUTE - drag.originStart,
        );
        if (duration !== drag.lastDuration) {
          drag.lastDuration = duration;
          onChange(drag.id, { durationMinutes: duration }, false);
        }
      }
    };

    /** 指针停在时间轴上下边缘时持续滚屏（pointermove 不会一直触发） */
    const tick = () => {
      const drag = dragRef.current;
      const scroller = scrollRef.current;
      if (!drag || !scroller) {
        rafRef.current = null;
        return;
      }
      if (drag.moved) {
        const rect = scroller.getBoundingClientRect();
        const edge = 56;
        let speed = 0;
        if (drag.lastClientY < rect.top + edge) {
          speed = -Math.min(14, Math.ceil((rect.top + edge - drag.lastClientY) / 5));
        } else if (drag.lastClientY > rect.bottom - edge) {
          speed = Math.min(14, Math.ceil((drag.lastClientY - (rect.bottom - edge)) / 5));
        }
        if (speed !== 0) {
          const before = scroller.scrollTop;
          scroller.scrollTop = before + speed;
          if (scroller.scrollTop !== before) applyDrag();
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    const onMove = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      drag.lastClientY = ev.clientY;
      applyDrag();
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const drag = dragRef.current;
      dragRef.current = null;
      setDraggingId(null);
      if (!drag) return;
      if (drag.moved) {
        onChange(
          drag.id,
          drag.mode === "move" ? { start: drag.lastStart } : { durationMinutes: drag.lastDuration },
          true,
        );
      } else {
        onBlockClick(block);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  useEffect(
    () => () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!draggingId) return;
    const previous = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.userSelect = previous;
    };
  }, [draggingId]);

  return (
    <div className="timeline">
      <div className="tl-scroll" ref={scrollRef}>
        <div className="tl-body" style={{ height: WINDOW_MINUTES * PX_PER_MINUTE }}>
          {nowMinute != null && nowMinute > DAY_START_MINUTE && (
            <div className="tl-past" style={{ height: minutesToTop(nowMinute) }} aria-hidden />
          )}

          {HOURS.map((hour) => (
            <div key={hour} className="tl-hour" style={{ top: minutesToTop(hour) }}>
              <span className="tl-hour-label">{formatClock(hour)}</span>
            </div>
          ))}
          {HOURS.slice(0, -1).map((hour) => (
            <div
              key={`half-${hour}`}
              className="tl-half"
              style={{ top: minutesToTop(hour + 30) }}
              aria-hidden
            />
          ))}

          <div
            className={`tl-track${dropMinute != null ? " is-dropping" : ""}`}
            ref={trackRef}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
              setDropMinute(minuteFromClientY(event.clientY));
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              setDropMinute(null);
            }}
            onDrop={(event) => {
              event.preventDefault();
              const moduleId = event.dataTransfer.getData("text/plain");
              const minute = minuteFromClientY(event.clientY);
              setDropMinute(null);
              if (moduleId && minute != null) onCreate(moduleId, minute * 60_000);
            }}
          >
            {dropMinute != null && (
              <div className="tl-drop-hint" style={{ top: minutesToTop(dropMinute) }}>
                <span>{formatClock(dropMinute)}</span>
              </div>
            )}

            {blocks.map((block) => {
              const module = moduleMap.get(block.moduleId);
              const category = module ? CATEGORY_MAP[module.categoryId] : undefined;
              const color = colorByBlock.get(block.id) ?? "#A9A49B";
              const tone = toneById.get(block.id) ?? toneByBlock.get(block.id) ?? color;
              const share = shareById.get(block.id) ?? color;
              const placement = placements.get(block.id);
              const lane = placement?.lane ?? 0;
              const laneCount = placement?.laneCount ?? 1;
              const laneWidth = 100 / laneCount;
              const startMinute = block.start / 60_000;
              const endMinute = startMinute + block.durationMinutes;
              const top = minutesToTop(startMinute);
              const height = Math.max(30, block.durationMinutes * PX_PER_MINUTE - 3);
              const due = needsRecord(block);
              const live =
                nowOffset != null &&
                block.status === "planned" &&
                block.start <= nowOffset &&
                block.start + block.durationMinutes * 60_000 > nowOffset;
              const compact = height < 74;
              const tiny = height < 48;
              const collab = block.collaboration;
              const running = collab ? runningStep(collab.steps) : undefined;
              const progress = collab ? stepProgress(collab.steps) : null;

              return (
                <article
                  key={block.id}
                  className={[
                    "blk",
                    compact ? "is-compact" : "",
                    tiny ? "is-tiny" : "",
                    due ? "is-due" : "",
                    live ? "is-live" : "",
                    block.status === "recorded" ? "is-recorded" : "",
                    collab ? "is-pair" : "",
                    draggingId === block.id ? "is-dragging" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  style={
                    {
                      top,
                      height,
                      left: `calc(${lane * laneWidth}% + 2px)`,
                      right: "auto",
                      width: `calc(${laneWidth}% - ${laneCount > 1 ? 4 : 6}px)`,
                      ["--c" as string]: color,
                      ["--tone" as string]: tone,
                      ["--share" as string]: share,
                    } as React.CSSProperties
                  }
                  onPointerDown={(event) => startDrag(event, block, "move")}
                >
                  <span className="blk-rail" aria-hidden />
                  <div className="blk-body">
                    <div className="blk-head">
                      <span className="blk-time">
                        {msToClock(block.start)}–{msToClock(endMinute * 60_000)}
                      </span>
                      {due && <span className="blk-flag">待记录</span>}
                      {block.status === "recorded" && <span className="blk-flag is-ok">已记录</span>}
                      {live && <span className="blk-flag is-live">进行中</span>}
                    </div>

                    <p className="blk-title">{block.title}</p>

                    {collab && !tiny && (
                      <div className="blk-lanes">
                        <span className="lane lane-human">
                          <i aria-hidden />
                          你 · {cut(collab.humanTask || "未填写", compact ? 10 : 16)}
                        </span>
                        <span className={`lane lane-ai${running ? " is-running" : ""}`}>
                          <i aria-hidden />
                          {running
                            ? `正在调用 · ${cut(running.name, compact ? 10 : 14)}`
                            : `AI · ${cut(collab.aiTask || "待分配", compact ? 10 : 14)}`}
                        </span>
                      </div>
                    )}

                    {!compact && (
                      <div className="blk-foot">
                        <span>{module?.name}</span>
                        <span className="dot">·</span>
                        <span>{formatDurationShort(block.durationMinutes)}</span>
                        {progress && progress.total > 0 && (
                          <span className="blk-progress">
                            {progress.done}/{progress.total}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {block.status === "planned" && (
                    <span
                      className="blk-handle"
                      title="拖动调整时长"
                      onPointerDown={(event) => startDrag(event, block, "resize")}
                    />
                  )}
                </article>
              );
            })}

            {nowMinute != null && nowMinute >= DAY_START_MINUTE && nowMinute <= DAY_END_MINUTE && (
              <div className="tl-now" style={{ top: minutesToTop(nowMinute) }}>
                <span className="tl-now-dot" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
