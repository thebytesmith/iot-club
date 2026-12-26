import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UserPublicDto, UserRole } from "@iot-club/shared";
import { AuthContext, type AuthState } from "../../lib/auth-store";
import { ProfilePage } from "./ProfilePage";

function makeProfileUser(role: UserRole, withAvatar = false): UserPublicDto {
  return {
    id: `u-${role}`,
    fullName: "Neha Verma",
    email: `${role}@example.com`,
    enrollmentNumber: "DE2502030",
    department: "School of Instrumentation",
    yearOfStudy: 2,
    graduationYear: 2028,
    bio: "Embedded developer",
    ...(withAvatar
      ? { avatar: { url: "https://example.com/avatar.png", publicId: "av-1" } }
      : {}),
    role,
    status: "active",
    createdAt: "2026-07-01T00:00:00Z",
    updatedAt: "2026-07-01T00:00:00Z",
  };
}

function ProfileHarness({ initialUser }: { initialUser: UserPublicDto }) {
  const [user, setUser] = useState<UserPublicDto | null>(initialUser);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthState = {
    user,
    isBootstrapping: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    setUser,
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <ProfilePage />
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("ProfilePage permissions and Save Profile dirty-state guard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("hides avatar upload/change/remove controls for participant role", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: { requestId: "req-sess-1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <ProfileHarness initialUser={makeProfileUser("participant", false)} />,
    );

    expect(screen.queryByText(/upload avatar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/change avatar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/remove avatar/i)).not.toBeInTheDocument();
    expect(screen.getByText("NV")).toBeInTheDocument();
  });

  it("shows avatar controls for member role", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: { requestId: "req-sess-2" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<ProfileHarness initialUser={makeProfileUser("member", true)} />);

    expect(screen.getByText(/change avatar/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /remove avatar/i }),
    ).toBeInTheDocument();
  });

  it("disables Save Profile initially, ignores whitespace-only edits, enables on real edits, re-disables on revert, and re-disables after save", async () => {
    const user = userEvent.setup();
    const initialUser = makeProfileUser("member", false);
    const updatedUser: UserPublicDto = {
      ...initialUser,
      department: "Electronics",
    };

    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/users/me/sessions")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [],
              meta: { requestId: "req-s" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/users/me") && init?.method === "PATCH") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: updatedUser,
              meta: { requestId: "req-patch" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });

    render(<ProfileHarness initialUser={initialUser} />);

    const saveBtn = screen.getByRole("button", { name: /save profile/i });
    expect(saveBtn).toBeDisabled();

    // Whitespace-only edit keeps Save Profile disabled
    const deptInput = screen.getByLabelText(/department/i);
    await user.type(deptInput, "   ");
    expect(saveBtn).toBeDisabled();

    // Real edit enables Save Profile
    await user.clear(deptInput);
    await user.type(deptInput, "Electronics");
    expect(saveBtn).toBeEnabled();

    // Reverting back to original value disables Save Profile again
    await user.clear(deptInput);
    await user.type(deptInput, "School of Instrumentation");
    expect(saveBtn).toBeDisabled();

    // Real edit + submit saves and re-disables Save Profile
    await user.clear(deptInput);
    await user.type(deptInput, "Electronics");
    expect(saveBtn).toBeEnabled();

    await user.click(saveBtn);
    await waitFor(() => {
      expect(screen.getByText("Profile saved.")).toBeInTheDocument();
    });
    expect(saveBtn).toBeDisabled();
  });
});
