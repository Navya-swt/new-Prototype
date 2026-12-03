// 真实浏览器交互测试：拖模块入轴 → 记账 → 开人机合作 → 拉步骤 → 推进一步。
// 用法：node scripts/interact.mjs
import { chromium } from "playwright-core";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = process.env.SHOT_BASE ?? "http://127.0.0.1:3100";

let passed = 0;
let failed = 0;
const check = (name, ok, detail = "") => {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
};

const api = async (path) => (await fetch(`${BASE}${path}`)).json();
const stateOf = async () => (await api("/api/state")).state;

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});
const page = await browser.newPage({ viewport: { width: 1680, height: 1020 } });
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));

await fetch(`${BASE}/api/reset`, { method: "POST" });
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector(".week-days", { timeout: 15000 });
await page.waitForTimeout(400);

const before = await stateOf();

console.log("\n[1] 从模块库拖到时间轴");
await page.dragAndDrop(".mod-chip", ".tl-track", { targetPosition: { x: 240, y: 540 } });
await page.waitForTimeout(700);
const afterDrag = await stateOf();
check(
  "日程块数量 +1",
  afterDrag.blocks.length === before.blocks.length + 1,
  `${before.blocks.length} → ${afterDrag.blocks.length}`,
);

console.log("\n[2] 待记账 → 弹窗记账");
const dueButton = page.locator(".rail-item .btn", { hasText: "记账" }).first();
check("右栏有待记账条目", (await dueButton.count()) > 0);
await dueButton.click();
await page.waitForSelector(".dialog", { timeout: 5000 });
await page.locator(".textarea").fill("交互测试：写下这段时间实际完成了什么。");
await page.locator(".chip-btn", { hasText: "被打断" }).click();
await page.locator(".dialog-actions .btn.primary").click();
await page.waitForTimeout(900);
check("弹窗已关闭", (await page.locator(".dialog").count()) === 0);
const afterRecord = await stateOf();
check(
  "账本新增一条",
  afterRecord.records.length === before.records.length + 1,
  `${before.records.length} → ${afterRecord.records.length}`,
);

console.log("\n[3] 打开时间块 → 开启人机合作");
const editableBlock = page.locator(".blk:not(.is-due):not(.is-recorded)").first();
await editableBlock.click();
await page.waitForSelector(".pair-toggle", { timeout: 5000 });
await page.waitForTimeout(300);
check("时间块设置弹窗出现", await page.locator(".pair-toggle").isVisible());
await page.locator(".switch").click();
const fieldsAppeared = await page
  .waitForSelector(".pair-fields", { timeout: 5000 })
  .then(() => true)
  .catch(() => false);
check("人机合作开关已打开", fieldsAppeared);
const inputs = page.locator(".pair-fields .input");
await inputs.nth(0).fill("写产品白皮书 · 第 3 章");
await inputs.nth(1).fill("第 3 章初稿");
await inputs.nth(2).fill("实现提醒组件");
await page.locator(".dialog-actions .btn.primary").click();
await page.waitForTimeout(800);
const afterPair = await stateOf();
check(
  "合作信息已落库",
  afterPair.blocks.some((block) => block.collaboration?.humanTask === "写产品白皮书 · 第 3 章"),
);

console.log("\n[4] 人机合作页：拉取步骤 + 推进");
await page.goto(`${BASE}/pair`, { waitUntil: "networkidle" });
await page.waitForSelector(".pair-card", { timeout: 8000 });
const cards = await page.locator(".pair-card").count();
check("看板出现合作卡片", cards >= 2, `卡片数 ${cards}`);

const card = page.locator(".pair-card", { hasText: "写产品白皮书 · 第 3 章" }).first();
const stepsBefore = await card.locator(".step").count();
await card.locator(".pool-chip").first().click();
await page.waitForTimeout(700);
const stepsAfter = await card.locator(".step").count();
check("拉取步骤后步骤 +1", stepsAfter === stepsBefore + 1, `${stepsBefore} → ${stepsAfter}`);

await card.locator(".pair-actions .btn.primary").click();
await page.waitForTimeout(700);
const runningText = await card.locator(".step.is-running .step-tool").first().textContent().catch(() => "");
check("出现「正在调用」状态", (runningText ?? "").includes("正在调用"), runningText ?? "无");

console.log("\n[5] 自动执行会自己推进");
await card.locator(".pair-actions .btn", { hasText: "自动执行" }).click();
await page.waitForTimeout(3000);
await card.locator(".pair-actions .btn", { hasText: "停止自动执行" }).click();
const progressText = await card.locator(".pair-progress-num").textContent();
check("自动执行后进度前进", progressText !== null && progressText !== `0/${stepsAfter}`, progressText ?? "");
const afterPairPage = await stateOf();
check(
  "步骤状态已持久化",
  (afterPairPage.blocks.find((block) => block.collaboration?.humanTask === "写产品白皮书 · 第 3 章")
    ?.collaboration?.steps.length ?? 0) === stepsAfter,
);

console.log("\n[6] 记录页链校验");
await page.goto(`${BASE}/records`, { waitUntil: "networkidle" });
await page.locator(".chain-actions .btn.primary").click();
await page.waitForTimeout(800);
const status = await page.locator(".chain-status").textContent();
check("链校验显示完整", (status ?? "").includes("链完整"), status ?? "");

console.log("\n[7] 控制台无异常");
check("无页面错误", errors.length === 0, errors.join(" | "));

await fetch(`${BASE}/api/reset`, { method: "POST" });
await browser.close();

console.log(`\n结果：${passed} 通过 / ${failed} 失败\n`);
if (failed > 0) process.exitCode = 1;
