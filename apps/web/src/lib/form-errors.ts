import type { FieldErrors } from "react-hook-form";

/**
 * Smoothly scrolls to and focuses the first invalid field on form validation failure.
 */
export function scrollToFirstFormError(errors: FieldErrors): void {
  const firstKey = Object.keys(errors)[0];
  if (!firstKey || typeof document === "undefined") return;
  const el =
    document.querySelector<HTMLElement>(`[name="${CSS.escape(firstKey)}"]`) ??
    document.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}
