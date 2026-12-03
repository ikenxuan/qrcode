import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'
import { generateSync, scanSync } from '../dist/index.js'

const here = dirname(fileURLToPath(import.meta.url))
const fixtureDir = resolve(here, '../test/fixtures')
const fixture = (name: string) => new Uint8Array(readFileSync(resolve(fixtureDir, name)))

const single = generateSync({ data: 'scan-benchmark-single', size: 360 }, 'png')
const cases = [
  {
    name: 'QR 单码',
    image: single,
    expected: ['scan-benchmark-single'],
  },
  {
    name: '标准 QR 多码（8 个）',
    image: fixture('multi-code-grid.png'),
    expected: [
      'multi-row-0-code-0',
      'duplicate-payload',
      'multi-row-0-code-2',
      'multi-row-1-code-3',
      'multi-row-1-code-4',
      'multi-row-2-code-5',
      'duplicate-payload',
      'multi-row-2-code-7',
    ],
  },
  {
    name: '标准 QR + 抖音码混排（4 个）',
    image: fixture('mixed-code-grid.png'),
    expected: ['qr-top', 'dy-top', 'dy-bottom', 'qr-bottom'],
  },
  {
    name: '无命中',
    image: fixture('blank-scan.png'),
    expected: [],
  },
]

const iterations = Number(process.env.SCAN_BENCH_ITERATIONS ?? 12)
const warmups = 2
const percentile = (values: number[], ratio: number) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.ceil(values.length * ratio) - 1)]

for (const item of cases) {
  const firstStart = performance.now()
  const firstResult = scanSync(item.image)
  const firstMs = performance.now() - firstStart
  if (JSON.stringify(firstResult) !== JSON.stringify(item.expected)) {
    throw new Error(`${item.name}: first result mismatched expected payloads`)
  }

  for (let index = 0; index < warmups; index += 1) {
    const result = scanSync(item.image)
    if (JSON.stringify(result) !== JSON.stringify(item.expected)) {
      throw new Error(`${item.name}: warm-up ${index + 1} mismatched expected payloads`)
    }
  }

  const timings: number[] = []
  for (let index = 0; index < iterations; index += 1) {
    const start = performance.now()
    const result = scanSync(item.image)
    timings.push(performance.now() - start)
    if (JSON.stringify(result) !== JSON.stringify(item.expected)) {
      throw new Error(`${item.name}: iteration ${index + 1} mismatched expected payloads`)
    }
  }

  console.log({
    scenario: item.name,
    codes: item.expected.length,
    firstMs: Number(firstMs.toFixed(2)),
    medianMs: Number(percentile(timings, 0.5).toFixed(2)),
    p95Ms: Number(percentile(timings, 0.95).toFixed(2)),
    iterations,
  })
}
