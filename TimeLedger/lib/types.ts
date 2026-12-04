/**
 * 时间账本 · 领域模型（v2：人机协作版）
 *
 * 三个关键建模决定（答辩时可讲）：
 * 1. 模块（Module）只描述"类型 + 默认时长"，不带日期；日程块（Block）才是某天某段时间的实例。
 * 2. 日程块分"规划态 / 记录态"；只有结束的块才能被记录，记录写入只读账本。
 * 3. 人机合作是块上的可选附件（collaboration）：人类分工与 AI 执行流分开存，
 *    AI 步骤是可推进的状态机，UI 上的"正在调用 xxx"直接读步骤状态。
 */

export type CategoryId =
  | "create"
  | "research"
  | "read"
  | "collab"
  | "learn"
  | "play"
  | "move"
  | "rest";

export interface CategoryDef {
  id: CategoryId;
  name: string;
  /** 莫兰迪低饱和色 */
  color: string;
  hint: string;
}

export const CATEGORIES: CategoryDef[] = [
  { id: "create", name: "创作", color: "#B98A7E", hint: "从无到有地写、画、做" },
  { id: "research", name: "调研", color: "#8FA08A", hint: "找资料、比方案、下判断" },
  { id: "read", name: "阅读", color: "#9C93B8", hint: "整段输入，不被打断" },
  { id: "collab", name: "协作", color: "#8CA6B8", hint: "对齐、评审、和人一起推进" },
  { id: "learn", name: "学习", color: "#C0A87E", hint: "刻意练习，允许慢" },
  { id: "play", name: "娱乐", color: "#C098A4", hint: "主动放松，不是刷到麻木" },
  { id: "move", name: "锻炼", color: "#7F9E9B", hint: "身体先动起来" },
  { id: "rest", name: "休息", color: "#A9A49B", hint: "离开屏幕" },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryDef> = Object.fromEntries(
  CATEGORIES.map((category) => [category.id, category]),
) as Record<CategoryId, CategoryDef>;

export interface ModuleDef {
  id: string;
  name: string;
  categoryId: CategoryId;
  defaultMinutes: number;
  /** 用户自建模块：可改名、可删除 */
  custom?: boolean;
}

export type BlockStatus = "planned" | "recorded";

export type StepStatus = "queued" | "running" | "done";

export interface AiStep {
  id: string;
  /** 步骤名，例如"生成组件骨架" */
  name: string;
  /** 该步骤会调用什么能力，UI 上显示"正在调用 · write_file" */
  tool: string;
  status: StepStatus;
  startedAt?: number;
  endedAt?: number;
}

export interface Collaboration {
  /** 人类（用户）承担的工作，例如"写产品白皮书" */
  humanTask: string;
  /** 人类这一段的产出，例如"白皮书 3 节初稿" */
  humanOutput: string;
  /** AI 助理承担的工作，例如"实现拖拽模块" */
  aiTask: string;
  steps: AiStep[];
}

export interface Block {
  id: string;
  /** YYYY-MM-DD，块所属的那一天 */
  date: string;
  moduleId: string;
  title: string;
  /** 当日 00:00 起的毫秒偏移 */
  start: number;
  durationMinutes: number;
  status: BlockStatus;
  recordId?: string;
  /** 提前多少分钟提醒 */
  remindBefore: number;
  collaboration?: Collaboration;
  createdAt: number;
}

export type Outcome = "done" | "partial" | "missed";

export interface LogEntry {
  seq: number;
  id: string;
  blockId: string;
  date: string;
  moduleName: string;
  categoryId: CategoryId;
  title: string;
  plannedStart: number;
  plannedMinutes: number;
  actualMinutes: number;
  outcome: Outcome;
  /** 这段时间具体完成了什么 */
  summary: string;
  /** 人类与 AI 各自的实际分工（人机合作块才有） */
  humanDone?: string;
  aiDone?: string;
  reasons: string[];
  createdAt: number;
  prevHash: string;
  hash: string;
}

export interface LedgerState {
  version: 2;
  modules: ModuleDef[];
  blocks: Block[];
  records: LogEntry[];
}

/** AI 步骤模板库：UI 上"直接拉取步骤名称" */
export interface StepTemplate {
  name: string;
  tool: string;
}

export const STEP_TEMPLATES: StepTemplate[] = [
  { name: "读取原型与需求", tool: "read_file" },
  { name: "澄清边界条件", tool: "ask_user" },
  { name: "生成组件骨架", tool: "write_file" },
  { name: "编写接口层", tool: "write_file" },
  { name: "接入状态管理", tool: "edit_file" },
  { name: "运行类型检查", tool: "run_tests" },
  { name: "修复构建报错", tool: "edit_file" },
  { name: "截图验收界面", tool: "screenshot" },
  { name: "补充单元测试", tool: "run_tests" },
  { name: "整理变更说明", tool: "write_file" },
];

export const OUTCOME_LABEL: Record<Outcome, string> = {
  done: "完成",
  partial: "部分完成",
  missed: "未开始",
};

export const REASON_OPTIONS = [
  "被打断",
  "低估难度",
  "提前完成",
  "会议超时",
  "状态不佳",
  "计划外插入",
] as const;

export const REMIND_OPTIONS = [5, 10, 15, 30] as const;
