import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  Download,
  Flag,
  Mail,
  MoreHorizontal,
  StickyNote,
  XCircle,
  ZoomIn,
} from "lucide-react";
import type { PaymentStatus } from "@iot-club/shared";
import { formatDateTime } from "../../../lib/format-date";
import { getPaymentStatusDisplay } from "../../../utils/paymentStatus";
import { CopyButton } from "../../../components/ui/CopyButton";
import { useToast } from "../../../components/ui/toast-context";
import {
  Button,
  EmptyState,
  Input,
  LoadingSkeleton,
  Select,
  StatusBadge,
} from "../../../components/ui/Primitives";
import type { PaymentVerificationRow } from "./PaymentVerificationModal";

const QUEUE_PAGE_SIZE = 20;

type FilterStatus = "all" | Exclude<PaymentStatus, "not_required">;

const FILTER_OPTIONS: Array<{ value: FilterStatus; label: string }> = [
  { value: "all", label: "All" },
  { value: "pending_verification", label: "Payment Verification Pending" },
  { value: "awaiting_screenshot", label: "Payment Required" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rejected", label: "Payment Rejected" },
  { value: "flagged_hold", label: "Payment Under Review" },
];

export function PaymentVerificationQueue<T extends PaymentVerificationRow>({
  feeAmount,
  hasConfirmationLink,
  roster,
  serverQueue,
  summary,
  liveFilter = false,
  compactCard = false,
  referenceLabel = "UPI Transaction ID",
  hideDefaultFee = false,
  rosterLoading,
  actionPending,
  searchLabel = "Search UPI Transaction ID / Attendee",
  searchPlaceholder = "12-digit UPI ref, name, or email...",
  emailLabel = "Copy attendee email",
  onExportCsv,
  exportingCsv = false,
  onConfirmPayment,
  onOpenReject,
  onOpenHold,
  onResendConfirmation,
  onPreviewScreenshot,
}: {
  feeAmount?: number | undefined;
  hasConfirmationLink?: boolean | undefined;
  roster?: T[] | undefined;
  serverQueue?: {
    items: T[];
    total: number;
    page: number;
    totalPages: number;
    duplicateUtrs: string[];
  } | undefined;
  summary?: {
    pending: number;
    confirmed: number;
    flagged: number;
    totalCollected: number;
    refundDue?: number;
  } | undefined;
  liveFilter?: boolean;
  compactCard?: boolean;
  referenceLabel?: string;
  hideDefaultFee?: boolean;
  rosterLoading: boolean;
  actionPending: boolean;
  searchLabel?: string;
  searchPlaceholder?: string;
  emailLabel?: string;
  onExportCsv?: (() => void) | undefined;
  exportingCsv?: boolean;
  onConfirmPayment: (registrationId: string) => void;
  onOpenReject: (reg: T) => void;
  onOpenHold: (reg: T) => void;
  onResendConfirmation: (registrationId: string) => void;
  onPreviewScreenshot: (reg: T) => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showSuccessToast } = useToast();
  const statusFilter = (searchParams.get("status") ?? "all") as FilterStatus;
  const searchQuery = searchParams.get("q") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [draftSearch, setDraftSearch] = useState(searchQuery);
  const [draftStatus, setDraftStatus] = useState<FilterStatus>(statusFilter);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    setDraftSearch(searchQuery);
    setDraftStatus(statusFilter);
  }, [searchQuery, statusFilter]);

  const updateUrlFilters = (nextSearch: string, nextStatus: FilterStatus) => {
    const next = new URLSearchParams(searchParams);
    if (nextSearch.trim()) next.set("q", nextSearch.trim());
    else next.delete("q");
    if (nextStatus !== "all") next.set("status", nextStatus);
    else next.delete("status");
    next.delete("page");
    setSearchParams(next, { replace: true });
  };

  const paidRegistrations = useMemo(
    () =>
      (roster ?? []).filter((r) => r.paymentStatus !== "not_required"),
    [roster],
  );

  const duplicateUtrs = useMemo(() => {
    if (serverQueue) {
      return new Set(serverQueue.duplicateUtrs);
    }
    const counts = new Map<string, number>();
    for (const r of paidRegistrations) {
      if (r.utrNumber) {
        counts.set(r.utrNumber, (counts.get(r.utrNumber) ?? 0) + 1);
      }
    }
    return new Set(
      Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([utr]) => utr),
    );
  }, [paidRegistrations, serverQueue]);

  const filtered = useMemo(() => {
    if (serverQueue) return serverQueue.items;
    const q = searchQuery.trim().toLowerCase();
    const items = paidRegistrations.filter((r) => {
      if (statusFilter !== "all" && r.paymentStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (r.utrNumber ?? "").toLowerCase().includes(q) ||
        (r.displayName ?? r.user?.fullName ?? "").toLowerCase().includes(q) ||
        (r.email ?? r.user?.email ?? "").toLowerCase().includes(q)
      );
    });
    return [...items].sort((a, b) => {
      if (
        a.paymentStatus === "pending_verification" &&
        b.paymentStatus !== "pending_verification"
      ) {
        return -1;
      }
      if (
        a.paymentStatus !== "pending_verification" &&
        b.paymentStatus === "pending_verification"
      ) {
        return 1;
      }
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [paidRegistrations, statusFilter, searchQuery, serverQueue]);

  const totalPages = serverQueue
    ? Math.max(1, serverQueue.totalPages)
    : Math.max(1, Math.ceil(filtered.length / QUEUE_PAGE_SIZE));
  const currentPage = serverQueue
    ? Math.min(Math.max(1, serverQueue.page), totalPages)
    : Math.min(page, totalPages);
  const paged = serverQueue
    ? serverQueue.items
    : filtered.slice(
        (currentPage - 1) * QUEUE_PAGE_SIZE,
        currentPage * QUEUE_PAGE_SIZE,
      );
  const hasFilters = Boolean(searchQuery.trim() || statusFilter !== "all");
  const hasAnyItems = serverQueue
    ? serverQueue.total > 0 || hasFilters
    : paidRegistrations.length > 0;

  const applyFilters = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (draftSearch.trim()) next.set("q", draftSearch.trim());
    else next.delete("q");
    if (draftStatus !== "all") next.set("status", draftStatus);
    else next.delete("status");
    next.delete("page");
    setSearchParams(next);
  };

  const clearFilters = () => {
    setDraftSearch("");
    setDraftStatus("all");
    const next = new URLSearchParams(searchParams);
    next.delete("q");
    next.delete("status");
    next.delete("page");
    setSearchParams(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink-primary">
              Payment Verification Queue
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Pending verifications are sorted oldest-first.
              {!hideDefaultFee ? (
                <>
                  {" "}
                  Fee:{" "}
                  <span className="font-mono tabular-nums">
                    {feeAmount != null ? `₹${feeAmount}` : "Paid"}
                  </span>
                </>
              ) : null}
            </p>
            {hasConfirmationLink !== undefined ? (
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                {hasConfirmationLink
                  ? "Confirmation link configured — will be emailed on verification."
                  : "No confirmation link set for this event."}
              </p>
            ) : null}
          </div>
          {onExportCsv ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={exportingCsv}
              onClick={onExportCsv}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </Button>
          ) : null}
        </div>
        {summary ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-md border border-line bg-subtle px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">Pending</p>
              <p className="mt-0.5 text-base font-semibold text-[var(--kpi-warning-text)] tabular-nums">
                {summary.pending}
              </p>
            </div>
            <div className="rounded-md border border-line bg-subtle px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">
                Confirmed
              </p>
              <p className="mt-0.5 text-base font-semibold text-[var(--kpi-success-text)] tabular-nums">
                {summary.confirmed}
              </p>
            </div>
            <div className="rounded-md border border-line bg-subtle px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">Flagged</p>
              <p className="mt-0.5 text-base font-semibold text-[var(--kpi-danger-text)] tabular-nums">
                {summary.flagged}
              </p>
            </div>
            <div className="rounded-md border border-line bg-subtle px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">
                Total Collected
              </p>
              <p className="mt-0.5 text-base font-semibold text-ink-primary tabular-nums">
                ₹{summary.totalCollected}
              </p>
              {summary.refundDue && summary.refundDue > 0 ? (
                <p className="mt-0.5 text-[11px] font-medium text-[var(--kpi-danger-text)] tabular-nums">
                  ₹{summary.refundDue} refund due
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
        <form
          onSubmit={applyFilters}
          className={`grid grid-cols-1 items-end gap-3 ${
            liveFilter
              ? hasFilters
                ? "md:grid-cols-[1fr_240px_auto]"
                : "md:grid-cols-[1fr_240px]"
              : "sm:grid-cols-3"
          }`}
        >
          <Input
            label={searchLabel}
            placeholder={searchPlaceholder}
            className="!h-10 !min-h-10"
            value={draftSearch}
            onChange={(e) => {
              const val = e.target.value;
              setDraftSearch(val);
              if (liveFilter) {
                updateUrlFilters(val, draftStatus);
              }
            }}
          />
          <Select
            label="Payment Status Filter"
            className="!h-10 !min-h-10"
            value={draftStatus}
            onChange={(e) => {
              const val = e.target.value as FilterStatus;
              setDraftStatus(val);
              if (liveFilter) {
                updateUrlFilters(draftSearch, val);
              }
            }}
          >
            {FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
          {!liveFilter || hasFilters ? (
            <div className="flex items-end gap-2">
              {!liveFilter ? (
                <Button type="submit" size="sm" className="!h-10 !min-h-10">
                  Apply
                </Button>
              ) : null}
              {hasFilters ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="!h-10 !min-h-10"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          ) : null}
        </form>
      </div>

      {rosterLoading ? (
        <LoadingSkeleton rows={2} />
      ) : !hasAnyItems ? (
        <EmptyState
          title="No payment submissions yet"
          description="Submitted UPI Transaction IDs and payment screenshots will appear here once participants register."
        />
      ) : paged.length === 0 ? (
        <EmptyState
          title="No matching payment submissions"
          description="No payment submissions match your current filter."
          action={
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {paged.map((reg) => {
            const isDupUtr = Boolean(
              reg.utrNumber && duplicateUtrs.has(reg.utrNumber),
            );
            const isTeamCancelled = reg.teamStatus === "cancelled";
            const showCardFee = hideDefaultFee
              ? reg.feeAmount != null && reg.feeAmount !== feeAmount
              : feeAmount != null;
            const displayFee = reg.feeAmount ?? feeAmount;
            return (
              <div
                key={reg.id}
                className="flex flex-col gap-4 rounded-md border border-line bg-subtle p-4 lg:flex-row lg:items-start lg:justify-between"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start">
                  {reg.paymentScreenshotUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        onPreviewScreenshot(reg);
                      }}
                      className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-md border border-line bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      aria-label={`View payment screenshot for ${reg.displayName ?? reg.user?.fullName ?? reg.id}`}
                    >
                      <img
                        src={reg.paymentScreenshotUrl}
                        alt={`Receipt for ${reg.utrNumber ?? reg.id}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                      />
                      <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition-all group-hover:bg-black/35 group-hover:opacity-100">
                        <ZoomIn className="h-5 w-5" aria-hidden="true" />
                      </span>
                    </button>
                  ) : (
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-md border border-dashed border-line bg-surface px-2 text-center text-[11px] text-ink-muted">
                      No screenshot
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink-primary">
                        {reg.displayName ?? reg.user?.fullName ?? reg.userId ?? reg.id}
                      </span>
                      {(() => {
                        const display = getPaymentStatusDisplay(
                          reg.paymentStatus ?? "pending_verification",
                          {
                            utrNumber: reg.utrNumber,
                            paymentScreenshotUrl: reg.paymentScreenshotUrl,
                          },
                        );
                        return (
                          <StatusBadge tone={display.tone}>
                            {display.label}
                          </StatusBadge>
                        );
                      })()}
                      {isTeamCancelled ? (
                        <StatusBadge tone="danger">Team Cancelled</StatusBadge>
                      ) : null}
                    </div>
                    {compactCard ? (
                      <>
                        {reg.secondaryLabel || reg.email || reg.user?.email ? (
                          <p className="truncate text-xs text-ink-secondary">
                            {[
                              reg.secondaryLabel,
                              reg.email ?? reg.user?.email,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                          <span className="font-mono text-ink-primary tabular-nums">
                            UPI Ref: {reg.utrNumber ?? "N/A"}
                          </span>
                          {reg.utrNumber ? (
                            <CopyButton
                              value={reg.utrNumber}
                              label={`Copy ${referenceLabel}`}
                              onCopied={() => {
                                showSuccessToast(`${referenceLabel} copied.`);
                              }}
                            />
                          ) : null}
                          {reg.verifiedAt ? (
                            <span className="text-ink-muted tabular-nums">
                              · Reviewed {formatDateTime(reg.verifiedAt)}
                            </span>
                          ) : null}
                          {isDupUtr ? (
                            <StatusBadge tone="danger">
                              <span className="inline-flex items-center gap-1">
                                <AlertTriangle
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Duplicate {referenceLabel}
                              </span>
                            </StatusBadge>
                          ) : null}
                        </div>
                      </>
                    ) : (
                      <>
                        {reg.secondaryLabel ? (
                          <p className="text-xs text-ink-secondary">
                            {reg.secondaryLabel}
                          </p>
                        ) : null}
                        {(reg.email ?? reg.user?.email) ? (
                          <div className="flex items-center gap-1.5 text-xs text-ink-muted break-all">
                            <span>{reg.email ?? reg.user?.email}</span>
                            <CopyButton
                              value={reg.email ?? reg.user?.email ?? ""}
                              label={emailLabel}
                            />
                          </div>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="font-mono text-xs text-ink-primary tabular-nums">
                            {referenceLabel}: {reg.utrNumber ?? "N/A"}
                          </span>
                          {reg.utrNumber ? (
                            <CopyButton
                              value={reg.utrNumber}
                              label={`Copy ${referenceLabel}`}
                              onCopied={() => {
                                showSuccessToast(`${referenceLabel} copied.`);
                              }}
                            />
                          ) : null}
                          {isDupUtr ? (
                            <StatusBadge tone="danger">
                              <span className="inline-flex items-center gap-1">
                                <AlertTriangle
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Duplicate {referenceLabel}
                              </span>
                            </StatusBadge>
                          ) : null}
                        </div>
                        {reg.verifiedAt ? (
                          <p className="text-xs text-ink-muted tabular-nums">
                            Reviewed: {formatDateTime(reg.verifiedAt)}
                          </p>
                        ) : null}
                      </>
                    )}
                    {showCardFee && displayFee != null ? (
                      <p className="font-mono text-xs text-ink-secondary tabular-nums">
                        Fee: ₹{displayFee}
                      </p>
                    ) : null}
                    {reg.rejectionReason ? (
                      <p className="text-xs text-danger-text">
                        Rejection reason: {reg.rejectionReason}
                      </p>
                    ) : null}
                    {reg.adminNote ? (
                      <p className="text-xs text-ink-secondary">
                        Admin note: {reg.adminNote}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
                  {reg.paymentStatus !== "confirmed" ? (
                    <>
                      <Button
                        size="sm"
                        disabled={actionPending}
                        loading={actionPending}
                        onClick={() => {
                          onConfirmPayment(reg.id);
                        }}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {actionPending ? "Confirming…" : "Confirm"}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={actionPending}
                        onClick={() => {
                          onOpenHold(reg);
                        }}
                      >
                        {reg.paymentStatus === "flagged_hold" ? (
                          <>
                            <StickyNote
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Edit Note
                          </>
                        ) : (
                          <>
                            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                            Flag / Hold
                          </>
                        )}
                      </Button>
                      {reg.paymentStatus !== "rejected" ? (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={actionPending}
                          onClick={() => {
                            onOpenReject(reg);
                          }}
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Reject
                        </Button>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span
                        title={
                          isTeamCancelled
                            ? "Team is cancelled — confirmation email disabled"
                            : undefined
                        }
                      >
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isTeamCancelled || actionPending}
                          loading={actionPending}
                          onClick={() => {
                            onResendConfirmation(reg.id);
                          }}
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          Resend Email
                        </Button>
                      </span>
                      <div className="relative">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="More payment actions"
                          aria-expanded={openMenuId === reg.id}
                          disabled={actionPending}
                          onClick={() => {
                            setOpenMenuId((cur) =>
                              cur === reg.id ? null : reg.id,
                            );
                          }}
                        >
                          <MoreHorizontal
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                        </Button>
                        {openMenuId === reg.id ? (
                          <div
                            role="menu"
                            className="absolute right-0 z-20 mt-1 w-44 rounded-md border-[1.5px] border-line-strong bg-surface p-1 shadow-[4px_4px_0_0_var(--shadow-ink)]"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs font-medium text-ink-secondary hover:bg-subtle hover:text-ink-primary"
                              onClick={() => {
                                setOpenMenuId(null);
                                onOpenHold(reg);
                              }}
                            >
                              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                              Flag / Hold &amp; Note
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs font-medium text-danger-text hover:bg-danger-bg"
                              onClick={() => {
                                setOpenMenuId(null);
                                onOpenReject(reg);
                              }}
                            >
                              <XCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Reject Payment
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set("page", String(currentPage - 1));
                  setSearchParams(next);
                }}
              >
                Previous
              </Button>
              <span className="font-mono text-xs text-ink-secondary tabular-nums">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set("page", String(currentPage + 1));
                  setSearchParams(next);
                }}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
