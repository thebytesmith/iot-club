import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getEligibilityDisplayLabel,
  HACKATHON_STATUSES,
  type HackathonDto,
  type HackathonStatus,
} from "@iot-club/shared";
import { Calendar, MapPin, Plus, Terminal, Users } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { formatStatusLabel, statusTone } from "../../lib/status-tone";
import { buttonClasses } from "../../components/ui/button-classes";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  Select,
  StatusBadge,
} from "../../components/ui/Primitives";
import { useToast } from "../../components/ui/toast-context";
import {
  HackathonFormModal,
  type HackathonFormPayload,
} from "./components/HackathonFormModal";

function getRegistrationStateLabel(hack: HackathonDto): string {
  const now = Date.now();
  const opensMs = new Date(hack.registrationOpensAt).getTime();
  const closesMs = new Date(hack.registrationClosesAt).getTime();

  if (hack.status === "upcoming" || (!Number.isNaN(opensMs) && now < opensMs)) {
    return `Opens ${formatDateTime(hack.registrationOpensAt)}`;
  }
  if (
    hack.status === "registration_open" &&
    (Number.isNaN(closesMs) || now <= closesMs)
  ) {
    return "Open";
  }
  return "Closed";
}

export function HackathonsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showErrorToast } = useToast();
  const isStaff = user?.role === "core" || user?.role === "admin";

  const [createOpen, setCreateOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<HackathonStatus | "">("");

  const visibleStatuses = isStaff
    ? HACKATHON_STATUSES
    : HACKATHON_STATUSES.filter(
        (s) => s !== "draft" && s !== "cancelled" && s !== "archived",
      );

  const hackathonsQuery = useQuery({
    queryKey: ["hackathons"],
    queryFn: async () => (await apiRequest<HackathonDto[]>("/hackathons")).data,
  });

  const filteredHackathons = (hackathonsQuery.data ?? []).filter((hack) =>
    statusFilter ? hack.status === statusFilter : true,
  );

  const createMutation = useMutation({
    mutationFn: async ({
      payload,
      pendingQrFile,
      pendingBannerFile,
    }: {
      payload: HackathonFormPayload;
      pendingQrFile?: File | null | undefined;
      pendingBannerFile?: File | null | undefined;
    }) => {
      const res = await apiRequest<HackathonDto>("/hackathons", {
        method: "POST",
        body: payload,
      });
      if (pendingBannerFile) {
        const bannerForm = new FormData();
        bannerForm.append("banner", pendingBannerFile);
        await apiRequest<HackathonDto>(`/hackathons/${res.data.id}/banner`, {
          method: "POST",
          body: bannerForm,
          isFormData: true,
        });
      }
      if (pendingQrFile && res.data.requiresPayment) {
        const formData = new FormData();
        formData.append("qr", pendingQrFile);
        await apiRequest<HackathonDto>(`/hackathons/${res.data.id}/payment-qr`, {
          method: "POST",
          body: formData,
          isFormData: true,
        });
      }
      return res;
    },
    onSuccess: () => {
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["hackathons"] });
    },
    onError: (err) => {
      showErrorToast(err, "Failed to create hackathon.");
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Hackathons
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Team sprints, prototype submissions, and rubric-scored judging.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-48">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as HackathonStatus | "");
              }}
            >
              <option value="">All statuses</option>
              {visibleStatuses.map((s) => (
                <option key={s} value={s}>
                  {formatStatusLabel(s)}
                </option>
              ))}
            </Select>
          </div>
          {isStaff ? (
            <Button
              onClick={() => {
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Hackathon
            </Button>
          ) : null}
        </div>
      </div>

      {hackathonsQuery.isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : hackathonsQuery.isError ? (
        <ErrorBanner
          message={
            hackathonsQuery.error instanceof ApiClientError
              ? hackathonsQuery.error.message
              : "Failed to load hackathons."
          }
          onRetry={() => {
            void hackathonsQuery.refetch();
          }}
        />
      ) : filteredHackathons.length === 0 ? (
        <EmptyState
          variant="card"
          icon={Terminal}
          title="No hackathons scheduled"
          description="Upcoming and active club hackathons will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredHackathons.map((hack) => (
            <Card
              key={hack.id}
              tier="interactive"
              className="flex h-full flex-col justify-between gap-4 hover:border-line-strong"
            >
              <div className="space-y-3">
                {hack.banner?.url ? (
                  <img
                    src={hack.banner.url}
                    alt={hack.banner.alt || hack.title}
                    loading="lazy"
                    className="block aspect-video w-full rounded-md border border-line object-cover"
                  />
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={statusTone(hack.status)}>
                    {formatStatusLabel(hack.status)}
                  </StatusBadge>
                  <StatusBadge
                    tone={
                      hack.eligibility === "open" ? "success" : "info"
                    }
                  >
                    {getEligibilityDisplayLabel(hack)}
                  </StatusBadge>
                  {hack.requiresPayment && hack.feeAmount != null ? (
                    <StatusBadge tone="accent">
                      <span className="tabular-nums">₹{hack.feeAmount}</span>
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">Free Entry</StatusBadge>
                  )}
                </div>

                <div>
                  <h2 className="text-lg font-semibold text-ink-primary">
                    <Link
                      to={`/dashboard/hackathons/${hack.id}`}
                      className="hover:text-accent-text hover:underline"
                    >
                      {hack.title}
                    </Link>
                  </h2>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-secondary">
                    {hack.description}
                  </p>
                </div>
              </div>

              <div className="mt-auto space-y-2 border-t border-line pt-3 text-xs text-ink-secondary">
                <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span className="flex items-center gap-2">
                    <Calendar
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="whitespace-nowrap">
                      {formatDateTime(hack.startsAt)}
                    </span>
                  </span>
                  {hack.status === "registration_open" ? (
                    <span className="whitespace-nowrap text-ink-muted">
                      Reg. closes {formatDateTime(hack.registrationClosesAt)}
                    </span>
                  ) : hack.status === "upcoming" ? (
                    <span className="whitespace-nowrap text-ink-muted">
                      {getRegistrationStateLabel(hack)}
                    </span>
                  ) : null}
                </div>

                {hack.venue ? (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{hack.venue}</span>
                  </div>
                ) : null}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {hack.minTeamSize}&ndash;{hack.maxTeamSize} members / team
                    </span>
                  </span>
                  <Link
                    to={`/dashboard/hackathons/${hack.id}`}
                    className={`${buttonClasses({
                      variant: "secondary",
                      size: "sm",
                    })} shrink-0 whitespace-nowrap`}
                  >
                    More Details
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <HackathonFormModal
        open={createOpen}
        mode="create"
        submitting={createMutation.isPending}
        error={null}
        onClose={() => {
          setCreateOpen(false);
        }}
        onSubmit={(payload, pendingQrFile, pendingBannerFile) => {
          createMutation.mutate({ payload, pendingQrFile, pendingBannerFile });
        }}
      />
    </div>
  );
}
