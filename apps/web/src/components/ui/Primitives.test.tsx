import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EmptyState, ErrorBanner, Input } from "./Primitives";

describe("Design System Primitives", () => {
  it("renders accessible ErrorBanner with requestId and invokes retry", async () => {
    const onRetry = vi.fn();
    render(
      <ErrorBanner
        message="Unable to load events"
        requestId="req-abc-123"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to load events",
    );
    expect(screen.getByText("Request ID: req-abc-123")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders EmptyState with title and description", () => {
    render(
      <EmptyState
        title="No records"
        description="Nothing exists for this query yet."
      />,
    );
    expect(screen.getByText("No records")).toBeInTheDocument();
    expect(
      screen.getByText("Nothing exists for this query yet."),
    ).toBeInTheDocument();
  });

  it("wires Input aria-invalid and aria-describedby when error is provided", () => {
    render(<Input label="Email" error="Invalid email address" />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Invalid email address",
    );
  });
});
