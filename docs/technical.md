# Salmon Review 技术说明

[返回首页](../README.md) · [使用手册](guide.md) · [安装发行版](../README.md#安装)

## 手动启动

下列命令适用于在 Linux 上首次载入对应架构的完整发行包。在解压后包含 `compose.yaml` 和镜像文件的目录执行。

```sh
docker load -i salmon-review-image.tar.gz
docker compose -p salmon-review up -d --no-build --pull never
docker compose -p salmon-review ps
```

等服务显示 `healthy` 后，访问 [本机页面](http://127.0.0.1:8787/)。默认端口被占用时，可在同目录的 `.env` 中设置 `SALMON_PORT=8788`。

已有数据时请沿用原 Compose 项目名。网页更新后，旧 `compose.yaml` 可能仍指定旧镜像。Windows 和 Mac 用户请用发行包的启动器重启，避免意外降级。迁移前先[下载战绩备份](guide.md#先下载备份)。

## 从源码运行

构建时需要访问 Docker 镜像仓库和 npm。下面使用独立项目名 `salmon-review-dev`，避免复用日常打工数据。若正式版也在运行，请为开发版指定其他端口。

**x86-64**

```sh
docker compose -p salmon-review-dev -f compose.yaml -f compose.build.yaml up -d --build
```

**Apple M 系列及其他 ARM64 主机**

```sh
docker compose -p salmon-review-dev -f compose.yaml -f compose.build.yaml -f compose.arm64.yaml up -d --build
```

**直接运行 Node.js**

项目使用 Node.js `22.23.2`。这一版本的内置 SQLite 仍标记为实验性功能。

```sh
npm ci --ignore-scripts
npm test
npm run check
npm start
```

`DATA_DIR` 指定数据目录，`PORT` 指定端口，`BIND_ADDRESS` 指定监听地址。直接运行默认监听 `127.0.0.1`。容器内监听 `0.0.0.0`，Compose 仅将端口发布到宿主机的 `127.0.0.1`。请保持本机单人使用，不支持局域网、公网或反向代理下的多人部署。

## 认证与数据来源

原始结算、官方生涯纪录和结算引用的图片来自 Nintendo / SplatNet 3。项目使用 [nxapi](https://github.com/samuelthomas2774/nxapi) `1.6.1-next.257` 处理认证、缓存凭据、刷新令牌和下载结算，用 undici `6.29.1` 发送 HTTP 请求。登录引导参考了 [Cypas/splatoon3-nso](https://github.com/Cypas/splatoon3-nso)，示意图由本项目绘制。程序不调用 s3s 或观星网站的接口。

- 认证时调用 `nxapi nso auth --select`。后端校验授权链接的 `state` 后通过标准输入传给 CLI。链接不写入命令参数，CLI 原始输出不会直接返回网页或写入应用日志。
- nxapi 的远程配置决定使用哪家第三方认证服务生成 f 参数。服务会收到短期令牌、账号标识等必要字段。具体字段取决于依赖版本与配置，详见 [nxapi 认证说明](https://github.com/samuelthomas2774/nxapi#coral-client-authentication)。
- 下载结算时调用 `nxapi splatnet3 dump-results <目录> --coop --no-battles --auto-update-session`。进程适配器将 SplatNet 3 数据请求的 `Accept-Language` 固定为 `zh-CN`，不修改账号语言、地区或认证流程。升级不会改写已保存的原始记录。

每个实例同时只运行一个同步任务，最长 15 分钟。同步期间不能导入、恢复或退出账号。重启时未完成的任务会标记为中断，已下载的记录保留供后续归档。

## 本机存储与更新

数据库格式为 v1。程序拒绝打开高于其支持版本的数据库。格式变更需要显式迁移和测试。Windows 安装版的数据位置、联网范围及退出账号的影响见[数据和隐私](guide.md#数据和隐私)。

| Docker 数据卷 | 容器内路径 | 内容 |
| --- | --- | --- |
| `<项目名>_salmon-data` | `/data` | SQLite 数据库、原始结算、下载文件、图片和任天堂登录缓存 |
| `<项目名>_salmon-updates` | `/updates` | GitHub 更新凭据、更新状态、下载文件和更新前备份 |

本地凭据受文件权限限制，没有额外加密。本机管理员和有 Docker 权限的人可能读取这些内容。自动生成的更新前备份含凭据，不应分享。

网页更新会访问本项目的 GitHub 发行页，验证签名清单和镜像，通过同一项目的临时助手替换主程序与更新组件。两个组件均通过检查才提交更新，未提交的操作可依据事务记录恢复。更新组件不开放宿主机端口，但能通过 Docker 套接字控制 Docker。请只安装来自可信维护者的版本。详见[更新与恢复](../UPDATING.md)。

## 语言与游戏资料

切换界面语言不会改变原始战绩、账号地区或同步请求语言。名牌称号按四种语言的片段表匹配，未知或有歧义时保留原文，玩家昵称始终保留。详见[本地化说明](LOCALIZATION.md)。

Data provided by Lean · [Leanny/splat3](https://github.com/Leanny/splat3)。游戏专名和称号表的固定版本、提取方式及使用条件见[资源权利与来源](RESOURCE_RIGHTS.md)。打工数据表及改编说明来自 Inkipedia contributors，按 [CC BY-SA 4.0](../dist/reference-NOTICE.txt) 单独提供，游戏图标除外。

## 发布与许可

项目代码采用 [AGPL-3.0-or-later](../LICENSE)，详见[版权声明](../NOTICE)。第三方组件各自适用原许可。游戏文字、图片、商标和远程字体不在项目代码许可范围内。

- [依赖版本与来源](../THIRD_PARTY_PACKAGES.json) · [第三方许可和使用条件](../THIRD_PARTY_NOTICES.md)
- [发行附件、源码索引与重建说明](../licenses/SOURCE-BUILD.md) · [构建、签名与发布](../UPDATING.md#维护者发布)
- [验证记录](../VALIDATION.md) · [测试与已知限制](../BETA_TESTING.md)
