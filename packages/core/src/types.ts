/** QR 码点阵样式类型 */
export const DotType = {
  /** 方形点阵 */
  Square: 'square',
  /** 圆形点阵 */
  Dots: 'dots',
  /** 圆角方形点阵 */
  Rounded: 'rounded',
  /** 经典样式点阵 */
  Classy: 'classy',
  /** 经典圆角样式点阵 */
  ClassyRounded: 'classy-rounded',
  /** 超圆角样式点阵 */
  ExtraRounded: 'extra-rounded',
  /** 菱钻切面 */
  Diamond: 'diamond',
  /** 拼贴圆角方块 */
  Mosaic: 'mosaic',
  /** 横向胶囊条纹 */
  Stripe: 'stripe',
  /** 横竖交织短条 */
  Woven: 'woven',
  /** 按邻接关系连接的电路节点 */
  Circuit: 'circuit',
  /** 四瓣花 */
  Petal: 'petal',
  /** 十字织绣 */
  Cross: 'cross',
  /** 六边形蜂巢 */
  Hexagon: 'hexagon',
  /** 细线连接的圆珠 */
  Beads: 'beads',
  /** 五角星 */
  Star: 'star',
  /** 交替朝向的叶片 */
  Leaf: 'leaf',
  /** 四角星芒 */
  Sparkle: 'sparkle',
} as const
export type DotType = (typeof DotType)[keyof typeof DotType]

/** QR 码定位角方块样式类型 */
export const CornerSquareType = {
  /** 方形 */
  Square: 'square',
  /** 圆形 */
  Dot: 'dot',
  /** 超圆角 */
  ExtraRounded: 'extra-rounded',
  Rounded: 'rounded',
  Classy: 'classy',
  Leaf: 'leaf',
  Cut: 'cut',
  Stitched: 'stitched',
} as const
export type CornerSquareType = (typeof CornerSquareType)[keyof typeof CornerSquareType]

/** QR 码定位角内部点样式类型 */
export const CornerDotType = {
  /** 方形 */
  Square: 'square',
  /** 圆形 */
  Dot: 'dot',
  Rounded: 'rounded',
  Diamond: 'diamond',
  Leaf: 'leaf',
  Star: 'star',
  Cross: 'cross',
  Classy: 'classy',
} as const
export type CornerDotType = (typeof CornerDotType)[keyof typeof CornerDotType]

/** QR 码整体形状类型 */
export const ShapeType = {
  /** 方形（默认） */
  Square: 'square',
  /** 圆形 */
  Circle: 'circle',
} as const
export type ShapeType = (typeof ShapeType)[keyof typeof ShapeType]

/** 输出格式 */
export const OutputFormat = {
  /** SVG 矢量图 */
  Svg: 'svg',
  /** PNG 位图 */
  Png: 'png',
  /** JPEG 位图 */
  Jpeg: 'jpeg',
  /** WebP 位图 */
  WebP: 'webp',
} as const
export type OutputFormat = (typeof OutputFormat)[keyof typeof OutputFormat]

/** 输出编码方式 */
export type Encoding = 'binary' | 'base64'

/** 抖音码数据模块形状 */
export const DyModuleStyle = {
  /** 圆角环形扇区（官方默认） */
  Rounded: 'rounded',
  /** 直角环形扇区 */
  Square: 'square',
  /** 胶囊形环形扇区 */
  Pill: 'pill',
  /** 独立椭圆码点 */
  Dots: 'dots',
  /** 独立菱形码点 */
  Diamond: 'diamond',
  /** 径向短柱 */
  Radial: 'radial',
  /** 细弧连接的串珠 */
  Beads: 'beads',
} as const
export type DyModuleStyle = (typeof DyModuleStyle)[keyof typeof DyModuleStyle]

/** 抖音码定位标记的外框形状 */
export const DyFinderStyle = {
  Ring: 'ring',
  Rounded: 'rounded',
  Square: 'square',
  Diamond: 'diamond',
  Hexagon: 'hexagon',
} as const
export type DyFinderStyle = (typeof DyFinderStyle)[keyof typeof DyFinderStyle]

/** 抖音码定位标记的中心点形状 */
export const DyFinderDotStyle = {
  Circle: 'circle',
  Square: 'square',
  Diamond: 'diamond',
} as const
export type DyFinderDotStyle = (typeof DyFinderDotStyle)[keyof typeof DyFinderDotStyle]

/** 抖音码外圈装饰样式 */
export const DyFrameStyle = {
  /** 四段圆弧（官方默认） */
  Arcs: 'arcs',
  /** 完整圆环 */
  Ring: 'ring',
  /** 断续弧段 */
  Dashes: 'dashes',
  /** 圆点串 */
  Dots: 'dots',
  /** 刻度线 */
  Ticks: 'ticks',
  /** 双层圆环 */
  Double: 'double',
  /** 分段圆环 */
  Segments: 'segments',
  /** 长短交替弧段 */
  Spark: 'spark',
  /** 双轨圆点串 */
  Orbit: 'orbit',
  /** 齿轮环 */
  Gear: 'gear',
  /** 花瓣环 */
  Petals: 'petals',
  /** 菱形串 */
  Diamonds: 'diamonds',
  /** 波浪环 */
  Wave: 'wave',
  /** 双线编织环 */
  Braid: 'braid',
  /** 雷达刻度 */
  Radar: 'radar',
  /** 圆环搭配圆点 */
  DottedRing: 'dotted-ring',
} as const
export type DyFrameStyle = (typeof DyFrameStyle)[keyof typeof DyFrameStyle]

/** 扫描结果中的定位点，坐标单位为原图像素 */
export interface ScanPoint {
  x: number
  y: number
}

/** 抖音码的圆形范围，坐标单位为原图像素 */
export interface ScanCircle {
  /** 圆心 X 坐标 */
  cx: number
  /** 圆心 Y 坐标 */
  cy: number
  /** 半径 */
  r: number
}

/** 带位置信息的扫描结果 */
export interface ScanDetails {
  /** 解码出的文本内容 */
  text: string
  /** 原图宽度（像素） */
  width: number
  /** 原图高度（像素） */
  height: number
  /**
   * 定位点（原图像素坐标）。
   *
   * - 标准二维码：三个定位图案中心，部分版本还会附带对齐图案中心；
   * - 抖音码：作品分享码返回中心圆盘圆心，名片码返回三个圆形定位标记的中心。
   */
  points: ScanPoint[]
  /**
   * 抖音码的圆形范围。标准二维码识别时为 `null`。
   */
  circle: ScanCircle | null
}

/** scan / scanSync 返回的文本结果；按图片阅读顺序排列，未命中时为空数组。 */
export type ScanResult = string[]

/** scanDetailed / scanDetailedSync 返回的详细结果；按图片阅读顺序排列，未命中时为空数组。 */
export type ScanDetailedResult = ScanDetails[]

/** 根据编码方式推导返回类型 */
export type GenerateResult<E extends Encoding> = E extends 'base64' ? string : Uint8Array<ArrayBuffer>

/**
 * CSS 颜色字符串
 *
 * 支持以下格式：
 * - hex: `#RGB`, `#RRGGBB`, `#RRGGBBAA`
 * - rgb/rgba: `rgb(r, g, b)`, `rgba(r, g, b, a)`, `rgb(r g b / a)`
 * - hsl/hsla: `hsl(h, s%, l%)`, `hsla(h, s%, l%, a)`, `hsl(h s% l% / a)`
 * - oklab: `oklab(L a b)`, `oklab(L a b / alpha)`
 * - oklch: `oklch(L C H)`, `oklch(L C H / alpha)`
 * - 命名颜色: `transparent`, `black`, `white`, `red`, `green`, `blue`,
 *   `yellow`, `cyan`, `magenta`, `orange`, `purple`, `gray`
 *
 * alpha 值支持小数 (0~1) 或百分比 (0%~\100%)
 */
export type CSSColor = string

/** 渐变色配置 */
export interface Gradient {
  /** 渐变起始颜色 (支持所有 {@link CSSColor} 格式) */
  colorFrom: CSSColor
  /** 渐变结束颜色 (支持所有 {@link CSSColor} 格式) */
  colorTo: CSSColor
}

/** 点阵样式配置 */
export interface DotsOptions {
  /** 点阵形状类型 */
  dotType: DotType
  /** 码点占格子比例，范围 0.65 ~ 1，默认 1；不改变采样位置 */
  scale?: number
  /** 艺术点阵的圆润程度，范围 0 ~ 1，默认 0.5 */
  roundness?: number
  /** 码点旋转角度（度），默认 0；旋转后自动收进原格子 */
  rotation?: number
  /** 点阵颜色 (支持所有 {@link CSSColor} 格式)，与 gradient 互斥 */
  color?: CSSColor
  /** 点阵渐变色配置，与 color 互斥 */
  gradient?: Gradient
}

/** 定位角方块样式配置 */
export interface CornersSquareOptions {
  /** 定位角方块形状类型 */
  cornerType: CornerSquareType
  /** 颜色 (支持所有 {@link CSSColor} 格式) */
  color?: CSSColor
  /** 渐变色配置 */
  gradient?: Gradient
}

/** 定位角内部点样式配置 */
export interface CornersDotOptions {
  /** 定位角内部点形状类型 */
  cornerType: CornerDotType
  /** 颜色 (支持所有 {@link CSSColor} 格式) */
  color?: CSSColor
  /** 渐变色配置 */
  gradient?: Gradient
}

/** Logo 图片嵌入配置 */
export interface ImageOptions {
  /**
   * Logo 占 QR 码的比例，范围 `0.0` ~ `1.0`，默认 `0.4`。
   *
   * 建议 `≤ 0.25`，过大会覆盖过多点阵导致无法扫描。
   */
  imageSize?: number
  /** Logo 周围的留白像素，默认 `0` */
  margin?: number
  /**
   * Logo 圆角比例，范围 `0.0` ~ `0.5`，默认 `0`。
   *
   * `0` 保留原始直角，`0.5` 可将正方形 Logo 裁剪为圆形。
   * 该选项只裁剪 Logo 图片，不改变 {@link hideBackgroundDots} 的矩形挖空区域。
   */
  round?: number
  /**
   * 是否挖空 Logo 区域下方的点阵，默认 `true`。
   *
   * 开启后 Logo 不会与点阵图案叠加，视觉更干净。
   */
  hideBackgroundDots?: boolean
}

/** 背景配置 */
export interface BackgroundOptions {
  /** 背景颜色 (支持所有 {@link CSSColor} 格式)。设置 transparent 时忽略 */
  color?: CSSColor
  /** 是否透明背景 */
  transparent?: boolean
  /** 背景渐变色配置 */
  gradient?: Gradient
  /** 背景圆角比例，范围 0.0 ~ 0.5 */
  round?: number
}

/** QR 码生成配置项 */
export interface QRCodeOptions {
  /** 要编码的数据内容（URL、文本等） */
  data: string
  /** QR 码尺寸（像素），默认 300 */
  size?: number
  /** QR 码外边距（像素） */
  margin?: number
  /** QR 码整体形状 */
  shape?: ShapeType
  /** 点阵样式配置 */
  dotsOptions?: DotsOptions
  /** 定位角方块样式配置 */
  cornersSquareOptions?: CornersSquareOptions
  /** 定位角内部点样式配置 */
  cornersDotOptions?: CornersDotOptions
  /** 背景配置（默认白色，可设置透明） */
  backgroundOptions?: BackgroundOptions
  /**
   * 嵌入到二维码中心的 Logo 图片**二进制数据**（非 URL / 路径）。
   *
   * 支持 PNG / JPEG / WebP。Node 端可用 `readFileSync('logo.png')` 读取，
   * 浏览器端可用 `new Uint8Array(await blob.arrayBuffer())`。
   */
  image?: Uint8Array
  /** Logo 图片嵌入配置，需与 {@link image} 配合使用 */
  imageOptions?: ImageOptions
}

/**
 * 抖音码生成配置项。
 *
 * 抖音码（`BEF_CODE_TYPE_DY_CODE`）是抖音平台下发的圆形码：数据环、
 * 中心圆盘、三个定位圆环和外圈装饰弧。默认参数复刻官方作品分享码的
 * 默认样式，生成的图片可被 {@link scan} 解回原文。
 *
 * 默认格式码 5（四环）最多容纳 38 字节 UTF-8 文本；更长的文本会自动
 * 改用格式码 6（五环），最多 51 字节。
 */
export interface DyCodeOptions {
  /** 要编码的数据内容（UTF-8 最多 51 字节） */
  data: string
  /** 输出图片边长（像素）。提供后会反推 `scale` */
  size?: number
  /** 每个设计单位对应的像素数，默认 `1.833` */
  scale?: number
  /** 图片边距（像素），默认 `16` */
  margin?: number
  /** 前景色：数据环、定位环、外框、中心圆盘，默认 `#161823` */
  darkColor?: CSSColor
  /** 背景色：背景、中心图标，默认 `#ffffff` */
  lightColor?: CSSColor
  /**
   * 是否使用透明背景，默认 `false`。
   *
   * PNG / WebP / SVG 会保留 alpha 通道；JPEG 不支持透明，透明区域会填充白色。
   */
  transparent?: boolean
  /** 数据模块形状，默认 `rounded` */
  moduleStyle?: DyModuleStyle
  /** `rounded` 模式的圆角半径（设计单位），默认 `1.2` */
  moduleRadius?: number
  /** 码点径向厚度倍率，范围 `0.85` ~ `1.15`，默认 `1` */
  moduleScale?: number
  /** 码点两端的角向留白（度），范围 `0` ~ `0.45`，默认 `0.18` */
  moduleGap?: number
  /** 码点颜色；未设置时继承 darkColor */
  moduleColor?: CSSColor
  /** 码点线性渐变，优先于 moduleColor */
  moduleGradient?: Gradient
  /** 定位外框形状，默认 `ring` */
  finderStyle?: DyFinderStyle
  /** 定位外框宽度（设计单位），范围 `2.5` ~ `4.5`，默认 `4` */
  finderWidth?: number
  /** rounded 定位外框圆角（设计单位），范围 `0` ~ `9`，默认 `5` */
  finderRadius?: number
  /** 定位外框颜色，默认继承 darkColor */
  finderColor?: CSSColor
  /** 定位中心点形状，默认 `circle` */
  finderDotStyle?: DyFinderDotStyle
  /** 定位中心点半径（设计单位），范围 `2` ~ `3.5`，默认 `3` */
  finderDotRadius?: number
  /** 定位中心点颜色，默认继承 finderColor / darkColor */
  finderDotColor?: CSSColor
  /** 中心圆盘颜色，默认继承 darkColor */
  centerColor?: CSSColor
  /** 中心播放图标颜色，默认继承 lightColor */
  logoColor?: CSSColor
  /** 是否绘制外圈装饰，默认 `true` */
  frame?: boolean
  /** 外圈样式，默认 `arcs` */
  frameStyle?: DyFrameStyle
  /** 外圈径向宽度（设计单位），范围 `1` ~ `16`，默认 `9` */
  frameWidth?: number
  /** 外圈端点的圆角半径（设计单位），默认 `0`；圆环类样式在缺口处同样生效 */
  frameRadius?: number
  /** `arcs` 样式每段弧的角度（度），范围 `4` ~ `120`，默认 `64` */
  frameSpan?: number
  /** 分段元素数量或波峰数，范围 `4` ~ `120`，默认 `24`；arcs / ring / double 不使用 */
  frameCount?: number
  /** 外圈旋转角度（度），默认 `0`，支持任意有限数 */
  frameRotation?: number
  /** 外圈与定位点、图片之间的额外角度间距，范围 `0` ~ `5`，默认 `1` */
  frameGap?: number
  /** 外圈颜色，默认继承 darkColor */
  frameColor?: CSSColor
  /** 是否绘制中心播放图标，默认 `true`；提供 {@link centerImage} 时由图片替代 */
  logo?: boolean
  /**
   * 覆盖整个中心圆盘的圆形图片**二进制数据**（非 URL / 路径）。
   *
   * 图片会按 cover 方式居中裁剪成圆形，半径与官方中心圆盘一致。
   * 提供后不再绘制播放图标；生成结果仍可被 {@link scan} 识别。
   */
  centerImage?: Uint8Array
  /** 是否绘制右上角图片槽位；仅在提供 {@link badgeImage} 时生效，默认 `true` */
  badge?: boolean
  /** 右上角圆形图片的半径（设计单位），默认 `21` */
  badgeRadius?: number
  /**
   * 右上角圆形图片**二进制数据**（非 URL / 路径）。
   *
   * 图片会按 cover 方式居中裁剪并裁成圆形，放到 315° 方向。
   * 未提供时右上角保持空白。
   */
  badgeImage?: Uint8Array
  /**
   * 格式码 4..6，分别对应三/四/五条数据环。
   *
   * 未指定时按文本长度自动选择：38 字节以内用 `5`（官方样本版式），
   * 更长的文本用 `6`。格式码 1..3 属于版本 5，暂未实现。
   */
  formatCode?: number
  /** 参数 0..63，低 4 位决定掩码 id，默认 `20`（掩码 4） */
  param?: number
  /** 参数字段是否使用 `0x25412` 异或形式，默认 `true` */
  fieldXor?: boolean
}
