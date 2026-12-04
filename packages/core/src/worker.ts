import { parentPort } from 'node:worker_threads'
import { generateSync, generateSvgSync, generateDySync, generateDySvgSync, scanSync, scanDetailedSync } from './sync.js'
import type { SerializedError, WorkerRequestEnvelope } from './worker-protocol.js'

const serializeError = (error: unknown): SerializedError => {
  if (error instanceof Error) {
    return {
      message: error.message,
      name: error.name,
      stack: error.stack,
    }
  }
  return { message: String(error) }
}

parentPort?.on('message', (request: WorkerRequestEnvelope) => {
  try {
    switch (request.method) {
      case 'generate':
        parentPort?.postMessage({
          id: request.id,
          ok: true,
          value: generateSync(request.options, request.format, request.encoding),
        })
        break
      case 'generateSvg':
        parentPort?.postMessage({
          id: request.id,
          ok: true,
          value: generateSvgSync(request.options),
        })
        break
      case 'generateDy':
        parentPort?.postMessage({
          id: request.id,
          ok: true,
          value: generateDySync(request.options, request.format, request.encoding),
        })
        break
      case 'generateDySvg':
        parentPort?.postMessage({
          id: request.id,
          ok: true,
          value: generateDySvgSync(request.options),
        })
        break
      case 'scan':
        parentPort?.postMessage({
          id: request.id,
          ok: true,
          value: scanSync(request.imageData),
        })
        break
      case 'scanDetailed':
        parentPort?.postMessage({
          id: request.id,
          ok: true,
          value: scanDetailedSync(request.imageData),
        })
        break
    }
  } catch (error) {
    parentPort?.postMessage({
      id: request.id,
      ok: false,
      error: serializeError(error),
    })
  }
})
