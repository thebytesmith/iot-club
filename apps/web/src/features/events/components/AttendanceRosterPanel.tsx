import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { Check, Download, UserPlus, XCircle } from "lucide-react";
import type { EventRegistrationDto } from "@iot-club/shared";
import { buildCsvFilename, neutralizeCsvCell } from "../../../lib/csv-export";
import { statusTone } from "../../../lib/status-tone";
import {
  MemberSearchPicker,
  type MemberPickerOption,
} from "../../../components/ui/MemberSearchPicker";
import {
  Button,
  EmptyState,
  Input,
  LoadingSkeleton,
  Select,
  StatusBadge,
} from "../../../components/ui/Primitives";

const ROSTER_PAGE_SIZE = 20;

export function AttendanceRosterPanel({
  eventSlug,
  walkInUserId,
  setWalkInUserId,
  walkInPending,
  onWalkIn,
  onCsvExport,
  roster,
  rosterLoading,
  presentUserIds,
  markingAttendance,
  onMarkPresent,
  onOpenRevoke,
}: {
  eventSlug: string;
  walkInUserId: string;
  setWalkInUserId: (id: string) => void;
  walkInPending: boolean;
  onWalkIn: (userId: string) => void;
  onCsvExport: () => void;
  roster: EventRegistrationDto[] | undefined;
  rosterLoading: boolean;
  presentUserIds: Set<string>;
  markingAttendance: boolean;
  onMarkPresent: (userId: string) => void;
  onOpenRevoke: (target: { userId: string; name: string }) => void;
}) {
  const [selectedWalkIn, setSelectedWalkIn] =
    useState<MemberPickerOption | null>(null);
  const [draftQuery, setDraftQuery] = useState("");
  const [draftStatus, setDraftStatus] = useState("all");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [appliedStatus, setAppliedStatus] = useState("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!walkInUserId) {
      setSelectedWalkIn(null);
    }
  }, [walkInUserId]);

  const hasActiveFilters = Boolean(
    appliedQuery.trim() || appliedStatus !== "all",
  );

  const filteredRoster = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    return (roster ?? []).filter((reg) => {
      const isPresent = presentUserIds.has(reg.userId);
      if (appliedStatus === "present" && !isPresent) return false;
      if (appliedStatus === "unmarked" && isPresent) return false;
      if (
        appliedStatus !== "all" &&
        appliedStatus !== "present" &&
        appliedStatus !== "unmarked" &&
        reg.status !== appliedStatus
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (reg.user?.fullName ?? "").toLowerCase().includes(q) ||
        (reg.user?.email ?? "").toLowerCase().includes(q) ||
        reg.userId.toLowerCase().includes(q)
      );
    });
  }, [roster, appliedQuery, appliedStatus, presentUserIds]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredRoster.length / ROSTER_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const pagedRoster = useMemo(
    () =>
      filteredRoster.slice(
        (safePage - 1) * ROSTER_PAGE_SIZE,
        safePage * ROSTER_PAGE_SIZE,
      ),
    [filteredRoster, safePage],
  );

  const handleApplyFilters = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAppliedQuery(draftQuery);
    setAppliedStatus(draftStatus);
    setPage(1);
  };

  const handleClearFilters = () => {
    setDraftQuery("");
    setDraftStatus("all");
    setAppliedQuery("");
    setAppliedStatus("all");
    setPage(1);
  };

  const handleExportClick = () => {
    if (!hasActiveFilters) {
      onCsvExport();
      return;
    }
    const headers = ["Name", "Email", "Registration Status", "Attendance"];
    const lines = [
      headers.map((h) => neutralizeCsvCell(h)).join(","),
      ...filteredRoster.map((reg) =>
        [
          reg.user?.fullName ?? reg.userId,
          reg.user?.email ?? "",
          reg.status,
          presentUserIds.has(reg.userId) ? "present" : "unmarked",
        ]
          .map((cell) => neutralizeCsvCell(cell))
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = buildCsvFilename(
      eventSlug,
      appliedStatus !== "all" ? appliedStatus : "filtered",
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="flex flex-col gap-3 rounded-md border border-line bg-subtle p-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <MemberSearchPicker
            mode="single"
            source="directory"
            allowedRoles={["member", "core"]}
            label="Walk-in Check-In (Member)"
            selected={selectedWalkIn ? [selectedWalkIn] : []}
            onChange={(next) => {
              const picked = next[0] ?? null;
              setSelectedWalkIn(picked);
              setWalkInUserId(picked?.id ?? "");
            }}
          />
        </div>
        <Button
          disabled={!walkInUserId}
          loading={walkInPending}
          onClick={() => {
            if (walkInUserId) onWalkIn(walkInUserId);
          }}
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Add Walk-In &amp; Mark Present
        </Button>
        <Button variant="secondary" onClick={handleExportClick}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {hasActiveFilters ? "Export CSV (Filtered)" : "Export CSV (All)"}
        </Button>
      </div>

      <form
        onSubmit={handleApplyFilters}
        className="grid grid-cols-1 gap-3 rounded-md border border-line bg-surface p-3 sm:grid-cols-3"
      >
        <Input
          label="Search Roster"
          placeholder="Name or email..."
          value={draftQuery}
          onChange={(e) => {
            setDraftQuery(e.target.value);
          }}
        />
        <Select
          label="Roster Status"
          value={draftStatus}
          onChange={(e) => {
            setDraftStatus(e.target.value);
          }}
        >
          <option value="all">All</option>
          <option value="confirmed">Confirmed</option>
          <option value="waitlisted">Waitlisted</option>
          <option value="cancelled">Cancelled</option>
          <option value="present">Present</option>
          <option value="unmarked">Unmarked</option>
        </Select>
        <div className="flex items-end gap-2">
          <Button type="submit" size="sm">
            Apply
          </Button>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleClearFilters}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      </form>

      <div>
        <h3 className="mb-3 text-sm font-semibold text-ink-primary">
          Participant &amp; Attendance Roster
        </h3>
        {rosterLoading ? (
          <LoadingSkeleton rows={2} />
        ) : !roster || roster.length === 0 ? (
          <EmptyState
            title="No registrations yet"
            description="Registered and waitlisted participants will appear here."
          />
        ) : filteredRoster.length === 0 ? (
          <EmptyState
            title="No matching participants"
            description="Try adjusting your search or status filter."
            action={
              <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2 md:hidden">
              {pagedRoster.map((reg) => {
                const isPresent = presentUserIds.has(reg.userId);
                return (
                  <div
                    key={reg.id}
                    className="space-y-2 rounded-md border border-line bg-surface p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-ink-primary">
                          {reg.user?.fullName ?? reg.userId}
                        </div>
                        <div className="truncate text-xs text-ink-muted">
                          {reg.user?.email}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge tone={statusTone(reg.status)}>
                          {reg.status}
                        </StatusBadge>
                        {isPresent ? (
                          <StatusBadge tone="success">present</StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral">unmarked</StatusBadge>
                        )}
                      </div>
                    </div>
                    {reg.status === "confirmed" ? (
                      <div className="flex justify-end">
                        {isPresent ? (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => {
                              onOpenRevoke({
                                userId: reg.userId,
                                name: reg.user?.fullName ?? reg.userId,
                              });
                            }}
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            Revoke
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            loading={markingAttendance}
                            onClick={() => {
                              onMarkPresent(reg.userId);
                            }}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            Mark Present
                          </Button>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto rounded-md border border-line md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-subtle text-xs font-semibold uppercase text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Registration</th>
                    <th className="px-4 py-3">Attendance</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pagedRoster.map((reg) => {
                  const isPresent = presentUserIds.has(reg.userId);
                  return (
                    <tr key={reg.id} className="hover:bg-subtle/60">
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink-primary">
                          {reg.user?.fullName ?? reg.userId}
                        </div>
                        <div className="text-xs text-ink-muted">
                          {reg.user?.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={statusTone(reg.status)}>
                          {reg.status}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        {isPresent ? (
                          <StatusBadge tone="success">present</StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral">unmarked</StatusBadge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {reg.status === "confirmed" ? (
                            isPresent ? (
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => {
                                  onOpenRevoke({
                                    userId: reg.userId,
                                    name: reg.user?.fullName ?? reg.userId,
                                  });
                                }}
                              >
                                <XCircle
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                Revoke
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                loading={markingAttendance}
                                onClick={() => {
                                  onMarkPresent(reg.userId);
                                }}
                              >
                                <Check
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                Mark Present
                              </Button>
                            )
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                </tbody>
              </table>
            </div>
            {totalPages > 1 ? (
              <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary tabular-nums">
                <span>
                  Page {safePage} of {totalPages} ({filteredRoster.length} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
