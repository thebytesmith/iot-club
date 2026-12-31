import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../../components/ui/ErrorBoundary";
import { NotFoundPage } from "./NotFoundPage";

function Bomb(): never {
  throw new Error("SECRET_INTERNAL_STACK_DETAIL");
}

describe("NotFoundPage & ErrorBoundary", () => {
  it("renders 404 card with Back to Home and Browse Events links", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <NotFoundPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByText("Page not found")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /back to home/i }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("link", { name: /browse events/i }),
    ).toHaveAttribute("href", "/events");
  });

  it("catches uncaught errors in ErrorBoundary without exposing raw error text", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.getByText("ERROR")).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(
      screen.queryByText(/SECRET_INTERNAL_STACK_DETAIL/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /reload page/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /go home/i })).toHaveAttribute(
      "href",
      "/",
    );

    spy.mockRestore();
  });
});
