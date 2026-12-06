# @ikenxuan/qrcode

基于 Rust [qr-code-styling](https://crates.io/crates/qr-code-styling) + [rxing](https://crates.io/crates/rxing) 的高性能 QR 码生成与扫描工具，同时支持抖音码（`BEF_CODE_TYPE_DY_CODE`）的生成与识别。通过 WebAssembly 提供高性能核心，Node.js import 即用。

## 安装

```bash
pnpm add @ikenxuan/qrcode
```

## 快速开始

```ts
import { generate, generateSvg, generateDy, scan } from '@ikenxuan/qrcode'

// 生成 PNG 二进制
const png = await generate({ data: 'https://example.com' }, 'png')

// 生成 base64 字符串
const b64 = await generate({ data: 'https://example.com' }, 'png', 'base64')

// 生成 SVG 字符串
const svg = await generateSvg({ data: 'https://example.com' })

// 生成抖音码 PNG（官方默认样式）
const dyPng = await generateDy({ data: 'https://bing.com' })

// 扫描图片中的 QR 码 / 抖音码
const results = await scan(png) // 始终为字符串数组，按阅读顺序排列；未命中为空数组

```

WASM 已内联，import 即用，无需初始化，无需关心 `.wasm` 文件路径。

异步 API 会通过 Node.js 的 `worker_threads` 执行，避免阻塞主线程。浏览器端请使用
`@ikenxuan/qrcode/browser` 子路径入口，它不依赖 Node.js 内置模块，并通过浏览器 Web Worker 执行 WASM 计算。

QR 扫描采用候选检测后逐个解码，并对低对比度、反色输入做有限重试；多码结果仍按位置排序，重复 payload 不会被合并。均匀空白图会提前返回。Node 异步 API 复用常驻 worker，首次调用包含 worker 启动成本，后续请求复用同一线程。

普通码支持 18 种点阵、8 种定位外框与 8 种定位内点。新增的编织、电路、花瓣、蜂巢、星芒等几何可以与渐变、Logo 和圆形轮廓组合。工作台提供 32 套预设，实际输出见[艺术样式图库](https://github.com/ikenxuan/qrcode#标准二维码)。

```ts
const art = await generate({
  data: 'https://example.com/art', size: 360, margin: 24,
  dotsOptions: {
    dotType: 'woven', scale: 0.96, roundness: 0.3, rotation: 0,
    gradient: { colorFrom: '#293c6a', colorTo: '#5c346f' },
  },
  cornersSquareOptions: { cornerType: 'stitched', color: '#293c6a' },
  cornersDotOptions: { cornerType: 'cross', color: '#5c346f' },
  backgroundOptions: { color: '#f5f4fb' },
}, 'png')
```

---

## API

### `generate(options, format, encoding?)`

异步生成 QR 码。

| 参数 | 类型 | 说明 |
|------|------|------|
| `options` | `QRCodeOptions` | QR 码配置 |
| `format` | `OutputFormat` | 输出格式 |
| `encoding` | `'binary' \| 'base64'` | 编码方式，默认 `'binary'` |

返回值为 `Promise`，resolve 后根据 `encoding` 自动推导类型：
- `'binary'`（默认）→ `Uint8Array`
- `'base64'` → `string`

### `generateSvg(options)`

异步生成 SVG 字符串，返回 `Promise<string>`。

### `generateDy(options, format?, encoding?)`

异步生成抖音码。抖音码（`BEF_CODE_TYPE_DY_CODE`）是抖音平台下发的圆形码，
默认参数复刻官方作品分享码版式：深色中心圆盘、四条数据环、三个定位圆环、
外圈装饰和中心播放图标。支持 PNG、WebP、JPEG 和 SVG。

| 参数 | 类型 | 说明 |
|------|------|------|
| `options` | `DyCodeOptions` | 抖音码配置 |
| `format` | `OutputFormat` | 输出格式，默认 `'png'` |
| `encoding` | `'binary' \| 'base64'` | 编码方式，默认 `'binary'` |

默认四环布局使用 RS(52,40)，UTF-8 文本最多 **38 字节**；更长的文本自动使用五环，最多 **51 字节**。生成的图片可以直接被 `scan`
解回原文；右上角 315° 的图片槽位默认留空，传入 `badgeImage` 后自动裁成圆形。
`transparent` 在 PNG / WebP / SVG 中保留透明通道，JPEG 会填充白色。
外圈位于数据环之外，可以用 `frameStyle` 换成 `arcs`、`ring`、`dashes`、`dots`、
`ticks`、`double`、`segments`、`spark`、`orbit`、`gear`、`petals`、`diamonds`、`wave`、
`braid`、`radar` 或 `dotted-ring`，并用 `frameWidth` / `frameRadius` / `frameSpan` /
`frameCount` / `frameRotation` / `frameGap` 继续调整；外圈会在定位环和右上角
图片处自动断开。`centerImage` 可以用图片覆盖整个中心圆盘并替代播放图标。
`moduleStyle` 提供 7 种码点形状，可单独调整粗细和间距；`finderStyle` 与
`finderDotStyle` 分别控制定位外框与中心点，支持 15 种组合。
需要 SVG 字符串时使用 `generateDySvg(options)`。

```ts
const png = await generateDy({
  data: 'https://bing.com',
  size: 400,
  darkColor: '#161823',
  transparent: false,
  moduleStyle: 'beads',
  moduleScale: 1.05,
  moduleGap: 0.22,
  moduleGradient: { colorFrom: '#23376d', colorTo: '#682450' },
  finderStyle: 'rounded',
  finderWidth: 3.5,
  finderRadius: 5,
  finderDotStyle: 'diamond',
  finderDotColor: '#682450',
  frameStyle: 'braid',
  frameWidth: 12,
  frameCount: 16,
  frameRotation: 12,
  frameGap: 2,
  badgeRadius: 21,
}, 'png')

const svg = await generateDySvg({ data: 'https://bing.com' })
```

`moduleColor`、`finderColor`、`frameColor`、`centerColor` 默认继承 `darkColor`；
`finderDotColor` 默认继承 `finderColor`，`logoColor` 默认继承 `lightColor`。
`moduleGradient` 优先于 `moduleColor`，提供从画布左上到右下的双色渐变。

20 套预设和实际生成的扫码示例见[项目 README 样式图库](https://github.com/ikenxuan/qrcode#抖音码)。

### `scan(imageData)`

异步扫描图片中的 QR 码。

| 参数 | 类型 | 说明 |
|------|------|------|
| `imageData` | `Uint8Array` | 图片文件的二进制数据（PNG/JPEG/WebP） |

返回值：`Promise<string[]>`。始终返回数组，未识别到时为空数组；结果按从上到下、每行从左到右排列。相同内容出现在不同位置时会分别保留。

除标准二维码外，`scan` 也会自动识别抖音码
（`BEF_CODE_TYPE_DY_CODE`）。这类码没有标准 QR 的定位图案，常规解码失败后
会改走四条数据环的极坐标采样、解扰与 Reed-Solomon 纠错路径，调用方式不变。

### `scanDetailed(imageData)`

异步扫描并返回文本与位置信息，返回 `Promise<ScanDetails[]>`。始终返回按图片阅读顺序排列的数组，未识别到时为空数组：

```ts
interface ScanDetails {
  text: string
  width: number
  height: number
  /** 定位点：标准二维码为定位图案中心；抖音码为圆心或三个圆形标记中心 */
  points: ScanPoint[]
  /** 抖音码的圆心与半径；标准二维码为 null */
  circle: ScanCircle | null
}
```

坐标均为原图像素坐标。同步版本为 `scanDetailedSync(imageData)`，
`@ikenxuan/qrcode/browser` 入口也导出同名方法。

### 同步 API

需要同步调用时使用：

- `generateSync(options, format, encoding?)`
- `generateSvgSync(options)`
- `generateDySync(options, format?, encoding?)`
- `generateDySvgSync(options)`
- `scanSync(imageData)`
- `scanDetailedSync(imageData)`

### 浏览器入口

浏览器、React Client Component、Vue SFC 等客户端环境使用：

```ts
import { generate, generateSvg, generateDy, generateDySvg, scan } from '@ikenxuan/qrcode/browser'

const png = await generate({ data: location.href }, 'png')
const svg = await generateSvg({ data: location.href })
const dyPng = await generateDy({ data: 'https://bing.com' }, 'png')
const dySvg = await generateDySvg({ data: 'https://bing.com' })
const texts = await scan(png)
```

---

## QRCodeOptions

```ts
interface QRCodeOptions {
  data: string                // 编码内容
  size?: number               // 尺寸（像素），默认 300
  margin?: number             // 外边距（像素）
  shape?: ShapeType           // 整体形状
  dotsOptions?: DotsOptions   // 点阵样式
  cornersSquareOptions?: CornersSquareOptions
  cornersDotOptions?: CornersDotOptions
  backgroundOptions?: BackgroundOptions
  image?: Uint8Array          // Logo 图片数据
  imageOptions?: ImageOptions // Logo 尺寸、留白、圆角与点阵挖空配置
}
```

---

## DyCodeOptions

```ts
interface DyCodeOptions {
  data: string                // 编码内容，UTF-8 最多 51 字节
  size?: number               // 输出边长（像素），提供后反推 scale
  scale?: number              // 每个设计单位的像素数，默认 1.833
  margin?: number             // 图片边距，默认 16
  darkColor?: string          // 前景色，默认 #161823
  lightColor?: string         // 背景色，默认 #ffffff
  transparent?: boolean       // 透明背景，默认 false
  moduleStyle?: DyModuleStyle // 7 种样式，见下方可选值
  moduleRadius?: number       // rounded 圆角半径，默认 1.2
  moduleScale?: number        // 径向粗细倍率，默认 1，范围 0.85..1.15
  moduleGap?: number          // 两端角向留白，默认 0.18°，范围 0..0.45
  moduleColor?: string        // 码点颜色，默认继承 darkColor
  moduleGradient?: Gradient   // 码点双色渐变，优先于 moduleColor
  finderStyle?: DyFinderStyle // 定位外框，默认 ring
  finderWidth?: number        // 定位外框宽度，默认 4，范围 2.5..4.5
  finderRadius?: number       // rounded 外框圆角，默认 5，范围 0..9
  finderColor?: string        // 定位外框颜色，默认继承 darkColor
  finderDotStyle?: DyFinderDotStyle // 定位中心点，默认 circle
  finderDotRadius?: number    // 中心点半径，默认 3，范围 2..3.5
  finderDotColor?: string     // 中心点颜色，默认继承 finderColor
  centerColor?: string        // 中心圆盘颜色，默认继承 darkColor
  logoColor?: string          // 播放图标颜色，默认继承 lightColor
  frame?: boolean             // 外圈装饰，默认 true
  frameStyle?: DyFrameStyle   // 16 种样式，见下方可选值
  frameWidth?: number         // 外圈径向宽度，默认 9，范围 1..16
  frameRadius?: number        // 外圈端点圆角，默认 0
  frameSpan?: number          // arcs 单段角度，默认 64，范围 4..120
  frameCount?: number         // 分段数量或波峰数，默认 24，范围 4..120
  frameRotation?: number      // 外圈旋转角度，默认 0，任意有限数
  frameGap?: number           // 定位点与图片的额外避让角度，默认 1，范围 0..5
  frameColor?: string         // 外圈颜色，默认继承 darkColor
  logo?: boolean              // 中心播放图标，默认 true
  centerImage?: Uint8Array    // 覆盖中心圆盘的图片，提供后替代播放图标
  badge?: boolean             // 右上角图片槽位，默认 true
  badgeRadius?: number        // 右上角图片半径，默认 21
  badgeImage?: Uint8Array     // 右上角圆形图片
  formatCode?: number         // 4/5/6 对应三/四/五环，默认按文本长度自动选择
  param?: number              // 参数 0..63，默认 20（掩码 4）
  fieldXor?: boolean          // 参数字段异或形式，默认 true
}
```

---

## 可选值

| 类型 | 可选值 |
|------|--------|
| OutputFormat | `'svg'`, `'png'`, `'jpeg'`, `'webp'` |
| DotType | `'square'`, `'dots'`, `'rounded'`, `'classy'`, `'classy-rounded'`, `'extra-rounded'`, `'diamond'`, `'mosaic'`, `'stripe'`, `'woven'`, `'circuit'`, `'petal'`, `'cross'`, `'hexagon'`, `'beads'`, `'star'`, `'leaf'`, `'sparkle'` |
| CornerSquareType | `'square'`, `'dot'`, `'extra-rounded'`, `'rounded'`, `'classy'`, `'leaf'`, `'cut'`, `'stitched'` |
| CornerDotType | `'square'`, `'dot'`, `'rounded'`, `'diamond'`, `'leaf'`, `'star'`, `'cross'`, `'classy'` |
| ShapeType | `'square'`, `'circle'` |
| DyModuleStyle | `'rounded'`, `'square'`, `'pill'`, `'dots'`, `'diamond'`, `'radial'`, `'beads'` |
| DyFinderStyle | `'ring'`, `'rounded'`, `'square'`, `'diamond'`, `'hexagon'` |
| DyFinderDotStyle | `'circle'`, `'square'`, `'diamond'` |
| DyFrameStyle | `'arcs'`, `'ring'`, `'dashes'`, `'dots'`, `'ticks'`, `'double'`, `'segments'`, `'spark'`, `'orbit'`, `'gear'`, `'petals'`, `'diamonds'`, `'wave'`, `'braid'`, `'radar'`, `'dotted-ring'` |

也可以使用常量对象：`DotType.Rounded`、`OutputFormat.Png` 等。

`DotsOptions` 除了 `dotType`、`color` 和 `gradient`，还支持 `scale?: number`（`0.65`～`1`，默认 `1`）、`roundness?: number`（`0`～`1`，默认 `0.5`）与 `rotation?: number`（任意有限角度，默认 `0`）。圆润度用于艺术纹样，菱形、六边形及原有六种点阵不使用。密度与旋转保留模块中心，旋转后自动缩进原格子。

### ImageOptions

```ts
interface ImageOptions {
  imageSize?: number          // Logo 占二维码的比例，默认 0.4，建议不超过 0.25
  margin?: number             // Logo 周围留白像素，默认 0
  round?: number              // Logo 圆角比例 0.0 ~ 0.5，默认 0
  hideBackgroundDots?: boolean // 是否挖空 Logo 下方点阵，默认 true
}
```

### BackgroundOptions

```ts
interface BackgroundOptions {
  color?: string        // 背景色，十六进制
  transparent?: boolean // 透明背景
  gradient?: Gradient   // 渐变背景
  round?: number        // 圆角比例 0.0 ~ 0.5
}
```

---

## 示例

```ts
import { generate, scan } from '@ikenxuan/qrcode'

// 圆形二维码 + 渐变色 + 透明背景
const png = await generate({
  data: 'https://github.com/ikenxuan',
  size: 400,
  shape: 'circle',
  dotsOptions: {
    dotType: 'dots',
    gradient: { colorFrom: '#667eea', colorTo: '#764ba2' },
  },
  backgroundOptions: { transparent: true },
}, 'png')

// base64 输出，可直接用于 <img src>
const b64 = await generate({
  data: 'https://example.com',
  dotsOptions: { dotType: 'rounded', color: '#1a1a2e' },
}, 'png', 'base64')

// 扫描 QR 码
import { readFileSync } from 'fs'
const img = readFileSync('qrcode.png')
const contents = await scan(img) // 始终为字符串数组，按阅读顺序排列
```

## 性能

二维码生成的耗时几乎全在 WASM 的光栅化与图片编码上，随**像素数**增长：1000×1000 的
输出约是 300×300 的 10 倍量级，Logo 越大越明显。需要调优时先跑基准：

```bash
pnpm --filter @ikenxuan/qrcode bench        # 二维码生成场景
pnpm --filter @ikenxuan/qrcode bench:react  # React 渲染场景
```

基准只加载 `dist/` 构建产物，所以改完源码要先 `pnpm build:core`。场景设计与结果解读见
[benchmark/README.md](./benchmark/README.md)。

## License

MIT
