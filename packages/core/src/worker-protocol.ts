import type { DyCodeOptions, Encoding, OutputFormat, QRCodeOptions } from './types.js'

export type WorkerRequest =
  | {
    method: 'generate'
    options: QRCodeOptions
    format: OutputFormat
    encoding?: Encoding
  }
  | {
    method: 'generateSvg'
    options: QRCodeOptions
  }
  | {
    method: 'generateDy'
    options: DyCodeOptions
    format: OutputFormat
    encoding?: Encoding
  }
  | {
    method: 'generateDySvg'
    options: DyCodeOptions
  }
  | {
    method: 'scan'
    imageData: Uint8Array
  }
  | {
    method: 'scanDetailed'
    imageData: Uint8Array
  }

export type WorkerRequestEnvelope = WorkerRequest & { id: number }

export interface SerializedError {
  message: string
  name?: string
  stack?: string
}

export interface WorkerResponse<T = unknown> {
  id: number
  ok: boolean
  value?: T
  error?: SerializedError
}
