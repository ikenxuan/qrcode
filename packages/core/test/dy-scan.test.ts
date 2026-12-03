import { describe, it, expect } from 'vitest'
import type { ScanDetails, ScanDetailedResult } from '../src/types.js'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 抖音码的端到端回归。
 *
 * 抖音码没有标准 QR 的定位图案，`scan` 在常规 rxing 解码失败后会改走
 * `packages/wasm/src/dy` 的环采样解码路径。样本为本地生成的测试码。
 */
const __dirname = dirname(fileURLToPath(import.meta.url))
const fixture = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(resolve(__dirname, 'fixtures', name)))

const firstDetails = (result: ScanDetailedResult): ScanDetails | null => result[0] ?? null

describe('scan - 抖音码', () => {
  it('扫描官方版式样本', async () => {
    const { scanSync } = await import('../dist/index.js')
    expect(scanSync(fixture('dy-work-share.png'))).toEqual(['https://bing.com'])
  })

  it('扫描另一种样式的样本', async () => {
    const { scanSync } = await import('../dist/index.js')
    expect(scanSync(fixture('dy-sample-2.png'))).toEqual(['https://bing.com'])
  })

  it('扫描低分辨率截图样本', async () => {
    const { scanDetailedSync } = await import('../dist/index.js')
    const result = firstDetails(scanDetailedSync(fixture('dy-low-res.png')))

    expect(result?.text).toBe('https://bing.com')
    expect(result?.circle).not.toBeNull()
    expect(result!.circle!.r).toBeGreaterThan(0)
  })

  it('在深色弹窗截图中定位到较小的码', async () => {
    // 码心暗盘不是画面里最大的暗色块，定位器需要枚举所有近圆形的暗块。
    const { scanDetailedSync } = await import('../dist/index.js')
    const result = firstDetails(scanDetailedSync(fixture('dy-busy-background.jpg')))

    expect(result?.text).toBe('https://bing.com')
    expect(result?.circle).not.toBeNull()
    expect(result!.circle!.cx).toBeGreaterThan(330)
    expect(result!.circle!.cx).toBeLessThan(360)
    expect(result!.circle!.cy).toBeGreaterThan(785)
    expect(result!.circle!.cy).toBeLessThan(815)
  })

  it('大截图中较小的码也能解码', async () => {
    // 整图边长超过放大回退的阈值，解码器需要只放大码所在区域。
    const { scanDetailedSync } = await import('../dist/index.js')
    const result = firstDetails(scanDetailedSync(fixture('dy-large-screenshot.png')))

    expect(result?.text).toBe('https://bing.com')
    expect(result?.circle).not.toBeNull()
    expect(result!.circle!.cx).toBeGreaterThan(990)
    expect(result!.circle!.cx).toBeLessThan(1020)
    expect(result!.circle!.cy).toBeGreaterThan(785)
    expect(result!.circle!.cy).toBeLessThan(815)
  })

  it('异步 scan 同样支持', async () => {
    const { scan } = await import('../dist/index.js')
    await expect(scan(fixture('dy-work-share.png'))).resolves.toEqual([
      'https://bing.com',
    ])
  })

  it('普通二维码扫描不受影响', async () => {
    const { generateSync, scanSync } = await import('../dist/index.js')
    const png = generateSync({ data: 'https://example.com/dy-fallback' }, 'png')
    expect(scanSync(png)).toEqual(['https://example.com/dy-fallback'])
  })

  it('返回抖音码的圆形位置', async () => {
    const { scanDetailedSync } = await import('../dist/index.js')
    const result = firstDetails(scanDetailedSync(fixture('dy-work-share.png')))

    expect(result?.text).toBe('https://bing.com')
    expect(result?.circle).not.toBeNull()
    expect(result!.circle!.r).toBeGreaterThan(0)
    // 作品分享码只有一个定位锚点：中心圆盘的圆心。
    expect(result?.points).toHaveLength(1)
    expect(result!.points[0].x).toBeCloseTo(result!.circle!.cx, 3)
    expect(result!.points[0].y).toBeCloseTo(result!.circle!.cy, 3)
  })

  it('返回标准二维码的定位点', async () => {
    const { generateSync, scanDetailedSync } = await import('../dist/index.js')
    const png = generateSync({ data: 'https://example.com/detailed' }, 'png')
    const result = firstDetails(scanDetailedSync(png))

    expect(result?.text).toBe('https://example.com/detailed')
    expect(result?.points.length).toBeGreaterThanOrEqual(3)
    expect(result?.circle).toBeNull()
  })
})

const multiCodeExpected = [
  'multi-row-0-code-0',
  'duplicate-payload',
  'multi-row-0-code-2',
  'multi-row-1-code-3',
  'multi-row-1-code-4',
  'multi-row-2-code-5',
  'duplicate-payload',
  'multi-row-2-code-7',
]

describe('scan - 多二维码', () => {
  it('同步 API 对多码图片返回按阅读顺序排列的数组', async () => {
    const { scanSync, scanDetailedSync } = await import('../dist/index.js')
    const image = fixture('multi-code-grid.png')

    expect(scanSync(image)).toEqual(multiCodeExpected)
    const detailed = scanDetailedSync(image)
    expect(detailed.map(({ text }) => text)).toEqual(multiCodeExpected)
  })

  it('Node Worker API 原样返回多码数组', async () => {
    const { scan, scanDetailed } = await import('../dist/index.js')
    const image = fixture('multi-code-grid.png')

    await expect(scan(image)).resolves.toEqual(multiCodeExpected)
    const detailed = await scanDetailed(image)
    expect(detailed.map(({ text }) => text)).toEqual(multiCodeExpected)
  })

  it('普通码与抖音码混排时统一按图片阅读顺序返回', async () => {
    const { scanSync, scanDetailedSync } = await import('../dist/index.js')
    const expected = ['qr-top', 'dy-top', 'dy-bottom', 'qr-bottom']
    const image = fixture('mixed-code-grid.png')

    expect(scanSync(image)).toEqual(expected)
    const details = scanDetailedSync(image)
    expect(details.map(({ text }) => text)).toEqual(expected)
    expect(details.map(({ circle }) => circle !== null)).toEqual([false, true, true, false])
  })

  it('单码的同步与 Node 异步扫描入口始终返回数组', async () => {
    const { generateSync, scanSync, scanDetailedSync, scan, scanDetailed } = await import('../dist/index.js')
    const image = generateSync({ data: 'single-code-contract' }, 'png')

    expect(scanSync(image)).toEqual(['single-code-contract'])

    const syncDetails = scanDetailedSync(image)
    expect(syncDetails.map(({ text }) => text)).toEqual(['single-code-contract'])

    await expect(scan(image)).resolves.toEqual(['single-code-contract'])

    const asyncDetails = await scanDetailed(image)
    expect(asyncDetails.map(({ text }) => text)).toEqual(['single-code-contract'])
  })

  it('有效图片中没有二维码时返回空数组', async () => {
    const { scanSync, scanDetailedSync } = await import('../dist/index.js')
    const image = fixture('blank-scan.png')

    expect(scanSync(image)).toEqual([])
    expect(scanDetailedSync(image)).toEqual([])
  })
})
