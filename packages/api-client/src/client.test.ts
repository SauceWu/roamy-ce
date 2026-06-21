import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ItineraryInputT, ItineraryT } from "@roamy/core";
import type { CredentialsInputT, TelegramLoginInputT } from "@roamy/auth";
import {
  planItinerary,
  register,
  login,
  telegramLogin,
  saveItinerary,
  listItineraries,
  deleteItinerary,
  type SavedItinerary,
} from "./client.js";
import { resolveBaseUrl } from "./config.js";
import { ApiError } from "./errors.js";

const input: ItineraryInputT = {
  destination: "Kyoto",
  days: 3,
  interests: ["food"],
  pace: "relaxed",
};

const itinerary: ItineraryT = {
  destination: "Kyoto",
  title: null,
  summary: null,
  days: [{ day: 1, area: null, summary: null, items: [] }],
};

/** Minimal Response stand-in so no real network is ever touched. */
function jsonResponse(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as unknown as Response;
}

/** A 204 No Content response (delete success — no body to parse). */
function noBodyResponse(status: number): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => {
      throw new Error("no body");
    },
  } as unknown as Response;
}

const creds: CredentialsInputT = {
  email: "a@b.com",
  phone: null,
  password: "supersecret",
};

const tgInput: TelegramLoginInputT = { initData: "query_id=abc&hash=def" };

const saved: SavedItinerary = {
  id: "it_1",
  createdAt: "2026-06-15T00:00:00.000Z",
  itinerary,
};

describe("planItinerary (mocked fetch — no real network)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("200 -> returns the parsed ItineraryT and POSTs JSON to /api/plan", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse(200, itinerary));

    const result = await planItinerary(input, { baseUrl: "http://api.test" });

    expect(result).toEqual(itinerary);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/plan");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["content-type"]).toBe(
      "application/json",
    );
    expect(init?.body).toBe(JSON.stringify(input));
  });

  it("400 -> throws ApiError kind 'invalid_input' carrying the body", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(400, { error: "Invalid input", issues: [{ path: "days" }] }),
    );

    try {
      await planItinerary(input, { baseUrl: "http://api.test" });
      expect.unreachable("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).kind).toBe("invalid_input");
      expect((e as ApiError).detail).toMatchObject({ error: "Invalid input" });
    }
  });

  it("500 -> throws ApiError kind 'server_error' carrying the status", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(500, { error: "boom" }));

    try {
      await planItinerary(input, { baseUrl: "http://api.test" });
      expect.unreachable("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).kind).toBe("server_error");
      expect((e as ApiError).detail).toEqual({ status: 500 });
    }
  });

  it("fetch rejection -> throws ApiError kind 'network'", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(
      planItinerary(input, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({ kind: "network" });
  });

  it("forwards opts.signal and merges getAuthHeader() when provided", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse(200, itinerary));
    const controller = new AbortController();

    await planItinerary(input, {
      baseUrl: "http://api.test",
      signal: controller.signal,
      getAuthHeader: () => ({ Authorization: "Bearer t" }),
    });

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.signal).toBe(controller.signal);
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer t",
    );
  });

  it("does not add an Authorization header when getAuthHeader is absent", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse(200, itinerary));

    await planItinerary(input, { baseUrl: "http://api.test" });

    const [, init] = fetchMock.mock.calls[0]!;
    expect((init?.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});

describe("auth calls (register / login / telegramLogin)", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("register 201 -> { token }; POSTs JSON to /api/auth/register", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { token: "tok123" }));

    const result = await register(creds, { baseUrl: "http://api.test" });

    expect(result).toEqual({ token: "tok123" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/auth/register");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["content-type"]).toBe(
      "application/json",
    );
    expect(init?.body).toBe(JSON.stringify(creds));
  });

  it("register 400 -> invalid_input carrying the body", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(400, { error: "invalid_credentials" }),
    );
    await expect(
      register(creds, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({
      kind: "invalid_input",
      detail: { error: "invalid_credentials" },
    });
  });

  it("register 409 (already registered) -> server_error carrying the status", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(409, { error: "already_registered" }),
    );
    await expect(
      register(creds, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({ kind: "server_error", detail: { status: 409 } });
  });

  it("register fetch rejection -> network", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(
      register(creds, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({ kind: "network" });
  });

  it("login 200 -> { token }; POSTs to /api/auth/login", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { token: "logintok" }));

    const result = await login(creds, { baseUrl: "http://api.test" });

    expect(result).toEqual({ token: "logintok" });
    const [url] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/auth/login");
  });

  it("login 401 -> unauthorized carrying the body", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(401, { error: "invalid_credentials" }),
    );
    await expect(
      login(creds, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({
      kind: "unauthorized",
      detail: { error: "invalid_credentials" },
    });
  });

  it("login 400 -> invalid_input", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(400, { error: "invalid_credentials" }),
    );
    await expect(
      login(creds, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({ kind: "invalid_input" });
  });

  it("telegramLogin 200 -> { token }; POSTs { initData } to /api/auth/telegram", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { token: "tgtok" }));

    const result = await telegramLogin(tgInput, { baseUrl: "http://api.test" });

    expect(result).toEqual({ token: "tgtok" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/auth/telegram");
    expect(init?.body).toBe(JSON.stringify(tgInput));
  });

  it("telegramLogin 401 -> unauthorized", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(401, { error: "invalid_init_data" }),
    );
    await expect(
      telegramLogin(tgInput, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({ kind: "unauthorized" });
  });

  it("telegramLogin 400 -> invalid_input", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(400, { error: "invalid_init_data" }),
    );
    await expect(
      telegramLogin(tgInput, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({ kind: "invalid_input" });
  });
});

describe("protected itinerary calls (save / list / delete)", () => {
  const authCfg = {
    baseUrl: "http://api.test",
    getAuthHeader: () => ({ Authorization: "Bearer session-tok" }),
  };

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("saveItinerary 201 -> SavedItinerary; POSTs itinerary + merges auth header", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse(201, saved));

    const result = await saveItinerary(itinerary, authCfg);

    expect(result).toEqual(saved);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/itineraries");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify(itinerary));
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer session-tok",
    );
  });

  it("saveItinerary 400 -> invalid_input", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(400, { error: "invalid_itinerary" }),
    );
    await expect(saveItinerary(itinerary, authCfg)).rejects.toMatchObject({
      kind: "invalid_input",
    });
  });

  it("saveItinerary 401 (no token provider) -> unauthorized, not silently swallowed", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(401, { error: "unauthenticated" }),
    );
    // No getAuthHeader -> request still fires; server 401 surfaces as unauthorized.
    await expect(
      saveItinerary(itinerary, { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({ kind: "unauthorized" });
  });

  it("listItineraries 200 -> SavedItinerary[]; GETs + merges auth header", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { itineraries: [saved] }));

    const result = await listItineraries(authCfg);

    expect(result).toEqual([saved]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/itineraries");
    expect(init?.method).toBe("GET");
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer session-tok",
    );
  });

  it("listItineraries 401 (provider returns undefined) -> unauthorized", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(401, { error: "unauthenticated" }),
    );
    await expect(
      listItineraries({
        baseUrl: "http://api.test",
        getAuthHeader: () => undefined,
      }),
    ).rejects.toMatchObject({ kind: "unauthorized" });
  });

  it("listItineraries 500 -> server_error", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(500, {}));
    await expect(listItineraries(authCfg)).rejects.toMatchObject({
      kind: "server_error",
      detail: { status: 500 },
    });
  });

  it("deleteItinerary 204 -> resolves void; DELETEs :id + merges auth header", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce(noBodyResponse(204));

    await expect(deleteItinerary("it_1", authCfg)).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/itineraries/it_1");
    expect(init?.method).toBe("DELETE");
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer session-tok",
    );
  });

  it("deleteItinerary 404 (already deleted / not yours) -> server_error{status:404}", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(404, { error: "not_found" }),
    );
    await expect(deleteItinerary("gone", authCfg)).rejects.toMatchObject({
      kind: "server_error",
      detail: { status: 404 },
    });
  });

  it("deleteItinerary 401 -> unauthorized", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(401, { error: "unauthenticated" }),
    );
    await expect(
      deleteItinerary("it_1", { baseUrl: "http://api.test" }),
    ).rejects.toMatchObject({ kind: "unauthorized" });
  });

  it("protected call fetch rejection -> network", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("offline"));
    await expect(listItineraries(authCfg)).rejects.toMatchObject({
      kind: "network",
    });
  });
});

describe("resolveBaseUrl", () => {
  const prevExpo = process.env.EXPO_PUBLIC_API_URL;
  const prevRoamy = process.env.ROAMY_API_URL;
  afterEach(() => {
    if (prevExpo === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = prevExpo;
    if (prevRoamy === undefined) delete process.env.ROAMY_API_URL;
    else process.env.ROAMY_API_URL = prevRoamy;
  });

  it("reads EXPO_PUBLIC_API_URL and strips a trailing slash", () => {
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:3000/";
    delete process.env.ROAMY_API_URL;
    expect(resolveBaseUrl()).toBe("http://localhost:3000");
  });

  it("falls back to ROAMY_API_URL when EXPO_PUBLIC_API_URL is unset (Node shells, e.g. Telegram)", () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    process.env.ROAMY_API_URL = "http://node-shell:3000/";
    expect(resolveBaseUrl()).toBe("http://node-shell:3000");
  });

  it("prefers EXPO_PUBLIC_API_URL over ROAMY_API_URL when both are set", () => {
    process.env.EXPO_PUBLIC_API_URL = "http://expo:3000";
    process.env.ROAMY_API_URL = "http://node-shell:3000";
    expect(resolveBaseUrl()).toBe("http://expo:3000");
  });

  it("throws when neither EXPO_PUBLIC_API_URL nor ROAMY_API_URL is set", () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.ROAMY_API_URL;
    expect(() => resolveBaseUrl()).toThrow(
      /EXPO_PUBLIC_API_URL or ROAMY_API_URL/,
    );
  });
});
