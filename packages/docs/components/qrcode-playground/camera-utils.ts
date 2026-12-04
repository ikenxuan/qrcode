/** A coarse pointer identifies the touch-first devices that should open directly into camera capture. */
export function shouldAutoStartCamera(coarsePointer: boolean) {
  return Boolean(coarsePointer);
}

export function stopMediaStream(stream: Pick<MediaStream, 'getTracks'> | null | undefined) {
  if (!stream) return;

  for (const track of stream.getTracks()) {
    try {
      track.stop();
    }
    catch {
      // Continue stopping other tracks if one browser track implementation throws.
    }
  }
}

export function supportsTorch(capabilities: unknown) {
  if (!capabilities || typeof capabilities !== 'object') return false;

  const torch = (capabilities as { torch?: unknown }).torch;
  if (Array.isArray(torch)) return torch.includes(true) && torch.includes(false);
  return torch === true;
}

export function getTorchSupport(track: MediaStreamTrack) {
  try {
    return typeof track.getCapabilities === 'function' && supportsTorch(track.getCapabilities());
  }
  catch {
    // Camera access should remain usable even if this browser cannot report capabilities.
    return false;
  }
}

export function getTorchState(track: MediaStreamTrack) {
  try {
    const settings = track.getSettings() as MediaTrackSettings & { torch?: unknown };
    return settings.torch === true;
  }
  catch {
    return false;
  }
}

export async function applyTorch(track: MediaStreamTrack, enabled: boolean) {
  await track.applyConstraints({
    advanced: [{ torch: enabled } as MediaTrackConstraintSet & { torch: boolean }],
  });

  let observedState: unknown;
  try {
    observedState = track.getSettings?.().torch;
  }
  catch {
    // applyConstraints resolving is the best available signal in browsers without settings readback.
  }

  if (typeof observedState === 'boolean' && observedState !== enabled) {
    throw new Error(`浏览器未能${enabled ? '开启' : '关闭'}闪光灯，请重试。`);
  }

  return typeof observedState === 'boolean' ? observedState : enabled;
}

/**
 * Keeps stale getUserMedia results from taking over a closed or newer camera session.
 */
export function createCameraSessionController(
  releaseStream: (stream: MediaStream) => void = stopMediaStream,
) {
  let generation = 0;
  let activeStream: MediaStream | null = null;

  const releaseActive = () => {
    const previous = activeStream;
    activeStream = null;
    if (previous) releaseStream(previous);
  };

  return {
    /** Starts a new generation and releases any stream from an older session. */
    begin() {
      generation += 1;
      releaseActive();
      return generation;
    },
    isCurrent(requestId: number) {
      return requestId === generation;
    },
    attach(requestId: number, stream: MediaStream) {
      if (requestId !== generation) {
        releaseStream(stream);
        return false;
      }
      if (activeStream !== stream) releaseActive();
      activeStream = stream;
      return true;
    },
    getStream(requestId: number) {
      return requestId === generation ? activeStream : null;
    },
    stop(requestId?: number) {
      if (requestId !== undefined && requestId !== generation) return false;
      generation += 1;
      releaseActive();
      return true;
    },
  };
}

export function getCameraErrorMessage(reason: unknown) {
  const error = reason && typeof reason === 'object'
    ? reason as { name?: string; message?: string }
    : {};

  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return '相机访问被拒绝。请在浏览器中允许摄像头权限，并通过 HTTPS 或 localhost 访问。';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return '未找到可用摄像头。请连接摄像头后重试。';
    case 'NotReadableError':
    case 'TrackStartError':
      return '摄像头暂时不可用，可能正被其他应用占用。';
    case 'OverconstrainedError':
      return '当前摄像头不支持所需的视频模式，请切换设备后重试。';
    default:
      return error.message || '开启摄像头失败，请检查设备和浏览器权限后重试。';
  }
}
