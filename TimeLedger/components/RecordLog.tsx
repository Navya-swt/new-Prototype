"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import TopBar from "./TopBar";
import { CATEGORY_MAP, OUTCOME_LABEL, type LogEntry } from "@/lib/types";
import {
  clockOfDay,
  formatDuration,
  formatDurationShort,
  monthDayLabel,
  msToClock,
} from "@/lib/time";
import { shortHash } from "@/lib/format";

interface ChainReport {
  valid: boolean;
  total: number;
  brokenAt?: number;
  reason?: string;
}

interface RecordLogProps {
  initialRecords: LogEntry[];
}

type Note = { tone: "ok" | "warn" | "err"; text: string } | null;

export default function RecordLog({ initialRecords }: RecordLogProps) {
  const [records, setRecords] = useState<LogEntry[]>(initialRecords);
  const [report, setReport] = useState<ChainReport | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);

  const stats = useMemo(() => {
    const planned = records.reduce((sum, record) => sum + record.plannedMinutes, 0);
    const actual = records.reduce((sum, record) => sum + record.actualMinutes, 0);
    const done = records.filter((record) => record.outcome === "done").length;
    return {
      planned,
      actual,
      deviation: actual - planned,
      rate: records.length > 0 ? Math.round((done / records.length) * 100) : 0,
      head: records.length > 0 ? records[records.length - 1].hash : null,
    };
  }, [records]);

  const verify = useCallback(async () => {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/records/verify", { cache: "no-store" });
      const data = (await response.json()) as ChainReport & { head?: string | null };
      setReport(data);
      setNote(
        data.valid
          ? { tone: "ok", text: `链完整：${data.total} 条记录逐条重算哈希，全部吻合。` }
          : { tone: "err", text: `第 ${data.brokenAt} 条断裂：${data.reason ?? "内容与哈希不一致"}。` },
      );
    } catch {
      setNote({ tone: "err", text: "连不上本地服务，确认 npm run dev 还在运行。" });
    } finally {
      setBusy(false);
    }
  }, []);

  const tamper = useCallback(async () => {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/records/tamper", { method: "POST" });
      const data = (await response.json()) as { state?: { records: LogEntry[] }; chain?: ChainReport };
      if (data.state) setRecords(data.state.records);
      setReport(data.chain ?? null);
      setNote({ tone: "warn", text: "已偷偷改写第 #1 条的结论——再点「校验哈希链」，看能不能发现。" });
    } catch {
      setNote({ tone: "err", text: "篡改失败（服务没响应）。" });
    } finally {
      setBusy(false);
    }
  }, []);

  const reset = useCallback(async () => {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/reset", { method: "POST" });
      const data = (await response.json()) as { state?: { records: LogEntry[] } };
      if (data.state) setRecords(data.state.records);
      setReport(null);
      setNote({ tone: "ok", text: "账本已重置为演示数据。" });
    } catch {
      setNote({ tone: "err", text: "重置失败（服务没响应）。" });
    } finally {
      setBusy(false);
    }
  }, []);

  const statusTone = report === null ? "idle" : report.valid ? "ok" : "bad";

  return (
    <div className="app">
      <TopBar
        active="records"
        note={`共 ${records.length} 条记录`}
        right={
          <Link href="/" className="btn ghost small">
            ← 回到日程
          </Link>
        }
      />

      <main className="records-main">
        <section className="panel records-hero">
          <div className="records-hero-text">
            <h1>时间流水 · 只读账本</h1>
            <p>
              每个时间块结束，写下那段时间<strong>实际</strong>发生了什么，以及你和 AI 各自交付了什么。
              记录按顺序做密码学哈希串联，改动任意一条，后面全对不上——计划可以改，事实不行。
            </p>
          </div>
          <div className="chain-box">
            <div className={`chain-status tone-${statusTone}`}>
              {report === null
                ? "尚未校验"
                : report.valid
                  ? `✓ 链完整 · ${report.total} 条`
                  : `✕ 第 #${report.brokenAt} 条断裂`}
            </div>
            <div className="chain-actions">
              <button type="button" className="btn primary" onClick={verify} disabled={busy}>
                校验哈希链
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={tamper}
                disabled={busy || records.length === 0}
                title="演示用：直接改写一条历史记录"
              >
                演示：篡改一条
              </button>
              <button type="button" className="btn ghost" onClick={reset} disabled={busy}>
                重置账本
              </button>
            </div>
            {note && <p className={`chain-note tone-${note.tone}`}>{note.text}</p>}
          </div>
        </section>

        <section className="stats-row">
          <div className="stat-card">
            <span className="stat-label">记录条数</span>
            <strong className="stat-value">{records.length}</strong>
            <span className="stat-foot">append-only</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">已记账时长</span>
            <strong className="stat-value">{formatDuration(stats.actual)}</strong>
            <span className="stat-foot">实际投入</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">完成率</span>
            <strong className="stat-value">{records.length > 0 ? `${stats.rate}%` : "—"}</strong>
            <span className="stat-foot">完成 / 全部记录</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">链头指纹</span>
            <strong className="stat-value mono smallish">
              {stats.head ? shortHash(stats.head) : "—"}
            </strong>
            <span className="stat-foot">最新一条的 sha256</span>
          </div>
        </section>

        <section className="panel records-list">
          <header className="panel-head">
            <div>
              <h2>流水明细</h2>
              <p className="panel-sub">按写入顺序排列，越靠下越新</p>
            </div>
            <span className="count-pill">{records.length}</span>
          </header>

          {records.length === 0 ? (
            <div className="empty-block">
              <p className="empty">账本还是空的。</p>
              <p className="empty-hint">
                回到日程，把已经结束的时间块「记账」，第一条流水就会出现在这里。
              </p>
              <Link href="/" className="btn primary">
                去记第一笔
              </Link>
            </div>
          ) : (
            <ol className="entries">
              {records.map((record) => {
                const category = CATEGORY_MAP[record.categoryId];
                return (
                  <li key={record.id} className="entry">
                    <div className="entry-seq">
                      <span>#{record.seq}</span>
                      <em>{clockOfDay(record.createdAt)}</em>
                    </div>
                    <div className="entry-main">
                      <div className="entry-top">
                        <span
                          className="entry-dot"
                          style={{ background: category?.color ?? "#A9A49B" }}
                          aria-hidden
                        />
                        <span className="entry-title">{record.title}</span>
                        <span className="entry-date">
                          {monthDayLabel(record.date)} · {msToClock(record.plannedStart)}
                        </span>
                        <span className={`outcome outcome-${record.outcome}`}>
                          {OUTCOME_LABEL[record.outcome]}
                        </span>
                      </div>

                      <p className="entry-summary">{record.summary}</p>

                      {(record.humanDone || record.aiDone) && (
                        <div className="entry-split">
                          {record.humanDone && (
                            <div className="split-item is-human">
                              <span className="split-label">你</span>
                              <span>{record.humanDone}</span>
                            </div>
                          )}
                          {record.aiDone && (
                            <div className="split-item is-ai">
                              <span className="split-label">AI</span>
                              <span>{record.aiDone}</span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="entry-meta">
                        <span className="mono">
                          计划 {formatDurationShort(record.plannedMinutes)} · 实际{" "}
                          {formatDurationShort(record.actualMinutes)}
                        </span>
                        <span className="tag">{record.moduleName}</span>
                        <span className="tag tag-soft">{category?.name}</span>
                        {record.reasons.map((reason) => (
                          <span key={reason} className="tag tag-soft">
                            {reason}
                          </span>
                        ))}
                      </div>

                      <div className="entry-hash">
                        <span className="mono dim">prev {shortHash(record.prevHash)}</span>
                        <span className="arrow">→</span>
                        <span className="mono strong">{shortHash(record.hash)}</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </main>
    </div>
  );
}
