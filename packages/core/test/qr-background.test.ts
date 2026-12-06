import { describe, expect, it } from 'vitest'
import { generateSvg, generateSvgSync, generateSync, scanSync } from '../dist/index.js'
import { generateSvgSync as generateBrowserSvgSync } from '../dist/browser.js'
import { defaultPlaygroundState, presetOptions } from '../../docs/components/qrcode-playground/constants.ts'
import { buildQRCodeOptions } from '../../docs/components/qrcode-playground/options.ts'

function expectBackgroundGradient(svg: string, from: string, to: string) {
  const background = svg.match(/<linearGradient id="(background-color-[^"]+)"[^>]*>([\s\S]*?)<\/linearGradient>/)
  expect(background, '背景渐变资源必须实际生成').not.toBeNull()
  expect(background![2]).toContain(`stop-color="${from.toUpperCase()}"`)
  expect(background![2]).toContain(`stop-color="${to.toUpperCase()}"`)
  expect(svg).toContain(`fill="url(#${background![1]})"`)
}

describe('二维码背景渐变回归', () => {
  const options = {
    data: 'background regression',
    size: 120,
    margin: 20,
    backgroundOptions: {
      gradient: { colorFrom: '#102030', colorTo: '#405060' },
      round: 0.4,
    },
  }

  it('Node 和浏览器均可只传渐变与圆角，不要求附加纯色', async () => {
    for (const svg of [generateSvgSync(options), generateBrowserSvgSync(options), await generateSvg(options)]) {
      expectBackgroundGradient(svg, '#102030', '#405060')
      expect(svg).toMatch(/<rect[^>]*rx="24"/)
    }
  })

  it('已有纯色和渐变并存时，仍以渐变为准', () => {
    const svg = generateSvgSync({
      ...options,
      backgroundOptions: { ...options.backgroundOptions, color: '#ffffff' },
    })
    expectBackgroundGradient(svg, '#102030', '#405060')
  })

  for (const preset of presetOptions.filter((preset) => preset.style.useBackgroundGradient)) {
    it(`${preset.label} 的真实输出保留完整背景渐变`, () => {
      const state = { ...defaultPlaygroundState, ...preset.style }
      const options = buildQRCodeOptions(state, null)
      expect(options.backgroundOptions?.color).toBeUndefined()
      const thumbnail = generateSvgSync({ ...options, data: 'QR ART', size: 112, margin: 8 })
      const preview = generateSvgSync(options)
      for (const svg of [thumbnail, preview]) {
        expectBackgroundGradient(svg, preset.style.backgroundColor, preset.style.backgroundGradientTo)
      }
      expect(scanSync(generateSync(options, 'png'))).toEqual([options.data])
    })
  }
})
