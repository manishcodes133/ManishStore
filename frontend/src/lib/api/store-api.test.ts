import { beforeEach, describe, expect, it, vi } from "vitest";

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const session = (token: string, user: unknown = null) => reply(200, { user, csrfToken: token, canRefresh: false });

const fetchMock = vi.fn<typeof fetch>();
const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ path: new URL(String(url)).pathname, headers: init?.headers as Record<string, string> }));

/** The module keeps the CSRF token between calls, so each test loads a fresh copy. */
async function load() {
  vi.resetModules();
  return import("./store-api");
}

describe("storeApi", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("sends the CSRF token on writes only", async () => {
    const { storeApi } = await load();
    fetchMock.mockResolvedValueOnce(session("t1")).mockResolvedValueOnce(reply(200, {})).mockResolvedValueOnce(reply(200, {}));
    await storeApi("/cart/items", { method: "POST", body: {} });
    await storeApi("/cart");

    expect(calls()[1].headers["X-CSRF-Token"]).toBe("t1");
    expect(calls()[2].headers["X-CSRF-Token"]).toBeUndefined();
  });

  it("fetches a new token and retries once when the token is stale", async () => {
    const { storeApi } = await load();
    fetchMock
      .mockResolvedValueOnce(session("old"))
      .mockResolvedValueOnce(reply(403, { detail: "stale", code: "csrf_failed" }))
      .mockResolvedValueOnce(session("new"))
      .mockResolvedValueOnce(reply(200, { ok: true }));

    await expect(storeApi("/cart", { method: "DELETE" })).resolves.toEqual({ ok: true });
    expect(calls()[3].headers["X-CSRF-Token"]).toBe("new");
  });

  it("refreshes an expired sign-in and repeats the request", async () => {
    const { storeApi } = await load();
    fetchMock
      .mockResolvedValueOnce(reply(401, { detail: "expired", code: "access_expired" }))
      .mockResolvedValueOnce(session("t1"))
      .mockResolvedValueOnce(session("t2", { id: 1 }))
      .mockResolvedValueOnce(reply(200, ["order"]));

    await expect(storeApi("/orders")).resolves.toEqual(["order"]);
    expect(calls().map((c) => c.path.replace("/api/v1", ""))).toEqual(["/orders", "/auth/session", "/auth/refresh", "/orders"]);
  });

  it("reports a signed-out session when the refresh is refused", async () => {
    const { storeApi, onSignedOut } = await load();
    const signedOut = vi.fn();
    onSignedOut(signedOut);
    fetchMock
      .mockResolvedValueOnce(reply(401, { detail: "expired", code: "access_expired" }))
      .mockResolvedValueOnce(session("t1"))
      .mockResolvedValueOnce(reply(401, { detail: "gone", code: "session_expired" }));

    await expect(storeApi("/orders")).rejects.toMatchObject({ code: "session_expired", status: 401 });
    expect(signedOut).toHaveBeenCalledOnce();
  });
});
