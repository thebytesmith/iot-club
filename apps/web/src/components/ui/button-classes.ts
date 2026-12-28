export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md";

/** Shared design-token classes for Button and button-styled Link elements. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  const variantClasses: Record<ButtonVariant, string> = {
    primary:
      "dash-btn dash-btn--primary bg-accent text-ink-inverse hover:bg-accent-hover border border-transparent",
    secondary:
      "dash-btn dash-btn--secondary bg-surface text-ink-primary border border-line hover:bg-subtle",
    danger:
      "dash-btn dash-btn--danger bg-danger-bg text-danger-text border border-danger-border hover:opacity-90",
    ghost:
      "dash-btn dash-btn--ghost bg-transparent text-ink-secondary border border-transparent hover:bg-subtle hover:text-ink-primary",
  };

  const sizeClasses =
    size === "sm"
      ? "min-h-11 sm:min-h-9 px-3 py-1.5 text-sm"
      : "min-h-11 px-4 py-2 text-sm";

  return `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors duration-150 ${variantClasses[variant]} ${sizeClasses} ${className}`.trim();
}
