# Salmon Review v0.6.0

**[下载 Windows 10 / 11 x64 安装程序](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-windows-x64-setup.exe)** · [Mac 和 Docker 安装包](#mac-和-docker-安装包) · [使用指南](https://github.com/Awewlife/Salmon-review/blob/v0.6.0/docs/guide.md)

## 这次更新了什么

- **Windows 版可以自己更新了。** 启动时和运行期间每 12 小时自动检查一次。默认由你点「立即更新」，程序会下载、校验、安装并重启。在「数据与同步 → 版本与更新」可开启全自动更新。登录、同步或恢复数据时会等操作结束再安装。
- **同步中断后可以接着传。** 已保存的场次会保留。总览会显示下次同步或重试时间、剩余场数和暂停原因。仍需网络能够访问相关服务。
- **搜索「我」看自己的场均数据。** 试试「这期出了多少金鳞片」「铁球击杀」和「杀铁球鱼最多的一场」。后两项分别查累计击杀和单场最高。
- **看看和谁配合最默契。** 输入「和我一起次数最多的队友是谁」查看前五名，再切换到通过率、场均搬蛋或场均击杀。通过率榜默认至少同场 3 次，可调整门槛。
- **多场五维图默认显示同场表现指数。** 100% 表示与同场基准持平。可切回「队内分担」，两种视图共用刻度。单场算法保持不变。搜索里的个人图和队友对比支持导出，默认隐藏玩家信息。

## 从旧版升级

**Windows v0.5.1 需要手动安装这一次。** 如果改过程序目录里的怪物俗称，请先[保存个人词表](https://github.com/Awewlife/Salmon-review/blob/v0.6.0/docs/guide.md#补全名字和俗称)。右键托盘图标选择「退出」，然后运行上方安装程序。战绩与设置保存在 `%LOCALAPPDATA%\Salmon Review\data`，升级和卸载都会保留。建议先备份重要战绩。

安装程序尚无 Windows 代码签名，系统可能提示未知发布者。请核对下载来源和 [SHA-256 校验值](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SHA256SUMS.txt)。程序内更新会验证更新清单的签名和安装包的校验值。

**已有 Docker 版** 可在「数据与同步 → 版本与更新」检查更新。手动升级时请沿用原项目名和数据卷，旧版迁移详见[更新与恢复](https://github.com/Awewlife/Salmon-review/blob/v0.6.0/UPDATING.md)。从 Docker 改用独立安装版时，先在原版下载备份，在新版选择「恢复并合并」，再连接同一账号。核对战绩前请保留原数据卷。

## Mac 和 Docker 安装包

需要 Docker Desktop 的 Linux 容器模式。完整解压后运行对应启动文件。

| 系统 | 下载 | 启动文件 |
| --- | --- | --- |
| Apple 芯片 Mac | [Mac ARM64](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-macos-arm64.zip) | `Start.command` |
| Intel Mac | [Mac x64](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-macos-x64.zip) | `Start.command` |
| Windows x64 | [Windows Docker 版](https://github.com/Awewlife/Salmon-review/releases/download/v0.6.0/SalmonReview-v0.6.0-windows-x64.zip) | `Start.cmd` |

Mac 上的完整安装、登录同步和图表导出仍待实机验证。

**NSO 通常只提供最近约 50 场打工记录。** 更早的战绩需要靠持续同步保存在本地。官方生涯纪录与本地统计独立展示。本项目为非官方工具，社区速查资料可能滞后于游戏更新，游戏图片与名称的权利归原权利人。

附件另含两种架构的镜像、签名更新清单、源码、第三方许可、文件校验值和构建验收报告。
