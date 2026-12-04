/** 时间与日期工具：客户端与服务端共用，不引入 Node 内置模块 */

export const DAY_START_MINUTE = 6 * 60; // 06:00
export const DAY_END_MINUTE = 24 * 60; // 24:00
export const PX_PER_MINUTE = 1.4;
export const SNAP_MINUTES = 15;
export const MIN_BLOCK_MINUTES = 15;
export const WINDOW_MINUTES = DAY_END_MINUTE - DAY_START_MINUTE;

export const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
export const WEEKDAY_SHORT = ["日", "一", "二", "三", "四", "五", "六"];

export function minutesToTop(minutes: number): number {
  return (minutes - DAY_START_MINUTE) * PX_PER_MINUTE;
}

export function topToMinutes(top: number): number {
  return top / PX_PER_MINUTE + DAY_START_MINUTE;
}

export function snapMinutes(minutes: number): number {
  return Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatClock(minutesFromDayStart: number): string {
  const total = Math.max(0, Math.round(minutesFromDayStart));
  const hour = Math.floor(total / 60) % 24;
  const minute = total % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function msToClock(ms: number): string {
  return formatClock(ms / 60_000);
}

export function formatDuration(minutes: number): string {
  const value = Math.max(0, Math.round(minutes));
  if (value < 60) return `${value} 分钟`;
  const hour = Math.floor(value / 60);
  const rest = value % 60;
  return rest === 0 ? `${hour} 小时` : `${hour} 小时 ${rest} 分`;
}

export function formatDurationShort(minutes: number): string {
  const value = Math.max(0, Math.round(minutes));
  if (value < 60) return `${value}m`;
  const hour = Math.floor(value / 60);
  const rest = value % 60;
  return rest === 0 ? `${hour}h` : `${hour}h${String(rest).padStart(2, "0")}`;
}

/* ---------------- 日期键 ---------------- */

export function dateKeyOf(value: Date | number = Date.now()): string {
  const date = typeof value === "number" ? new Date(value) : value;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, 0, 0, 0, 0);
}

export function dayStartMs(key: string): number {
  return dateFromKey(key).getTime();
}

export function addDays(key: string, amount: number): string {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + amount);
  return dateKeyOf(date);
}

/** 本周（周一起算）7 天的日期键 */
export function weekKeys(anchorKey: string): string[] {
  const date = dateFromKey(anchorKey);
  const day = date.getDay(); // 0 = 周日
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setDate(monday.getDate() + offsetToMonday);
  return Array.from({ length: 7 }, (_, index) => {
    const next = new Date(monday);
    next.setDate(monday.getDate() + index);
    return dateKeyOf(next);
  });
}

export function weekdayLabel(key: string): string {
  return WEEKDAYS[dateFromKey(key).getDay()];
}

export function weekdayShort(key: string): string {
  return WEEKDAY_SHORT[dateFromKey(key).getDay()];
}

export function dayOfMonth(key: string): number {
  return dateFromKey(key).getDate();
}

export function monthDayLabel(key: string): string {
  const date = dateFromKey(key);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

export function relativeDayLabel(key: string, todayKey: string): string {
  if (key === todayKey) return "今天";
  if (key === addDays(todayKey, 1)) return "明天";
  if (key === addDays(todayKey, -1)) return "昨天";
  if (key === addDays(todayKey, 2)) return "后天";
  return weekdayLabel(key);
}

export function isWeekend(key: string): boolean {
  const day = dateFromKey(key).getDay();
  return day === 0 || day === 6;
}

/** 当前时刻在指定日期内的偏移毫秒；不是那一天则返回 null */
export function nowOffsetFor(dateKey: string, nowMs: number): number | null {
  if (dateKey !== dateKeyOf(nowMs)) return null;
  return nowMs - dayStartMs(dateKey);
}

/** 时间戳 → 当天的 HH:MM */
export function clockOfDay(epochMs: number): string {
  return msToClock(epochMs - dayStartMs(dateKeyOf(epochMs)));
}
