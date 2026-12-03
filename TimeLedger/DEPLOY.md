# 部署与「作品链接」指南

评审要的是一个**能打开的链接**。三种做法，按"拿到链接的速度"和"链接能活多久"来选。

| 方案 | 拿到链接要多久 | 链接寿命 | 需要账号 | 适合 |
|---|---|---|---|---|
| A. 临时公网隧道（本机） | 1 分钟 | 只要进程在跑；关掉/重启就变 | 不需要 | 临时验证 |
| B. Render（Docker + 持久盘） | 10 分钟 | 长期 | 需要 | **正式提交推荐** |
| C. 自己的服务器 / VPS | 15 分钟 | 长期 | 有服务器即可 | 有现成机器 |

---

## A. 临时公网隧道（最快拿到链接）

原理：把本机 3100 端口临时映射到一个随机 HTTPS 域名。**不需要注册账号**，也不暴露你的 IP。

### A1. Cloudflare 快速隧道（域名不轮换，推荐）

```bat
双击 start-prod.cmd        :: 先起生产服务器
双击 tunnel.cmd            :: 另开窗口，会下载 cloudflared 并打印 trycloudflare.com 地址
```

### A2. SSH 隧道（无需下载，域名会轮换）

本机自带 OpenSSH 时可用，实测可用：

```bat
双击 start-prod.cmd        :: 先起生产服务器
双击 ssh-tunnel.cmd        :: 打印 xxxx.app.lhr.life 地址
```

**要注意的三件事**

1. **链接是临时的**：进程一关、机器一睡，链接立刻失效；A2 的免费域名还会不定期轮换，重新运行会得到新地址。评审期间请让电脑保持开机、隧道窗口不要关。
2. **所有访客共享一份数据**：账本存在本机 `.data/db.json`，别人点「重置演示数据」会把你改过的演示状态清掉。这是单机版的设计，不是 bug。
3. **随时可停**：关掉隧道窗口（或 Ctrl+C）就断开，公网立刻访问不到。

> 如果链接需要"提交后放几天也不失效"，别用隧道，直接看方案 B。

---

## B. Render（推荐，长期有效）

仓库里已经带了 `render.yaml`，连上仓库后可以直接 **New → Blueprint** 一键创建；也可以手动走一遍：

1. 把仓库推到 GitHub（`TimeLedger-开源仓库.zip` 解压后按 README 推送；没有 git 的话，用 GitHub 网页版「Add file → Upload files」把整个文件夹拖进去也行）。
2. 打开 <https://render.com> → **New → Blueprint**（或 **New → Web Service**，选仓库后 Runtime 选 Docker）。
3. 确认这几项：
   - **Runtime**: Docker
   - **Health Check Path**: `/api/state`
   - **Plan**: Free
4. Create，等构建完成，拿到 `https://timeledger-xxx.onrender.com`。

**关于数据持久化**：Render 免费档没有持久磁盘，实例重启/休眠后 `.data/db.json` 会丢，应用会自动重新生成演示种子——对"评审点开试用"完全够用。想要长期保存，就在付费实例上挂一块磁盘到 `/app/.data`（免费档不支持）。

免费实例 15 分钟无访问会休眠，第一次点开要等 10–30 秒唤醒，属正常。

---

## C. GitHub Pages（只要图文展示页，2 分钟）

仓库里 `docs/index.html` 是一页带截图的完整作品说明。把它挂成 Pages，就有一个**永久、可点、无需服务器**的作品页：

1. 仓库推到 GitHub 后，进 **Settings → Pages**
2. **Source** 选 `Deploy from a branch`，**Branch** 选 `main`、目录选 **`/docs`**，点 Save
3. 约 1 分钟后访问 `https://<你的用户名>.github.io/<仓库名>/`

注意：

- 仓库必须是 **Public**，Private 仓库的 Pages 需要付费账号。
- 这只是**静态图文页**，不能交互试用；要能操作还是得用方案 B/C。
- 页面里的截图是相对路径 `screenshots/...`，Pages 会一并托管，不用额外配置。

## D. Railway

同样支持 Docker 和 Volume：

1. <https://railway.app> → New Project → Deploy from GitHub repo。
2. 自动识别 `Dockerfile`。
3. 在服务里加 **Volume**，挂载路径 `/app/.data`。
4. Settings → Networking → Generate Domain。

---

## E. 自己的服务器

```bash
docker build -t timeledger .
docker run -d --name timeledger -p 3100:3100 \
  -v timeledger-data:/app/.data \
  timeledger
```

前面套一层 Nginx/Caddy 做 HTTPS 即可。

---

## F. 推到 GitHub / Gitee

仓库已按开源项目组织（`LICENSE`、`CONTRIBUTING.md`、`.github/workflows/ci.yml`、`.gitignore`、`.nvmrc`），解压后：

```bash
git init
git add .
git commit -m "feat: 时间账本 v2.0.0 — 人机协作日程与只读流水"
git branch -M main
git remote add origin <仓库地址>
git push -u origin main
```

没有安装 git 的话，用 GitHub 网页版「Add file → Upload files」把文件拖进去也可以。

## 隐私与安全说明（评审可以看这段）

这个应用本身：

- **不采集任何数据**：没有统计、没有埋点、没有 Cookie、没有账号体系，也不需要你填任何个人信息。
- **不请求第三方**：所有字体在 `public/fonts/` 自托管，页面不加载任何外部 CDN、广告或追踪脚本。
- **数据只落在自己这边**：账本写在运行环境的 `.data/db.json`，不出服务器。
- **构建期遥测已关**：生产启动脚本设置了 `NEXT_TELEMETRY_DISABLED=1`。

用隧道方案时：

- 只映射 **3100 这一个端口**，不会把本机其他服务暴露出去。
- 域名是随机生成的 `*.trycloudflare.com`，不包含你的姓名、机构或个人信息。
- 公网访问会经过 Cloudflare，出口 IP 被隐藏；但**这仍然是一个公开可访问的地址**，请勿在上面填写任何真实敏感内容——它本来就是演示数据。

用托管方案时：

- 服务器上只有演示种子数据，没有你的任何账号密码。
- 建议部署完成后，在 Render/Railway 控制台确认磁盘挂载路径是 `/app/.data`，否则重启会回到种子状态。
