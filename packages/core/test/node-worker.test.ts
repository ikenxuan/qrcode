import { describe, expect, test, vi } from 'vitest'
import { NodeWorkerClient, type WorkerLike } from '../src/node-worker.js'

type Listener = (value: unknown) => void

class FakeWorker implements WorkerLike {
  readonly listeners = new Map<string, Listener[]>()
  readonly messages: Array<{ id: number } & Record<string, unknown>> = []
  refCount = 0
  unrefCount = 0
  terminated = false

  on(event: string, listener: Listener): this {
    const listeners = this.listeners.get(event) ?? []
    listeners.push(listener)
    this.listeners.set(event, listeners)
    return this
  }

  postMessage(message: unknown): void {
    this.messages.push(message as { id: number } & Record<string, unknown>)
  }

  ref(): void {
    this.refCount += 1
  }

  unref(): void {
    this.unrefCount += 1
  }

  terminate(): Promise<number> {
    this.terminated = true
    return Promise.resolve(0)
  }

  emit(event: string, value?: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) listener(value)
  }

  respond(id: number, value: unknown): void {
    this.emit('message', { id, ok: true, value })
  }
}

describe('NodeWorkerClient', () => {
  test('reuses one worker across sequential requests', async () => {
    const worker = new FakeWorker()
    const factory = vi.fn(() => worker)
    const client = new NodeWorkerClient(factory)

    const first = client.run<string[]>({
      method: 'scan',
      imageData: new Uint8Array([1]),
    })
    expect(factory).toHaveBeenCalledTimes(1)
    expect(worker.messages).toHaveLength(1)

    worker.respond(worker.messages[0]!.id, ['first'])
    await expect(first).resolves.toEqual(['first'])

    const second = client.run<string[]>({
      method: 'scan',
      imageData: new Uint8Array([2]),
    })
    expect(factory).toHaveBeenCalledTimes(1)
    expect(worker.messages).toHaveLength(2)

    worker.respond(worker.messages[1]!.id, ['second'])
    await expect(second).resolves.toEqual(['second'])
  })

  test('matches concurrent responses by request id even when they return out of order', async () => {
    const worker = new FakeWorker()
    const factory = vi.fn(() => worker)
    const client = new NodeWorkerClient(factory)

    const first = client.run<string[]>({
      method: 'scan',
      imageData: new Uint8Array([1]),
    })
    const second = client.run<string[]>({
      method: 'scan',
      imageData: new Uint8Array([2]),
    })

    expect(factory).toHaveBeenCalledTimes(1)
    expect(worker.messages).toHaveLength(2)
    worker.respond(worker.messages[1]!.id, ['second'])
    worker.respond(worker.messages[0]!.id, ['first'])

    await expect(Promise.all([first, second])).resolves.toEqual([
      ['first'],
      ['second'],
    ])
  })
  test('recreates the worker after an error', async () => {
    const firstWorker = new FakeWorker()
    const secondWorker = new FakeWorker()
    const factory = vi
      .fn<() => WorkerLike>()
      .mockReturnValueOnce(firstWorker)
      .mockReturnValueOnce(secondWorker)
    const client = new NodeWorkerClient(factory)

    const pending = client.run<string[]>({
      method: 'scan',
      imageData: new Uint8Array([3]),
    })
    firstWorker.emit('error', new Error('boom'))
    await expect(pending).rejects.toThrow('boom')
    expect(firstWorker.terminated).toBe(true)

    const retry = client.run<string[]>({
      method: 'scan',
      imageData: new Uint8Array([4]),
    })
    expect(factory).toHaveBeenCalledTimes(2)
    expect(secondWorker.messages).toHaveLength(1)

    secondWorker.respond(secondWorker.messages[0]!.id, ['retry'])
    await expect(retry).resolves.toEqual(['retry'])
  })
})
