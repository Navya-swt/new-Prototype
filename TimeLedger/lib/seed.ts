import { appendEntry } from "./ledger";
import { dateKeyOf, addDays, dayStartMs, snapMinutes, clamp, DAY_START_MINUTE, DAY_END_MINUTE } from "./time";
import type { AiStep, Block, CategoryId, LedgerState, ModuleDef } from "./types";

/** 内置模块库：8 个极简分类，每类 1–2 个模块 */
export const BUILTIN_MODULES: ModuleDef[] = [
  { id: "writing", name: "写作", categoryId: "create", defaultMinutes: 60 },
  { id: "prototype", name: "原型设计", categoryId: "create", defaultMinutes: 90 },
  { id: "research", name: "资料检索", categoryId: "research", defaultMinutes: 45 },
  { id: "reading", name: "深度阅读", categoryId: "read", defaultMinutes: 60 },
  { id: "review", name: "需求评审", categoryId: "collab", defaultMinutes: 45 },
  { id: "standup", name: "站会", categoryId: "collab", defaultMinutes: 15 },
  { id: "practice", name: "代码练习", categoryId: "learn", defaultMinutes: 60 },
  { id: "course", name: "课程学习", categoryId: "learn", defaultMinutes: 45 },
  { id: "idle", name: "放空", categoryId: "play", defaultMinutes: 30 },
  { id: "run", name: "跑步", categoryId: "move", defaultMinutes: 30 },
  { id: "stretch", name: "拉伸", categoryId: "move", defaultMinutes: 15 },
  { id: "nap", name: "小睡", categoryId: "rest", defaultMinutes: 20 },
  // 自定义模块示例：用户自己起的名字
  { id: "hackathon", name: "黑客松冲刺", categoryId: "create", defaultMinutes: 120, custom: true },
];

const MODULE_MAP = new Map(BUILTIN_MODULES.map((module) => [module.id, module]));

export function builtinModule(id: string): ModuleDef | undefined {
  return MODULE_MAP.get(id);
}

export function categoryOf(modules: ModuleDef[], moduleId: string): CategoryId {
  return modules.find((module) => module.id === moduleId)?.categoryId ?? "create";
}

function makeBlock(
  date: string,
  moduleId: string,
  title: string,
  startMinute: number,
  minutes: number,
  extra: Partial<Block> = {},
): Block {
  return {
    id: `${date}-${moduleId}-${startMinute}-${Math.random().toString(36).slice(2, 7)}`,
    date,
    moduleId,
    title,
    start: Math.round(startMinute) * 60_000,
    durationMinutes: minutes,
    status: "planned",
    remindBefore: 15,
    createdAt: Date.now(),
    ...extra,
  };
}

function step(name: string, tool: string, status: AiStep["status"], seq: number): AiStep {
  const now = Date.now();
  return {
    id: `seed-step-${seq}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    tool,
    status,
    // 只有正在执行的步骤带"刚刚开始"的时间戳，页面打开后它会自己往前走
    startedAt: status === "done" ? now - (6 - seq) * 60_000 : status === "running" ? now : undefined,
    endedAt: status === "done" ? now - (5 - seq) * 60_000 : undefined,
  };
}

/**
 * 演示种子：昨天（已记账）、今天（含一个待记账、一个人机合作进行中、一个即将开始的提醒）、明天（待规划）。
 * 以"现在"为锚点铺开，任何时间打开都能同时看到三种关键状态。
 */
export function createSeedState(now = Date.now()): LedgerState {
  const today = dateKeyOf(now);
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);

  const nowMinute = (now - dayStartMs(today)) / 60_000;
  const anchor = clamp(snapMinutes(nowMinute), DAY_START_MINUTE + 180, DAY_END_MINUTE - 540);

  const modules = BUILTIN_MODULES.map((module) => ({ ...module }));

  const morningResearch = makeBlock(today, "research", "竞品定价页快扫", anchor - 195, 45);
  const morningStandup = makeBlock(today, "standup", "和 AI 对一下今天的交付", anchor - 120, 15, {
    remindBefore: 5,
  });
  const writing = makeBlock(today, "writing", "产品白皮书 · 第 2 章", anchor - 90, 90, {
    collaboration: {
      humanTask: "写产品白皮书 · 第 2 章：人机协作的时间分配",
      humanOutput: "初稿 2 节 + 一张时间分配图",
      aiTask: "实现日程拖拽模块的落点吸附",
      steps: [
        step("读取原型与需求", "read_file", "done", 0),
        step("生成组件骨架", "write_file", "done", 1),
        step("编写接口层", "write_file", "done", 2),
        step("接入状态管理", "edit_file", "done", 3),
        step("运行类型检查", "run_tests", "running", 4),
        step("修复构建报错", "edit_file", "queued", 5),
        step("截图验收界面", "screenshot", "queued", 6),
      ],
    },
    remindBefore: 10,
  });
  const nextReview = makeBlock(today, "review", "和设计对齐本周范围", anchor + 5, 45, {
    remindBefore: 30,
  });

  const yesterdayOutline = makeBlock(yesterday, "writing", "白皮书 · 搭提纲", 600, 60);
  const yesterdayResearch = makeBlock(yesterday, "research", "竞品拆解：三款日程工具", 900, 45);

  const blocks: Block[] = [
    // —— 今天 ——
    morningResearch,
    morningStandup,
    writing,
    nextReview,
    makeBlock(today, "practice", "练一遍 Pointer 拖拽", anchor + 180, 60),
    makeBlock(today, "stretch", "下楼走 10 分钟", anchor + 330, 15, { remindBefore: 5 }),
    makeBlock(today, "reading", "读《深度工作》第三章", anchor + 480, 45),
    // —— 昨天：已经记账 ——
    yesterdayOutline,
    yesterdayResearch,
    // —— 明天：待规划 ——
    makeBlock(tomorrow, "prototype", "画「人机合作」面板原型", 570, 90, { remindBefore: 30 }),
    makeBlock(tomorrow, "review", "评审会：定稿范围", 720, 45),
    makeBlock(tomorrow, "run", "夜跑 3 公里", 1080, 30),
  ].filter(
    (block) =>
      block.start >= DAY_START_MINUTE * 60_000 &&
      block.start + block.durationMinutes * 60_000 <= DAY_END_MINUTE * 60_000,
  );

  const state: LedgerState = { version: 2, modules, blocks, records: [] };

  const record = (block: Block, summary: string, actualMinutes: number, outcome: "done" | "partial") => {
    if (block.status === "recorded") return;
    const module = modules.find((item) => item.id === block.moduleId);
    const entry = appendEntry(state.records[state.records.length - 1], {
      block,
      module,
      categoryId: module?.categoryId ?? "create",
      actualMinutes,
      outcome,
      summary,
      reasons: outcome === "done" ? ["提前完成"] : ["被打断"],
      createdAt: dayStartMs(block.date) + block.start + block.durationMinutes * 60_000 + 8 * 60_000,
    });
    block.status = "recorded";
    block.recordId = entry.id;
    state.records.push(entry);
  };

  record(morningResearch, "把三款的定价页都截了图，做了张对照表；结论是都按席位收费。", 40, "done");
  record(yesterdayOutline, "提纲拆成 4 节，把「为什么日程要记账」写顺了，还差数据支撑。", 55, "done");
  record(yesterdayResearch, "只拆了两款，第三款的定价页没打开就被会议叫走了。", 30, "partial");

  return state;
}
