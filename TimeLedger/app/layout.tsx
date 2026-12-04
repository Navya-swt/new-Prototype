import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "时间账本 · 人机协作日程",
  description:
    "把一天拆成模块拖进时间轴；同一段时间里你写你的、AI 跑它的；结束后记一笔，写进不可篡改的流水。",
};

export const viewport: Viewport = {
  themeColor: "#f1ede6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
