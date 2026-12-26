import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiClientError,
  apiRequest,
  downloadCsvFile,
  setAccessToken,
} from "./api-client";

describe("api-client M-04 & M-07", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAccessToken("expired-token");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: vi.fn(() => "blob:mock-url"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it("M-04: downloadCsvFile retries once after 401 token refresh and does not retry 403", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "UNAUTHORIZED",
              message: "Token expired",
              requestId: "r1",
            },
          }),
          { status: 401 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: "fresh-token" },
            meta: { requestId: "r2" },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response("id,name\n1,Alice\n", {
          status: 200,
          headers: { "Content-Type": "text/csv" },
        }),
      );

    globalThis.fetch = fetchMock;

    await downloadCsvFile("/events/e1/attendance/export", "attendance.csv");
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const forbiddenMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "FORBIDDEN",
            message: "Forbidden",
            requestId: "r3",
          },
        }),
        { status: 403 },
      ),
    );
    globalThis.fetch = forbiddenMock;

    await expect(
      downloadCsvFile("/events/e1/attendance/export", "attendance.csv"),
    ).rejects.toMatchObject({ status: 403 });
    expect(forbiddenMock).toHaveBeenCalledTimes(1);
  });

  it("M-07: GET retries on 503 cold-start while POST fails immediately with cold-start error", async () => {
    const getMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Waking up", { status: 503 }))
      .mockResolvedValueOnce(new Response("Waking up", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { ok: true },
            meta: { requestId: "r-ok" },
          }),
          { status: 200 },
        ),
      );
    globalThis.fetch = getMock;

    const result = await apiRequest<{ ok: boolean }>("/health");
    expect(result.data.ok).toBe(true);
    expect(getMock).toHaveBeenCalledTimes(3);

    const postMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Waking up", { status: 503 }));
    globalThis.fetch = postMock;

    await expect(
      apiRequest("/events", { method: "POST", body: { title: "Test" } }),
    ).rejects.toBeInstanceOf(ApiClientError);
    expect(postMock).toHaveBeenCalledTimes(1);
  });
});
