import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DATE_RANGE_PRESETS,
  type BadgeDto,
  type DateRangePreset,
  type LeaderboardEntryDto,
  type PointTransactionDto,
  type UserBadgeDto,
} from "@iot-club/shared";
import { Award, Download, History, Plus } from "lucide-react";
import {
  apiRequest,
  downloadCsvFile,
  toApiErrorState,
  type ApiErrorState,
} from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";
import { LeaderboardTable } from "./components/LeaderboardTable";
import { PointsAdjustmentModal } from "./components/PointsAdjustmentModal";
import {
  AwardBadgeModal,
  CreateBadgeModal,
} from "./components/BadgeCatalogModal";

const RANGE_LABELS: Record<DateRangePreset, string> = {
  this_semester: "This Semester",
  this_year: "This Year",
  all_time: "All Time",
};

export function PointsLeaderboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === "core" || user?.role === "admin";

  const [range, setRange] = useState<DateRangePreset>("all_time");
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportError, setExportError] = useState<ApiErrorState | null>(null);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [badgeOpen, setBadgeOpen] = useState(false);
  const [awardOpen, setAwardOpen] = useState(false);
  const [modalError, setModalError] = useState<ApiErrorState | null>(null);

  const [targetUserId, setTargetUserId] = useState("");
  const [delta, setDelta] = useState("10");
  const [reason, setReason] = useState("");

  const [badgeSlug, setBadgeSlug] = useState("");
  const [badgeName, setBadgeName] = useState("");
  const [badgeDesc, setBadgeDesc] = useState("");
  const [badgePoints, setBadgePoints] = useState("25");
  const [badgeCriteria, setBadgeCriteria] = useState("");

  const [awardBadgeId, setAwardBadgeId] = useState("");
  const [awardReason, setAwardReason] = useState("");

  const leaderboardQuery = useQuery({
    queryKey: ["points", "leaderboard", range],
    queryFn: async () =>
      (
        await apiRequest<{ entries: LeaderboardEntryDto[] }>(
          `/points/leaderboard?range=${range}&limit=25`,
        )
      ).data,
    enabled: Boolean(user),
  });

  const myPointsQuery = useQuery({
    queryKey: ["points", "me"],
    queryFn: async () =>
      (
        await apiRequest<{
          totalPoints: number;
          eventsAttended: number;
          transactions: PointTransactionDto[];
        }>("/points/me")
      ).data,
    enabled: Boolean(user) && !isStaff,
  });

  const badgesQuery = useQuery({
    queryKey: ["badges", "catalog"],
    queryFn: async () => (await apiRequest<BadgeDto[]>("/badges")).data,
    enabled: Boolean(user),
  });

  const myBadgesQuery = useQuery({
    queryKey: ["badges", "me"],
    queryFn: async () => (await apiRequest<UserBadgeDto[]>("/badges/me")).data,
    enabled: Boolean(user) && !isStaff,
  });

  const onMutationError = (err: unknown) => {
    setModalError(toApiErrorState(err, "Action failed."));
  };

  const adjustMutation = useMutation({
    mutationFn: () =>
      apiRequest("/points/adjust", {
        method: "POST",
        body: {
          userId: targetUserId,
          delta: Number(delta),
          reason,
        },
      }),
    onSuccess: () => {
      setAdjustOpen(false);
      setModalError(null);
      setReason("");
      void queryClient.invalidateQueries({ queryKey: ["points"] });
    },
    onError: onMutationError,
  });

  const createBadgeMutation = useMutation({
    mutationFn: () =>
      apiRequest("/badges", {
        method: "POST",
        body: {
          slug: badgeSlug,
          name: badgeName,
          description: badgeDesc,
          bonusPoints: Number(badgePoints),
          criteriaSummary: badgeCriteria,
        },
      }),
    onSuccess: () => {
      setBadgeOpen(false);
      setModalError(null);
      setBadgeSlug("");
      setBadgeName("");
      setBadgeDesc("");
      setBadgeCriteria("");
      void queryClient.invalidateQueries({ queryKey: ["badges"] });
    },
    onError: onMutationError,
  });

  const awardBadgeMutation = useMutation({
    mutationFn: () =>
      apiRequest("/badges/award", {
        method: "POST",
        body: {
          userId: targetUserId,
          badgeId: awardBadgeId,
          reason: awardReason,
        },
      }),
    onSuccess: () => {
      setAwardOpen(false);
      setModalError(null);
      setAwardReason("");
      void queryClient.invalidateQueries({ queryKey: ["points"] });
      void queryClient.invalidateQueries({ queryKey: ["badges"] });
    },
    onError: onMutationError,
  });

  const handleExportCsv = async () => {
    setExportError(null);
    setExportingCsv(true);
    try {
      await downloadCsvFile(
        `/leaderboard/export?range=${encodeURIComponent(range)}`,
        `leaderboard-${range}.csv`,
      );
    } catch (err) {
      setExportError(toApiErrorState(err, "Failed to export leaderboard CSV."));
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Points, Badges &amp; Leaderboard
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Track your points, earned badges, and club standings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="points-time-range"
            className="whitespace-nowrap text-sm font-medium text-ink-secondary"
          >
            Time Range
          </label>
          <select
            id="points-time-range"
            value={range}
            onChange={(e) => {
              setRange(e.target.value as DateRangePreset);
            }}
            className="dash-select ui-select min-h-10 rounded-md border border-line bg-surface px-3 py-1.5 text-sm text-ink-primary transition-colors duration-150 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          >
            {DATE_RANGE_PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {RANGE_LABELS[preset]}
              </option>
            ))}
          </select>
          {isStaff ? (
            <>
            <Button
              variant="secondary"
              size="sm"
              loading={exportingCsv}
              onClick={() => {
                void handleExportCsv();
              }}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setModalError(null);
                setBadgeOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Badge
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setModalError(null);
                setAwardOpen(true);
              }}
            >
              <Award className="h-4 w-4" aria-hidden="true" />
              Award Badge
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setModalError(null);
                setAdjustOpen(true);
              }}
            >
              Adjust Points
            </Button>
            </>
          ) : null}
        </div>
      </div>

      {exportError ? (
        <ErrorBanner
          message={exportError.message}
          requestId={exportError.requestId}
        />
      ) : null}

      <div
        className={
          isStaff
            ? "grid grid-cols-1 gap-6"
            : "grid grid-cols-1 gap-6 lg:grid-cols-3"
        }
      >
        <LeaderboardTable
          entries={leaderboardQuery.data?.entries}
          isLoading={leaderboardQuery.isLoading}
          isError={leaderboardQuery.isError}
          error={leaderboardQuery.error}
          onRetry={() => {
            void leaderboardQuery.refetch();
          }}
        />

        {!isStaff ? (
          <Card className="flex flex-col space-y-4">
            <div className="flex items-center gap-2">
              <Award
                className="h-5 w-5 text-accent-text"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-ink-primary">
                My Badges
              </h2>
            </div>
            {myBadgesQuery.isLoading ? (
              <LoadingSkeleton rows={2} />
            ) : !myBadgesQuery.data || myBadgesQuery.data.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No badges earned"
                description="Earned achievement badges will appear here."
              />
            ) : (
              <div className="space-y-3">
                {myBadgesQuery.data.map((ub) => (
                  <div
                    key={ub.id}
                    className="rounded-md border border-line bg-subtle p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink-primary">
                        {ub.badge?.name ?? ub.badgeId}
                      </span>
                      {ub.badge && ub.badge.bonusPoints > 0 ? (
                        <StatusBadge tone="accent">
                          <span className="normal-case tabular-nums">
                            +{ub.badge.bonusPoints} pts
                          </span>
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {ub.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ) : null}
      </div>

      {!isStaff ? (
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History
                className="h-5 w-5 text-accent-text"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-ink-primary">
                My Point Ledger
              </h2>
            </div>
            {myPointsQuery.data ? (
              <div className="flex items-center gap-3 text-xs text-ink-secondary tabular-nums">
                <span>
                  Total:{" "}
                  <strong className="font-semibold text-ink-primary">
                    {myPointsQuery.data.totalPoints} pts
                  </strong>
                </span>
                <span>
                  Events Attended:{" "}
                  <strong className="font-semibold text-ink-primary">
                    {myPointsQuery.data.eventsAttended}
                  </strong>
                </span>
              </div>
            ) : null}
          </div>
          {myPointsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : !myPointsQuery.data ||
            myPointsQuery.data.transactions.length === 0 ? (
            <EmptyState
              icon={History}
              title="No point transactions yet"
              description="Your point history and event awards will appear here."
            />
          ) : (
            <div className="divide-y divide-black/15 dark:divide-white/15">
              {myPointsQuery.data.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium text-ink-primary">
                      {tx.reason}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {tx.sourceType.replace(/_/g, " ")} &middot;{" "}
                      {formatDateTime(tx.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      tx.delta >= 0 ? "text-success-text" : "text-danger-text"
                    }`}
                  >
                    {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      <PointsAdjustmentModal
        open={adjustOpen}
        modalError={modalError}
        currentUserId={user?.id}
        currentUserRole={user?.role}
        targetUserId={targetUserId}
        setTargetUserId={setTargetUserId}
        delta={delta}
        setDelta={setDelta}
        reason={reason}
        setReason={setReason}
        pending={adjustMutation.isPending}
        onClose={() => {
          setAdjustOpen(false);
        }}
        onSubmit={() => {
          adjustMutation.mutate();
        }}
      />

      <CreateBadgeModal
        open={badgeOpen}
        modalError={modalError}
        badgeSlug={badgeSlug}
        setBadgeSlug={setBadgeSlug}
        badgeName={badgeName}
        setBadgeName={setBadgeName}
        badgeDesc={badgeDesc}
        setBadgeDesc={setBadgeDesc}
        badgePoints={badgePoints}
        setBadgePoints={setBadgePoints}
        badgeCriteria={badgeCriteria}
        setBadgeCriteria={setBadgeCriteria}
        pending={createBadgeMutation.isPending}
        onClose={() => {
          setBadgeOpen(false);
        }}
        onSubmit={() => {
          createBadgeMutation.mutate();
        }}
      />

      <AwardBadgeModal
        open={awardOpen}
        modalError={modalError}
        currentUserId={user?.id}
        badges={badgesQuery.data ?? []}
        targetUserId={targetUserId}
        setTargetUserId={setTargetUserId}
        awardBadgeId={awardBadgeId}
        setAwardBadgeId={setAwardBadgeId}
        awardReason={awardReason}
        setAwardReason={setAwardReason}
        pending={awardBadgeMutation.isPending}
        onClose={() => {
          setAwardOpen(false);
        }}
        onSubmit={() => {
          awardBadgeMutation.mutate();
        }}
      />
    </div>
  );
}
