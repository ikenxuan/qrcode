export interface FrameSize { width: number; height: number }

function isValidSize(size: FrameSize) {
  return Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0;
}

/** Match object-cover, so decoding never includes parts outside the viewfinder. */
export function getCameraCrop(source: FrameSize, box: FrameSize, maxEdge = 1280) {
  if (!isValidSize(source) || !isValidSize(box)) return null;
  const scale = Math.max(box.width / source.width, box.height / source.height);
  const sw = box.width / scale;
  const sh = box.height / scale;
  const outputScale = Math.min(1, maxEdge / Math.max(sw, sh));
  return {
    sx: (source.width - sw) / 2,
    sy: (source.height - sh) / 2,
    sw,
    sh,
    width: Math.max(1, Math.round(sw * outputScale)),
    height: Math.max(1, Math.round(sh * outputScale)),
  };
}

/** Match object-contain for both the frozen picture and its interactive markers. */
export function getContainedFrame(source: FrameSize, box: FrameSize) {
  if (!isValidSize(source) || !isValidSize(box)) return null;
  const scale = Math.min(box.width / source.width, box.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  return { scale, x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

/** Scale the visual code marker with the rendered symbol, while keeping it tappable. */
export function getCodeMarkerSize(codeSide: number, frameScale: number) {
  if (!Number.isFinite(codeSide) || !Number.isFinite(frameScale) || codeSide <= 0 || frameScale <= 0) return 44;
  const renderedSize = codeSide * frameScale * 0.22;
  return Math.max(44, Math.min(76, Math.round(renderedSize / 4) * 4));
}

export function getSafeWebLink(text: string) {
  try {
    const url = new URL(text.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  }
  catch {
    return null;
  }
}
