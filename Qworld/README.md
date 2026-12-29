# 懿世界 Qworld · 造岛引擎 0.1.1

**要进自己的岛，请在原电脑的「文稿 → 懿世界」中双击「懿世界.app」。** Qworld 是懿世界的英文名。这里放的是同一个世界使用的造岛引擎和离线工坊，只带了一座供你试建的样岛。自己的伙伴、委托、书签和岛屿留在原来应用的本机手帐里。

Qworld 把场所、位置和外观分别记录。输入一份图纸，同一片区的海岸、道路和门口坐标在实景与地图上共用。换接待人、挪书屋或加楼层可以沿用原来的场所编号。

## 直接玩样岛

解压发行包，双击 **Qworld.html**。它包含了图纸、界面、Three.js 和示例渲染器，不用安装服务或登录。可以把 HTML 单独复制到另一台电脑。打开时会来到晴屿的主岸。

- 点「潮声书屋」的招牌，再点「改楼层」加到三层。点地面或按方向键散步。
- 点右上角的骰子「造新岛」，会生成一座全新样岛。试试不同的海岸、建筑组合、楼层与点缀。想回去就点撤销。
- 点「搬家」去东湾中央，书屋会带着新楼层搬过去。选择已有场所可以互换位置。
- 点「添一处」选择空地和建筑，或点「换风景」试试下雪。主岸、北岸、东湾各有三处地块。
- 右上角箭头可逐步撤销，最多保留最近 32 次试建。「图纸」可以换成平面图、重绘海岸、恢复最初的晴屿、保存或打开本工坊的单岛 JSON 图纸。关闭页面前记得保存。重新打开 HTML 默认回到晴屿。
- 设备无法使用 WebGL 2 时会进入平面图。图纸可照常修改，也能在支持三维的设备上打开。

独立样岛没有联网、模型、真实成员、私人书架或后台保存。样岛图纸仅供试建，不能用作懿世界手帐备份。若要让真实伙伴按对话生成草图，请在懿世界中打开「我的群岛」。

## 在自己的程序里使用

核心是零依赖的 JavaScript ES 模块。从当前目录运行下列命令即可验证。测试环境采用 Node.js 24，无需安装依赖。

```sh
npm test
npm run example
```

```js
import {draftIsland, openWorld, formatVersion, survey, mapGeometry} from './index.js'

const hosts = ['reader']
const island = draftIsland({
  name: '晴屿', seed: 229, biome: 'blossom',
  venues: [{name: '潮声书屋', region: 'north', kind: 'library',
    host: 'reader', action: 'library', color: 'blue', levels: 2}]
}, hosts)
const world = openWorld({format: formatVersion, islands: [island]}, hosts)
const beach = world.load(island.id, 'north')
console.log(world.locate(island.plots[0].venueId))
console.log(survey(beach).layout, mapGeometry(island, 'north').homes)
```

- `draftIsland` 先保留明确指定的地块，再为指定片区的场所选址，最后安排可自由选址的场所。各片区依次使用可用的中、左、右位置。未指定片区时可顺次分配到主岸、北岸、东湾。指定片区后满位会报错。默认由宿主的 `crypto.randomUUID()` 分配编号，也可以提供第三个参数实现自己的 UUID v4 分配器。
- `reserveLots(requests, occupied)` 在已占用的地块之外规划新增场所。每个请求可用 region 约束片区，local 保留指定位置，prefer 表示可让步的偏好。程序先为全部硬性要求预留位置，然后处理偏好。发生冲突时返回原因，不会写入半张草图。
- `moveVenue(island, from, to)` 按两块地的位置返回搬迁后的副本，默认拒绝覆盖。确实要互换时才传第四个参数 `{swap:true}`。生成的图纸应交回 `openWorld` 校验后再交由宿主保存。
- `openWorld` 校验并复制快照。用 `list()` 查看岛屿、`locate(venueId)` 找场所、`load(islandId, region)` 取一片已启用的区域、`snapshot()` 取副本。渲染空白地块时也可用 `projectRegion(island, region)`。验证调用方应提供允许接待的 host 编号清单，示例仅允许 reader、maker、keeper。
- `schema.js` 列出可用的主题、点缀、类型、配色和互动。格式 1 最多 12 座岛，每岛三个片区各三个位置。书屋、小屋、咖啡馆和画室支持一至三层。一层省略 levels。旧主岸图纸允许整岛没有 venueId，正式迁移由宿主负责。新旧格式不可混用在同一岛内。
- `regionChanges(before, after)` 对比两个已校验的岛屿，给出受影响的片区与地块。场所编号代表身份，位置可以变动。几何变化、名称和接待人变化可分别处理。把完全一样的存档再次交给渲染器可还原相同的布局。
- `shelfPlan(count, levels)` 只根据汇总数建议书架和楼层。宿主负责所有授权、指令、确认、保存、版本检查与撤销。引擎不会读取内容、执行图纸内的代码或替用户确认。

## 程序边界

核心入口为 `index.js`。核心、示例数据、布局和测试可以脱离宿主目录使用。发行包的 `sample/viewer.js` 是可单独使用的三维适配器，签名为 `createViewer(canvas, onSelect, {motion})`，通过 `show(projectRegion(...))` 切换区域，通过 `tick(dt)` 推进场景，离开时调用 `dispose()`。Three.js 的许可保留在发行包及单文件内。

在懿世界源码仓中运行 `npm run qworld`，会从共享的渲染代码生成离线 HTML 和带版本的 ZIP 包，放入「预览」。开发时改动仓内的 Qworld 目录，重新打包即可。不会向外发布或自动改写已解压的副本。
