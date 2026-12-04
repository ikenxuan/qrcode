import { Worker } from 'node:worker_threads'
import type {
  SerializedError,
  WorkerRequest,
  WorkerResponse,
} from './worker-protocol.js'

export interface WorkerLike {
  on(event: string, listener: (value: any) => void): this
  postMessage(message: unknown): void
  ref(): void
  unref(): void
  terminate(): Promise<number>
}

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (reason?: unknown) => void
}

const restoreWorkerError = (error: SerializedError): Error => {
  const restored = new Error(error.message)
  if (error.name) restored.name = error.name
  if (error.stack) restored.stack = error.stack
  return restored
}

const defaultWorkerFactory = (): WorkerLike => {
  return new Worker(new URL('./worker.js', import.meta.url)) as unknown as WorkerLike
}

export class NodeWorkerClient {
  private worker: WorkerLike | null = null
  private nextRequestId = 0
  private readonly pending = new Map<number, PendingRequest>()

  constructor(
    private readonly createWorker: () => WorkerLike = defaultWorkerFactory,
  ) {}

  run<T> (request: WorkerRequest): Promise<T> {
    const worker = this.getWorker()
    const id = this.nextRequestId++

    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as PendingRequest['resolve'],
        reject,
      })
      worker.ref()

      try {
        worker.postMessage({ id, ...request })
      } catch (error) {
        this.pending.delete(id)
        this.releaseIfIdle()
        reject(error)
      }
    })
  }

  private getWorker (): WorkerLike {
    if (this.worker) return this.worker

    const worker = this.createWorker()
    this.worker = worker

    worker.on('message', (message: WorkerResponse<unknown>) => {
      if (this.worker !== worker) return
      this.handleMessage(message)
    })
    worker.on('error', (error: unknown) => {
      if (this.worker !== worker) return
      this.failWorker(error)
    })
    worker.on('exit', (code: unknown) => {
      if (this.worker !== worker) return
      if (code === 0) {
        this.worker = null
        return
      }
      this.failWorker(new Error(`QR code worker stopped with exit code ${String(code)}`))
    })

    return worker
  }

  private handleMessage (response: WorkerResponse<unknown>): void {
    const pending = this.pending.get(response.id)
    if (!pending) return

    this.pending.delete(response.id)

    if (response.ok) {
      pending.resolve(response.value)
    } else if (response.error) {
      pending.reject(restoreWorkerError(response.error))
    } else {
      pending.reject(new Error('QR code worker failed without an error message'))
    }

    this.releaseIfIdle()
  }

  private failWorker (error: unknown): void {
    const worker = this.worker
    this.worker = null
    if (worker) void worker.terminate()

    for (const pending of this.pending.values()) {
      pending.reject(error)
    }
    this.pending.clear()
  }

  private releaseIfIdle (): void {
    if (this.pending.size === 0) {
      this.worker?.unref()
    }
  }
}
