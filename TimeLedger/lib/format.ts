/** 纯格式化工具：客户端与服务端共用，不引入 Node 内置模块 */

export function shortHash(hash: string): string {
  if (!hash) return "";
  return `${hash.slice(0, 8)}…${hash.slice(-4)}`;
}

export function pluralCount(count: number, unit: string): string {
  return `${count} ${unit}`;
}
