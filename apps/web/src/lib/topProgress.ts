interface TopProgressSnapshot {
  visible: boolean;
  progress: number;
}

type Listener = () => void;

const SHOW_DELAY_MS = 120;
const TRICKLE_INTERVAL_MS = 200;
const COMPLETE_HOLD_MS = 180;
const FADE_OUT_MS = 160;
const SAFETY_TIMEOUT_MS = 15_000;
const INITIAL_PROGRESS = 0.15;
const MAX_TRICKLE_PROGRESS = 0.88;

function createTopProgressStore() {
  let activeCount = 0;
  let snapshot: TopProgressSnapshot = { visible: false, progress: 0 };

  let showTimer: ReturnType<typeof setTimeout> | null = null;
  let trickleTimer: ReturnType<typeof setInterval> | null = null;
  let completeTimer: ReturnType<typeof setTimeout> | null = null;
  let resetTimer: ReturnType<typeof setTimeout> | null = null;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;

  const listeners = new Set<Listener>();

  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const setSnapshot = (next: TopProgressSnapshot) => {
    if (
      snapshot.visible === next.visible &&
      snapshot.progress === next.progress
    ) {
      return;
    }
    snapshot = next;
    emit();
  };

  const clearTimers = () => {
    if (showTimer !== null) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    if (trickleTimer !== null) {
      clearInterval(trickleTimer);
      trickleTimer = null;
    }
    if (completeTimer !== null) {
      clearTimeout(completeTimer);
      completeTimer = null;
    }
    if (resetTimer !== null) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
    if (safetyTimer !== null) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
  };

  const startTrickle = () => {
    if (trickleTimer !== null) {
      clearInterval(trickleTimer);
    }
    trickleTimer = setInterval(() => {
      const current = snapshot.progress;
      if (current >= MAX_TRICKLE_PROGRESS) return;
      const remaining = MAX_TRICKLE_PROGRESS - current;
      const step = Math.max(0.01, remaining * 0.14);
      setSnapshot({
        visible: true,
        progress: Math.min(MAX_TRICKLE_PROGRESS, current + step),
      });
    }, TRICKLE_INTERVAL_MS);
  };

  const finishBar = () => {
    clearTimers();
    if (!snapshot.visible) {
      setSnapshot({ visible: false, progress: 0 });
      return;
    }
    setSnapshot({ visible: true, progress: 1 });
    completeTimer = setTimeout(() => {
      completeTimer = null;
      setSnapshot({ visible: false, progress: 1 });
      resetTimer = setTimeout(() => {
        resetTimer = null;
        if (activeCount === 0 && !snapshot.visible) {
          setSnapshot({ visible: false, progress: 0 });
        }
      }, FADE_OUT_MS);
    }, COMPLETE_HOLD_MS);
  };

  const scheduleSafetyTimeout = () => {
    if (safetyTimer !== null) {
      clearTimeout(safetyTimer);
    }
    safetyTimer = setTimeout(() => {
      safetyTimer = null;
      if (activeCount > 0) {
        activeCount = 0;
        finishBar();
      }
    }, SAFETY_TIMEOUT_MS);
  };

  return {
    start() {
      const wasIdle = activeCount === 0;
      activeCount += 1;
      scheduleSafetyTimeout();

      if (!wasIdle) {
        return;
      }

      if (completeTimer !== null) {
        clearTimeout(completeTimer);
        completeTimer = null;
      }
      if (resetTimer !== null) {
        clearTimeout(resetTimer);
        resetTimer = null;
      }

      if (snapshot.visible) {
        setSnapshot({ visible: true, progress: INITIAL_PROGRESS });
        startTrickle();
        return;
      }

      showTimer = setTimeout(() => {
        showTimer = null;
        if (activeCount > 0) {
          setSnapshot({ visible: true, progress: INITIAL_PROGRESS });
          startTrickle();
        }
      }, SHOW_DELAY_MS);
    },

    done() {
      if (activeCount === 0) return;
      activeCount = Math.max(0, activeCount - 1);
      if (activeCount === 0) {
        finishBar();
      }
    },

    reset() {
      activeCount = 0;
      clearTimers();
      setSnapshot({ visible: false, progress: 0 });
    },

    getSnapshot(): TopProgressSnapshot {
      return snapshot;
    },

    getActiveCount(): number {
      return activeCount;
    },

    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const topProgress = createTopProgressStore();
