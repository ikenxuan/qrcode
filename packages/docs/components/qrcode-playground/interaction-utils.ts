const SUPPORTED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

interface ClipboardItemLike {
  kind?: string;
  type?: string;
  getAsFile?: () => File | null;
}

interface ClipboardLike {
  items?: ArrayLike<ClipboardItemLike> | null;
  files?: ArrayLike<File> | null;
}

export function findClipboardImage(clipboard: ClipboardLike | null | undefined) {
  if (!clipboard) return null;

  const itemImage = Array.from(clipboard.items ?? [])
    .find((item) => item.kind === 'file' && item.type?.startsWith('image/'))
    ?.getAsFile?.();

  if (itemImage) return itemImage;

  return Array.from(clipboard.files ?? []).find((file) => file.type.startsWith('image/')) ?? null;
}

interface EditableTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
}

export function isEditableClipboardTarget(target: EditableTargetLike | null | undefined) {
  if (!target) return false;
  const tagName = target.tagName?.toUpperCase();
  return Boolean(target.isContentEditable || tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT');
}

export function isSupportedImage(file: Pick<File, 'type'> | null | undefined) {
  return Boolean(file?.type && SUPPORTED_IMAGE_TYPES.has(file.type));
}

export function measureDuration(startedAt: number, finishedAt: number) {
  if (!Number.isFinite(startedAt) || !Number.isFinite(finishedAt) || finishedAt < startedAt) return 0;
  return Math.round((finishedAt - startedAt) * 1000) / 1000;
}

export function formatDuration(durationMs: number | null | undefined) {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) return '—';
  if (durationMs < 1) return '<1 ms';
  if (durationMs < 10) return `${durationMs.toFixed(1)} ms`;
  return `${Math.round(durationMs)} ms`;
}
