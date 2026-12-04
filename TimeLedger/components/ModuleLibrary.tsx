"use client";

import { CATEGORIES, CATEGORY_MAP, type ModuleDef } from "@/lib/types";
import { formatDurationShort } from "@/lib/time";

interface ModuleLibraryProps {
  modules: ModuleDef[];
  usage: Record<string, number>;
  onEdit: (module: ModuleDef | null) => void;
}

export default function ModuleLibrary({ modules, usage, onEdit }: ModuleLibraryProps) {
  return (
    <aside className="panel library">
      <header className="panel-head">
        <div>
          <h2>模块库</h2>
          <p className="panel-sub">拖到时间轴即生成事项</p>
        </div>
        <button type="button" className="icon-btn" title="新建模块" onClick={() => onEdit(null)}>
          ＋
        </button>
      </header>

      <div className="library-list">
        {CATEGORIES.map((category) => {
          const items = modules.filter((module) => module.categoryId === category.id);
          if (items.length === 0) return null;
          return (
            <section key={category.id} className="lib-group">
              <h3 className="lib-title">
                <span className="lib-dot" style={{ background: category.color }} />
                {category.name}
                <em>{category.hint}</em>
              </h3>
              {items.map((module) => (
                <div
                  key={module.id}
                  className={`mod-chip${module.custom ? " is-custom" : ""}`}
                  draggable
                  title={`拖入时间轴 · 默认 ${formatDurationShort(module.defaultMinutes)}`}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", module.id);
                    event.dataTransfer.effectAllowed = "copy";
                  }}
                >
                  <span
                    className="mod-mark"
                    style={{ background: CATEGORY_MAP[module.categoryId].color }}
                  />
                  <span className="mod-name">{module.name}</span>
                  <span className="mod-dur">{formatDurationShort(module.defaultMinutes)}</span>
                  {usage[module.id] ? <span className="mod-usage">×{usage[module.id]}</span> : null}
                  <button
                    type="button"
                    className="mod-more"
                    title="编辑这个模块"
                    onClick={(event) => {
                      event.stopPropagation();
                      onEdit(module);
                    }}
                  >
                    ⋯
                  </button>
                </div>
              ))}
            </section>
          );
        })}
      </div>

      <footer className="library-foot">
        <p>8 个分类，名字随你改。自定义模块可以删，内置模块只能改名。</p>
        <button type="button" className="btn ghost small" onClick={() => onEdit(null)}>
          ＋ 新建模块
        </button>
      </footer>
    </aside>
  );
}
