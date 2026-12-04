"use client";

import { useEffect, useState } from "react";
import { CATEGORY_MAP, REMIND_OPTIONS, type Block, type Collaboration, type ModuleDef } from "@/lib/types";
import { msToClock } from "@/lib/time";

export interface BlockSavePatch {
  title: string;
  durationMinutes: number;
  remindBefore: number;
  collaboration: Collaboration | null;
}

interface BlockDialogProps {
  block: Block;
  moduleDef?: ModuleDef;
  onClose: () => void;
  onSave: (patch: BlockSavePatch) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
}

const DURATIONS = [15, 20, 30, 45, 60, 90, 120];

export default function BlockDialog({ block, moduleDef, onClose, onSave, onDelete }: BlockDialogProps) {
  const [title, setTitle] = useState(block.title);
  const [duration, setDuration] = useState(block.durationMinutes);
  const [remindBefore, setRemindBefore] = useState(block.remindBefore);
  const [pair, setPair] = useState(Boolean(block.collaboration));
  const [humanTask, setHumanTask] = useState(block.collaboration?.humanTask ?? "");
  const [humanOutput, setHumanOutput] = useState(block.collaboration?.humanOutput ?? "");
  const [aiTask, setAiTask] = useState(block.collaboration?.aiTask ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const category = moduleDef ? CATEGORY_MAP[moduleDef.categoryId] : undefined;
  const stepCount = block.collaboration?.steps.length ?? 0;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    const message = await onSave({
      title: title.trim() || block.title,
      durationMinutes: duration,
      remindBefore,
      collaboration: pair
        ? {
            humanTask: humanTask.trim(),
            humanOutput: humanOutput.trim(),
            aiTask: aiTask.trim(),
            steps: block.collaboration?.steps ?? [],
          }
        : null,
    });
    setPending(false);
    if (message) setError(message);
  };

  const remove = async () => {
    if (pending) return;
    setPending(true);
    const message = await onDelete();
    setPending(false);
    if (message) setError(message);
  };

  return (
    <div
      className="overlay"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="block-dialog-title">
        <header className="dialog-head">
          <div className="dialog-head-text">
            <p className="dialog-kicker">时间块设置</p>
            <h2 id="block-dialog-title">{block.title}</h2>
            <div className="dialog-meta">
              {category && (
                <span className="chip" style={{ ["--c" as string]: category.color } as React.CSSProperties}>
                  <span className="chip-dot" style={{ background: category.color }} />
                  {category.name}
                </span>
              )}
              <span className="mono">
                {msToClock(block.start)} – {msToClock(block.start + duration * 60_000)}
              </span>
              <span className="dim">{moduleDef?.name}</span>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </header>

        <form className="dialog-form" onSubmit={save}>
          <label className="field">
            <span className="field-title">事项名称</span>
            <input
              className="input"
              value={title}
              maxLength={80}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="这段时间要推进什么？"
            />
          </label>

          <fieldset className="field">
            <legend>时长</legend>
            <div className="chips">
              {DURATIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`chip-btn${duration === value ? " is-active" : ""}`}
                  onClick={() => setDuration(value)}
                >
                  {value < 60 ? `${value} 分钟` : `${value / 60} 小时`}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="field">
            <legend>
              提前提醒
              <span className="legend-note">到点前用桌面通知和站内提示告诉你</span>
            </legend>
            <div className="chips">
              {[0, ...REMIND_OPTIONS].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`chip-btn${remindBefore === value ? " is-active" : ""}`}
                  onClick={() => setRemindBefore(value)}
                >
                  {value === 0 ? "不提醒" : `${value} 分钟前`}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="pair-toggle">
            <div>
              <strong>人机合作</strong>
              <p>这一段由你和 AI 助理分工完成：你写你的，它跑它的。</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={pair}
              className={`switch${pair ? " is-on" : ""}`}
              onClick={() => setPair((value) => !value)}
            >
              <span />
            </button>
          </div>

          {pair && (
            <div className="pair-fields">
              <label className="field">
                <span className="field-title">
                  你负责 <em>*</em>
                </span>
                <input
                  className="input"
                  value={humanTask}
                  maxLength={120}
                  placeholder="例：写产品白皮书 · 第 2 章"
                  onChange={(event) => setHumanTask(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-title">你的产出</span>
                <input
                  className="input"
                  value={humanOutput}
                  maxLength={120}
                  placeholder="例：初稿 2 节 + 一张时间分配图"
                  onChange={(event) => setHumanOutput(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-title">AI 助理负责</span>
                <input
                  className="input"
                  value={aiTask}
                  maxLength={120}
                  placeholder="例：实现日程拖拽模块"
                  onChange={(event) => setAiTask(event.target.value)}
                />
              </label>
              <p className="pair-hint">
                {stepCount > 0
                  ? `已有 ${stepCount} 个 AI 步骤，去「人机合作」页推进执行。`
                  : "保存后去「人机合作」页，从步骤库里拉取它要执行的步骤。"}
              </p>
            </div>
          )}

          {error && <p className="form-error">{error}</p>}

          <footer className="dialog-actions">
            <button type="button" className="btn danger-ghost" onClick={remove} disabled={pending}>
              删除时间块
            </button>
            <div className="dialog-buttons">
              <button type="button" className="btn ghost" onClick={onClose} disabled={pending}>
                取消
              </button>
              <button type="submit" className="btn primary" disabled={pending}>
                {pending ? "保存中…" : "保存"}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
