import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HomePageConfigDto } from "@iot-club/shared";
import { AuthProvider } from "../../lib/auth-context";
import { PortalPeople } from "./PortalPeople";

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PortalPeople", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Connect button only when canConnect is true and opens popup with email & LinkedIn", async () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function showModal(
      this: HTMLDialogElement,
    ) {
      this.open = true;
    });
    HTMLDialogElement.prototype.close = vi.fn(function close(
      this: HTMLDialogElement,
    ) {
      this.open = false;
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "No refresh cookie",
            requestId: "test-req",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    const peopleSection: HomePageConfigDto["peopleSection"] = {
      title: "People",
      subtitle: "Faculty and student leads",
      people: [
        {
          id: "p1",
          group: "team",
          name: "Rishabh Sharma",
          role: "Tech Lead",
          imageUrl:
            "https://res.cloudinary.com/iot-club/image/upload/v1/member_2.jpg",
          canConnect: true,
          email: "rishabh@davv.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/rishabh",
          order: 0,
        },
        {
          id: "p2",
          group: "faculty",
          name: "Prof. Ratnesh Gupta",
          role: "Head of Department",
          imageUrl:
            "https://res.cloudinary.com/iot-club/image/upload/v1/faculty_3.jpg",
          canConnect: false,
          order: 1,
        },
      ],
    };

    renderWithProviders(<PortalPeople peopleSection={peopleSection} />);

    const photoFrames = document.querySelectorAll(".photo-card__photo-frame");
    expect(photoFrames).toHaveLength(2);
    photoFrames.forEach((frame) => {
      expect(frame).toHaveClass("relative", "w-full", "overflow-hidden");
    });

    const portraitImages = [
      screen.getByAltText("Rishabh Sharma"),
      screen.getByAltText("Prof. Ratnesh Gupta"),
    ];
    portraitImages.forEach((img) => {
      expect(img).toHaveClass(
        "photo-card__img",
        "block",
        "h-full",
        "w-full",
        "object-cover",
        "object-top",
      );
    });

    expect(
      screen.getByRole("button", { name: /connect with rishabh sharma/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /connect with prof\. ratnesh gupta/i,
      }),
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: /connect with rishabh sharma/i }),
    );

    expect(screen.getByText("rishabh@davv.edu.in")).toBeInTheDocument();
    expect(
      screen.getByText("https://www.linkedin.com/in/rishabh"),
    ).toBeInTheDocument();
  });
});
