// 视觉验收：重置种子后截日程页 / 块设置 / 记账弹窗 / 人机合作页 / 记录页。
// 用法：node scripts/shoot.mjs
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const OUT = path.join(process.cwd(), ".shots");
const BASE = process.env.SHOT_BASE ?? "http://127.0.0.1:3100";

fs.mkdirSync(OUT, { recursive: true });

await fetch(`${BASE}/api/reset`, { method: "POST" });

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1680, height: 1020 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(String(err)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector(".week-days", { timeout: 15000 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, "planner.png") });

// 记账弹窗（待记账的块）
const dueBlock = page.locator(".blk.is-due").first();
if (await dueBlock.count()) {
  await dueBlock.click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, "record-dialog.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
}

// 块设置弹窗（可编辑的块）
const editable = page.locator(".blk:not(.is-due):not(.is-recorded)").first();
if (await editable.count()) {
  await editable.click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, "block-dialog.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
}

await page.goto(`${BASE}/pair`, { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, "pair.png") });

await page.goto(`${BASE}/records`, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, "records.png") });

console.log(JSON.stringify({ errors }, null, 2));
await browser.close();
