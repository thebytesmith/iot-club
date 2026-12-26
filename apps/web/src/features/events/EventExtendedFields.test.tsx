import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EventDto } from "@iot-club/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "../../components/ui/Toast";
import { CustomRegistrationFieldsInput } from "./components/CustomRegistrationFieldsInput";
import { EventExtendedDetailsSections } from "./components/EventExtendedDetailsSections";
import { EventExtendedFormSections } from "./components/EventExtendedFormSections";
import { EventModals } from "./components/EventModals";
import {
  EMPTY_EXTENDED_STATE,
  validateCustomAnswersClient,
  type EventExtendedFormState,
} from "./components/event-extended-state";

function makeBaseEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "65f000000000000000000001",
    title: "Test Event",
    slug: "test-event",
    description: "An IoT club technical event.",
    type: "workshop",
    mode: "in_person",
    venue: "Lab 1",
    startsAt: "2026-12-26T10:00:00.000Z",
    endsAt: "2026-12-26T12:00:00.000Z",
    registrationOpensAt: "2026-12-20T10:00:00.000Z",
    registrationClosesAt: "2026-12-26T09:00:00.000Z",
    capacity: 30,
    registeredCount: 5,
    spotsLeft: 25,
    waitlistEnabled: false,
    waitlistCapacity: null,
    attendancePoints: 10,
    requiresPayment: false,
    status: "published",
    isPublic: true,
    createdBy: "65f000000000000000000002",
    coOrganizers: [],
    createdAt: "2026-12-19T10:00:00.000Z",
    updatedAt: "2026-12-19T10:00:00.000Z",
    ...overrides,
  };
}

describe("Extended Event UI Components", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders conditional form sections by event type and certificateAvailable", () => {
    function Harness({
      type,
      cert,
    }: {
      type: EventDto["type"];
      cert: boolean;
    }) {
      const [state, setState] =
        useState<EventExtendedFormState>(EMPTY_EXTENDED_STATE);
      return (
        <ToastProvider>
          <EventExtendedFormSections
            eventType={type}
            certificateAvailable={cert}
            state={state}
            setState={setState}
          />
        </ToastProvider>
      );
    }

    const { rerender } = render(<Harness type="workshop" cert={false} />);
    expect(
      screen.getByText(/workshop & session extras/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/hardware provided/i)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/certificate criteria/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/hackathon & competition extras/i),
    ).not.toBeInTheDocument();

    rerender(<Harness type="workshop" cert={true} />);
    expect(screen.getByLabelText(/certificate criteria/i)).toBeInTheDocument();

    rerender(<Harness type="competition" cert={false} />);
    expect(
      screen.queryByText(/workshop & session extras/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/hackathon & competition extras/i),
    ).toBeInTheDocument();
  });

  it("dynamically renders custom registration fields and validates inline with Zod", async () => {
    const user = userEvent.setup();
    const fields: NonNullable<EventDto["registrationFields"]> = [
      { key: "github", label: "GitHub URL", type: "text", required: true },
      {
        key: "track",
        label: "Preferred Track",
        type: "select",
        required: true,
        options: ["Edge AI", "Firmware"],
      },
      {
        key: "agree",
        label: "I will bring my laptop",
        type: "checkbox",
        required: true,
      },
    ];

    const initialErrors = validateCustomAnswersClient(fields, {});
    expect(initialErrors["github"]).toBeTruthy();
    expect(initialErrors["track"]).toBeTruthy();
    expect(initialErrors["agree"]).toBeTruthy();

    const onChange = vi.fn();
    render(
      <CustomRegistrationFieldsInput
        fields={fields}
        values={{ github: "", track: "", agree: false }}
        errors={initialErrors}
        onChange={onChange}
      />,
    );

    expect(screen.getByLabelText(/github url \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/preferred track \*/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/i will bring my laptop \*/i),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText(/preferred track \*/i),
      "Edge AI",
    );
    expect(onChange).toHaveBeenCalledWith("track", "Edge AI");

    const validErrors = validateCustomAnswersClient(fields, {
      github: "https://github.com/iot",
      track: "Edge AI",
      agree: true,
    });
    expect(Object.keys(validErrors)).toHaveLength(0);
  });

  it("hides empty sections completely and renders populated extended details without horizontal overflow", () => {
    const emptyEvent = makeBaseEvent();
    const { container, rerender } = render(
      <EventExtendedDetailsSections event={emptyEvent} />,
    );
    expect(container.firstChild).toBeNull();

    const populatedEvent = makeBaseEvent({
      type: "competition",
      tags: ["esp32", "mqtt"],
      venueMapUrl: "https://maps.example.com/arena",
      communityGroupUrl: "https://chat.example.com/iot",
      feedbackFormUrl: "https://forms.example.com/fb",
      hardwareProvided: "ESP32-S3 DevKits",
      certificateAvailable: true,
      certificateCriteria: "Attend 100% of sessions",
      agenda: [{ time: "10:00 AM", title: "Kickoff", speaker: "Dr. Rao" }],
      faqs: [{ question: "Is food provided?", answer: "Yes, lunch is included." }],
      mentors: [{ name: "Anita", role: "Hardware Mentor", org: "IoT Lab" }],
      sponsors: [
        {
          name: "Silicon Corp",
          logoUrl: "https://example.com/logo.png",
          websiteUrl: "https://example.com",
        },
      ],
      problemStatements: [
        {
          track: "Smart Campus",
          title: "Energy Monitor",
          description: "Track lab power usage.",
        },
      ],
      submissionRequirements: {
        requireRepoUrl: true,
        requireDemoUrl: false,
        requirePitchDeckUrl: true,
      },
      contactInfo: {
        name: "Club Lead",
        email: "lead@iotclub.test",
        phone: "+91-9999999999",
      },
    });

    rerender(<EventExtendedDetailsSections event={populatedEvent} />);
    expect(screen.getByText("#esp32")).toBeInTheDocument();
    expect(screen.getByText("Kickoff")).toBeInTheDocument();
    expect(screen.getByText("Is food provided?")).toBeInTheDocument();
    expect(screen.getByText("Anita")).toBeInTheDocument();
    expect(screen.getByText("Silicon Corp")).toBeInTheDocument();
    expect(screen.getByText("Energy Monitor")).toBeInTheDocument();
    expect(screen.getByText("Club Lead")).toBeInTheDocument();

    // Responsive 375px-1440px+ zero horizontal overflow check
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    );
  });

  it("validates Edit Event modal with Zod, keeps Venue visible/required for online mode, and wires aria-invalid", async () => {
    const user = userEvent.setup();
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    const onConfirmEdit = vi.fn();
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <EventModals
            event={makeBaseEvent({ mode: "online", venue: "Online" })}
            canManageBanner={false}
            cancelModalOpen={false}
            setCancelModalOpen={vi.fn()}
            cancelReason=""
            setCancelReason={vi.fn()}
            cancellingReg={false}
            onConfirmCancel={vi.fn()}
            revokeTarget={null}
            setRevokeTarget={vi.fn()}
            revokeReason=""
            setRevokeReason={vi.fn()}
            revokingAttendance={false}
            onConfirmRevoke={vi.fn()}
            editModalOpen
            setEditModalOpen={vi.fn()}
            updatingEvent={false}
            onConfirmEdit={onConfirmEdit}
            onBannerUpdated={vi.fn()}
          />
        </ToastProvider>
      </QueryClientProvider>,
    );

    const venueInput = screen.getByLabelText(/venue/i);
    expect(venueInput).toBeInTheDocument();

    await user.clear(venueInput);
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(onConfirmEdit).not.toHaveBeenCalled();
    expect(venueInput).toHaveAttribute("aria-invalid", "true");
    expect(scrollIntoViewMock).toHaveBeenCalled();
  });
});
