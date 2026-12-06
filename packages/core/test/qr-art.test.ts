import { afterAll, describe, expect, it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { generate, generateSvg, generateSync, generateSvgSync, scanSync } from '../dist/index.js'
import { generateSync as generateBrowserSync } from '../dist/browser.js'
import type { QRCodeOptions } from '../src/types.js'
import { defaultPlaygroundState, presetOptions } from '../../docs/components/qrcode-playground/constants.ts'
import { buildQRCodeOptions } from '../../docs/components/qrcode-playground/options.ts'
import { buildCodeSamples } from '../../docs/components/qrcode-playground/code-samples.ts'

const styles = ['diamond', 'mosaic', 'stripe', 'woven', 'circuit', 'petal', 'cross', 'hexagon', 'beads', 'star', 'leaf', 'sparkle'] as const
const frames = ['rounded', 'classy', 'leaf', 'cut', 'stitched'] as const
const centers = ['rounded', 'diamond', 'leaf', 'star', 'cross', 'classy'] as const
const output = new URL('../../../artifacts/qr-art/', import.meta.url)
mkdirSync(output, { recursive: true })
const results: { name: string, file: string, expected: string, decoded: string[] }[] = []

function verify(name: string, options: QRCodeOptions, format: 'png' | 'jpeg' | 'webp' = 'png') {
  const image = generateSync(options, format)
  const file = `${name}.${format}`
  writeFileSync(new URL(file, output), image)
  const decoded = scanSync(image)
  results.push({ name, file, expected: options.data, decoded })
  expect(decoded, name).toEqual([options.data])
  return image
}

// 忽略渐变资源 ID；比较实际 path 几何，避免“接受参数但静默回退”也通过扫码。
function geometry(options: QRCodeOptions) {
  return [...generateSvgSync(options).matchAll(/<path[^>]* d="([^"]*)"/g)].map((match) => match[1])
}

afterAll(() => {
  writeFileSync(new URL('scan-report.json', output), JSON.stringify({
    generatedAt: new Date().toISOString(), total: results.length,
    passed: results.filter((row) => row.decoded.length === 1 && row.decoded[0] === row.expected).length,
    results,
  }, null, 2))
})

describe('普通二维码艺术点阵', () => {
  for (const dotType of styles) {
    it(`${dotType} 绘制独立几何并还原原文`, () => {
      const options = { data: 'https://example.com/art', size: 360, margin: 24, dotsOptions: { dotType } } as QRCodeOptions
      expect(geometry(options)[0]).not.toBe(geometry({ ...options, dotsOptions: { dotType: 'square' } })[0])
      verify(`module-${dotType}`, options)
      verify(`module-${dotType}-small`, { ...options, size: 240, data: '艺术二维码 · 你好 🌿' })
      verify(`module-${dotType}-dense`, { ...options, size: 480, data: 'https://example.com/art?content=' + 'abcdef0123456789'.repeat(12) })
    })

    it(`${dotType} 圆形布局和 Logo 避让保持可读`, () => {
      const data = 'https://example.com/art'
      verify(`circle-${dotType}`, {
        data, size: 432, margin: 24, shape: 'circle', dotsOptions: { dotType },
        cornersSquareOptions: { cornerType: 'leaf' }, cornersDotOptions: { cornerType: 'rounded' },
      })
      const logo = generateSync({ data: 'invisible', dotsOptions: { dotType: 'square', color: '#ffffff' }, cornersSquareOptions: { cornerType: 'square', color: '#ffffff' }, cornersDotOptions: { cornerType: 'square', color: '#ffffff' } }, 'png')
      verify(`logo-${dotType}`, {
        data, size: 360, margin: 24, dotsOptions: { dotType }, image: logo,
        imageOptions: { imageSize: 0.2, margin: 4, round: 0.5, hideBackgroundDots: true },
      })
    })

    it(`${dotType} 密度与圆润度上下限以及旋转可读`, () => {
      for (const detail of [
        { scale: 0.65, roundness: 0, rotation: 0 },
        { scale: 1, roundness: 1, rotation: 0 },
        { scale: 1, roundness: 0.5, rotation: 45 },
      ]) {
        verify(`bounds-${dotType}-${detail.scale}-${detail.roundness}-${detail.rotation}`, {
          data: 'https://example.com/art', size: 360, margin: 24,
          dotsOptions: { dotType, ...detail },
        })
      }
    })
  }

  it('12 种点阵的几何互不相同', () => {
    const paths = styles.map((dotType) => geometry({ data: 'distinct shapes', dotsOptions: { dotType } } as QRCodeOptions)[0])
    expect(new Set(paths).size).toBe(styles.length)
  })

  for (const cornerType of frames) {
    for (const center of centers) {
      it(`${cornerType} 外框与 ${center} 内点组合可扫描`, () => {
        const options = {
          data: '艺术定位角', size: 360, margin: 24,
          dotsOptions: { dotType: 'woven', color: '#24385b' },
          cornersSquareOptions: { cornerType }, cornersDotOptions: { cornerType: center },
        } as QRCodeOptions
        const paths = geometry(options)
        const baseline = geometry({ ...options, cornersSquareOptions: { cornerType: 'square' }, cornersDotOptions: { cornerType: 'square' } })
        expect(paths[1]).not.toBe(baseline[1])
        expect(paths[2]).not.toBe(baseline[2])
        verify(`finder-${cornerType}-${center}`, options)
      })
    }
  }

  for (const [field, values] of Object.entries({ scale: [0.64, 1.01, NaN, Infinity], roundness: [-0.01, 1.01, NaN, Infinity], rotation: [NaN, Infinity] })) {
    for (const value of values) {
      it(`拒绝非法 ${field}: ${value}`, () => {
        expect(() => generateSvgSync({ data: 'invalid', dotsOptions: { dotType: 'woven', [field]: value } } as QRCodeOptions)).toThrow(field)
      })
    }
  }

  it('密度、圆润度和旋转实际改变几何', () => {
    const options = { data: 'detail controls', size: 360, margin: 24, dotsOptions: { dotType: 'mosaic' } } as QRCodeOptions
    const baseline = geometry(options)[0]
    for (const patch of [{ scale: 0.8 }, { roundness: 1 }, { rotation: 35 }]) {
      const changed = { ...options, dotsOptions: { ...options.dotsOptions!, ...patch } }
      expect(geometry(changed)[0]).not.toBe(baseline)
      verify(`detail-${Object.keys(patch)[0]}`, changed)
    }
  })

  for (const format of ['png', 'jpeg', 'webp'] as const) {
    it(`${format} 输出和透明背景可扫描`, () => {
      verify(`format-${format}`, {
        data: 'art output', size: 360, margin: 24,
        dotsOptions: { dotType: 'petal', gradient: { colorFrom: '#263b68', colorTo: '#6b2449' } },
        cornersSquareOptions: { cornerType: 'leaf' }, cornersDotOptions: { cornerType: 'leaf' },
        backgroundOptions: { transparent: true },
      } as QRCodeOptions, format)
    })
  }

  for (const dotType of ['square', 'dots', 'rounded', 'classy', 'classy-rounded', 'extra-rounded'] as const) {
    it(`原有 ${dotType} 可调整密度和旋转`, () => {
      verify(`legacy-${dotType}`, { data: 'legacy shapes', size: 360, margin: 24, dotsOptions: { dotType, scale: 0.9, rotation: 20 } })
    })
  }

  it('Node 异步 worker、同步与浏览器入口使用同一艺术几何', async () => {
    const options: QRCodeOptions = { data: '艺术 API 🌿', size: 360, margin: 24, dotsOptions: { dotType: 'woven', scale: 0.95, rotation: 15 }, cornersSquareOptions: { cornerType: 'cut' }, cornersDotOptions: { cornerType: 'star' } }
    expect(scanSync(await generate(options, 'png'))).toEqual([options.data])
    expect(scanSync(generateBrowserSync(options, 'png'))).toEqual([options.data])
    const asyncPaths = [...(await generateSvg(options)).matchAll(/<path[^>]* d="([^"]*)"/g)].map((match) => match[1])
    expect(asyncPaths).toEqual(geometry(options))
  })
})

describe('工作台艺术预设与复制代码', () => {
  it('每种艺术点阵都有一套完整预设', () => {
    for (const dotType of styles) expect(presetOptions.some((preset) => preset.style.dotType === dotType)).toBe(true)
  })

  for (const dotType of styles) {
    it(`${dotType} 预设生成扫码通过，四种代码可还原设置`, () => {
      const preset = presetOptions.find((preset) => preset.style.dotType === dotType)
      expect(preset).toBeDefined()
      const state = { ...defaultPlaygroundState, ...preset!.style, content: 'https://example.com/art' }
      const options = buildQRCodeOptions(state, null)
      const image = verify(`preset-${preset!.value}`, options)
      if (process.env.UPDATE_README_ASSETS === '1') {
        writeFileSync(new URL(`../../../assets/readme/qr-art-${dotType}.png`, import.meta.url), image)
      }
      for (const sample of buildCodeSamples(state, false, false)) {
        const match = sample.code.match(/const options(?:: QRCodeOptions)? = (\{[\s\S]*?\n\s*\});/)
        expect(match, sample.key).not.toBeNull()
        expect(Function(`return (${match![1]})`)()).toEqual(options)
      }
      // 核对四种复制代码都保留 Logo 字节对象与完整图片设置。
      const logo = new Uint8Array([1, 2, 3])
      for (const sample of buildCodeSamples(state, true, false)) {
        const match = sample.code.match(/const options(?:: QRCodeOptions)? = (\{[\s\S]*?\n\s*\});/)
        expect(match, sample.key).not.toBeNull()
        const restored = Function('logo', 'logoBytes', `return (${match![1]})`)(logo, logo)
        expect(restored).toEqual(buildQRCodeOptions(state, logo))
      }
    })
  }
})
