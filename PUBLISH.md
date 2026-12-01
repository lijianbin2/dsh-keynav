# 发布与上架

包名 `dsh-keynav`，当前版本 **1.2.0**，仓库 `https://github.com/lijianbin2/dsh-keynav`。

**发布渠道：GitHub Release 预构建包**（npm 账号走不通，已放弃 npm 方案）。

两个已配置的市场索引都不是「上传接口」，而是**从 npm + GitHub 自动同步**出来的：

| 市场 | 索引地址 | 收录方式 |
| --- | --- | --- |
| DSH Plugin Market（realguan） | `https://cdn.jsdelivr.net/gh/realguan/dsh-plugin-market@dist/dsh-index.json` | 每天 03:17 UTC 重建，条目来自 [awesome-dsh-plugin](https://awesome-dsh-plugin.com/)（CC0），逐条回源核实 npm 版本 / Git commit / Release 包 |
| dshfind | `https://api.dshfind.com/market/dsh-index.json` | 每日从 GitHub 同步，优先 npm 包；没有 npm 时按仓库与 Release 处理 |

所以顺序是：**推仓库 → 发 Release 预构建包 → 清单条目写 `tarball:` → 等索引重建**。

## 当前发布状态（2026-12-01）

| 项 | 状态 |
| --- | --- |
| 版本 | **1.2.0**（消息历史、模型选择、全局窗口热键） |
| GitHub Release | **v1.2.0**，附 `dsh-keynav-1.2.0.tgz`（30.9 KB），`https://github.com/lijianbin2/dsh-keynav/releases/download/v1.2.0/dsh-keynav-1.2.0.tgz`，已验证 HTTP 200 |
| awesome-dsh-plugin 条目 | **更新 PR #20316 待合并**：单文件、已加 `tarball:` 指向 v1.2.0、并修正「不占 Host 服务」的旧说明 |
| DSH Plugin Market（realguan） | 已收录旧版本（钉在 `f36e0c2`）；PR 合并后下一次每日重建更新版本与描述 |
| dsh-plugin-catalog / dshfind | 只收 npm 包，当前 0 命中；本插件不发 npm，接受这一结果 |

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

## ② 发布 Release 预构建包（当前渠道）

```powershell
cd H:\DSH\dsh-keynav
npm pack                                   # 生成 dsh-keynav-<version>.tgz
# 建 tag 并上传资产（GitHub 网页同样可以：Releases → Draft a new release）
```

清单条目里用**钉住 tag** 的地址（文件名带版本号在此写法下是安全的）：

```yaml
tarball: https://github.com/lijianbin2/dsh-keynav/releases/download/v1.2.0/dsh-keynav-1.2.0.tgz
```

不要用 `latest/download/` 配带版本号的文件名——下一次发版就会 404。

## ③ 升版本的时机

**每次上传市场（发 Release / 更新条目）时升一次版本**，并同步三处：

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
