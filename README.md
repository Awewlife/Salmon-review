# Salmon Review

**[跳到安装 ↓](#安装)** · [下载 Windows 版](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-windows-x64-setup.exe) · [其他版本](https://github.com/Awewlife/Salmon-review/releases/latest)

Salmon Review 是《斯普拉遁 3》的非官方打工复盘工具。战绩保存在你自己的电脑上，打开浏览器就能 **按排班复盘、跨期搜战绩、和队鱿对比同场表现**。常规打工、大型跑和团队打工竞赛都能查。

> 战绩和官方生涯纪录来自 Nintendo Switch Online（NSO）的鱿鱼圈 3。**每次只能同步最近约 50 场**，记得定期同步。还没保存就从 NSO 消失的场次无法补回。国内访问 NSO 有时不稳定，本工具也无法改善连接。

## 这期打得怎么样？

在 **排班总览** 选一期，看通过率、场均搬蛋和个人纪录。比如下图这期漂浮落难船，单场最高搬了 **66 颗**。点这张纪录卡就能回到第 50 场，逐波查看当时发生了什么。

![漂浮落难船排班总览，55 场有效结算中通过 34 场，第 50 场个人搬蛋 66 颗](docs/images/overview.png)

### 记得打得很爽，忘了是哪一场？

点总览标题旁的 **搜索全部战绩**，或按 <kbd>Ctrl</kbd> + <kbd>K</kbd>（Mac 用 <kbd>⌘</kbd> + <kbd>K</kbd>）。输入地图、武器或怪物的俗称就能补全。点 **检索说明** 可以边看词典边试。

![在全部历史中搜索漂浮落难船上击杀铁球鱼最多的一场，找到 10 月 1 日击杀 5 只的记录](docs/images/search.png)

还可以试试 `上上期搬蛋最多`、`12月5日至8日胜率`、`和我一起次数最多的队友是谁`。输入 `@` 能选常一起打工的队友，点搜索结果就能看详情。

### 和队鱿一起看，谁在搬蛋，谁在清怪？

点 **查看详细趋势**，选中队友，对照每场的搬蛋、巨大鲑鱼击杀、红蛋和被救援次数。下图的虚线是当场四人的平均值。有人守篮，有人清怪，**分工不同，数据只供复盘，别拿它给队鱿施压。**

![同一期的搬蛋和巨大鲑鱼击杀趋势，亮绿色为自己，其他颜色为队友 A 到 F](docs/images/quantity-trends.png)

[看个人趋势](docs/images/performance-trend.png) · [看段位分数变化](docs/images/score-curve.png) · [看五维图和场均数据](docs/images/radar-chart.png) · [四张图一起看](docs/images/personal-trends.png)

*截图使用真实战绩，已隐去所有玩家的昵称和 ID。*

点击左下角头像，还能看 **官方生涯纪录**，或对比最近 100 场和之前 100 场的表现。想查鲑鱼血量、武器伤害或交蛋配额，打开 **打工数据** 就行，无需登录。[查看完整使用手册](docs/guide.md)

## 安装

下列安装包来自 [v0.6.0 发行页](https://github.com/Awewlife/Salmon-review/releases/tag/v0.6.0)，无需登录 GitHub。选适合你电脑的一个即可。

### Windows 10 / 11（Intel 或 AMD 64 位）

1. **[下载 Windows 安装程序](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-windows-x64-setup.exe)**（EXE，约 32 MB），双击安装。无需 Docker。
2. 从开始菜单启动 **Salmon Review**，在自动打开的浏览器里[连接账号](#连接账号)。

安装程序尚无 Windows 代码签名，系统可能提示“未知发布者”。请核对下载来源和[文件校验值](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SHA256SUMS.txt)。关闭网页后程序仍在运行，双击托盘图标可重新打开，右键选 **退出** 可停止运行。

**已经在用 Docker 版？** 可以继续在网页里更新。改用 EXE 前请先[备份并迁移](#备份和更新)，两个版本不会自动共享战绩。

### Mac 或 Windows Docker 版

> **Intel Mac 和 M 系列 Mac 安装包均未经过真实 Mac 测试。** 已通过自动化脚本测试，首次安装、登录同步和图表导出仍待实机验证。

1. 安装并打开 Docker Desktop（[Mac](https://docs.docker.com/desktop/setup/install/mac-install/) / [Windows](https://docs.docker.com/desktop/setup/install/windows-install/)），等待引擎启动。
2. 下载对应的 ZIP，**完整解压**，再双击启动文件。Mac 可在“关于本机”查看芯片。

| 电脑 | 安装包 | 双击启动 |
| --- | --- | --- |
| Mac，Apple M 系列 | [下载 Mac ARM64 版](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-macos-arm64.zip) | `Start.command` |
| Mac，Intel 处理器 | [下载 Mac Intel 版](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-macos-x64.zip) | `Start.command` |
| Windows x64，使用 Docker | [下载 Windows Docker 版](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-windows-x64.zip) | `Start.cmd` |

启动后[连接账号](#连接账号)。浏览器没有自动打开时，访问[本机页面](http://127.0.0.1:8787/)。GitHub 的 `Source code` 压缩包不能直接安装。[启动遇到问题](docs/guide.md#启动问题) · [Linux 手动启动](docs/technical.md#手动启动)

## 连接账号

1. 打开 **数据与同步**，点 **开始连接 / 重新连接**，再点 **打开任天堂登录页面**。
2. 登录后，在 **选择此账号**（Select this person）按钮上 **点右键 → 复制链接地址**。不要直接点按钮，也不要复制浏览器地址栏。
3. 回到 Salmon Review，粘贴链接并点 **完成连接**。看到成功提示后，点 **立即同步**。

密码和验证码只在任天堂页面输入。复制的链接以 `npf71b963c1b7b6d119://auth` 开头，相当于临时登录凭据，**只粘贴到自己电脑上的 Salmon Review**。约 10 分钟后过期，过期就重新生成。

**每份数据只对应一位玩家。** 想长期保存记录，可以在 **数据与同步 → 同步设置** 开启定时同步，默认关闭。已有 nxapi 文件也可以[直接导入](docs/guide.md#导入已有记录)。

## 备份和更新

- **换电脑或从 Docker 迁移到 EXE**，先在旧版的 **数据与同步 → 备份与恢复** 下载数据备份。新版中点 **选择备份 → 恢复并合并**，重新连接同一账号。核对记录前请保留旧数据。
- **Windows 安装版** 使用 v0.5.1 的用户先从托盘退出，手动安装一次新版。之后默认自动检查，点击 **立即更新** 即可完成下载、校验、安装和重启。也可在 **数据与同步 → 版本与更新** 开启全自动更新。[升级注意事项](docs/guide.md#windows-安装版)
- **Docker 版** 在 **数据与同步 → 版本与更新** 里操作。请保留原项目名和数据卷。[旧版升级与迁移](docs/guide.md#更新和迁移)

## 数据和隐私

战绩保存在本机，项目不提供战绩上传服务器，也不会自动上传到 stat.ink 或 AI 服务。登录时，nxapi 会把短期令牌、账号标识等必要信息发送给第三方认证服务。本机登录缓存没有额外加密。请勿公开授权链接、备份文件或完整数据目录。

仅供本机单人使用，请勿开放到公网。武器筛选表示你在该场拿到过这把武器，击杀数按整场统计。NSO 也不提供队友对每种巨大鲑鱼的击杀明细。打工速查资料来自社区，可能滞后于游戏更新。

[搜索与统计说明](docs/guide.md#搜索战绩) · [同步和排错](docs/guide.md#同步问题) · [数据存放与联网说明](docs/guide.md#数据和隐私) · [已知限制](BETA_TESTING.md) · [更新记录](CHANGELOG.md)

## 写在后边

鱿在鲑坝，常常思考，不管如何清杂和抢蛋，鲑鱼仍然会照常出现，打工是为了什么？

鱿在真格，常常摸鱼，不管结果胜利或失败，下一局总会如期而至，打格是为了什么？

很久之前，某个鱿说过——

> “萚兮萚兮，风其吹女。叔兮伯兮，倡予和女”

也许鱿和鱿的连结，才是最重要的。

据说之前，有鱿鱼为了分数压力队鱿，又滥用能量饮料导致了悲剧，这是我们不愿意看到的。

总之，数据仅供参考，以具体实际情况为准，也不提倡使用数据压力队鱿。

## 致谢与许可

感谢 [newanull](https://github.com/newanull) 在 [PR #1](https://github.com/Awewlife/Salmon-review/pull/1) 中贡献首版战绩搜索。Data provided by Lean · [Leanny/splat3](https://github.com/Leanny/splat3)。

项目代码采用 [AGPL-3.0-or-later](LICENSE)。游戏文字、图片和商标的权利归各自权利人。打工数据表改编自 Inkipedia contributors 的资料，按 [CC BY-SA 4.0](dist/reference-NOTICE.txt) 单独提供，游戏图标除外。鱿鱼语使用 eli / frozenpandaman 的 [Inkling v2](dist/fonts/INKLING-NOTICE.txt)，仅限非商业用途，使用时请保留署名。

[版权声明](NOTICE) · [第三方许可](THIRD_PARTY_NOTICES.md) · [游戏资料来源](docs/RESOURCE_RIGHTS.md) · [安全说明](SECURITY.md) · [技术文档](docs/technical.md)
