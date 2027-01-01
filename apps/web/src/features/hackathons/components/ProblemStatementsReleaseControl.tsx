import {
  computeProblemStatementsMeta,
  PROBLEM_STATEMENTS_DEFAULT_OFFSET_MS,
  type ProblemStatementsReleaseMode,
} from "@iot-club/shared";
import { Button, Input } from "../../../components/ui/Primitives";
import {
  fromIstDateTimeInput,
  toIstDateTimeInput,
} from "../../../lib/date-input";
import { formatDateTime } from "../../../lib/format-date";

interface ProblemStatementsReleaseControlProps {
  mode: ProblemStatementsReleaseMode;
  onModeChange: (mode: ProblemStatementsReleaseMode) => void;
  releaseAtInput: string;
  onReleaseAtInputChange: (val: string) => void;
  startsAtIso: string | undefined;
  hasDrafts: boolean;
  isDirty?: boolean;
  saving?: boolean;
  onSave?: () => void;
}

const MODE_OPTIONS: ReadonlyArray<{
  value: ProblemStatementsReleaseMode;
  label: string;
}> = [
  { value: "scheduled", label: "Scheduled (Time-Based)" },
  { value: "published", label: "Published" },
  { value: "hidden", label: "Hidden" },
];

export function ProblemStatementsReleaseControl({
  mode,
  onModeChange,
  releaseAtInput,
  onReleaseAtInputChange,
  startsAtIso,
  hasDrafts,
  isDirty = false,
  saving = false,
  onSave,
}: ProblemStatementsReleaseControlProps) {
  const customReleaseIso =
    mode === "scheduled" ? fromIstDateTimeInput(releaseAtInput) : null;

  const meta = computeProblemStatementsMeta({
    mode,
    releaseAt: customReleaseIso,
    startsAt: startsAtIso,
  });

  const default48hIso = (() => {
    if (!startsAtIso) return null;
    const d = new Date(startsAtIso);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(
      d.getTime() - PROBLEM_STATEMENTS_DEFAULT_OFFSET_MS,
    ).toISOString();
  })();

  const default48hInput = toIstDateTimeInput(default48hIso);
  const effectiveInput = releaseAtInput || default48hInput;
  const isCustomTimeSet =
    Boolean(releaseAtInput) && releaseAtInput !== default48hInput;

  const formattedDefault48h = formatDateTime(default48hIso);
  const formattedEffective = formatDateTime(meta.releaseAt);

  const pillBg = meta.isReleased
    ? "var(--badge-mint)"
    : mode === "scheduled" && formattedEffective
      ? "var(--badge-butter)"
      : "var(--badge-blush)";

  const pillLabel = meta.isReleased
    ? "Live"
    : mode === "scheduled" && formattedEffective
      ? `Scheduled · ${formattedEffective}`
      : "Hidden";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold"
          style={{
            backgroundColor: pillBg,
            color: "var(--badge-ink)",
          }}
        >
          {pillLabel}
        </span>
      </div>

      <div
        role="group"
        aria-label="Problem statements release mode"
        className="flex flex-wrap gap-1.5"
      >
        {MODE_OPTIONS.map((opt) => {
          const active = mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => {
                onModeChange(opt.value);
              }}
              className={`min-h-8 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-line bg-accent text-ink-inverse"
                  : "border-line bg-subtle text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {mode === "scheduled" ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-full max-w-xs">
              <Input
                label="Custom Release Time"
                type="datetime-local"
                className="!h-10 !min-h-10"
                value={effectiveInput}
                onChange={(e) => {
                  onReleaseAtInputChange(e.target.value);
                }}
              />
            </div>
            {isCustomTimeSet ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="!h-10 !min-h-10"
                onClick={() => {
                  onReleaseAtInputChange("");
                }}
              >
                Reset to 48h default
              </Button>
            ) : null}
            {onSave ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={!isDirty || saving}
                loading={saving}
                className="!h-10 !min-h-10 disabled:border-line disabled:bg-subtle disabled:text-ink-muted disabled:opacity-100 disabled:hover:bg-subtle"
                onClick={onSave}
              >
                {saving ? "Saving…" : "Save Release"}
              </Button>
            ) : null}
          </div>
          {formattedDefault48h ? (
            <p className="text-xs text-ink-muted">
              Defaults to 48 hours before start:{" "}
              <span className="whitespace-nowrap font-medium text-ink-secondary">
                {formattedDefault48h}
              </span>
            </p>
          ) : null}
        </div>
      ) : onSave ? (
        <div className="flex justify-end pt-1">
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={!isDirty || saving}
            loading={saving}
            className="!h-10 !min-h-10 disabled:border-line disabled:bg-subtle disabled:text-ink-muted disabled:opacity-100 disabled:hover:bg-subtle"
            onClick={onSave}
          >
            {saving ? "Saving…" : "Save Release"}
          </Button>
        </div>
      ) : null}

      {hasDrafts && !meta.isReleased ? (
        <p className="text-xs font-medium text-ink-secondary">
          Drafts saved — hidden from public until release
        </p>
      ) : null}
    </div>
  );
}
