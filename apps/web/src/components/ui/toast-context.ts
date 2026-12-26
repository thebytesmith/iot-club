import { createContext, useContext } from "react";
import type { ApiErrorState } from "../../lib/api-client";

export interface ToastContextValue {
  showErrorToast: (err: unknown, fallbackMessage?: string) => void;
  showSuccessToast: (message: string) => void;
  pushErrorToast: (state: ApiErrorState) => void;
  dismissToast: (id: string) => void;
}

export const ToastContext = createContext<ToastContextValue>({
  showErrorToast: () => {},
  showSuccessToast: () => {},
  pushErrorToast: () => {},
  dismissToast: () => {},
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
