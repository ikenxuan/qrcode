# @ikenxuan/qrcode

[![npm version](https://img.shields.io/npm/v/@ikenxuan/qrcode?color=0d9488)](https://www.npmjs.com/package/@ikenxuan/qrcode)
[![license](https://img.shields.io/npm/l/@ikenxuan/qrcode?color=2563eb)](./LICENSE)
[![docs](https://img.shields.io/badge/docs-GitHub%20Pages-0f172a)](https://ikenxuan.github.io/qrcode/)

用 Rust 写核心、编译成 WebAssembly 的二维码工具。能生成，也能扫，Node 和浏览器共用一套 API。

下面这些图都是这个库直接生成的，没有后期加工。

[样式预览](#看看效果) · [快速开始](#先跑起来) · [普通二维码艺术定制](#普通二维码艺术定制) · [抖音码定制](#抖音码定制) · [扫码验证](#扫码验证与示例图片) · [开发](#开发)

## 看看效果

### 标准二维码

工作台提供 **32 套预设**，其中新增 **12 套几何艺术方案**。18 种点阵、8 种定位外框与 8 种定位内点可以自由组合，还能调整点阵密度、纹样圆润度和旋转角度。以下艺术码全部由实际生成器输出，并逐张扫回原文。

<table>
  <tr>
    <td align="center"><img src="./assets/readme/qr-art-diamond.png" width="180" alt="菱钻切面艺术二维码，菱形点阵与八角定位框" /><br/><b>菱钻切面</b><br/><sub>菱形码点 · 八角切面</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-mosaic.png" width="180" alt="包豪斯拼贴艺术二维码，圆角方砖与朱红内点" /><br/><b>包豪斯拼贴</b><br/><sub>拼贴方砖 · 靛蓝朱红</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-stripe.png" width="180" alt="黑胶节拍艺术二维码，胶囊条纹与圆环定位角" /><br/><b>黑胶节拍</b><br/><sub>胶囊条纹 · 圆环定位角</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-woven.png" width="180" alt="靛蓝编织艺术二维码，横竖交织码点与缝线定位框" /><br/><b>靛蓝编织</b><br/><sub>横竖交织 · 缝线定位框</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="./assets/readme/qr-art-circuit.png" width="180" alt="青铜电路艺术二维码，节点连线与切角定位框" /><br/><b>青铜电路</b><br/><sub>节点连线 · 青铜渐变</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-petal.png" width="180" alt="梅影花瓣艺术二维码，四瓣花码点与叶形定位角" /><br/><b>梅影花瓣</b><br/><sub>四瓣花 · 叶形定位角</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-cross.png" width="180" alt="十字织绣艺术二维码，十字针脚与缝线外框" /><br/><b>十字织绣</b><br/><sub>十字针脚 · 缝线外框</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-hexagon.png" width="180" alt="蜂巢琥珀艺术二维码，六边形点阵与菱钻内点" /><br/><b>蜂巢琥珀</b><br/><sub>六边蜂巢 · 菱钻内点</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="./assets/readme/qr-art-beads.png" width="180" alt="珍珠星轨艺术二维码，连线圆珠与星形内点" /><br/><b>珍珠星轨</b><br/><sub>连线圆珠 · 星形内点</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-star.png" width="180" alt="星芒海报艺术二维码，五角星点阵与圆角定位框" /><br/><b>星芒海报</b><br/><sub>五角星 · 圆角定位框</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-leaf.png" width="180" alt="竹叶青艺术二维码，交替叶片与叶形定位角" /><br/><b>竹叶青</b><br/><sub>交替叶片 · 墨绿竹纸</sub></td>
    <td align="center"><img src="./assets/readme/qr-art-sparkle.png" width="180" alt="雪花银蓝艺术二维码，四角星芒与花窗定位框" /><br/><b>雪花银蓝</b><br/><sub>四角星芒 · 花窗定位框</sub></td>
  </tr>
</table>

<details>
<summary>查看原有渐变、圆角、圆形轮廓与 Logo 示例</summary>

<table>
  <tr>
    <td align="center"><img src="./assets/readme/qr-gradient-dots.png" width="180" alt="渐变圆点二维码，中间嵌圆形头像" /></td>
    <td align="center"><img src="./assets/readme/qr-warm-rounded.png" width="180" alt="暖色圆角点阵二维码" /></td>
    <td align="center"><img src="./assets/readme/qr-midnight.png" width="180" alt="深色圆形二维码，渐变点阵" /></td>
    <td align="center"><img src="./assets/readme/qr-classic-logo.png" width="180" alt="经典方点二维码，中间嵌圆形头像" /></td>
  </tr>
  <tr>
    <td align="center">渐变圆点、圆角定位角、头像 Logo</td>
    <td align="center">暖色圆角点阵</td>
    <td align="center">深色圆形码、渐变点阵</td>
    <td align="center">经典方点、圆角 Logo</td>
  </tr>
  <tr>
    <td align="center"><img src="./assets/readme/qr-extra-rounded.png" width="180" alt="超圆角渐变点阵二维码" /></td>
    <td align="center"><img src="./assets/readme/qr-classy.png" width="180" alt="蓝色经典点阵二维码" /></td>
    <td align="center"><img src="./assets/readme/qr-mono.png" width="180" alt="纯黑方点二维码" /></td>
    <td align="center"><img src="./assets/readme/qr-lime.png" width="180" alt="绿色双色渐变二维码" /></td>
  </tr>
  <tr>
    <td align="center">超圆角点阵、渐变</td>
    <td align="center">经典点阵、冷色调</td>
    <td align="center">纯黑方点、无 Logo</td>
    <td align="center">方形点阵、双色渐变</td>
  </tr>
</table>

</details>

### 抖音码

工作台提供 **20 套预设**。每套都能继续调整码点、定位外框、定位中心点、外圈和分区颜色。以下图片由测试现场生成，并逐张扫回原文后保存。

<table>
  <tr>
    <td align="center"><img src="./assets/readme/dy-preset-official.png" width="170" alt="官方默认抖音码" /><br/><b>官方默认</b><br/><sub>圆角弧条 · 四段弧</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-mono.png" width="170" alt="极简黑白抖音码" /><br/><b>极简黑白</b><br/><sub>直角弧条 · 无外圈</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-transparent.png" width="170" alt="透明背景抖音码" /><br/><b>透明极简</b><br/><sub>透明背景 · 无外圈</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-ink.png" width="170" alt="水墨留白抖音码" /><br/><b>水墨留白</b><br/><sub>圆角弧条 · 细圆环</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="./assets/readme/dy-preset-ocean.png" width="170" alt="海盐蓝断续弧段抖音码" /><br/><b>海盐蓝</b><br/><sub>圆角弧条 · 断续弧段</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-forest.png" width="170" alt="森林绿双层圆环抖音码" /><br/><b>森林绿</b><br/><sub>圆角弧条 · 双层圆环</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-sakura.png" width="170" alt="樱花粉圆点外圈抖音码" /><br/><b>樱花粉</b><br/><sub>胶囊弧条 · 圆点串</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-sunset.png" width="170" alt="落日橙刻度抖音码" /><br/><b>落日橙</b><br/><sub>胶囊弧条 · 刻度线</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="./assets/readme/dy-preset-grape.png" width="170" alt="葡萄紫抖音码" /><br/><b>葡萄紫</b><br/><sub>圆角弧条 · 圆环</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-high-contrast.png" width="170" alt="高对比黑白抖音码" /><br/><b>高对比黑白</b><br/><sub>直角弧条 · 加大留白</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-pearl.png" width="170" alt="珍珠细环串珠抖音码" /><br/><b>珍珠细环</b><br/><sub>串珠码点 · 细环圆点</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-diamond-cut.png" width="170" alt="菱钻切面抖音码，菱框菱心" /><br/><b>菱钻切面</b><br/><sub>菱形码点 · 菱框菱心</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="./assets/readme/dy-preset-petal.png" width="170" alt="花瓣圆点抖音码，圆角定位框" /><br/><b>花瓣圆点</b><br/><sub>独立圆点 · 花瓣外圈</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-ripple.png" width="170" alt="海蓝涟漪抖音码，六边形定位框" /><br/><b>海蓝涟漪</b><br/><sub>六边形框 · 波浪环</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-woven.png" width="170" alt="靛蓝编织抖音码，径向短柱码点" /><br/><b>靛蓝编织</b><br/><sub>径向短柱 · 编织环</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-radar.png" width="170" alt="雷达刻度抖音码，方框方心" /><br/><b>雷达刻度</b><br/><sub>方框方心 · 雷达刻度</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="./assets/readme/dy-preset-halo.png" width="170" alt="双色星轨抖音码，蓝紫渐变圆点" /><br/><b>双色星轨</b><br/><sub>渐变圆点 · 双轨圆点</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-mosaic.png" width="170" alt="几何拼接抖音码，六边形方心" /><br/><b>几何拼接</b><br/><sub>径向短柱 · 分段圆环</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-jade.png" width="170" alt="翡翠齿轮抖音码，圆角菱心" /><br/><b>翡翠齿轮</b><br/><sub>串珠码点 · 齿轮环</sub></td>
    <td align="center"><img src="./assets/readme/dy-preset-blueprint.png" width="170" alt="蓝图节拍抖音码，菱框方心" /><br/><b>蓝图节拍</b><br/><sub>菱形码点 · 长短弧</sub></td>
  </tr>
</table>

## 能做什么

标准二维码和抖音码都能生成，也能识别。标准码提供 18 种点阵、8 种定位外框、8 种定位内点，可调整密度、圆润度、旋转、渐变、背景、Logo 和整体形状；抖音码提供 7 种码点、5 种定位外框、3 种定位中心点、16 种外圈，支持分区配色、码点渐变、右上角图片和中心图片。输出 PNG、JPEG、WebP、SVG。

WASM 已经内联进包里，import 就能用，生成和识别都在本地完成。

## 安装

```bash
pnpm add @ikenxuan/qrcode
```

## 先跑起来

```ts
import { readFileSync } from 'node:fs'
import { generate, generateDy, scan } from '@ikenxuan/qrcode'

const avatar = readFileSync('./avatar.png')

const png = await generate({
  data: 'https://example.com',
  size: 420,
  dotsOptions: {
    dotType: 'dots',
    gradient: { colorFrom: '#0d9488', colorTo: '#2563eb' },
  },
  backgroundOptions: { color: '#f8fafc' },
}, 'png')

const dy = await generateDy({
  data: 'https://bing.com',
  frameStyle: 'ring',
  centerImage: avatar,
})

const results = await scan(png) // 始终是字符串数组；按阅读顺序排列，未命中为空数组
```

同步版本是 `generateSync`、`generateDySync`、`scanSync`。所有扫描 API 始终返回数组：未命中为空数组，命中结果按从上到下、每行从左到右排列。浏览器用 `@ikenxuan/qrcode/browser`，异步扫描返回相同契约，计算放在 Web Worker 里跑。

扫码先用 RXing 定位 QR 候选，再逐个解码；低对比度和反色会走有限的增强重试，多码仍按位置排序并保留重复内容。Node 异步 API 复用 worker，避免每次扫描都重新启动线程；浏览器端继续使用 Web Worker。

## 普通二维码艺术定制

可以从一套预设开始，再自由搭配码点、定位外框与内点。艺术样式使用原来的编码和采样位置，圆形轮廓、Logo 避让、透明背景、独立颜色与渐变继续生效。

```ts
import { generate, scan } from '@ikenxuan/qrcode'

const png = await generate({
  data: 'https://example.com/art',
  size: 360,
  margin: 24,
  dotsOptions: {
    dotType: 'woven',
    scale: 0.96,
    roundness: 0.3,
    rotation: 0,
    gradient: { colorFrom: '#293c6a', colorTo: '#5c346f' },
  },
  cornersSquareOptions: { cornerType: 'stitched', color: '#293c6a' },
  cornersDotOptions: { cornerType: 'cross', color: '#5c346f' },
  backgroundOptions: { color: '#f5f4fb' },
}, 'png')

console.log(await scan(png)) // ['https://example.com/art']
```

| 区域 | 可选艺术样式 |
| --- | --- |
| 几何码点 | `diamond` 菱钻、`mosaic` 拼贴方砖、`hexagon` 蜂巢六边形 |
| 线条码点 | `stripe` 胶囊条纹、`woven` 交错编织、`circuit` 电路节点、`beads` 连线珍珠 |
| 纹样码点 | `petal` 四瓣花、`cross` 十字绣、`star` 五角星、`leaf` 竹叶、`sparkle` 四角星芒 |
| 定位外框 | `rounded` 小圆角、`classy` 斜角花窗、`leaf` 叶形、`cut` 八角切面、`stitched` 缝线 |
| 定位内点 | `rounded` 圆角方心、`diamond` 菱钻、`leaf` 叶片、`star` 五角星、`cross` 十字、`classy` 斜角方心 |

`dotsOptions.scale` 控制码点密度（`0.65`～`1`，默认 `1`）；`roundness` 控制艺术纹样圆润度（`0`～`1`，默认 `0.5`，菱形和六边形不使用）；`rotation` 为旋转角度（默认 `0`，接受任意有限数）。旋转后几何会收进原格子，避免侵入白模块；低密度或旋转后的码点更细，导出时可适当增大尺寸并扫码自检。原有 6 种点阵与定位角选项全部保留。

## 抖音码定制

默认参数保留官方版式。新增参数全部可选，Node、浏览器、同步和异步 API 使用同一份 `DyCodeOptions`。

```ts
import { generateDy, scan } from '@ikenxuan/qrcode'

const image = await generateDy({
  data: 'https://bing.com',
  size: 432,
  darkColor: '#23376d',
  lightColor: '#f8faff',
  moduleStyle: 'beads',
  moduleScale: 1.05,
  moduleGap: 0.22,
  moduleGradient: { colorFrom: '#23376d', colorTo: '#682450' },
  finderStyle: 'rounded',
  finderWidth: 3.5,
  finderRadius: 5,
  finderDotStyle: 'diamond',
  finderDotRadius: 3,
  finderDotColor: '#682450',
  frameStyle: 'braid',
  frameWidth: 12,
  frameCount: 16,
  frameRotation: 12,
  frameGap: 2,
}, 'png')

console.log(await scan(image)) // ['https://bing.com']
```

### 形状与外圈

| 区域 | 参数 | 可选样式 |
| --- | --- | --- |
| 码点 | `moduleStyle` | `rounded` 圆角弧条、`square` 直角弧条、`pill` 胶囊、`dots` 独立圆点、`diamond` 菱形、`radial` 径向短柱、`beads` 串珠 |
| 定位外框 | `finderStyle` | `ring` 圆环、`rounded` 圆角方框、`square` 方框、`diamond` 菱形框、`hexagon` 六边形框 |
| 定位中心点 | `finderDotStyle` | `circle` 圆心、`square` 方心、`diamond` 菱心，可与每种外框自由组合 |
| 基础外圈 | `frameStyle` | `arcs` 四段弧、`ring` 圆环、`dashes` 断续弧、`dots` 圆点串、`ticks` 刻度、`double` 双环 |
| 装饰外圈 | `frameStyle` | `segments` 分段环、`spark` 长短弧、`orbit` 双轨圆点、`gear` 齿轮、`petals` 花瓣、`diamonds` 菱形串 |
| 曲线与组合外圈 | `frameStyle` | `wave` 波浪、`braid` 编织、`radar` 雷达刻度、`dotted-ring` 细环圆点 |

### 单个样式的细节

下面的长度采用设计单位，图片放大时等比缩放；`size`、`margin` 使用像素。

| 参数 | 默认值 / 范围 | 用途 |
| --- | --- | --- |
| `moduleRadius` | `1.2` / 非负数 | 圆角弧条的端点圆角；只影响 `rounded` |
| `moduleScale` | `1` / `0.85`～`1.15` | 码点径向粗细，不移动采样中心 |
| `moduleGap` | `0.18` / `0`～`0.45` 度 | 码点两端的角向留白 |
| `finderWidth` | `4` / `2.5`～`4.5` | 定位外框线宽 |
| `finderRadius` | `5` / `0`～`9` | `rounded` 定位外框圆角 |
| `finderDotRadius` | `3` / `2`～`3.5` | 定位中心点大小 |
| `frameWidth` | `9` / `1`～`16` | 外圈宽度，控制波浪振幅和花瓣长度等 |
| `frameRadius` | `0` / 非负数 | 弧段端点圆角，限弧段和圆环类样式 |
| `frameCount` | `24` / `4`～`120` | 分段数、圆点数或波峰数；`arcs`、`ring`、`double` 不使用 |
| `frameSpan` | `64` / `4`～`120` 度 | 四段弧每段的角度 |
| `frameRotation` | `0` / 任意有限角度 | 旋转分段、花瓣或波浪；完整圆环不受影响 |
| `frameGap` | `1` / `0`～`5` 度 | 外圈与定位点、图片之间的额外留白 |

### 分区配色与图片

`moduleColor`、`finderColor`、`frameColor`、`centerColor` 默认继承 `darkColor`；`finderDotColor` 默认继承 `finderColor`，`logoColor` 默认继承 `lightColor`。`moduleGradient: { colorFrom, colorTo }` 优先于 `moduleColor`，渐变覆盖整张码的码点区域。

`centerImage` 和 `badgeImage` 接收图片二进制，分别覆盖中心圆盘、填入右上角圆形槽位；不传图片即可使用全部样式。中心图片会替代播放图标。`transparent: true` 在 PNG、WebP、SVG 中保留透明通道；JPEG 的透明区域填充白色。自定义配色时保持码点与底色有足够对比。

内容按 UTF-8 字节计算：默认四环最多 38 字节，更长自动使用五环，上限 51 字节。可通过 `formatCode: 4 | 5 | 6` 指定三环、四环、五环。

## 扫码验证与示例图片

```bash
pnpm build:wasm
pnpm build:core
pnpm test:qr-art
pnpm test:dy-styles
```

普通码艺术测试覆盖 12 种新增点阵、30 种新定位框 / 内点组合、12 套预设、中文与 emoji、较长载荷、240 / 360 / 432 / 480 像素、圆形轮廓、Logo 避让、透明背景、密度 / 圆润度上下限、旋转，以及 PNG / JPEG / WebP 和 SVG 光栅化。测试还验证四种复制代码能还原完整设置，以及 Node worker 与浏览器入口的一致性。图片和报告写入 `artifacts/qr-art/`。

抖音码样式测试每次也会生成图片，再调用实际扫描器核对原文。覆盖全部码点与外圈、定位框和中心点组合、20 套预设、三至五环、51 字节载荷、240 / 432 像素、透明背景、几何参数上下限，以及 PNG / JPEG / WebP。Rust 测试另外验证 SVG 内嵌图片光栅化后的解码，以及分区颜色和渐变的实际像素。

图片和逐张扫码结果写入 `artifacts/dy-styles/`，其中 `scan-report.json` 记录预期内容、解码内容和通过数量。复制到 README 图库的图片使用同一测试流程，只在扫码通过后保存。刷新图库（PowerShell）：

```powershell
$env:UPDATE_README_ASSETS = '1'
pnpm test:qr-art
pnpm test:dy-styles
Remove-Item Env:UPDATE_README_ASSETS
```

## 文档

完整文档在 https://ikenxuan.github.io/qrcode/ ，包含所有选项、类型定义和在线调试台。调试台里的参数改了会实时重绘，也能直接复制对应的 Node、React、Vue 代码。

## 项目结构

```
packages/
├── wasm/   Rust 核心，wasm-pack 编译
├── core/   TypeScript 封装，发布为 @ikenxuan/qrcode
└── docs/   文档站，静态导出后部署到 GitHub Pages
```

## 开发

```bash
pnpm install
pnpm build:wasm
pnpm build:core
pnpm docs:dev
```

`build:core` 会跑类型检查和测试。改了 Rust 代码要先重新 `build:wasm`，文档站的 playground 才能用上新构建。

## License

MIT
