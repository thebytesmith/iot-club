import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  Flag,
  Mail,
  XCircle,
} from "lucide-react";
import type { PaymentStatus } from "@iot-club/shared";
import { formatDateTime } from "../../../lib/format-date";
import { statusTone } from "../../../lib/status-tone";
import { CopyButton } from "../../../components/ui/CopyButton";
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
  { value: "pending_verification", label: "Pending Verification" },
  { value: "awaiting_screenshot", label: "Awaiting Screenshot" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rejected", label: "Rejected" },
  { value: "flagged_hold", label: "Flagged / Hold" },
];

export function PaymentVerificationQueue<T extends PaymentVerificationRow>({
  feeAmount,
  roster,
  serverQueue,
  rosterLoading,
  actionPending,
  searchLabel = "Search UPI Reference Number / Attendee",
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
  roster?: T[] | undefined;
  serverQueue?: {
    items: T[];
    total: number;
    page: number;
    totalPages: number;
    duplicateUtrs: string[];
  } | undefined;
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
  const statusFilter = (searchParams.get("status") ?? "all") as FilterStatus;
  const searchQuery = searchParams.get("q") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [draftSearch, setDraftSearch] = useState(searchQuery);
  const [draftStatus, setDraftStatus] = useState<FilterStatus>(statusFilter);

  useEffect(() => {
    setDraftSearch(searchQuery);
    setDraftStatus(statusFilter);
  }, [searchQuery, statusFilter]);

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
    <div className="space-y-4 border-t border-line pt-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink-primary">
              Payment Verification Queue
            </h3>
            <p className="text-xs text-ink-muted">
              Pending verifications are sorted oldest-first. Fee:{" "}
              <span className="font-mono tabular-nums">
                {feeAmount != null ? `₹${feeAmount}` : "Paid"}
              </span>
            </p>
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
        <form
          onSubmit={applyFilters}
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <Input
            label={searchLabel}
            placeholder={searchPlaceholder}
            value={draftSearch}
            onChange={(e) => {
              setDraftSearch(e.target.value);
            }}
          />
          <Select
            label="Payment Status Filter"
            value={draftStatus}
            onChange={(e) => {
              setDraftStatus(e.target.value as FilterStatus);
            }}
          >
            {FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
          <div className="flex items-end gap-2">
            <Button type="submit" size="sm">
              Apply
            </Button>
            {hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </form>
      </div>

      {rosterLoading ? (
        <LoadingSkeleton rows={2} />
      ) : !hasAnyItems ? (
        <EmptyState
          title="No payment submissions yet"
          description="Submitted UPI Reference Numbers and payment screenshots will appear here once participants register."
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
            return (
              <div
                key={reg.id}
                className="flex flex-col gap-4 rounded-md border border-line bg-subtle p-4 lg:flex-row lg:items-start lg:justify-between"
              >
                <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink-primary">
                        {reg.displayName ?? reg.user?.fullName ?? reg.userId ?? reg.id}
                      </span>
                      <StatusBadge
                        tone={statusTone(reg.paymentStatus ?? "pending_verification")}
                      >
                        {(reg.paymentStatus ?? "pending_verification").replace(/_/g, " ")}
                      </StatusBadge>
                    </div>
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
                        UPI Reference Number: {reg.utrNumber ?? "N/A"}
                      </span>
                      {reg.utrNumber ? (
                        <CopyButton
                          value={reg.utrNumber}
                          label="Copy UPI Reference Number"
                        />
                      ) : null}
                      {isDupUtr ? (
                        <StatusBadge tone="danger">
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            Duplicate UPI Reference Number
                          </span>
                        </StatusBadge>
                      ) : null}
                    </div>
                    {feeAmount != null ? (
                      <p className="font-mono text-xs text-ink-secondary tabular-nums">
                        Fee: ₹{feeAmount}
                      </p>
                    ) : null}
                    {reg.verifiedAt ? (
                      <p className="text-xs text-ink-muted tabular-nums">
                        Reviewed: {formatDateTime(reg.verifiedAt)}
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

                  <div className="flex items-start gap-3">
                    {reg.paymentScreenshotUrl ? (
                      <button
                        type="button"
                        onClick={() => {
                          onPreviewScreenshot(reg);
                        }}
                        className="group relative shrink-0 overflow-hidden rounded-md border border-line bg-surface"
                        aria-label={`Expand payment screenshot for ${reg.displayName ?? reg.user?.fullName ?? reg.id}`}
                      >
                        <img
                          src={reg.paymentScreenshotUrl}
                          alt={`Receipt for ${reg.utrNumber ?? reg.id}`}
                          loading="lazy"
                          className="h-24 w-24 object-cover"
                        />
                        <span className="flex items-center justify-center gap-1 border-t border-line bg-surface px-2 py-1 text-xs font-medium text-ink-primary">
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          Expand
                        </span>
                      </button>
                    ) : (
                      <span className="text-xs text-ink-muted">
                        No screenshot attached
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  {reg.paymentStatus !== "confirmed" ? (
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
                  ) : null}
                  {reg.paymentStatus !== "flagged_hold" &&
                  reg.paymentStatus !== "confirmed" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={actionPending}
                      onClick={() => {
                        onOpenHold(reg);
                      }}
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      Flag / Hold
                    </Button>
                  ) : null}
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
                  {reg.paymentStatus === "confirmed" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={actionPending}
                      onClick={() => {
                        onResendConfirmation(reg.id);
                      }}
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      Resend Email
                    </Button>
                  ) : null}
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
