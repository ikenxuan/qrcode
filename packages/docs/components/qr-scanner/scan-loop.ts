/**
 * Decode sequentially, then briefly settle on the fullest positive frame.
 * Camera autofocus/exposure can reveal codes over successive frames; stopping
 * on the first hit turns an incomplete first decode into an immediate redirect.
 */
export function startScanLoop<T>({
  scan,
  onResult,
  onError,
  intervalMs = 140,
  settleMs = 360,
  maxSettleMs = 900,
  score = () => 0,
}: {
  scan: () => Promise<T | null>;
  onResult: (result: T) => void;
  onError: (reason: unknown) => void;
  intervalMs?: number;
  settleMs?: number;
  maxSettleMs?: number;
  score?: (result: T) => number;
}) {
  let active = true;
  let scanPending = false;
  let settleElapsed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  let maxSettleTimer: ReturnType<typeof setTimeout> | undefined;
  let bestResult: T | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  const clearSettleTimers = () => {
    clearTimeout(settleTimer);
    clearTimeout(maxSettleTimer);
    settleTimer = undefined;
    maxSettleTimer = undefined;
  };

  const finish = () => {
    if (!active || bestResult === null) return;
    active = false;
    clearSettleTimers();
    onResult(bestResult);
  };

  const requestFinish = () => {
    if (scanPending) {
      settleElapsed = true;
      return;
    }
    finish();
  };

  const tick = async () => {
    if (!active || settleElapsed) {
      finish();
      return;
    }
    try {
      scanPending = true;
      const result = await scan();
      scanPending = false;
      if (!active) return;
      if (result !== null) {
        const rawScore = score(result);
        const nextScore = Number.isFinite(rawScore) ? rawScore : 0;
        if (bestResult === null || nextScore >= bestScore) bestResult = result;
        if (bestResult === result && nextScore > bestScore) {
          bestScore = nextScore;
          clearTimeout(settleTimer);
          settleTimer = setTimeout(requestFinish, settleMs);
          if (!maxSettleTimer) maxSettleTimer = setTimeout(requestFinish, maxSettleMs);
        }
      }
    }
    catch (reason) {
      scanPending = false;
      if (!active) return;
      active = false;
      clearSettleTimers();
      onError(reason);
      return;
    }
    if (settleElapsed) finish();
    else if (active) timer = setTimeout(() => { void tick(); }, intervalMs);
  };

  void tick();
  return () => {
    active = false;
    clearTimeout(timer);
    clearSettleTimers();
  };
}
