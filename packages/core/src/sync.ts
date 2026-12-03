import { generate as _generate, generateSvg as _generateSvg, generateDy as _generateDy, generateDySvg as _generateDySvg, scan as _scan, scanDetailed as _scanDetailed } from '@ikenxuan/qrcode-wasm'
import type { DyCodeOptions, Encoding, GenerateResult, OutputFormat, QRCodeOptions, ScanDetails, ScanDetailedResult, ScanResult } from './types.js'

const toBase64 = (buf: Uint8Array<ArrayBuffer>): string => {
  let binary = ''
  for (let i = 0; i < buf.length; i++) {
    binary += String.fromCharCode(buf[i])
  }
  return btoa(binary)
}

/**
 * 同步生成 QR 码。
 *
 * @remarks
 * 该函数直接调用内联 WASM，并在当前线程完成二维码编码和图片渲染。
 * 适合脚本、小批量任务或浏览器入口；在 Node.js 服务中需要避免阻塞时，
 * 优先使用默认异步 API `generate`。
 *
 * @example
 * ```ts
 * import { generateSync } from '@ikenxuan/qrcode'
 *
 * const png = generateSync({ data: 'https://example.com' }, 'png')
 * ```
 *
 * @param options - QR 码生成配置。
 * @param format - 输出格式，支持 `'svg'`、`'png'`、`'jpeg'`、`'webp'`。
 * @param encoding - 编码方式，默认 `'binary'`。
 * @returns 根据 encoding 返回 `Uint8Array`（binary）或 base64 `string`。
 */
export const generateSync = <E extends Encoding = 'binary'> (
  options: QRCodeOptions,
  format: OutputFormat,
  encoding?: E,
): GenerateResult<E> => {
  const buf = _generate(options, format) as Uint8Array<ArrayBuffer>
  return (encoding === 'base64' ? toBase64(buf) : buf) as GenerateResult<E>
}

/**
 * 同步生成 QR 码 SVG 字符串。
 *
 * @remarks
 * 该函数直接调用 WASM SVG 渲染并立即返回字符串。
 *
 * @param options - QR 码生成配置。
 * @returns SVG 字符串。
 */
export const generateSvgSync = (options: QRCodeOptions): string => {
  return _generateSvg(options)
}

/**
 * 同步生成抖音码。
 *
 * @remarks
 * 抖音码是抖音平台下发的圆形码，默认参数复刻官方作品分享码版式：
 * 深色中心圆盘、四条数据环、三个定位圆环、外圈装饰弧和中心播放图标。
 * 文本超过 38 字节时会自动改用五环版式（最多 51 字节）。
 * 生成的图片可被 {@link scanSync} 解回原文。
 *
 * @example
 * ```ts
 * import { generateDySync } from '@ikenxuan/qrcode'
 *
 * const png = generateDySync({ data: 'https://bing.com' }, 'png')
 * ```
 *
 * @param options - 抖音码生成配置。
 * @param format - 输出格式，支持 `'png'`、`'jpeg'`、`'webp'`、`'svg'`，默认 `'png'`。
 * @param encoding - 编码方式，默认 `'binary'`。
 * @returns 根据 encoding 返回 `Uint8Array`（binary）或 base64 `string`。
 */
export const generateDySync = <E extends Encoding = 'binary'> (
  options: DyCodeOptions,
  format: OutputFormat = 'png',
  encoding?: E,
): GenerateResult<E> => {
  const buf = _generateDy(options, format) as Uint8Array<ArrayBuffer>
  return (encoding === 'base64' ? toBase64(buf) : buf) as GenerateResult<E>
}

/**
 * 同步生成抖音码 SVG 字符串。
 *
 * @param options - 抖音码生成配置。
 * @returns SVG 字符串；右上角图片会以 data URI 内嵌。
 */
export const generateDySvgSync = (options: DyCodeOptions): string => {
  return _generateDySvg(options)
}

/**
 * 同步扫描图片中的 QR 码。
 *
 * @remarks
 * 支持 PNG、JPEG、WebP 格式图片数据。函数会在当前线程内完成图片解码、
 * 透明背景合成、预处理和 QR 解码。
 *
 * @param imageData - 图片文件的二进制数据。
 * @returns 始终为按图片阅读顺序排列的字符串数组；未识别到时为空数组。
 */
export const scanSync = (imageData: Uint8Array): ScanResult => {
  return _scan(imageData) as ScanResult
}

/**
 * 同步扫描图片中的二维码，并返回位置信息。
 *
 * @remarks
 * 与 {@link scanSync} 使用相同的解码流程，额外返回标准二维码的三个定位
 * 图案中心或抖音码的圆心/半径，坐标均为原图像素坐标。
 *
 * @param imageData - 图片文件的二进制数据。
 * @returns 始终为按图片阅读顺序排列的详细结果数组；未识别到时为空数组。
 */
const normalizeScanDetails = (details: ScanDetails): ScanDetails => ({
  ...details,
  points: details.points ?? [],
  circle: details.circle ?? null,
})

export const scanDetailedSync = (imageData: Uint8Array): ScanDetailedResult => {
  const details = _scanDetailed(imageData) as ScanDetailedResult
  return details.map(normalizeScanDetails)
}
