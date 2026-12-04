import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'
import { cpus, platform, arch } from 'node:os'
import { execFileSync } from 'node:child_process'

// Run after pnpm build. Preserve a copy of the before-change Core dist for comparison.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const comparisonRoot = resolve(root, 'artifacts/scan-comparison')
const generatedDir = resolve(comparisonRoot, 'generated-corpus-2026-12-03')
const wxscanRoot = resolve(process.env.WXSCAN_ROOT ?? 'C:/GitHub/wxscan-rs')
const corpusDir = resolve(wxscanRoot, 'tools/parity/corpus')
const manifest = JSON.parse(readFileSync(resolve(corpusDir, 'manifest.json'), 'utf8'))
const fixtureDir = resolve(root, 'packages/core/test/fixtures')
const iterations = Number(process.env.SCAN_COMPARE_ITERATIONS ?? 7)
const warmups = Number(process.env.SCAN_COMPARE_WARMUPS ?? 2)
const caseFilter = process.env.SCAN_COMPARE_FILTER ?? ''
const caseLimit = Number(process.env.SCAN_COMPARE_LIMIT ?? Number.MAX_SAFE_INTEGER)
const qrcodeDist = process.env.QRCODE_DIST ?? resolve(root, 'packages/core/dist')
const baselineDist = resolve(process.env.QRCODE_BASELINE_DIST ?? resolve(comparisonRoot, 'baseline'))
const wxscanWasmPath = process.env.WXSCAN_WASM ?? resolve(wxscanRoot, 'target/wasm32-unknown-unknown/wasm/wxscan_wasm.wasm')
const requireFromPnpm = createRequire(resolve(root, 'node_modules/.pnpm/node_modules/_scan-comparison.cjs'))
// sharp is available through the repo's pnpm workspace (docs/Next dependency).
// SHARP_MODULE can select an explicit installed module on another machine.
const sharp = requireFromPnpm(process.env.SHARP_MODULE ?? 'sharp')
mkdirSync(generatedDir, { recursive: true })
if (!Number.isInteger(iterations) || iterations < 1 || !Number.isInteger(warmups) || warmups < 0) throw new Error('Invalid repeat counts')

const loadApi = async (distPath) => import(pathToFileURL(resolve(distPath, 'index.js')).href)
const baselineApi = await loadApi(baselineDist)
const currentApi = await loadApi(qrcodeDist)

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const file = (name) => readFileSync(resolve(fixtureDir, name))
const cases = []
for (const name of Object.keys(manifest).sort()) {
  const png = readFileSync(resolve(corpusDir, name))
  cases.push({ id: `parity/${name}`, source: name, png, expected: [manifest[name]], kind: 'standard-qr', variant: name.split('_').at(-1).split('.')[0] })
}
for (const [name, expected, kind] of [
  ['multi-code-grid.png', ['multi-row-0-code-0', 'duplicate-payload', 'multi-row-0-code-2', 'multi-row-1-code-3', 'multi-row-1-code-4', 'multi-row-2-code-5', 'duplicate-payload', 'multi-row-2-code-7'], 'multi-qr'],
  ['mixed-code-grid.png', ['qr-top', 'dy-top', 'dy-bottom', 'qr-bottom'], 'mixed-4'],
  ['mixed-small-douyin.png', ['nearby-qr', 'nearby-small-douyin'], 'mixed-small'],
]) {
  cases.push({ id: `fixture/${name}`, source: `packages/core/test/fixtures/${name}`, png: file(name), expected, kind })
}

for (const name of ['dy-work-share.png','dy-sample-2.png','dy-low-res.png','dy-large-screenshot.png','dy-busy-background.jpg']) {
  cases.push({ id: 'fixture/' + name, source: 'packages/core/test/fixtures/' + name, png: file(name), expected: ['https://bing.com'], kind: 'douyin-fixture' })
}

const savePng = async (name, image) => {
  const path = resolve(generatedDir, name)
  await sharp(image).png().toFile(path)
  const png = readFileSync(path)
  return { id: `generated/${name}`, source: path, png, expected: [], kind: 'generated' }
}
const dyCodes = Array.from({ length: 9 }, (_, index) => Buffer.from(baselineApi.generateDySync({
  data: `grid-dy-${index}`,
  size: 205,
}, 'png')))
const nineDy = await sharp({ create: { width: 800, height: 800, channels: 4, background: '#ffffff' } })
  .composite(dyCodes.map((input, index) => ({ input, left: 24 + (index % 3) * 258, top: 24 + Math.floor(index / 3) * 258 })))
  .png().toBuffer()
cases.push({
  ...(await savePng('nine-douyin-205px.png', nineDy)),
  expected: Array.from({ length: 9 }, (_, index) => `grid-dy-${index}`),
  kind: 'nine-douyin',
})

const qrTopLeft = Buffer.from(baselineApi.generateSync({ data: 'hard-qr-top-left', size: 320, margin: 4 }, 'png'))
const qrArt = Buffer.from(baselineApi.generateSync({
  data: 'hard-qr-artistic', size: 158, margin: 4,
  dotsOptions: { dotType: 'extra-rounded', gradient: { colorFrom: '#23395d', colorTo: '#7a2048' } },
  cornersSquareOptions: { cornerType: 'extra-rounded', color: '#23395d' },
  cornersDotOptions: { cornerType: 'dot', color: '#7a2048' },
}, 'png'))
const qrLowRaw = Buffer.from(baselineApi.generateSync({ data: 'hard-qr-low-contrast', size: 202, margin: 4 }, 'png'))
const qrLow = await sharp(qrLowRaw).linear(0.28, 182).png().toBuffer()
const dyTop = Buffer.from(baselineApi.generateDySync({ data: 'hard-dy-top', size: 250 }, 'png'))
const dySmall = Buffer.from(baselineApi.generateDySync({
  data: 'hard-dy-small', size: 84, margin: 2, moduleStyle: 'pill', frameStyle: 'dots', frameCount: 32,
}, 'png'))
const dyCenter = Buffer.from(baselineApi.generateDySync({
  data: 'hard-dy-center', size: 184, darkColor: '#7a2048', lightColor: '#f4f0e8', frameStyle: 'segments', frameCount: 28,
}, 'png'))
const rotatedTop = await sharp(dyTop).rotate(5, { background: '#ffffff' }).png().toBuffer()
const hardMixedPng = await sharp({ create: { width: 1024, height: 700, channels: 4, background: '#ffffff' } })
  .composite([
    { input: qrTopLeft, left: 18, top: 18 },
    { input: rotatedTop, left: 400, top: 24 },
    { input: qrArt, left: 826, top: 45 },
    { input: qrLow, left: 22, top: 432 },
    { input: dySmall, left: 264, top: 494 },
    { input: dyCenter, left: 420, top: 436 },
  ])
  .png().toBuffer()
cases.push({
  ...(await savePng('mixed-difficult-scales-style-low-contrast.png', hardMixedPng)),
  expected: ['hard-qr-top-left', 'hard-qr-artistic', 'hard-qr-low-contrast', 'hard-dy-top', 'hard-dy-small', 'hard-dy-center'],
  kind: 'mixed-difficult',
})

const addGenerated = async (name, image, expected, kind) => cases.push({ ...(await savePng(name, image)), expected, kind })
const qr360 = Buffer.from(baselineApi.generateSync({data:'scan-benchmark-single-360',size:360},'png'))
await addGenerated('qr-360.png', qr360, ['scan-benchmark-single-360'], 'simple-qr')
await addGenerated('qr-1080-square.png', Buffer.from(baselineApi.generateSync({data:'scan-benchmark-single-1080',size:1080},'png')), ['scan-benchmark-single-1080'], 'simple-qr')
await addGenerated('qr-artistic-360.png', Buffer.from(baselineApi.generateSync({
  data:'styled-fast-path', size:360, margin:8,
  dotsOptions:{dotType:'extra-rounded',gradient:{colorFrom:'#23395d',colorTo:'#7a2048'}},
  cornersSquareOptions:{cornerType:'extra-rounded',color:'#23395d'},
  cornersDotOptions:{cornerType:'dot',color:'#7a2048'},
},'png')), ['styled-fast-path'], 'artistic-qr')
await addGenerated('blank-1920x1080.png', await sharp({create:{width:1920,height:1080,channels:4,background:'#ffffff'}}).png().toBuffer(), [], 'blank')

const center = await sharp({create:{width:80,height:80,channels:4,background:'#777777'}}).png().toBuffer()
const payloads = ['stress-qr', 'stress-dy', 'stress-custom-center']
const qr = Buffer.from(baselineApi.generateSync({data:payloads[0],size:280,margin:8},'png'))
const dy = Buffer.from(baselineApi.generateDySync({data:payloads[1],size:210},'png'))
const custom = Buffer.from(baselineApi.generateDySync({data:payloads[2],size:210,centerImage:center},'png'))
const mixed = await sharp({create:{width:1000,height:600,channels:4,background:'#ffffff'}})
  .composite([{input:qr,left:30,top:30},{input:dy,left:440,top:30},{input:custom,left:420,top:345}]).png().toBuffer()
await addGenerated('mixed-custom-center.png', mixed, payloads, 'mixed-stress')
await addGenerated('mixed-blur-0.6.png', await sharp(mixed).blur(0.6).png().toBuffer(), payloads, 'mixed-stress')
await addGenerated('mixed-rotation-11deg.png', await sharp(mixed).rotate(11,{background:'#ffffff'}).png().toBuffer(), payloads, 'mixed-stress')
await addGenerated('mixed-mirrored.png', await sharp(mixed).flop().png().toBuffer(), payloads, 'mixed-stress')
await addGenerated('mixed-low-contrast.png', await sharp(mixed).linear(0.3,175).png().toBuffer(), payloads, 'mixed-stress')
const noise = await sharp(mixed).removeAlpha().raw().toBuffer({resolveWithObject:true})
let random = 0x20261203
for (let i=0;i<noise.data.length;i+=noise.info.channels) {
  random ^= random<<13; random ^= random>>>17; random ^= random<<5
  const delta=((random>>>0)%31)-15
  for (let ch=0;ch<3;ch++) noise.data[i+ch]=Math.max(0,Math.min(255,noise.data[i+ch]+delta))
}
await addGenerated('mixed-seeded-noise.png', await sharp(noise.data,{raw:noise.info}).png().toBuffer(), payloads, 'mixed-stress')

const instantiateWxscan = async () => {
  const bytes = readFileSync(wxscanWasmPath)
  const { instance } = await WebAssembly.instantiate(bytes, {
    wxscan: { wxscan_host_now_us: () => performance.now() * 1000 },
  })
  const e = instance.exports
  const scanner = e.wxscan_scanner_new(0, 0, 0, 0)
  if (!scanner) throw new Error('wxscan_scanner_new(no-model) failed')
  return {
    scanRaw: (raw, width, height) => {
      const ptr = e.malloc(raw.length) >>> 0
      if (!ptr) throw new Error(`wxscan malloc failed for ${raw.length} bytes`)
      new Uint8Array(e.memory.buffer, ptr, raw.length).set(raw)
      let packed
      try {
        packed = e.wxscan_wasm_scan_pixels_json(scanner, ptr, width, height, 2)
      } finally {
        e.free(ptr)
      }
      const address = Number(packed >> 32n)
      const length = Number(packed & 0xffffffffn)
      if (!address || !length) return []
      const text = new TextDecoder().decode(new Uint8Array(e.memory.buffer, address, length))
      e.wxscan_wasm_string_free(address, length)
      return JSON.parse(text).results.map((result) => result.text)
    },
    close: () => e.wxscan_scanner_release(scanner),
  }
}
const wxscan = await instantiateWxscan()
const samePayloads = (expected, actual) => expected.length === actual.length && expected.every((value, index) => value === actual[index])
const recall = (expected, actual) => {
  const remaining = new Map()
  for (const text of actual) remaining.set(text, (remaining.get(text) ?? 0) + 1)
  let matched = 0
  for (const text of expected) {
    const count = remaining.get(text) ?? 0
    if (count > 0) {
      matched += 1
      remaining.set(text, count - 1)
    }
  }
  return matched
}
const percentile = (values, ratio) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)]
}
const sampleRaw = async (png) => {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}
const scanWxscanWithDecode = async (png) => {
  const { data, width, height } = await sampleRaw(png)
  return wxscan.scanRaw(data, width, height)
}

const runQrcode = (api, item) => {
  const first = api.scanSync(item.png)
  let stable = true
  const check = (actual) => { stable = samePayloads(first, actual) && stable }
  for (let i=0;i<warmups;i++) check(api.scanSync(item.png))
  const times = []
  for (let i=0;i<iterations;i++) {
    const start=performance.now()
    const actual=api.scanSync(item.png)
    times.push(performance.now()-start)
    check(actual)
  }
  return {actual:first, times, stable}
}
const runWxscan = async (item) => {
  const decoded=await sampleRaw(item.png)
  const first=wxscan.scanRaw(decoded.data,decoded.width,decoded.height)
  let stable = true
  const check = (actual) => { stable = samePayloads(first, actual) && stable }
  for (let i=0;i<warmups;i++) check(await scanWxscanWithDecode(item.png))
  const scanTimes=[],endToEndTimes=[]
  for (let i=0;i<iterations;i++) {
    let start=performance.now()
    const rawActual=wxscan.scanRaw(decoded.data,decoded.width,decoded.height)
    scanTimes.push(performance.now()-start)
    check(rawActual)
    start=performance.now()
    const e2eActual=await scanWxscanWithDecode(item.png)
    endToEndTimes.push(performance.now()-start)
    check(e2eActual)
  }
  return {actual:first, scanTimes,endToEndTimes,stable}
}
const caseFilters = caseFilter.split(',').map((value) => value.trim()).filter(Boolean)
const selectedCases = cases.filter((item) => !caseFilters.length || caseFilters.some((filter) => item.id.includes(filter) || filter === `variant:${item.variant}`)).slice(0, caseLimit)
const rollup = new Map()
const rows = []


for (let index = 0; index < selectedCases.length; index += 1) {
  const item = selectedCases[index]
  const engines = {}
  const qrcodeOrder = index % 2 === 0 ? [['baseline',baselineApi],['current',currentApi]] : [['current',currentApi],['baseline',baselineApi]]
  for (const [label, api] of qrcodeOrder) {
    const result = runQrcode(api, item)
    engines[label] = {
      actual: result.actual,
      stableAcrossRuns: result.stable,
      rawTimesMs: result.times,
      unexpected: result.actual.length - recall(item.expected,result.actual),
      matched: recall(item.expected, result.actual),
      total: item.expected.length,
      exact: samePayloads(item.expected, result.actual),
      medianMs: percentile(result.times, 0.5),
      p95Ms: percentile(result.times, 0.95),
    }
  }
  const wxResult = await runWxscan(item)
  engines.wxscanNoModel = {
    actual: wxResult.actual,
    stableAcrossRuns: wxResult.stable,
    rawScanTimesMs: wxResult.scanTimes,
    rawEndToEndTimesMs: wxResult.endToEndTimes,
    unexpected: wxResult.actual.length - recall(item.expected,wxResult.actual),
    matched: recall(item.expected, wxResult.actual),
    total: item.expected.length,
    exact: samePayloads(item.expected, wxResult.actual),
    scanOnlyMedianMs: percentile(wxResult.scanTimes, 0.5),
    scanOnlyP95Ms: percentile(wxResult.scanTimes, 0.95),
    pngDecodePlusScanMedianMs: percentile(wxResult.endToEndTimes, 0.5),
    pngDecodePlusScanP95Ms: percentile(wxResult.endToEndTimes, 0.95),
  }
  const row = {
    id: item.id,
    source: item.source,
    kind: item.kind,
    variant: item.variant ?? null,
    sha256: hash(item.png),
    bytes: item.png.length,
    width: (await sharp(item.png).metadata()).width,
    height: (await sharp(item.png).metadata()).height,
    expected: item.expected,
    engines,
  }
  rows.push(row)
  const aggregate = rollup.get(item.kind) ?? { count: 0, expected: 0, engines: { baseline: { hits: 0, ms: [] }, current: { hits: 0, ms: [] }, wxscanNoModel: { hits: 0, scanMs: [], e2eMs: [] } } }
  aggregate.count += 1
  aggregate.expected += item.expected.length
  for (const label of ['baseline', 'current']) {
    aggregate.engines[label].hits += engines[label].matched
    aggregate.engines[label].ms.push(engines[label].medianMs)
  }
  aggregate.engines.wxscanNoModel.hits += engines.wxscanNoModel.matched
  aggregate.engines.wxscanNoModel.scanMs.push(engines.wxscanNoModel.scanOnlyMedianMs)
  aggregate.engines.wxscanNoModel.e2eMs.push(engines.wxscanNoModel.pngDecodePlusScanMedianMs)
  rollup.set(item.kind, aggregate)
  console.log(JSON.stringify({ progress: `${index + 1}/${selectedCases.length}`, id: item.id, sha256: row.sha256, engines: Object.fromEntries(Object.entries(engines).map(([key, value]) => [key, {
    recall: `${value.matched}/${value.total}`,
    medianMs: value.medianMs ?? value.scanOnlyMedianMs,
    wxscanPngMedianMs: value.pngDecodePlusScanMedianMs,
  }])) }))
}
wxscan.close()

const summary = Object.fromEntries([...rollup.entries()].map(([kind, value]) => [kind, {
  images: value.count,
  payloads: value.expected,
  engines: {
    baseline: { recall: `${value.engines.baseline.hits}/${value.expected}`, medianOfImageMediansMs: percentile(value.engines.baseline.ms, 0.5), p95ImageMedianMs: percentile(value.engines.baseline.ms, 0.95) },
    current: { recall: `${value.engines.current.hits}/${value.expected}`, medianOfImageMediansMs: percentile(value.engines.current.ms, 0.5), p95ImageMedianMs: percentile(value.engines.current.ms, 0.95) },
    wxscanNoModel: { recall: `${value.engines.wxscanNoModel.hits}/${value.expected}`, scanOnlyMedianOfImageMediansMs: percentile(value.engines.wxscanNoModel.scanMs, 0.5), scanOnlyP95ImageMedianMs: percentile(value.engines.wxscanNoModel.scanMs, 0.95), pngDecodePlusScanMedianOfImageMediansMs: percentile(value.engines.wxscanNoModel.e2eMs, 0.5), pngDecodePlusScanP95ImageMedianMs: percentile(value.engines.wxscanNoModel.e2eMs, 0.95) },
  },
}]))
const output = {
  createdAt: new Date().toISOString(),
  machine: {platform:platform(), arch:arch(), cpu:cpus()[0]?.model, node:process.version, sharp:sharp.versions},
  artifactHashes: {
    baseline: Object.fromEntries(readdirSync(baselineDist).filter(n=>n.endsWith('.js')).map(n=>[n,hash(readFileSync(resolve(baselineDist,n)))])),
    current: Object.fromEntries(readdirSync(qrcodeDist).filter(n=>n.endsWith('.js')).map(n=>[n,hash(readFileSync(resolve(qrcodeDist,n)))])),
    wxscanWasm:hash(readFileSync(wxscanWasmPath)),
    wxscanCommit:execFileSync('git',['-C',wxscanRoot,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  },
  iterations,
  warmups,
  selectedCaseCount: selectedCases.length,
  qrcodeDist,
  baselineDist,
  wxscanWasmPath,
  wxscanBuild: 'wxscan-rs wasm32-unknown-unknown, scanner_new(0,0,0,0), no models',
  timingNotes: {
    qrcode: 'scanSync(PNG bytes), including Rust image PNG decode, grayscale conversion and scan',
    wxscanScanOnly: 'PNG decoded beforehand to RGBA by sharp; timing covers RGBA upload, grayscale conversion, wxscan no-model scan and JSON extraction',
    wxscanEndToEnd: 'sharp PNG decode to RGBA plus the same wxscan call; not the same decoder library as qrcode',
    aggregate: 'median/p95 are percentiles of per-image warm medians, not pooled frame timings',
  },
  summary,
  samples: rows,
}
const stamp=new Date().toISOString().replaceAll(':','-')
const outputPath=resolve(process.env.SCAN_COMPARE_OUTPUT ?? resolve(comparisonRoot, 'same-image-'+stamp+'.json'))
mkdirSync(dirname(outputPath),{recursive:true})
writeFileSync(outputPath, JSON.stringify(output, null, 2))
console.log(JSON.stringify({ outputPath, summary }, null, 2))
