# 更新与恢复

## Windows 独立安装版

使用 v0.5.1 的用户需要先手动升级一次。若修改过程序目录中的怪物俗称表，请先[保存个人词表](docs/guide.md#补全名字和俗称)。右键点击托盘图标退出，再运行新版 `windows-x64-setup.exe`。程序与数据分开保存，卸载也会保留 `%LOCALAPPDATA%\Salmon Review\data`。从 Docker 版迁移需要先备份再恢复，详见 README。

新版托盘程序在启动时及运行期间每 12 小时检查 GitHub 的最新正式版。默认只提示，点击 **立即更新** 后自动下载、校验、安装并重启。可在 **数据与同步 → 版本与更新** 手动检查或开启 **全自动更新**。下载或等待时可以取消，安装会等登录、同步、导入和恢复等操作结束。

签名或文件校验失败时不会运行安装包。安装期间会用临时数据库检查新版能否启动。检查失败会尝试恢复原程序，停止自动重试该版本，用户可以手动重试。程序未自动打开时请从开始菜单打开，或手动安装完整包。Windows 安装版没有 Docker 更新卷，重要记录建议先从网页备份。

## Docker 版怎么用

从 0.3.9 及更早版本升级到 0.3.10 或更新版本，必须完整解压新版 Windows 安装包并用其中的 Start.cmd 启动一次，沿用原 Compose 项目名和数据卷。此后主程序和更新组件都会通过网页一并升级，无需为了更新组件的新功能反复下载完整包。请保留并使用 0.3.10 或更新的启动器。

**版本与更新** 位于“数据与同步”设置内。公开发行版无需授权，每次打开网页自动检查一次；发现新版时显示可关闭的提示，也可在设置中手动检查。发现新版后，先看更新内容，再点击 **更新到 x.y.z**。不会未经点击就安装。

下载期间继续使用原版；下载完成并通过校验后，程序会短暂暂停写入、备份并重启。保持 Docker Desktop 运行即可，网页会自动重连。战绩、设置和登录凭据沿用原数据卷；任天堂凭据本身到期仍需重新连接。

下载失败不会停止旧版。新版启动或数据检查失败时，更新组件会尝试恢复旧容器和更新前的数据。如果提示“自动恢复未完成”，不要删除容器或数据卷；保留 updater 日志，联系维护者。重启 Docker 后会根据更新日志继续恢复。

安装包仍可以手动更新。继续使用相同项目名；Windows 的 `Start.cmd` 和 Mac 的 `Start.command` 都会识别网页已安装的更高版本，不会自动降级。Mac 自定义项目使用 `bash Start.command --project-name 原项目名`。手工执行旧版 `docker compose up` 不包含这个保护，应使用启动器。

## 公开版和可选凭据

0.4.0 起优先匿名访问固定仓库 `Awewlife/Salmon-review`。公开发行版不要求 GitHub 账号或令牌；此前保存的过期令牌不会阻止匿名检查和下载。

**从旧私有版迁移时，使用 0.4.0 或更新的完整安装包启动一次。** 沿用原 Compose 项目名和数据卷，不要删除原实例。旧版更新组件会拒绝已公开的仓库，不能依靠它完成首次公开版升级。

仅在私有测试或匿名 API 访问受到限流时，才展开“可选 GitHub 凭据”。使用自己的凭据，按界面要求验证并保存；不要使用维护者的令牌。私有仓库还要求账号本身具有仓库读取权限，仅创建令牌不能获得访问权。

凭据失效后可替换，也可点击“移除本机更新凭据”恢复匿名访问。此操作只移除本机副本；吊销令牌需到 GitHub 设置中操作。公共访问失败不会绕过签名、来源或镜像校验。

## 下载、备份和权限

- 固定来源：`Awewlife/Salmon-review`。优先匿名读取 GitHub API；私有访问或限流时可使用本机保存的凭据。下载地址由仓库内的数字附件 ID 构造，安装时重新检查来源。
- 每位玩家的 GitHub 令牌只保存到本机更新卷的 `github.json`，权限为仅更新组件用户可读写（0600）。这不是加密存储；有本机管理员或 Docker 权限的人仍能读取。令牌不回显到网页、不放进安装包，也不随战绩导出；下载跳转到 GitHub 文件服务器时不转发令牌。
- 安装前验证内置 Ed25519 公钥对应的更新签名、文件大小、SHA-256、镜像 ID、平台和提交版本。页面不能指定任意下载地址、容器名或命令。
- 独立 updater 容器及安装期间的临时助手挂载 Docker 控制接口；不开放 updater 的主机端口。主程序通过本地鉴权通道调用检查/安装操作。Docker 控制接口具有很高权限，因此仍应只安装来自可信维护者的更新组件。
- updater 按自身 Compose 项目标签定位 app，同时验证数据卷和 127.0.0.1 端口绑定。
- `<项目名>_salmon-data` 保存原有数据；`<项目名>_salmon-updates` 保存下载、更新日志和备份。备份包含本机凭据，**不要分享这个卷或其中的备份**。网页导出的战绩 JSON 仍不含凭据。
- 更新协议 2 会同时替换主程序和更新组件，先检查主程序的数据，再检查更新组件及主程序到组件的连接，通过后才提交。助手固定使用当前已安装镜像的不可变 ID，新组件也按校验后的镜像 ID 启动。未知协议、数据或设置格式迁移仍需要完整包；程序不会强行升级。
- 支持 Linux/amd64（Windows x64、Intel Mac）和 Linux/arm64（M 系列 Mac），数据库格式仍为 1。更新组件只接受本机架构的签名清单与镜像，不会跨架构降级或回退到其他架构的附件。格式迁移需要单独实现和验证。
- v0.3.9 更新组件在成功更新后按下文保留策略清理旧镜像和备份；旧组件仍保留备份。空间不足时停止更新。

## 维护者发布

Windows x64 安装包与 Docker 镜像使用同一 Git 提交。在 Windows x64 机器上安装 Git 和 NSIS 3，使用系统的 .NET Framework 编译器，在仓库根目录运行以下命令。构建目录需在仓库外且尚不存在。

```powershell
$build = Join-Path $env:TEMP ('Salmon-build-' + [guid]::NewGuid())
.\scripts\build-windows.ps1 -BuildDirectory $build -MakensisPath 'C:\Program Files (x86)\NSIS\makensis.exe'
& "$build\payload\node.exe" tests/windows-desktop.mjs
```

构建脚本从 Git 导出指定版本（默认 HEAD），核对 Windows Node.js 压缩包的 SHA-256，按锁文件安装生产依赖并生成许可清单。也可用 `-NsisImage` 指定已装 makensis 的本地 Linux 构建镜像。桌面测试需在没有托盘实例且 8791 端口空闲的测试机上运行，使用临时数据。还应实测安装、运行中升级拦截、覆盖安装及卸载。

Windows 更新清单与 Docker 更新清单使用同一把 Ed25519 密钥，附件名各自独立。先确认最终安装包，再使用仓库外的私钥为 Windows 清单签名。`$keyPath` 指向已有私钥。若打包后另做了 Authenticode 签名，需要按最终 EXE 重新计算字节数和 SHA-256。更新清单签名与 Windows 发布者签名各自独立。

```powershell
$unsigned = Join-Path $build 'unsigned-update-windows-x64.json'
$manifest = Get-Content -LiteralPath $unsigned -Raw -Encoding UTF8 | ConvertFrom-Json
$exe = Get-Item -LiteralPath (Join-Path $build $manifest.asset)
if ($exe.Length -ne $manifest.bytes -or (Get-FileHash -LiteralPath $exe.FullName -Algorithm SHA256).Hash -ne $manifest.sha256) {
    throw 'Installer changed after packaging'
}
& "$build\payload\node.exe" scripts/sign-update.mjs $unsigned $keyPath "$build\update-windows-x64.json"
if ($LASTEXITCODE) { throw 'Signing failed' }
```

把 `SalmonReview-v<版本>-windows-x64-setup.exe` 与 `update-windows-x64.json` 加入对应 `v<版本>` 的同一个草稿。删除所有 unsigned 清单后，重新计算所有附件的 SHA256SUMS.txt。不要上传构建目录或私钥。Windows 客户端只接受比自身更新的正式版，要求清单中的仓库、平台、数据格式、版本号、文件名、长度和 SHA-256 全部匹配。

私钥在维护者机器的仓库外目录保存，用 `scripts/init-update-key.mjs <私钥目录>` 初始化；公钥 `server/updater/public-key.pem` 随源码和镜像发布。私钥不得提交、打包、放入镜像或发给玩家。安全备份此密钥，丢失后的信任迁移需要重新安装完整包。

先完成测试与许可核对，再提交源码、按提交构建版本镜像，运行：

```text
python scripts/package-release.py --platform linux/amd64 --sources <已校验的源码缓存目录> --output <仓库外amd64输出目录> --signing-key <私钥文件>
python scripts/package-release.py --platform linux/arm64 --sources <已校验的源码缓存目录> --output <仓库外arm64输出目录> --signing-key <同一私钥文件>
```

分别在两种架构的构建机上构建同一提交的 `salmon-review:<版本>`，再执行相应打包命令；每次打包都校验镜像架构、提交及源码材料。amd64 生成原名 Windows ZIP、`macos-x64` ZIP、镜像归档及 `update.json`；arm64 生成 `macos-arm64` ZIP、ARM64 镜像归档及 `update-arm64.json`。原有 Windows 附件名称、启动器及 `update.json` 格式保持兼容。ARM64 的第三方附件名附加 `-arm64`，应用源码 ZIP 共用。

两组输出分别放在 `<parts>/amd64` 和 `<parts>/arm64`，运行 `python scripts/merge-release.py --parts <parts> --output <仓库外空目录>` 合并并重新生成总校验和。合并会拒绝被改动的附件或内容不同的同名源码包。完整上传到原仓库同名版本的 Release 后，最后发布；不要提前发布不完整附件。两种架构各自选择版本号最高且带对应签名清单的版本，包括本项目的预发布版。

签名用于限定可信发布者，不替代测试。实际测试命令：`npm run check`、两种架构容器内 `node --test tests/*.test.js`、`tests/installer.Tests.ps1`（PowerShell 5.1 / 7）、`node --test tests/macos-installer.test.js`（Mac）、`tests/run-bundle-docker.ps1`。容器运行单元测试时同时把源码 `tests/` 和 `release/` 只读挂载到 `/app/tests`、`/app/release`。最后一项创建专用 `salmon-bundle-test` 项目，验证真实容器替换、数据保留及中断恢复；仅清理该测试项目。发布前还需在真实 Intel / M 系列 Mac 验证下载后首次启动、登录同步、导出及更新数据保留。

**分发材料：** `splatnet3-types` 已替换为带来源记录的本地模块，`tr46` 的 MIT 正文及版权声明已补齐。打包前运行 `scripts/collect-release-sources.py --image salmon-review:0.6.0 --output <仓库外目录>`；系统、Node 和原生库版本必须与源码锁定清单一致，文件缺失或哈希不符时停止打包。字体行为保持不变，第三方权利和源码重建说明见 `THIRD_PARTY_NOTICES.md` 与 `licenses/SOURCE-BUILD.md`。

GitHub Actions 在两种架构的原生 Linux runner 上构建，合并后只上传草稿附件，不持有更新签名私钥，也不自动公开仓库或发布草稿。不带私钥打包时生成 `unsigned-update.json` 和 `unsigned-update-arm64.json` 供本地签署：使用 `node scripts/sign-update.mjs <unsigned文件> <私钥文件> <对应update文件>`，然后重新生成总校验和。没有对应架构签名清单的版本不会被该架构的网页列为可安装更新。


## 取消更新与磁盘占用

签名核对、下载阶段可以点击“取消更新”。程序会中止请求并清理下载文件，显示“已取消”后即可重新点击更新；旧版和战绩不受影响。进入镜像导入、备份、启动新版或恢复旧版阶段后无法取消，请等待完成。

0.3.10 完整包是一次性过渡升级。此后的网页更新同时更新两个组件；进入交接、安装或恢复阶段后不能取消。

正常结束、失败或取消时会清理下载压缩包和未完成的 `.part` 文件。成功更新后会尝试删除旧容器。新版启动并通过数据校验、更新事务完成后，自动清理更早的冗余文件：保留当前版、上一成功版、所有容器（包括其他项目及已停止容器）仍依赖的镜像，以及最近两份完整且校验通过的更新前备份。只处理带本项目来源和版本标识的正式版本镜像，不使用全局 prune 或强制删除；自定义标签、归属不明确的镜像不处理。未完成的更新事务禁止清理。清理失败仅提示，不回退成功更新；下次检查更新或更新组件启动时重试。旧版遗留备份缺少校验记录，会保留并显示数量，不能仅凭目录名称自动删除。备份包含本机设置及登录凭据，只保存在本机。不要通过删除数据卷来清理空间。


## 组件自更新与恢复约定（协议 2）

- 下载、验签、导入镜像完成后，持久化 `bundle.json`，再创建同项目、无主机端口的临时 `update-helper` 容器。它沿用原数据卷和更新卷，不创建第二份玩家数据。助手没有 `updater` DNS 别名。
- `bundle.json` 存在期间，旧/新 updater 都只读取状态并拒绝新的安装、授权和退出请求；只有助手执行事务。启动器也检查 bundle/app 事务，拒绝在未完成时覆盖服务。
- 助手先备份并试运行主程序，再替换更新组件；新组件必须报告预期版本与协议、保留授权状态，并可通过主程序访问。全部检查通过后记录提交，再允许写入。`installed.json` 同时记录两个组件版本。
- 未提交的中断恢复旧主程序、旧更新组件及数据。恢复数据的完成标记写入后才重新开放旧主程序；再次中断不会重复覆盖已经恢复后的新写入。已提交的中断只完成激活/清理，不恢复旧备份。
- 助手启动失败时 Docker 自动重试；断电或 Docker 重启后，由持久化日志恢复。恢复无法完成时保持阻塞并保留容器、备份，避免反复写入。成功后退出，更新组件会回收已结束的助手；不删除数据卷。
- 协议 2 要求 `/updates` 中凭据、通道令牌和事务文件保持向后兼容。新 updater 在交接期间不得迁移或写入共享状态。未来若要不兼容迁移，必须升级协议并另外设计迁移/回滚，不能只改版本号。
- 0.3.10 起的启动器分别保留两个组件的较高已安装版本（支持不可变镜像 ID），恢复调用前的环境变量。直接执行旧 compose 文件、或使用 0.3.9 及更早的启动器不具备此保证。

真实容器验证：先构建 `salmon-review:bundle-test`，再运行 `pwsh -File tests/run-bundle-docker.ps1`。仅使用 `salmon-bundle-test` 项目和独立测试卷；测试镜像禁用共享主机上的旧镜像清理。
