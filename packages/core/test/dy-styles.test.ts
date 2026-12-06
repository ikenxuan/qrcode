import { afterAll, describe, expect, it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { DyCodeOptions } from '../src/types.js'
import { generateDySync, generateDySvgSync, generateSync, scanSync } from '../dist/index.js'
import { defaultPlaygroundState, dyPresetOptions } from '../../docs/components/qrcode-playground/constants.ts'
import { buildDyOptions } from '../../docs/components/qrcode-playground/options.ts'
import { buildCodeSamples } from '../../docs/components/qrcode-playground/code-samples.ts'

const output = new URL('../../../artifacts/dy-styles/', import.meta.url)
mkdirSync(output, { recursive: true })
const results: { name: string, file: string, expected: string, decoded: string[] }[] = []

// 辅助图片现场生成，不依赖 fixtures、网络或用户提供的头像。
const centerImage = generateSync({
  data: 'generated center',
  backgroundOptions: { color: '#ffffff' },
  dotsOptions: { dotType: 'square', color: '#eeeeee' },
  cornersSquareOptions: { cornerType: 'square', color: '#eeeeee' },
  cornersDotOptions: { cornerType: 'square', color: '#eeeeee' },
}, 'png')

function verify(name: string, options: DyCodeOptions, format: 'png' | 'jpeg' | 'webp' = 'png') {
  const image = generateDySync(options, format)
  const file = `${name}.${format}`
  writeFileSync(new URL(file, output), image)
  const decoded = scanSync(image)
  results.push({ name, file, expected: options.data, decoded })
  expect(decoded, `${name}: ${fileURLToPath(new URL(file, output))}`).toEqual([options.data])
  return image
}

afterAll(() => {
  writeFileSync(new URL('scan-report.json', output), JSON.stringify({
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: results.filter((row) => row.decoded.length === 1 && row.decoded[0] === row.expected).length,
    results,
  }, null, 2))
})

describe('抖音码样式：现场生成图片并扫码', () => {
  for (const preset of dyPresetOptions) {
    it(`${preset.label} 预设现场生成后可扫描，复制代码可还原自定义设置`, () => {
      const state = { ...defaultPlaygroundState, ...preset.style, codeType: 'dy' as const, content: 'https://bing.com' }
      const options = buildDyOptions(state, null, null)
      const image = verify(`preset-${preset.value}`, options)
      verify(`preset-${preset.value}-five-ring`, { ...options, data: 'x'.repeat(51) })
      if (process.env.UPDATE_README_ASSETS === '1') {
        const readmeAssets = new URL('../../../assets/readme/', import.meta.url)
        mkdirSync(readmeAssets, { recursive: true })
        writeFileSync(new URL(`dy-preset-${preset.value}.png`, readmeAssets), image)
      }
      const customized = {
        ...state, dyModuleStyle: 'beads', dyFinderStyle: 'hexagon', dyFinderDotStyle: 'diamond',
        dyModuleScale: 0.9, dyModuleGap: 0.3, dyFinderWidth: 3.5, dyFinderRadius: 3,
        dyFinderDotRadius: 2.5, dyUseModuleColor: true, dyModuleColor: '#123456',
        dyUseModuleGradient: true, dyModuleGradientTo: '#432156',
        dyUseFinderColor: true, dyFinderColor: '#223344', dyUseFinderDotColor: true, dyFinderDotColor: '#334455',
        dyUseFrameColor: true, dyFrameColor: '#443322', dyUseCenterColor: true, dyCenterColor: '#223322',
        dyUseLogoColor: true, dyLogoColor: '#ffefdd', dyFrameRotation: 13, dyFrameGap: 3,
      } as typeof state
      const customOptions = buildDyOptions(customized, null, null)
      expect(customOptions).toMatchObject({
        moduleStyle: 'beads', moduleScale: 0.9, moduleGap: 0.3,
        moduleGradient: { colorFrom: '#123456', colorTo: '#432156' },
        finderStyle: 'hexagon', finderDotStyle: 'diamond', finderWidth: 3.5, finderRadius: 3,
        finderDotRadius: 2.5, finderColor: '#223344', finderDotColor: '#334455',
        frameColor: '#443322', centerColor: '#223322', logoColor: '#ffefdd', frameRotation: 13, frameGap: 3,
      })
      for (const sample of buildCodeSamples(customized, false, false)) {
        const match = sample.code.match(/const options(?:: DyCodeOptions)? = (\{[\s\S]*?\n\s*\});/)
        expect(match, `${preset.value} / ${sample.key}`).not.toBeNull()
        // 执行实际复制出的纯配置字面量，验证所有选项能还原；不检查代码文本。
        expect(Function(`return (${match![1]})`)()).toEqual(customOptions)
      }
    })
  }

  for (const moduleStyle of ['rounded', 'square', 'pill', 'dots', 'diamond', 'radial', 'beads'] as const) {
    for (const finderStyle of ['ring', 'rounded', 'square', 'diamond', 'hexagon'] as const) {
      for (const finderDotStyle of ['circle', 'square', 'diamond'] as const) {
        it(`组合扫码：${moduleStyle} 码点 / ${finderStyle} 外框 / ${finderDotStyle} 中心点`, () => {
          verify(`combined-${moduleStyle}-${finderStyle}-${finderDotStyle}`, {
              data: '组合扫码', moduleStyle, finderStyle, finderDotStyle,
              centerImage, badgeImage: centerImage, frameStyle: 'braid',
              frameRotation: 23, transparent: true,
              moduleGradient: { colorFrom: '#123456', colorTo: '#642850' },
          })
        })
      }
    }
  }

  for (const moduleStyle of ['rounded', 'square', 'pill', 'dots', 'diamond', 'radial', 'beads']) {
    for (const formatCode of [4, 5, 6]) {
      it(`${moduleStyle} 码点在 ${formatCode - 1} 环下可扫描`, () => {
        for (const size of [240, 432]) {
          verify(`module-${moduleStyle}-${formatCode}-${size}`, {
            data: formatCode === 6 ? 'x'.repeat(51) : 'https://bing.com',
            moduleStyle,
            formatCode,
            size,
          } as DyCodeOptions)
        }
      })
    }
  }

  for (const finderStyle of ['ring', 'rounded', 'square', 'diamond', 'hexagon']) {
    for (const finderDotStyle of ['circle', 'square', 'diamond']) {
      it(`${finderStyle} 定位框 + ${finderDotStyle} 中心点在图片覆盖圆心后可扫描`, () => {
        const options = {
          data: 'custom finder', size: 432, finderStyle, finderDotStyle, centerImage,
        } as DyCodeOptions
        if (finderStyle !== 'ring' || finderDotStyle !== 'circle') {
          expect(generateDySvgSync(options)).not.toBe(generateDySvgSync({
            data: options.data, size: 432, centerImage,
          }))
        }
        verify(`finder-${finderStyle}-${finderDotStyle}`, options)
      })
    }
    it(`${finderStyle} 定位框在粗细、圆角和中心点尺寸上下限可扫描`, () => {
      for (const finderWidth of [2.5, 4.5]) {
        for (const finderDotRadius of [2, 3.5]) {
          verify(`finder-bound-${finderStyle}-${finderWidth}-${finderDotRadius}`, {
            data: 'finder bounds', finderStyle, finderWidth, finderDotRadius,
            finderRadius: finderWidth === 2.5 ? 0 : 9, centerImage, transparent: true,
          } as DyCodeOptions)
        }
      }
    })
  }

  for (const moduleStyle of ['rounded', 'square', 'pill', 'dots', 'diamond', 'radial', 'beads']) {
    it(`${moduleStyle} 码点粗细与间距上下限仍能扫描`, () => {
      for (const moduleScale of [0.85, 1.15]) {
        for (const moduleGap of [0, 0.45]) {
          verify(`module-bound-${moduleStyle}-${moduleScale}-${moduleGap}`, {
            data: 'x'.repeat(51), moduleStyle, moduleScale, moduleGap, transparent: true,
          } as DyCodeOptions)
        }
      }
    })
  }

  for (const frameStyle of [
    'arcs', 'ring', 'dashes', 'dots', 'ticks', 'double', 'segments', 'spark', 'orbit', 'gear',
    'petals', 'diamonds', 'wave', 'braid', 'radar', 'dotted-ring',
  ]) {
    it(`${frameStyle} 外圈支持旋转、间距与三种位图输出`, () => {
      for (const format of ['png', 'webp', 'jpeg'] as const) {
        verify(`frame-${frameStyle}`, {
          data: 'frame styling', frameStyle, frameRotation: 17, frameGap: 3,
          frameWidth: 12, frameCount: 32, frameRadius: 3,
        } as DyCodeOptions, format)
      }
    })
  }

  it('最大数量的细环圆点外圈在零避让间距、中心图片覆盖时仍可扫描', () => {
    for (const frameRotation of [1, 2]) {
      verify(`dotted-ring-dense-${frameRotation}`, {
        data: 'dotted frame overlap', size: 432, transparent: true, centerImage,
        frameStyle: 'dotted-ring', frameWidth: 16, frameCount: 120, frameRotation, frameGap: 0,
      })
    }
  })

  it('各区域配色和渐变会实际改变输出并保持可扫描', () => {
    const base = { data: 'independent colors', size: 432, frameStyle: 'ring' } as DyCodeOptions
    const original = generateDySvgSync(base)
    for (const patch of [
      { moduleColor: '#123456' },
      { moduleGradient: { colorFrom: '#123456', colorTo: '#642850' } },
      { finderColor: '#123456' },
      { finderDotColor: '#123456' },
      { frameColor: '#123456' },
      { centerColor: '#123456' },
      { logoColor: '#fff4de' },
    ]) {
      const options = { ...base, ...patch } as DyCodeOptions
      expect(generateDySvgSync(options), Object.keys(patch)[0]).not.toBe(original)
      verify(`color-${Object.keys(patch)[0]}`, options)
    }
  })

  it('每项几何配置会实际改变输出', () => {
    const base = { data: 'geometry options', finderStyle: 'rounded', frameStyle: 'arcs' } as DyCodeOptions
    const original = generateDySvgSync(base)
    for (const patch of [
      { moduleScale: 0.9 }, { moduleGap: 0.4 }, { finderWidth: 3 },
      { finderRadius: 1 }, { finderDotRadius: 2.5 }, { frameRotation: 12 }, { frameGap: 4 },
    ]) {
      const options = { ...base, ...patch } as DyCodeOptions
      expect(generateDySvgSync(options), Object.keys(patch)[0]).not.toBe(original)
      verify(`geometry-${Object.keys(patch)[0]}`, options)
    }
  })

  it('非法形状及超范围或非有限数参数会明确报错', () => {
    for (const [key, value] of [
      ['finderStyle', 'triangle'], ['finderDotStyle', 'star'],
      ['moduleScale', 0.1], ['moduleScale', 1.5], ['moduleScale', NaN],
      ['moduleGap', -1], ['moduleGap', 1],
      ['finderWidth', 1], ['finderWidth', 8],
      ['finderRadius', -1], ['finderRadius', 12],
      ['finderDotRadius', 0], ['finderDotRadius', 6],
      ['frameRotation', Infinity], ['frameGap', -1], ['frameGap', 10],
      ['moduleColor', ''], ['finderColor', ''], ['finderDotColor', ''],
      ['frameColor', ''], ['centerColor', ''], ['logoColor', ''],
      ['moduleGradient', { colorFrom: '', colorTo: '#123456' }],
    ] as const) {
      expect(() => generateDySync({ data: 'invalid options', [key]: value }), key).toThrow(new RegExp(key))
    }
  })
})
