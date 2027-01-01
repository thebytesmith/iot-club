import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { toApiErrorState, type ApiErrorState } from "../../lib/api-client";
import { ToastContext } from "./toast-context";

const TOAST_DURATION_MS = 5000;

interface ToastItem extends ApiErrorState {
  id: string;
  variant: "error" | "success";
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (item: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, ...item }]);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, TOAST_DURATION_MS);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  const pushErrorToast = useCallback(
    (state: ApiErrorState) => {
      pushToast({ ...state, variant: "error" });
    },
    [pushToast],
  );

  const showErrorToast = useCallback(
    (err: unknown, fallbackMessage = "Request failed.") => {
      pushErrorToast(toApiErrorState(err, fallbackMessage));
    },
    [pushErrorToast],
  );

  const showSuccessToast = useCallback(
    (message: string) => {
      pushToast({ message, requestId: "unknown", variant: "success" });
    },
    [pushToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider
      value={{ showErrorToast, showSuccessToast, pushErrorToast, dismissToast }}
    >
      {children}
      {toasts.length > 0 ? (
        <div
          aria-live="assertive"
          className="pointer-events-none fixed right-3 bottom-3 left-3 z-[70] flex flex-col gap-2 sm:left-auto sm:w-full sm:max-w-md"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          {toasts.map((toast) => {
            const isSuccess = toast.variant === "success";
            return (
              <div
                key={toast.id}
                role={isSuccess ? "status" : "alert"}
                className={`pointer-events-auto flex items-start justify-between gap-3 rounded-lg border-[1.5px] p-4 shadow-[4px_4px_0_0_var(--shadow-ink)] ${
                  isSuccess
                    ? "border-success-border bg-success-bg"
                    : "border-danger-border bg-danger-bg"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  {isSuccess ? (
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-success-text"
                      aria-hidden="true"
                    />
                  ) : (
                    <CircleAlert
                      className="mt-0.5 h-5 w-5 shrink-0 text-danger-text"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium break-words ${
                        isSuccess ? "text-success-text" : "text-danger-text"
                      }`}
                    >
                      {toast.message}
                    </p>
                    {!isSuccess &&
                    toast.requestId &&
                    toast.requestId !== "unknown" ? (
                      <p className="mt-0.5 font-mono text-xs text-danger-text/80 tabular-nums">
                        Request ID: {toast.requestId}
                      </p>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    dismissToast(toast.id);
                  }}
                  aria-label={
                    isSuccess
                      ? "Dismiss success notification"
                      : "Dismiss error notification"
                  }
                  className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md sm:min-h-9 sm:min-w-9 ${
                    isSuccess
                      ? "text-success-text hover:bg-success-border/20"
                      : "text-danger-text hover:bg-danger-border/20"
                  }`}
                >
                <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}
