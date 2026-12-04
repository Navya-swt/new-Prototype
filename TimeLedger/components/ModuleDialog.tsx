"use client";

import { useEffect, useState } from "react";
import { CATEGORIES, type CategoryId, type ModuleDef } from "@/lib/types";

interface ModuleDialogProps {
  module: ModuleDef | null;
  onClose: () => void;
  onSave: (payload: {
    name: string;
    categoryId: CategoryId;
    defaultMinutes: number;
  }) => Promise<string | null>;
  onDelete?: () => Promise<string | null>;
}

const DURATIONS = [15, 20, 30, 45, 60, 90, 120];

export default function ModuleDialog({ module, onClose, onSave, onDelete }: ModuleDialogProps) {
  const [name, setName] = useState(module?.name ?? "");
  const [categoryId, setCategoryId] = useState<CategoryId>(module?.categoryId ?? "create");
  const [minutes, setMinutes] = useState(module?.defaultMinutes ?? 45);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("给模块起个名字吧。");
      return;
    }
    setPending(true);
    setError(null);
    const message = await onSave({ name: trimmed, categoryId, defaultMinutes: minutes });
    setPending(false);
    if (message) setError(message);
  };

  const remove = async () => {
    if (!onDelete || pending) return;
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
      <div className="dialog dialog-sm" role="dialog" aria-modal="true" aria-labelledby="module-dialog-title">
        <header className="dialog-head">
          <div className="dialog-head-text">
            <p className="dialog-kicker">{module ? "编辑模块" : "新建模块"}</p>
            <h2 id="module-dialog-title">{module ? module.name : "给自己造一个时间元件"}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </header>

        <form className="dialog-form" onSubmit={submit}>
          <label className="field">
            <span className="field-title">模块名称</span>
            <input
              className="input"
              value={name}
              maxLength={20}
              autoFocus
              placeholder="比如「写白皮书」「拆竞品」"
              onChange={(event) => setName(event.target.value)}
            />
          </label>

          <fieldset className="field">
            <legend>归类</legend>
            <div className="chips">
              {CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={`chip-btn${categoryId === category.id ? " is-active" : ""}`}
                  onClick={() => setCategoryId(category.id)}
                >
                  <span className="chip-dot" style={{ background: category.color }} />
                  {category.name}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="field">
            <legend>默认时长</legend>
            <div className="chips">
              {DURATIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`chip-btn${minutes === value ? " is-active" : ""}`}
                  onClick={() => setMinutes(value)}
                >
                  {value < 60 ? `${value} 分钟` : `${value / 60} 小时`}
                </button>
              ))}
            </div>
          </fieldset>

          {error && <p className="form-error">{error}</p>}

          <footer className="dialog-actions">
            {module?.custom && onDelete ? (
              <button type="button" className="btn danger-ghost" onClick={remove} disabled={pending}>
                删除模块
              </button>
            ) : (
              <span className="dialog-note">
                {module ? "内置模块不能删除，但可以改名和改默认时长。" : "自定义模块会出现在对应分类里。"}
              </span>
            )}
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
