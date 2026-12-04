import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'
import { deflateSync } from 'node:zlib'
import { generateSync, scanSync } from '../dist/index.js'

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  }
  return value >>> 0
})

const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff]!
  return (crc ^ 0xffffffff) >>> 0
}

const pngChunk = (type: string, data: Buffer) => {
  const typeBytes = Buffer.from(type, 'ascii')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])))
  return Buffer.concat([length, typeBytes, data, checksum])
}

const solidWhitePng = (width: number, height: number) => {
  const rowBytes = width * 3 + 1
  const pixels = Buffer.alloc(rowBytes * height, 0xff)
  for (let y = 0; y < height; y += 1) pixels[y * rowBytes] = 0

  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    signature,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}
const here = dirname(fileURLToPath(import.meta.url))
const fixtureDir = resolve(here, '../test/fixtures')
const fixture = (name: string) => new Uint8Array(readFileSync(resolve(fixtureDir, name)))

const single = generateSync({ data: 'scan-benchmark-single', size: 360 }, 'png')
const single1080 = generateSync({ data: 'scan-benchmark-single-1080', size: 1080 }, 'png')
const styled = generateSync({
  data: 'styled-fast-path',
  size: 360,
  dotsOptions: { dotType: 'extra-rounded', gradient: { colorFrom: '#23395d', colorTo: '#7a2048' } },
  cornersSquareOptions: { cornerType: 'extra-rounded', color: '#23395d' },
  cornersDotOptions: { cornerType: 'dot', color: '#7a2048' },
  backgroundOptions: { transparent: true },
}, 'png')
const blank1080p = new Uint8Array(solidWhitePng(1920, 1080))
const cases = [
  {
    name: 'QR 单码',
    image: single,
    expected: ['scan-benchmark-single'],
  },
  {
    name: '1080×1080 单码',
    image: single1080,
    expected: ['scan-benchmark-single-1080'],
  },
  {
    name: '360px 艺术 QR（渐变 + 圆角）',
    image: styled,
    expected: ['styled-fast-path'],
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
    name: '360px QR + 邻近 72px 抖音码（小码混排）',
    image: fixture('mixed-small-douyin.png'),
    expected: ['nearby-qr', 'nearby-small-douyin'],
  },
  {
    name: '1920×1080 空白图',
    image: blank1080p,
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
