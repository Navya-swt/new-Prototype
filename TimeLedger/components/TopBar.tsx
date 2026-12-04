"use client";

import Link from "next/link";
import type { ReactNode } from "react";

const NAV = [
  { href: "/", key: "plan", label: "日程" },
  { href: "/pair", key: "pair", label: "人机合作" },
  { href: "/records", key: "records", label: "记录" },
] as const;

interface TopBarProps {
  active: (typeof NAV)[number]["key"];
  note?: string;
  right?: ReactNode;
}

export default function TopBar({ active, note, right }: TopBarProps) {
  return (
    <header className="topbar">
      <Link className="brand" href="/">
        <span className="brand-mark" aria-hidden>
          账
        </span>
        <span className="brand-text">
          <span className="brand-name">时间账本</span>
          <span className="brand-sub">TimeLedger · 人机协作日程</span>
        </span>
      </Link>

      <nav className="topnav">
        {NAV.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            className={`nav-link${item.key === active ? " is-active" : ""}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="topbar-right">
        {note && <span className="date-chip">{note}</span>}
        {right}
      </div>
    </header>
  );
}
