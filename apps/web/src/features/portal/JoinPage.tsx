import { useQuery } from "@tanstack/react-query";
import type { HomePageResponseDto } from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { MembershipApplicationView } from "./PortalJoinSection";
import { PublicPortalShell } from "./PublicPortalShell";

export function JoinPage() {
  const homeQuery = useQuery({
    queryKey: ["home-config"],
    queryFn: async () => {
      const res = await apiRequest<HomePageResponseDto>("/home-config");
      return res.data;
    },
  });

  return (
    <PublicPortalShell
      activeRoute="join"
      eyebrow="CLUB APPLICATION"
      title={homeQuery.data?.config.joinSection.title ?? "Apply to Join"}
      subtitle={
        homeQuery.data?.config.joinSection.subtitle ??
        "Submit your membership application, choose your club track, and create your account after approval."
      }
      heroTone="blue"
    >
      {homeQuery.isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : homeQuery.isError || !homeQuery.data ? (
        <ErrorBanner
          message={
            homeQuery.error instanceof ApiClientError
              ? homeQuery.error.message
              : "Failed to load membership application configuration."
          }
          requestId={
            homeQuery.error instanceof ApiClientError
              ? homeQuery.error.requestId
              : undefined
          }
          onRetry={() => {
            void homeQuery.refetch();
          }}
        />
      ) : (
        <MembershipApplicationView
          joinSection={homeQuery.data.config.joinSection}
        />
      )}
    </PublicPortalShell>
  );
}
