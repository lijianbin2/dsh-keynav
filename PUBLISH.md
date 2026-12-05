# 发布与上架

包名 `dsh-keynav`，当前版本 **1.2.0**，仓库 `https://github.com/lijianbin2/dsh-keynav`。

**发布渠道：直接从 GitHub 仓库安装源码**（不发 npm，也不发 Release 包）。

插件是零依赖的浏览器端 bundle，`dsh plugin add` 可直接从仓库装，市场条目因此只写
`url` / `name` / `category` / `description` / `icon`，不带 `npm:` 与 `tarball:`。

两个已配置的市场索引都不是「上传接口」，而是**从 npm + GitHub 自动同步**出来的：

| 市场 | 索引地址 | 收录方式 |
| --- | --- | --- |
| DSH Plugin Market（realguan） | `https://cdn.jsdelivr.net/gh/realguan/dsh-plugin-market@dist/dsh-index.json` | 每天 03:17 UTC 重建，条目来自 [awesome-dsh-plugin](https://awesome-dsh-plugin.com/)（CC0），逐条回源核实 npm 版本 / Git commit |
| dshfind | `https://api.dshfind.com/market/dsh-index.json` | 每日从 GitHub 同步，优先 npm 包；本插件不发 npm，可能不会出现 |

所以顺序是：**推仓库 → 更新清单条目 → 等索引重建**。

## 当前发布状态（2026-12-05）

| 项 | 状态 |
| --- | --- |
| 版本 | **1.3.0**（新增 `Alt+Home` / `Alt+End` 跳会话区首个/末个；含 1.2.1 托盘恢复修复与 1.2.2 失焦聚焦修复） |
| npm | **已发布 1.3.0**：`dist-tags.latest = 1.3.0`，`https://registry.npmjs.org/dsh-keynav/-/dsh-keynav-1.3.0.tgz` 可下载（35.9 kB），`npm install dsh-keynav@1.3.0` 实测通过。首次发布时 npm 会先挂 `0.0.0-stage` 占位，几分钟后自动变成正式版本 |
| 安装方式 | `dsh plugin add dsh-keynav`（npm）、`dsh plugin add git+https://github.com/lijianbin2/dsh-keynav.git`（源码），或网页端本地目录安装 |
| GitHub Release | 不使用；仓库内无 release、无 tag |
| 可信发布 | **已配置并生效**：npm 包 `dsh-keynav` 的 Trusted Publisher = GitHub Actions（owner `lijianbin2`、repo `dsh-keynav`、workflow `publish.yml`，权限 publish + stage publish，配置 id `a0074a7e-ccfb-45b3-8256-0c675b906159`）。工作流走 OIDC，不需要 token、不需要验证码；已实测：同一版本重复触发时 npm 返回「不能覆盖已发布版本」，说明身份鉴权已通过 |
| awesome-dsh-plugin 条目 | **PR #20316（1.2.0 描述）与 PR #21148（1.3.0 描述）均已合并**，条目现在是 1.3.0 的行为描述 |
| DSH Plugin Market（realguan） | 已收录；下一次每日重建会读到仓库里的 1.3.0，并按 npm 版本核对 |
| dsh-plugin-catalog / dshfind | 之前只收 npm 包，现在 npm 已发布，下次同步应能命中 |

## 已经就绪的东西

```text
market/dsh-index.json    format 1 索引条目，已用 DSH 官方 parseMarketIndex 验证通过
market/awesome-entry.md  可直接提交的 awesome-dsh-plugin 条目 + 分类 + 收录标准对照
.git/                    已 git init，main 分支，remote=origin，工作区干净
```

`npm pack --dry-run` 应包含 `client.js`、`cordis.patch.yml`、8 个 locale、`docs/`、
`icon.svg`、LICENSE、README、CHANGELOG；`market/` 与 `PUBLISH.md` 不进包。
具体文件数以每次 dry-run 输出为准。

## ① 建远端仓库并推送（需要你的 GitHub 账号）

在 GitHub 上新建**空仓库** `dsh-keynav`（不要带 README / LICENSE），然后：

```powershell
cd H:\DSH\dsh-keynav
git push -u origin main
```

推完在仓库 About 里加 topic：`dsh`、`dsh-plugin`、`deepseek-harness`（dshfind 与
awesome-deepseek-harness 按 topic 同步）。

## ② 安装方式（源码直装）

```powershell
dsh plugin add git+https://github.com/lijianbin2/dsh-keynav.git
```

网页端也可以：**插件 → 添加插件**，指向本地目录或仓库地址。仓库是零依赖纯 JS，
不需要构建步骤，也不需要预先发版。

## ③ 升版本的时机

**每次上传市场（更新清单条目）时升一次版本**，并同步三处：

1. `package.json` 的 `version`；
2. `CHANGELOG.md` 新增一节；
3. `market/dsh-index.json` 的 `versions[0]`（`version` 与 `publishTimestamp`）。

本次 1.1.0 → 1.2.0 就是按此执行的。

## ③ 立刻能在自己的 Discover 里看到（不必等市场收录）

仓库推上去之后，`market/dsh-index.json` 就有一份可通过 jsDelivr 访问的地址：

```text
https://cdn.jsdelivr.net/gh/lijianbin2/dsh-keynav@main/market/dsh-index.json
```

在 DSH：**插件 → 发现 → 添加索引源** 填这个地址，就能看到「键盘导航 / Keyboard navigation」
条目并从 npm 安装。这是验证索引格式与安装链最快的方式。

## ④ 进收录清单（进公共市场的唯一路径）— 已提交

- **awesome-dsh-plugin**：已提交 PR [#17468](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/17468)，
  只加一个数据文件 `data/plugins/lijianbin2__dsh-keynav.yml`（清单只收这种文件，两个 README 由脚本生成）。
  现在等两件事：CI 的「仓库满 1 天」门槛自动重跑，以及维护者读代码后合并。细节见 `market/awesome-entry.md`。
- **dshfind**：仓库公开后每日从 GitHub 同步；发布 npm 后条目还能显示下载量。

## ⑤ 验证收录

索引重建后（GitHub Pages 约 10 分钟，jsDelivr 最长 12 小时）：

1. DSH → **插件** → **发现** → 搜 `keynav`；
2. 卡片显示「键盘导航 / Keyboard navigation」、图标、描述，来源 `dsh-keynav@1.1.0`（npm）；
3. 点安装 → 确认框显示来源 → 装好刷新页面，出现侧栏「键盘导航」行与对应快捷键。

## 每次任务完成后的工作流

1. 完成功能或修复后，做一次相关优化与代码审查；
2. 跑对应检查（语法、功能用例、键位校验、locale/manifest 校验等）；
3. 更新 README / CHANGELOG / 市场描述等受影响的文档；
4. 提交并推送 `main`，无需再次询问是否推送；
5. 最后汇报提交号、验证结果和仍需人工确认的部分。

## 版本约定

- **每次任务结束都优化并推送，但不等于每次都要升版本。**
- 当前 `1.1.0` 尚未发布 npm，第一次 `npm publish` 继续使用 `1.1.0`。
- npm 发布后，只有准备发布新 npm 版本时才升版本：
  - 纯修复 → patch（如 `1.1.1`）；
  - 向后兼容的新功能 → minor（如 `1.2.0`）；
  - 不兼容改动 → major（如 `2.0.0`）。
- 升版本时同步更新 `package.json`、`CHANGELOG.md` 和 `market/dsh-index.json`
  的 `versions[0]`（`version` 与 `publishTimestamp`）。
