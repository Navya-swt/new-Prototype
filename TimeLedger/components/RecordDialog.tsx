"use client";

import { useEffect, useRef, useState } from "react";
import {
  CATEGORY_MAP,
  OUTCOME_LABEL,
  REASON_OPTIONS,
  type Block,
  type ModuleDef,
  type Outcome,
} from "@/lib/types";
import { formatDuration, msToClock } from "@/lib/time";

interface RecordDialogProps {
  block: Block;
  moduleDef?: ModuleDef;
  onClose: () => void;
  /** 返回错误文案；null 表示写入成功 */
  onSubmit: (payload: {
    outcome: Outcome;
    actualMinutes: number;
    summary: string;
    reasons: string[];
    humanDone?: string;
    aiDone?: string;
  }) => Promise<string | null>;
}

const OUTCOMES: Outcome[] = ["done", "partial", "missed"];

const PLACEHOLDER: Record<Outcome, string> = {
  done: "例：第 2 章初稿写完，人机分工那段补了图；接口层也跑通了。",
  partial: "例：白皮书只写了 1 节；AI 那边卡在构建报错，还没修完。",
  missed: "例：被线上问题打断，整段时间都在处理故障。",
};

export default function RecordDialog({ block, moduleDef, onClose, onSubmit }: RecordDialogProps) {
  const [outcome, setOutcome] = useState<Outcome>("done");
  const [actualMinutes, setActualMinutes] = useState(block.durationMinutes);
  const [summary, setSummary] = useState("");
  const [reasons, setReasons] = useState<string[]>([]);
  const [humanDone, setHumanDone] = useState(block.collaboration?.humanOutput ?? "");
  const doneSteps = (block.collaboration?.steps ?? []).filter((step) => step.status === "done");
  const [aiDone, setAiDone] = useState(doneSteps.map((step) => step.name).join("、"));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const endMinute = (block.start + block.durationMinutes * 60_000) / 60_000;
  const category = moduleDef ? CATEGORY_MAP[moduleDef.categoryId] : undefined;

  useEffect(() => {
    textareaRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const toggleReason = (reason: string) => {
    setReasons((current) =>
      current.includes(reason)
        ? current.filter((item) => item !== reason)
        : [...current, reason].slice(0, 4),
    );
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setError(null);
    if (summary.trim().length < 2) {
      setError("至少写一句：这段时间到底完成了什么。");
      return;
    }
    setPending(true);
    const message = await onSubmit({
      outcome,
      actualMinutes,
      summary: summary.trim(),
      reasons,
      humanDone: humanDone.trim() || undefined,
      aiDone: aiDone.trim() || undefined,
    });
    setPending(false);
    if (message) setError(message);
  };

  return (
    <div
      className="overlay"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="record-dialog-title">
        <header className="dialog-head">
          <div className="dialog-head-text">
            <p className="dialog-kicker">时间结束 · 记账</p>
            <h2 id="record-dialog-title">{block.title}</h2>
            <div className="dialog-meta">
              {category && (
                <span className="chip" style={{ ["--c" as string]: category.color } as React.CSSProperties}>
                  <span className="chip-dot" style={{ background: category.color }} />
                  {category.name}
                </span>
              )}
              <span className="mono">
                {msToClock(block.start)} – {msToClock(endMinute * 60_000)}
              </span>
              <span className="dim">计划 {formatDuration(block.durationMinutes)}</span>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </header>

        <form onSubmit={submit} className="dialog-form">
          <fieldset className="field">
            <legend>完成情况</legend>
            <div className="segmented">
              {OUTCOMES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`segment${outcome === value ? " is-active" : ""}`}
                  data-outcome={value}
                  onClick={() => setOutcome(value)}
                >
                  {OUTCOME_LABEL[value]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="field">
            <legend>
              实际投入 <b>{actualMinutes} 分钟</b>
              <span className="legend-note">
                计划 {block.durationMinutes} 分钟 · 偏差{" "}
                {actualMinutes - block.durationMinutes >= 0 ? "+" : ""}
                {actualMinutes - block.durationMinutes}
              </span>
            </legend>
            <input
              className="slider"
              type="range"
              min={0}
              max={Math.max(block.durationMinutes * 2, 60)}
              step={5}
              value={actualMinutes}
              onChange={(event) => setActualMinutes(Number(event.target.value))}
            />
          </fieldset>

          {block.collaboration && (
            <div className="pair-done">
              <label className="field">
                <span className="field-title">你实际交付了什么</span>
                <input
                  className="input"
                  value={humanDone}
                  maxLength={120}
                  placeholder="例：第 2 章初稿 + 分工图"
                  onChange={(event) => setHumanDone(event.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-title">AI 实际跑完了哪些步骤</span>
                <input
                  className="input"
                  value={aiDone}
                  maxLength={160}
                  placeholder="例：组件骨架、接口层、类型检查"
                  onChange={(event) => setAiDone(event.target.value)}
                />
              </label>
            </div>
          )}

          <label className="field">
            <span className="field-title">
              这段时间具体完成了什么 <em>*</em>
            </span>
            <textarea
              ref={textareaRef}
              className="textarea"
              rows={4}
              maxLength={600}
              value={summary}
              placeholder={PLACEHOLDER[outcome]}
              onChange={(event) => setSummary(event.target.value)}
            />
            <span className="counter">{summary.length} / 600</span>
          </label>

          <fieldset className="field">
            <legend>
              偏差归因 <span className="legend-note">最多选 4 个</span>
            </legend>
            <div className="chips">
              {REASON_OPTIONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  className={`chip-btn${reasons.includes(reason) ? " is-active" : ""}`}
                  onClick={() => toggleReason(reason)}
                >
                  {reason}
                </button>
              ))}
            </div>
          </fieldset>

          {error && <p className="form-error">{error}</p>}

          <footer className="dialog-actions">
            <p className="dialog-note">提交后写入只读账本，带哈希指纹，不可修改。</p>
            <div className="dialog-buttons">
              <button type="button" className="btn ghost" onClick={onClose} disabled={pending}>
                再等等
              </button>
              <button type="submit" className="btn primary" disabled={pending || summary.trim().length < 2}>
                {pending ? "写入中…" : "记入账本"}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
