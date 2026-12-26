import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MemberSearchPicker,
  type MemberPickerOption,
} from "./MemberSearchPicker";
import { ToastProvider } from "./Toast";

function makeJsonResponse(data: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      ok: true,
      data,
      meta: { requestId: "req-test-1" },
    }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    },
  );
}

function PickerHarness({
  mode,
  excludeIds,
  source = "directory",
  initialSelected = [],
}: {
  mode: "single" | "multi";
  excludeIds?: string[];
  source?: "directory" | "lookup";
  initialSelected?: MemberPickerOption[];
}) {
  const [selected, setSelected] =
    useState<MemberPickerOption[]>(initialSelected);

  return (
    <ToastProvider>
      <MemberSearchPicker
        mode={mode}
        source={source}
        excludeIds={excludeIds ?? []}
        selected={selected}
        onChange={setSelected}
        label="Select Member"
      />
      <div data-testid="selected-ids">
        {selected.map((s) => s.id).join(",")}
      </div>
    </ToastProvider>
  );
}

describe("MemberSearchPicker", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("does not fire API requests on typing and rejects queries under 2 chars", async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);
    const user = userEvent.setup();

    render(<PickerHarness mode="single" />);
    const input = screen.getByLabelText("Select Member");

    await user.type(input, "Aarav");
    expect(fetchSpy).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, "A");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(
      screen.getByText("Enter at least 2 characters to search."),
    ).toBeTruthy();
  });

  it("fires search on Search button click and Enter key, supporting single add/remove", async () => {
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse([
        {
          id: "u-1",
          fullName: "Aarav Sharma",
          email: "aarav@iot.edu",
          role: "member",
          status: "active",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "u-2",
          fullName: "Aarav Excluded",
          email: "excluded@iot.edu",
          role: "member",
          status: "active",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ]),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const user = userEvent.setup();

    render(<PickerHarness mode="single" excludeIds={["u-2"]} />);
    const input = screen.getByLabelText("Select Member");

    await user.type(input, "Aarav{Enter}");

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
    const reqInput = fetchSpy.mock.calls[0]?.[0];
    const calledUrl =
      typeof reqInput === "string"
        ? reqInput
        : reqInput instanceof URL
          ? reqInput.toString()
          : (reqInput?.url ?? "");
    expect(calledUrl).toContain("/users?q=Aarav&limit=20&status=active");

    expect(screen.getByText("Aarav Sharma")).toBeTruthy();
    expect(screen.getByText("aarav@iot.edu")).toBeTruthy();
    expect(screen.queryByText("Aarav Excluded")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Select" }));
    expect(screen.getByTestId("selected-ids").textContent).toBe("u-1");

    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByTestId("selected-ids").textContent).toBe("");
  });

  it("supports multi-select add/remove and filters duplicates", async () => {
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse([
        { id: "u-10", fullName: "Riya Verma", department: "ECE" },
        { id: "u-11", fullName: "Kabir Nair", department: "CSE" },
      ]),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const user = userEvent.setup();

    render(<PickerHarness mode="multi" source="lookup" />);
    const input = screen.getByLabelText("Select Member");

    await user.type(input, "Ri");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
    const reqInput = fetchSpy.mock.calls[0]?.[0];
    const calledUrl =
      typeof reqInput === "string"
        ? reqInput
        : reqInput instanceof URL
          ? reqInput.toString()
          : (reqInput?.url ?? "");
    expect(calledUrl).toContain("/users/lookup?q=Ri&limit=20&scope=members");

    const addButtons = screen.getAllByRole("button", { name: "Add" });
    expect(addButtons).toHaveLength(2);
    const firstAdd = addButtons[0];
    expect(firstAdd).toBeDefined();
    if (firstAdd) {
      await user.click(firstAdd);
    }

    expect(screen.getByTestId("selected-ids").textContent).toBe("u-10");
    // Already-selected item is removed from visible results to prevent duplicates
    expect(screen.getAllByRole("button", { name: "Add" })).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Remove Riya Verma" }));
    expect(screen.getByTestId("selected-ids").textContent).toBe("");
  });
});
