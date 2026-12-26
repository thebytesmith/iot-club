import { MemoryRouter } from "react-router-dom";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HackTheThingsHeader } from "./HackTheThingsSections";

describe("HackTheThingsHeader", () => {
  it("renders logo on the left, Register link to participation login on the right, and no center nav links", () => {
    render(
      <MemoryRouter>
        <HackTheThingsHeader
          logoSrc="/logo.webp"
          logoAlt="IoT Club"
          registerTo="/register-participant?returnTo=%2Fdashboard%2Fhackathons%2F123"
        />
      </MemoryRouter>,
    );

    const header = screen.getByRole("banner");
    expect(within(header).queryByRole("navigation")).not.toBeInTheDocument();

    const logoLink = within(header).getByRole("link", { name: /iot club/i });
    expect(logoLink).toHaveAttribute("href", "/");

    const registerLink = within(header).getByRole("link", {
      name: /^register$/i,
    });
    expect(registerLink).toHaveAttribute(
      "href",
      "/register-participant?returnTo=%2Fdashboard%2Fhackathons%2F123",
    );
  });
});
