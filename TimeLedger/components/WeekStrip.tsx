"use client";

import type { Block, ModuleDef } from "@/lib/types";
import { CATEGORY_MAP } from "@/lib/types";
import { variantTone } from "@/lib/color";
import {
  dayOfMonth,
  formatDurationShort,
  isWeekend,
  monthDayLabel,
  weekdayShort,
  weekKeys,
} from "@/lib/time";

interface WeekStripProps {
  todayKey: string;
  selectedKey: string;
  blocks: Block[];
  modules: ModuleDef[];
  onSelect: (key: string) => void;
}

const MIN_SCALE_MINUTES = 240;
const BAR_HEIGHT = 62;

export default function WeekStrip({
  todayKey,
  selectedKey,
  blocks,
  modules,
  onSelect,
}: WeekStripProps) {
  const keys = weekKeys(todayKey);
  const moduleMap = new Map(modules.map((module) => [module.id, module]));

  const days = keys.map((key) => {
    const dayBlocks = blocks
      .filter((block) => block.date === key)
      .sort((a, b) => a.start - b.start);
    const total = dayBlocks.reduce((sum, block) => sum + block.durationMinutes, 0);
    const recorded = dayBlocks.filter((block) => block.status === "recorded").length;
    const counters = new Map<string, number>();
    const segments = dayBlocks.map((block) => {
      const module = moduleMap.get(block.moduleId);
      const base = module ? CATEGORY_MAP[module.categoryId].color : "#A9A49B";
      const index = counters.get(base) ?? 0;
      counters.set(base, index + 1);
      return { block, tone: variantTone(base, index) };
    });
    return { key, blocks: dayBlocks, segments, total, recorded };
  });

  const maxTotal = Math.max(MIN_SCALE_MINUTES, ...days.map((day) => day.total));
  const scale = BAR_HEIGHT / maxTotal;

  return (
    <section className="panel week">
      <header className="week-head">
        <div>
          <h2>本周日程</h2>
          <p className="panel-sub">一周一览 · 点某天切过去编排</p>
        </div>
        <span className="week-range">
          {monthDayLabel(keys[0])} — {monthDayLabel(keys[6])}
        </span>
      </header>

      <div className="week-days">
        {days.map((day) => {
          const isToday = day.key === todayKey;
          const isSelected = day.key === selectedKey;
          return (
            <button
              key={day.key}
              type="button"
              className={`week-day${isSelected ? " is-selected" : ""}${isToday ? " is-today" : ""}${
                isWeekend(day.key) ? " is-weekend" : ""
              }`}
              onClick={() => onSelect(day.key)}
            >
              <span className="week-wd">{isToday ? "今天" : weekdayShort(day.key)}</span>
              <span className="week-dom">{dayOfMonth(day.key)}</span>
              <span className="week-bar">
                {day.segments.map(({ block, tone }) => (
                  <span
                    key={block.id}
                    className={`week-seg${block.status === "recorded" ? " is-recorded" : ""}`}
                    style={{
                      height: Math.max(3, block.durationMinutes * scale),
                      background: tone,
                    }}
                    title={`${block.title} · ${formatDurationShort(block.durationMinutes)}`}
                  />
                ))}
              </span>
              <span className="week-total">
                {day.total > 0 ? formatDurationShort(day.total) : "—"}
              </span>
              <span className="week-count">
                {day.blocks.length > 0 ? `${day.blocks.length} 项` : "空"}
                {day.recorded > 0 ? ` · 已记 ${day.recorded}` : ""}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
