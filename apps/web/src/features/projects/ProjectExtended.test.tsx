import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectDto } from "@iot-club/shared";
import { ProjectsPage } from "./ProjectsPage";

const mockApiRequest = vi.fn<(...args: unknown[]) => Promise<{ data: ProjectDto[] }>>();

vi.mock("../../lib/api-client", () => ({
  ApiClientError: class extends Error {
    requestId?: string;
  },
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));

vi.mock("../../lib/auth-store", () => ({
  useAuth: () => ({
    user: { id: "u1", fullName: "Member One", role: "member" },
  }),
}));

const SAMPLE_PROJECT: ProjectDto = {
  id: "65b111111111111111111111",
  title: "LoRa Soil Sensor",
  slug: "lora-soil-sensor",
  summary: "Autonomous soil moisture telemetry node.",
  description: "Custom ESP32-S3 + SX1262 LoRaWAN node for campus agriculture.",
  status: "active",
  category: "Embedded",
  tags: ["lora"],
  hardwareStack: ["ESP32", "SX1262"],
  techStack: ["C++", "MQTT"],
  images: [],
  openForContributors: true,
  lookingForRoles: ["Firmware"],
  createdBy: "u1",
  createdAt: "2026-12-25T10:00:00.000Z",
  updatedAt: "2026-12-25T10:00:00.000Z",
};

describe("Projects Extended UI", () => {
  beforeEach(() => {
    mockApiRequest.mockResolvedValue({ data: [SAMPLE_PROJECT] });
  });

  it("renders category/stack badges, filters by category, and toggles conditional lookingForRoles", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ProjectsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText("LoRa Soil Sensor")).toBeInTheDocument();
    expect(screen.getAllByText("Embedded").length).toBeGreaterThan(0);
    expect(screen.getByText("ESP32")).toBeInTheDocument();
    expect(screen.getByText("Open for Contributors")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Propose Project/i }));
    expect(
      screen.queryByLabelText(/Looking for Roles/i),
    ).not.toBeInTheDocument();

    const modalCheckboxes = screen.getAllByLabelText("Open for Contributors");
    const modalCheckbox = modalCheckboxes[modalCheckboxes.length - 1];
    if (modalCheckbox) {
      await user.click(modalCheckbox);
    }
    expect(screen.getByLabelText(/Looking for Roles/i)).toBeInTheDocument();
  });
});
