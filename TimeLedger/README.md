# 时间账本 · TimeLedger

**把一天拆成模块，人机分工同时推进，结束后记一笔不可篡改的流水。**

一个面向"人机协作时代"的日程工具：日程表只记录你**计划**做什么，时间账本记录你**实际**完成了什么——以及那段时间里 AI 替你跑完了哪些步骤。

![日程页](docs/screenshots/planner.png)

> English: TimeLedger is a schedule ledger for human–AI collaboration. You plan modules on a timeline, annotate what *you* will do while the AI executes steps on the same block, then record what actually happened into an append-only, hash-chained log.

---

## 一、为什么做这个

现在的时间管理工具几乎都停在"计划"：拖一个块到 9 点，然后就结束了。可真正的工作早就变成人机协作——你在写白皮书，AI 在同时改代码。一天过去，没人记得那 90 分钟里你和 AI 各自交付了什么，计划和事实的差距也就永远无法复盘。

时间账本把这件事补成闭环：

| 阶段 | 传统日程工具 | 时间账本 |
|---|---|---|
| 排程 | 手动填表 | 8 个极简分类，模块拖进时间轴即生成事项 |
| 进行中 | 无反馈 | 同一块上双栏标注：**你**在做什么、**AI** 正在调用哪一步 |
| 结束后 | 无 | **强制记账**：完成情况、实际投入、你的产出、AI 跑完的步骤、偏差归因 |
| 事后 | 可随意修改 | append-only 流水，前序哈希串联，改一个字就断链 |

## 二、四个核心能力

**1. 日程：8 类模块 + 自定义**

创作 / 调研 / 阅读 / 协作 / 学习 / 娱乐 / 锻炼 / 休息。每个分类自带 1–2 个模块，拖进时间轴就落成一个事项，按 15 分钟吸附，可拖动、可拉下沿改时长。模块名字随你改，也能新建自己的模块。

**2. 人机合作：同一段时间，两套分工**

每个时间块可以打开「人机合作」开关：

- 左边写**你**负责什么（例：写产品白皮书 · 第 2 章）、你的产出
- 右边写 **AI** 负责什么（例：实现日程拖拽模块），并从**步骤库**直接拉取它要执行的步骤
- 步骤是可推进的状态机：`排队 → 正在调用 → 完成`，块上和看板上都会显示"正在调用 · 运行类型检查"
- 点「自动执行」会每 2.4 秒推进一个步骤，现场就能看到它在跑

![人机合作看板](docs/screenshots/pair.png)

**3. 提前提醒**

每个块可以设 5/10/15/30 分钟前提醒。进入窗口后右栏出现倒计时（"还有 5 分钟"）、顶栏铃铛亮起、并可用系统桌面通知提醒你——不要求你一直盯着这个页面。

**4. 记录：只读账本**

块结束后点「记账」，写下这段时间**具体**完成了什么（完成 / 部分完成 / 未开始 + 实际分钟 + 偏差归因），人机合作块还会分别记下你的产出和 AI 跑完的步骤。提交后：

```
hash = sha256(prevHash + "\n" + 规范化序列化(记录字段))
```

每条记录带着 `prevHash` 与自己的 `hash` 形成链。改动任何历史记录，后面全部失配——记录页点「校验哈希链」就能看到断在第几条。

![记录页](docs/screenshots/records.png)

## 三、一周日程组件

页面顶部是一条为期一周的长方形组件：7 天 × 每天一列，按分类颜色堆叠当天的事项时长，点任意一天就切过去编排（今天有标记，已记账的段会变淡）。

## 四、快速开始

```bash
# Windows：双击 start.cmd（缺依赖会自动安装）
# 或手动：
npm install
npm run dev
```

打开 <http://localhost:3100>。

| 命令 | 作用 |
|---|---|
| `npm run dev` | 开发模式（3100 端口） |
| `npm run build` / `npm start` | 生产构建与启动 |
| `npm run typecheck` | TypeScript 检查 |
| `npm run smoke` | 接口端到端测试（需服务已启动） |
| `node scripts/interact.mjs` | 真实浏览器交互测试（拖拽 / 记账 / 拉步骤 / 自动执行） |
| `node scripts/shoot.mjs` | 重置数据并重新截图到 `.shots/` |

## 五、3 分钟演示路径

1. **重置演示数据**（右上角）。种子会按当前时刻铺好：上午已记账、一个 15 分钟的会待记账、一个进行中的合作块、一个即将开始的事项。
2. **看周组件**：今天 7 项 5 小时 15 分，其他天有安排——点"明天"切过去，拖一个「原型设计」进去，再点回今天。
3. **看提醒**：右栏"即将开始 · 还有 5 分钟"。
4. **记账**：点待记账的「和 AI 对一下今天的交付」→ 选部分完成 → 写一句 → 记入账本。
5. **人机合作**：进「人机合作」页，看左边的白皮书、右边的步骤流；从步骤池点「＋ 生成组件骨架」，再点「推进一步」看它变成"正在调用"；点「自动执行」让它自己跑。
6. **拆台**：记录页点「演示：篡改一条」→「校验哈希链」→ 断在第 1 条。

![记账弹窗](docs/screenshots/record-dialog.png)

## 六、技术实现

- **Next.js 16（App Router）+ React 19 + TypeScript**，样式手写 CSS（无 UI 框架）。
- **视觉**：莫兰迪低饱和配色 + 纸感底色；时间块用"压暗到白字可读"的分类色做半透明实底，同类事项按顺序做 ±20% 以内的明度偏移，叠在一起也分得清。
- **字体**：Chill Round Gothic（寒蝉全圆体，OFL 1.1，`public/fonts/` 自带 Regular + Bold，离线可用）。
- **多天账本**：`{ modules, blocks, records }`，块带 `date` 与当日偏移；周组件、跨天规划、往日欠账都基于同一份数据。
- **状态**：客户端持有账本，所有变更走服务端并回传权威状态，避免两份真相。
- **存储**：`.data/db.json`，临时文件写完后 `rename` 原子替换 + 进程内串行锁。
- **人机合作**：`collaboration` 挂在块上，`steps` 是状态机数组；推进逻辑在 `lib/steps.ts`，前后端共用。
- **审计链**：`node:crypto` 的 sha256，字段按固定顺序序列化后再拼 `prevHash`，保证可复现校验。
- **交互**：模块入轴用原生 HTML5 拖放；块移动/拉伸用 Pointer Events + 15 分钟吸附，拖动过程只改本地状态，松手才落库。

```
app/
  page.tsx                日程（服务端读账本 → Planner 客户端组件）
  pair/page.tsx           人机合作看板
  records/page.tsx        记录流水
  api/state              GET 账本
  api/blocks             POST 建块 · PATCH 移动/改时长/合作 · DELETE 删块
  api/modules            POST/PATCH/DELETE 自定义模块
  api/records            GET 流水 · POST 记账（校验已结束、拒绝重复记账）
  api/records/verify     GET 逐条重算哈希链
  api/records/tamper     POST 演示用：篡改一条历史记录
  api/reset              POST 重置演示数据
components/              TopBar · WeekStrip · ModuleLibrary · ModuleDialog · DayTimeline
                         BlockDialog · RecordDialog · PairBoard · RecordLog · ProgressRing
lib/                     types / time（日期与时间轴数学）/ ledger（哈希链）/ steps（步骤状态机）
                         color（色块明度与同类色差）/ db（账本读写）/ seed（种子数据）/ format
scripts/                 smoke.mjs · interact.mjs · shoot.mjs
```

## 七、已验证

- `npm run build` 通过。
- `npm run smoke` **32 项**通过：三页可达、建块、改块、自定义模块、记账、重复记账 409、链校验、篡改断链、重置恢复。
- `node scripts/interact.mjs` **14 项**通过：真实浏览器里拖模块入轴、记账、开关人机合作、拉取步骤、出现"正在调用"、自动执行推进、页面与账本同步，控制台零报错。

## 八、已知边界与下一步

- 单机单用户演示版：JSON 文件存储，不做并发多写；无登录。
- 「桌面通知」依赖浏览器授权，未授权时降级为站内提示。
- 还没做：块冲突检测、跨天拖动、周视图编辑、导出 PDF 周报、多人协作。
- 迁移到 SQLite/Postgres 时，只需替换 `lib/db.ts`，接口与组件不用动。
- 演示前点一次「重置演示数据」，种子会按当前时刻重新铺，提醒倒计时和待记账状态都回到设计好的样子。

## 九、许可

代码以 [MIT](LICENSE) 许可发布；`public/fonts/` 下的 Chill Round Gothic 字体以 SIL Open Font License 1.1 发布，见 [OFL-License.txt](public/fonts/OFL-License.txt)。
