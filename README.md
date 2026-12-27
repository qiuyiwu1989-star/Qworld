# 懿世界 · 风铃岛

用于本机的人机协作空间，版本 0.2.0。先在岛上拜访居民，再由你选资料、组队、开圆桌、验收作品。这里有自己的 Git 历史、启动器、数据库和测试，与个人站的生产部署相互独立。

[上岛手册](上岛手册.md)　·　[交互计划](建设计划.html)　·　[64 项明细](建设计划.md)　·　[验收说明](docs/本轮验收.md)

## 在这台 Mac 打开

双击同目录的「懿世界.app」，备选入口为「启动懿世界.command」。入口会复用正在运行的实例，打开默认浏览器。启动器需要与本目录的源码、运行依赖和构建结果留在一起。可在访达为它建立替身。

```sh
# 在本目录操作
node scripts/launch.mjs --status
node scripts/launch.mjs --no-open
node scripts/launch.mjs
node scripts/launch.mjs --stop
```

浏览器入口只走回环地址。首次打开使用限时单次票据，进入后清除地址栏片段，同一浏览器配置会保留访问权限。换浏览器、清理浏览器数据或提示「请从本机入口进岛」时，再双击启动器。不要转发入口或将本目录当作静态网站发布。访客只看「码头与邻岛」单独创建的参观窗口。

服务不随系统登录启动，也不向外发送提醒。关浏览器不关闭服务。要完全停止，用「停止懿世界.command」。有工作正在运行时会拒绝停机，先等任务结束，或在设置中明确暂停。

## 从本地版本重建

需要 Node.js 24 或更新版本、npm、Git 和 zip。客户端依赖锁在 package-lock.json。完整验证还需要同级的 qiuyiwu.com 公开资料源码、保留基线 b8f7d22 的本地 Git 历史、macOS 和 Playwright 对应浏览器。构建应用本身不要求其他账号登录。

```sh
npm ci
npm run build
npm run shelf
```

前端构建同时生成两份计划和单独的只读参观包。书架构建只读同级站点内登记的公开源，生成 local/library.json 和 local/library-links.json。若站点换了位置，分别运行下方两条命令，指定同一个站点根目录。作品数量或版式变动时先复核来源，保留旧版本以便回退。

```sh
node src/library/build.mjs /path/to/qiuyiwu.com
node src/library/build-links.mjs /path/to/qiuyiwu.com
```

浏览器已安装在当前项目的 local/webkit。新的 Mac 需要准备浏览器时，使用项目依赖中的 Playwright CLI。在本机重建启动器需要 osacompile、iconutil、plutil 和 codesign。启动器使用本机签名，没有进行分发公证。

```sh
PLAYWRIGHT_BROWSERS_PATH="$PWD/local/webkit" ./node_modules/.bin/playwright-core install chromium webkit
npm run app
```

运行时没有个人资料也能进入空手帐。缺少书架时不能检索藏书。没有本机旧交接索引时不会伪造来往记录。不要为重建项目复制其他用户的 session、工作数据库或签名密钥。

## 一次修改怎样验收

1. 在「建设手帐」中找到对应任务，先读验收条件。记录复现步骤、原先结果、预期结果与不能改变的行为。用能失败的隔离用例确认问题。
2. 分工时注明可编辑目录、交付物和复核人。场景、知识库、执行引擎和界面可以分开做。对公共接口的改动由一处整合。不要把演示任务当作真实成绩。
3. 修改运行引擎、名册、书架检索、共享规则或题目后，先运行下方同题复测，检查差异，再有意更新报告。该报告比较源码指纹、题意和结果。不得为了消除失败直接覆盖报告。
4. 运行完整检查。只更新 src/plan/status.json 中已有证据的任务及 verified-at.txt 的北京时间，重新构建。重启服务，刷新浏览器，再核对原入口。
5. 需要本人、实际设备或独立模型的项目单列。禁止伪造长期使用、高额访问量、已审批选题或外部身份。

```sh
node src/eval/run.mjs
node src/eval/run.mjs --case A04
# 仅在复核后刷新报告
node src/eval/run.mjs --write
npm run build
npm test
npm run smoke
npm run verify
# 确认变更并提交后运行
npm run reproduce
```

- **npm test** 先构建并比对报告，再跑 tests 下所有 .test.mjs 文件。包括隔离浏览器评审、只读书架工具、设备签收和合成任务。存在跳过项会判失败。
- **npm run smoke** 在两个浏览器跑基础流程，使用临时目录、合成账号和模拟模型。
- **npm run verify** 串行跑完整本机测试与浏览器场景。结果在 local/verification.json 和 local/verification.log。需要外部浏览器时可指定 CHROMIUM_PATH 和 PLAYWRIGHT_BROWSERS_PATH。WebKit 和 Chromium 的软件渲染耗时不同，同时运行高负载三维任务可能影响时限。
- **npm run reproduce** 在临时目录克隆本机 Git 最新提交，按 npm 缓存离线恢复依赖。对照前端、设备包文件内容、两份计划、公开书架、作品索引及新旧版本试题。要求工作树干净，临时目录用完即移除。不会启动应用或复制手帐。
- **npm run plan** 从 src/plan 重建交互网页、Markdown 和应用读取的数据。检查 64 个固定编号、前置依赖及环路。
- **node scripts/still.mjs** 从无私人数据的空岛渲染平面模式封面。**node scripts/gallery.mjs** 只复制已复核的 13 张隔离场景截图。截图、图鉴和浏览器属于本机交付附件，不随源码仓库复制。

## 项目结构

| 目录 | 职责 |
| --- | --- |
| src/world、landscape、rooms、council、voyage | 三维小岛、行走、室内、议事厅、邻岛 |
| src/interface、projects、progress | 交互、组织分工、实际交接、判断复验与统计 |
| src/runtime、shared | SQLite 存档、委托版本、队列、角色、验收、额度和本机工具 |
| src/bridge | 固定的文字客户端、已有网络设置和本机朗读 |
| src/library、trails | 公开资料、分类检索、证据定位及可选的只读 MCP 服务 |
| src/exchange、device、visit | 离线评审、手工跨端回执、独立参观窗口 |
| src/eval、plan、guide | 合成验收题、路线计划、上岛图鉴 |
| src/audio | 本项目使用的原创配乐和环境音，默认静音 |
| server.mjs、scripts | 本机服务、构建、启动器、验证与辅助工具 |

三维库的许可见 [Three-LICENSE.txt](src/world/Three-LICENSE.txt)。本地合成题和隔离场景不使用真实工作档案。书架来源见[作品核对](docs/作品核对.md)和[知识路径](docs/知识路径.md)。

## 数据、执行与回退

| 位置 | 内容及处理方式 |
| --- | --- |
| local/island.sqlite | 私人手帐，先用「设置 → 备份与恢复」导出。恢复会保留前一份存档，并暂停任务。 |
| local/session | 本机访问凭据。不要拷入版本库、文档或其他设备。 |
| local/history.json | 只读旧交接元数据，可能含私人主题。使用时以画面所示快照日期为准。 |
| local/device | 设备登记和签收记录。与手帐分开，移机前阅读[设备接力](docs/设备接力.md)。 |
| 浏览器本地存储 | 当前浏览器的登录状态和外援邀请。清除前先查[外部评审](docs/外部评审.md)。 |
| local/library*.json | 可由公开资料重建的本机索引，不要在运行中替换后仍沿用旧页面。 |
| local/、dist/、预览/ | 均不纳入 Git。local 还包含测试、浏览器与调试材料，不能整体对外分享。 |

本机工具不访问模型。文字通道通过现有 CLI 代理请求，在临时目录执行，有次数和时间上限。只在主动确认时把预览文字交给所选服务，客户端还可能附加自己的系统信息。服务登录、设备持钥和历史岗位归属是不同的证据。详见[接入盘点](docs/接入盘点.md)。

升级前先导出明文备份并单独保管。若程序版本不合适，停止服务，在新目录检出已验证的完整版本，重建依赖与前端，先用隔离数据演练。不要将新版数据库交给旧版直接覆盖。内容恢复使用应用内预览与确认，核对版本、数量、额度和待办后再恢复接单。未完成的旧请求不会在启动时自动重发。
