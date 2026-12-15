# Salmon Review 手机 App 移植备忘

[技术说明](technical.md) · [数据备份与迁移](guide.md#先下载备份) · [项目待办](../TODO.md)

**2026-12-14 · 方案评估，尚未真机验证。** 先做可独立使用的 Android 版。目标是安装 APK 后在手机上完成授权、同步和复盘，断网也能查看已保存的战绩。玩家无需电脑常驻、Docker 或 Node.js。保留 iOS 的可能性，暂未安排上架。

## 先验证登录和同步

首个原型只需要连接账号、立即同步和查看结果三个功能。先验证以下路径，再移植完整界面。

1. 用户看完第三方数据说明并明确同意后，在系统浏览器的任天堂页面登录。首选 [Android Auth Tab](https://developer.chrome.com/docs/android/custom-tabs/guide-auth-tab)。Chrome 137 起支持这种回调，运行时应检测当前浏览器的能力。
2. 验证选择账号后能否直接回到发起登录的 App。分别测试已安装和未安装官方 NSO 的设备。检查回调与本次请求的 `state` 是否一致，拒绝过期、重复或不匹配的回调。注册 nxapi 客户端本身不能保证任天堂页面能自动回跳。
3. 保留独立的「兼容登录」入口，用普通浏览器打开新的登录流程，按现有方式复制「选择此账号」按钮的链接。Chrome 的 Auth Tab 会隐藏长按菜单。浏览器不支持、回跳失败或取消时，应允许用户重新选择登录方式。
4. 拉取排班汇总和单场详情，按记录 ID 去重。验证重复同步、网络中断后续传、重启后读取、短期凭据到期后续期、授权失效时提示重新连接。退出账号应清除登录状态并停止自动同步，保留本地战绩。

## 客户端注册和数据告知

- 项目维护者可在 [nxapi-auth 控制台](https://nxapi-auth.fancy.org.uk/oauth/clients) 自助创建 OAuth 客户端。已看到 Create 入口，尚未创建或验证可用性。普通玩家无需注册 nxapi。开发和发布应分开使用客户端标识。手机直连按公开客户端设计，不把客户端密钥放入 APK。参见[认证文档](https://github.com/samuelthomas2774/nxapi-znca-api/blob/docs/docs/api-auth.md)。
- 使用公共服务前，按[维护者说明](https://github.com/samuelthomas2774/nxapi-znca-api#public-api)通过 Discord 介绍项目用途。常规权限的文档没有列出人工审批前置条件。自助注册也不代表获得任天堂官方授权。
- 按[公共 API 使用要求](https://github.com/samuelthomas2774/nxapi-znca-api/blob/docs/docs/public-api-terms.md)，在要求用户登录前说明第三方会收到任天堂账号的 `id_token`、Coral 令牌和 Coral API 的请求与响应数据，附上服务链接。在联系第三方服务前取得用户明确确认。涉及这些接口和数据的功能保持免费、无广告。
- 无需项目自建账号中转服务器。登录凭据由原生模块管理，长期凭据使用 Android Keystore 保护的密钥加密，避免将令牌、回调链接写入日志、传入网页或打包进战绩备份。公开发布前复核上游条款和非官方服务风险说明。

## 计划中的实现

| 模块 | 分工 |
| --- | --- |
| 共享网页 | 复用排班总览、详情、图表、统计、检索、多语言和俗称词典。保留电脑版的数据结构和统计口径。 |
| 数据接口 | 界面通过统一接口读取快照、请求同步、查看状态和导入备份。电脑端沿用本机 HTTP 服务，手机端通过 [Capacitor 的 Kotlin 插件](https://capacitorjs.com/docs/plugins/android) 调用原生代码。 |
| Kotlin 原生模块 | 处理认证、网络、重试、凭据续期和 SQLite 读写。前台和后台复用同一同步任务，避免重复请求。电脑版依赖 Node.js 子进程和 nxapi CLI，移动端需独立维护上游接口适配。 |
| 本地数据 | 以手动导出的战绩 JSON 备份迁移，同账号合并去重，手机另行授权。不要导入可能包含凭据的 Docker 更新备份。用脱敏样本对照两端的排班、场次号、同场人数和统计结果。 |

## 原型通过后的工作

- **功能移植**。接入共享页面，先对照常规打工、大型跑、五波团队打工竞赛、掉线和缺失场次，再验证离线搜索、队友对比及备份恢复。
- **手机体验**。适配触屏、小屏和软键盘。保留手动刷新及上次成功时间。开启自动同步后，打开 App 时检查是否需要补同步，后台交给 [WorkManager](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work#schedule_periodic_work)。系统可能推迟后台任务，NSO 可取回的记录仅约最近 50 场，不能保证定时同步永不漏场。
- **网络和分发**。用 Wi-Fi、蜂窝网络分别测试登录、续期和拉取。移动端仍依赖上游网络，不能承诺免代理。先小范围测试签名 APK，iOS 另行验证登录、系统调度与分发条件。可参考同类项目 [Conch Bay](https://github.com/zhxie/conch-bay)。
