# 贡献指南

这是一个黑客松作品，但结构按可维护的开源项目来组织。欢迎提 issue 或 PR。

## 开发环境

- Node.js ≥ 20（见 `.nvmrc`）
- Windows / macOS / Linux 均可，Windows 下可直接双击 `start.cmd`

```bash
npm install
npm run dev        # http://localhost:3100
```

## 改动前先跑通

```bash
npm run typecheck   # 类型检查
npm run build       # 生产构建
npm run smoke       # 接口测试（需先 npm run dev）
node scripts/interact.mjs   # 浏览器交互测试（需本机 Edge）
```

## 代码地图

| 想改什么 | 去哪里 |
|---|---|
| 时间轴拖拽 / 吸附 / 现在线 | `components/DayTimeline.tsx`、`lib/time.ts` |
| 时间块配色、同类色差 | `lib/color.ts`、`app/globals.css` 的 `.blk` 段 |
| 人机合作的步骤状态机 | `lib/steps.ts`、`components/PairBoard.tsx` |
| 记账与哈希链 | `lib/ledger.ts`、`app/api/records/route.ts` |
| 数据模型与接口 | `lib/types.ts`、`app/api/*/route.ts` |
| 种子数据（演示状态） | `lib/seed.ts` |

## 约定

- 提交信息用中文或英文一句话说清"改了什么、为什么"。
- 新增接口要在 `scripts/smoke.mjs` 里补一条断言。
- 改交互要在 `scripts/interact.mjs` 里补一条浏览器断言。
- 样式集中在 `app/globals.css`，不要再引入 UI 框架或 CSS-in-JS，保持零额外运行时依赖。
- 不要提交 `.data/`、`.next/`、`.shots/`、`node_modules/`（已在 `.gitignore` 里）。

## 分支与 PR

- `main` 保持可运行；功能改动走 `feat/xxx` 分支。
- PR 描述里附一张改动后的截图，评审更快。
