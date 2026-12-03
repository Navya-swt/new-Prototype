/**
 * 端到端冒烟测试：直接打真实接口，覆盖建块 / 改块 / 模块管理 / 记账 / 链校验 / 篡改 / 重置。
 * 用法：先 `npm run dev`，再 `npm run smoke`（可用 SMOKE_BASE 覆盖地址）。
 */

const BASE = process.env.SMOKE_BASE ?? "http://127.0.0.1:3100";

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function json(path, init) {
  const response = await fetch(`${BASE}${path}`, init);
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

const post = (path, body) =>
  json(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const patch = (path, body) =>
  json(path, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

function dateKey(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const TODAY = dateKey(0);
const YESTERDAY = dateKey(-1);

async function main() {
  console.log(`\n时间账本 v2 · 冒烟测试 @ ${BASE}\n`);

  console.log("[1] 三个页面可达");
  for (const path of ["/", "/pair", "/records"]) {
    const response = await fetch(`${BASE}${path}`);
    const html = await response.text();
    check(`GET ${path} → 200`, response.status === 200, `status=${response.status}`);
    check(`${path} 含品牌名`, html.includes("时间账本"));
  }

  console.log("[2] 初始账本");
  await post("/api/reset");
  const initial = await json("/api/state");
  const state = initial.data.state;
  check("GET /api/state → 200", initial.status === 200);
  check("模块库有 8 类模块", (state?.modules?.length ?? 0) >= 8);
  check("种子包含多天日程", new Set((state?.blocks ?? []).map((block) => block.date)).size >= 3);
  check("种子里已有审计记录", (state?.records?.length ?? 0) >= 3);
  check("种子里有一个人机合作块", (state?.blocks ?? []).some((block) => block.collaboration));

  console.log("[3] 拖入模块 → 生成日程事项");
  const created = await post("/api/blocks", {
    date: TODAY,
    moduleId: "writing",
    title: "冒烟测试块",
    start: 900 * 60_000,
    durationMinutes: 60,
  });
  check("POST /api/blocks → 200", created.status === 200, JSON.stringify(created.data).slice(0, 120));
  const blockId = created.data.block?.id;
  check("返回新块 id", Boolean(blockId));

  console.log("[4] 改时间 / 时长 / 提醒 / 人机合作");
  const moved = await patch("/api/blocks", {
    id: blockId,
    start: 930 * 60_000,
    durationMinutes: 45,
    remindBefore: 30,
    collaboration: {
      humanTask: "写产品白皮书",
      humanOutput: "第 2 章初稿",
      aiTask: "实现拖拽模块",
      steps: [
        { name: "读取原型与需求", tool: "read_file", status: "done" },
        { name: "生成组件骨架", tool: "write_file", status: "running" },
      ],
    },
  });
  const movedBlock = (moved.data.state?.blocks ?? []).find((block) => block.id === blockId);
  check("PATCH → 200", moved.status === 200);
  check("时长已更新", movedBlock?.durationMinutes === 45, `实际 ${movedBlock?.durationMinutes}`);
  check("提醒设置已保存", movedBlock?.remindBefore === 30);
  check("人机合作已保存", movedBlock?.collaboration?.humanTask === "写产品白皮书");
  check("AI 步骤有 2 条", movedBlock?.collaboration?.steps?.length === 2);

  console.log("[5] 自定义模块");
  const madeModule = await post("/api/modules", {
    name: "写周报",
    categoryId: "create",
    defaultMinutes: 30,
  });
  check("POST /api/modules → 200", madeModule.status === 200, JSON.stringify(madeModule.data).slice(0, 120));
  const custom = (madeModule.data.state?.modules ?? []).find((module) => module.name === "写周报");
  check("新模块已入库", Boolean(custom?.custom));

  const renamed = await patch("/api/modules", { id: custom?.id, name: "写周报（周五）" });
  const renamedModule = (renamed.data.state?.modules ?? []).find((module) => module.id === custom?.id);
  check("模块改名生效", renamedModule?.name === "写周报（周五）");

  const delUsed = await json(`/api/modules?id=${encodeURIComponent(custom?.id)}`, { method: "DELETE" });
  check("未被使用的模块可删除", delUsed.status === 200);

  console.log("[6] 结束后记账（写到昨天的日期上）");
  const pastBlock = await post("/api/blocks", {
    date: YESTERDAY,
    moduleId: "writing",
    title: "冒烟测试 · 昨天的块",
    start: 600 * 60_000,
    durationMinutes: 45,
  });
  const pastId = pastBlock.data.block?.id;
  const recorded = await post("/api/records", {
    blockId: pastId,
    outcome: "partial",
    actualMinutes: 40,
    summary: "冒烟测试：写下这段时间实际完成了什么。",
    humanDone: "白皮书第 2 节",
    aiDone: "组件骨架",
    reasons: ["被打断"],
  });
  check("POST /api/records → 200", recorded.status === 200, JSON.stringify(recorded.data).slice(0, 160));
  const entry = recorded.data.state?.records?.at(-1);
  check("账本新增一条", entry?.blockId === pastId);
  check("哈希为 64 位十六进制", /^[0-9a-f]{64}$/.test(entry?.hash ?? ""));
  check("人机分工写入了记录", entry?.humanDone === "白皮书第 2 节" && entry?.aiDone === "组件骨架");

  console.log("[7] 重复记账被拒");
  const twice = await post("/api/records", {
    blockId: pastId,
    outcome: "done",
    actualMinutes: 45,
    summary: "第二次提交应当被拒绝。",
  });
  check("重复记账 → 409", twice.status === 409, `status=${twice.status}`);

  console.log("[8] 链完整性");
  const verified = await json("/api/records/verify");
  check("校验通过", verified.data.valid === true, JSON.stringify(verified.data));
  check("记录数与账本一致", verified.data.total === recorded.data.state?.records?.length);

  console.log("[9] 篡改一条历史记录");
  const tampered = await post("/api/records/tamper");
  check("篡改后链立即断裂", tampered.data.chain?.valid === false, JSON.stringify(tampered.data.chain));

  console.log("[10] 重置");
  const reset = await post("/api/reset");
  check("重置后回到种子状态", (reset.data.state?.records?.length ?? 0) === 3);
  const healthy = await json("/api/records/verify");
  check("重置后链恢复完整", healthy.data.valid === true);

  console.log(`\n结果：${passed} 通过 / ${failed} 失败\n`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("\n冒烟测试异常：", error);
  process.exitCode = 1;
});
