import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export const ModalRequestCloseContext = createContext<(() => void) | null>(
  null,
);

export function useModalRequestClose(fallbackClose: () => void): () => void {
  return useContext(ModalRequestCloseContext) ?? fallbackClose;
}

/**
 * Guards an editable modal against accidental dismissal from backdrop drag-out,
 * Escape, or close buttons when unsaved changes are present.
 */
export function useModalDismissGuard({
  open,
  isDirty,
  isSubmitting = false,
  onClose,
}: {
  open: boolean;
  isDirty: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
}) {
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const mouseDownInsideRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setConfirmCloseOpen(false);
      mouseDownInsideRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !isDirty || typeof window === "undefined") {
      return undefined;
    }
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [open, isDirty]);

  const requestClose = () => {
    if (isSubmitting) return;
    if (isDirty) {
      setConfirmCloseOpen(true);
      return;
    }
    onClose();
  };

  const cancelDiscard = () => {
    setConfirmCloseOpen(false);
  };

  const confirmDiscard = () => {
    setConfirmCloseOpen(false);
    onClose();
  };

  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    mouseDownInsideRef.current = e.target !== e.currentTarget;
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLElement>) => {
    const startedInside = mouseDownInsideRef.current;
    mouseDownInsideRef.current = false;
    if (!startedInside && e.target === e.currentTarget) {
      requestClose();
    }
  };

  return {
    confirmCloseOpen,
    requestClose,
    cancelDiscard,
    confirmDiscard,
    handleBackdropMouseDown,
    handleBackdropClick,
  };
}
