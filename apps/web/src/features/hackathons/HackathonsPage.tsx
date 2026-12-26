import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { HackathonDto } from "@iot-club/shared";
import { Calendar, MapPin, Plus, Terminal } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { buttonClasses } from "../../components/ui/button-classes";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";
import { useToast } from "../../components/ui/toast-context";
import {
  HackathonFormModal,
  type HackathonFormPayload,
} from "./components/HackathonFormModal";

export function HackathonsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showErrorToast } = useToast();
  const isStaff = user?.role === "core" || user?.role === "admin";

  const [createOpen, setCreateOpen] = useState(false);

  const hackathonsQuery = useQuery({
    queryKey: ["hackathons"],
    queryFn: async () => (await apiRequest<HackathonDto[]>("/hackathons")).data,
  });

  const createMutation = useMutation({
    mutationFn: async ({
      payload,
      pendingQrFile,
    }: {
      payload: HackathonFormPayload;
      pendingQrFile?: File | null | undefined;
    }) => {
      const res = await apiRequest<HackathonDto>("/hackathons", {
        method: "POST",
        body: payload,
      });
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Hackathons
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Team sprints, prototype submissions, and rubric-scored judging.
          </p>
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
      ) : !hackathonsQuery.data || hackathonsQuery.data.length === 0 ? (
        <EmptyState
          title="No hackathons scheduled"
          description="Upcoming and active club hackathons will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {hackathonsQuery.data.map((hack) => (
            <Card key={hack.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge tone="accent">
                    {hack.status.replace(/_/g, " ")}
                  </StatusBadge>
                  <Terminal
                    className="h-4 w-4 text-ink-muted"
                    aria-hidden="true"
                  />
                </div>
                <h2 className="text-lg font-semibold text-ink-primary">
                  <Link
                    to={`/dashboard/hackathons/${hack.id}`}
                    className="hover:text-accent-text hover:underline"
                  >
                    {hack.title}
                  </Link>
                </h2>
                <p className="line-clamp-2 text-sm text-ink-secondary">
                  {hack.description}
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-ink-secondary">
                <span className="flex items-center gap-1.5 tabular-nums">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  {formatDateTime(hack.startsAt)} &middot; Team{" "}
                  {hack.minTeamSize}&ndash;{hack.maxTeamSize}
                </span>
                {hack.venue ? (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {hack.venue}
                  </span>
                ) : null}
                <Link
                  to={`/dashboard/hackathons/${hack.id}`}
                  className={buttonClasses({
                    variant: "secondary",
                    size: "sm",
                  })}
                >
                  More Details
                </Link>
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
        onSubmit={(payload, pendingQrFile) => {
          createMutation.mutate({ payload, pendingQrFile });
        }}
      />
    </div>
  );
}
