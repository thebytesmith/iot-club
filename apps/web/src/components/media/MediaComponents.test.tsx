import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { EventDto, ProjectDto } from "@iot-club/shared";
import { EventBannerUploader } from "./EventBannerUploader";
import { EventBannerMedia, ProjectCoverMedia } from "./MediaPlaceholders";
import { ProjectGalleryViewer } from "./ProjectGalleryViewer";
import { ProjectImagesManager } from "./ProjectImagesManager";

const BASE_EVENT: EventDto = {
  id: "65a111111111111111111111",
  title: "STM32 Firmware Workshop",
  slug: "stm32-firmware-workshop",
  description: "Bare-metal peripheral programming and DMA interrupts.",
  type: "workshop",
  mode: "in_person",
  venue: "Lab 2",
  startsAt: "2026-10-10T10:00:00.000Z",
  endsAt: "2026-10-10T12:00:00.000Z",
  registrationOpensAt: "2026-10-01T00:00:00.000Z",
  registrationClosesAt: "2026-10-10T09:00:00.000Z",
  capacity: 30,
  registeredCount: 12,
  waitlistEnabled: false,
  waitlistCapacity: null,
  attendancePoints: 20,
  requiresPayment: false,
  status: "published",
  isPublic: true,
  createdBy: "65a000000000000000000001",
  coOrganizers: [],
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-01T00:00:00.000Z",
};

const BASE_PROJECT: ProjectDto = {
  id: "65b111111111111111111111",
  title: "Solar Telemetry Node",
  slug: "solar-telemetry-node",
  summary: "Autonomous MPPT solar monitor over LoRaWAN.",
  description:
    "Hardware PCB and firmware repository for campus solar telemetry.",
  status: "active",
  tags: ["lorawan", "pcb"],
  hardwareStack: ["ESP32"],
  techStack: ["C++"],
  images: [],
  openForContributors: false,
  lookingForRoles: [],
  createdBy: "65a000000000000000000001",
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-01T00:00:00.000Z",
};

describe("Event & Project Media Components", () => {
  it("renders category-styled placeholder headers when event banner or project images are absent", () => {
    render(
      <>
        <EventBannerMedia event={BASE_EVENT} variant="dashboard" />
        <ProjectCoverMedia project={BASE_PROJECT} variant="portal" />
      </>,
    );

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("workshop")).toBeInTheDocument();
    expect(screen.getByText("lorawan · pcb")).toBeInTheDocument();
  });

  it("renders uploaded event banner and project cover image with alt text", () => {
    render(
      <>
        <EventBannerMedia
          event={{
            ...BASE_EVENT,
            banner: {
              url: "https://res.cloudinary.com/test/image/upload/b.jpg",
              publicId: "iot-club/events/b",
              alt: "Bench Soldering Setup",
            },
          }}
        />
        <ProjectCoverMedia
          project={{
            ...BASE_PROJECT,
            images: [
              {
                id: "img-1",
                url: "https://res.cloudinary.com/test/image/upload/p1.jpg",
                publicId: "iot-club/projects/p1",
                isCover: false,
              },
              {
                id: "img-2",
                url: "https://res.cloudinary.com/test/image/upload/p2.jpg",
                publicId: "iot-club/projects/p2",
                alt: "Finished enclosure",
                isCover: true,
              },
            ],
          }}
        />
      </>,
    );

    expect(screen.getByAltText("Bench Soldering Setup")).toBeInTheDocument();
    expect(screen.getByAltText("Finished enclosure")).toBeInTheDocument();
  });

  it("supports thumbnail switching and keyboard-accessible lightbox on ProjectGalleryViewer", async () => {
    const projectWithPhotos: ProjectDto = {
      ...BASE_PROJECT,
      images: [
        {
          id: "img-1",
          url: "https://res.cloudinary.com/test/image/upload/p1.jpg",
          publicId: "iot-club/projects/p1",
          alt: "PCB top view",
          isCover: true,
        },
        {
          id: "img-2",
          url: "https://res.cloudinary.com/test/image/upload/p2.jpg",
          publicId: "iot-club/projects/p2",
          alt: "Enclosure assembly",
          isCover: false,
        },
      ],
    };

    render(<ProjectGalleryViewer project={projectWithPhotos} />);

    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: /view image 2/i }),
    );
    expect(screen.getByText("2 / 2")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: /open full view/i }),
    );
    const dialog = screen.getByRole("dialog", {
      name: /solar telemetry node gallery viewer/i,
    });
    expect(dialog).toBeInTheDocument();

    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByText(/pcb top view/i)).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", {
        name: /solar telemetry node gallery viewer/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("validates file types/sizes in EventBannerUploader and enforces 5-image cap in ProjectImagesManager", async () => {
    const onPendingBanner = vi.fn();
    const onPendingFiles = vi.fn();

    render(
      <>
        <EventBannerUploader
          pendingFile={null}
          onPendingFileChange={onPendingBanner}
        />
        <ProjectImagesManager
          projectId={BASE_PROJECT.id}
          images={Array.from({ length: 5 }, (_, idx) => ({
            id: `img-${idx}`,
            url: `https://res.cloudinary.com/test/image/upload/p${idx}.jpg`,
            publicId: `iot-club/projects/p${idx}`,
            isCover: idx === 0,
          }))}
        />
      </>,
    );

    expect(screen.getByText("5 / 5 images")).toBeInTheDocument();
    expect(
      screen.getByText(/maximum gallery limit reached/i),
    ).toBeInTheDocument();

    const bannerInput = screen.getByLabelText(/upload banner/i);
    const invalidFile = new File(["hello"], "notes.txt", {
      type: "text/plain",
    });
    await userEvent.upload(bannerInput, invalidFile, { applyAccept: false });
    expect(
      screen.getByText(/unsupported format\. allowed: jpeg, png, webp\./i),
    ).toBeInTheDocument();
    expect(onPendingBanner).not.toHaveBeenCalled();
    expect(onPendingFiles).not.toHaveBeenCalled();
  });
});
