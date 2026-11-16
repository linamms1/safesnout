/**
 * External services fail closed: a missing key or a failed call is a clear error that
 * the verdict code turns into not_sure, never a fake result (rules 2 and 8, check I).
 * fetch is stubbed; nothing here reaches the network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildReferenceIndex } from "@/lib/safety/match";
import { decideVerdict } from "@/lib/safety/verdict";
import { lookupProduct } from "@/lib/services/opff";
import { identifyPlant } from "@/lib/services/plantnet";
import { identifyItem } from "@/lib/services/vision";

const saved = { ...process.env };
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...saved };
});

const photo = () => new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" });

describe("Pl@ntNet service", () => {
  it("check I: without PLANTNET_API_KEY it returns a configuration error and makes no request", async () => {
    delete process.env.PLANTNET_API_KEY;
    const res = await identifyPlant(photo());
    expect(res).toMatchObject({ ok: false, kind: "config" });
    expect(res.ok ? "" : res.error).toContain("PLANTNET_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
    // The verdict pipeline turns it into not_sure.
    const verdict = decideVerdict(buildReferenceIndex([]), {
      species: "cat",
      source: "plant",
      candidates: [],
      serviceError: res.ok ? null : res.error,
    });
    expect(verdict.verdict).toBe("not_sure");
  });

  it.each([
    [404, "not_found"],
    [429, "quota"],
    [403, "config"],
    [500, "service"],
  ])("HTTP %i is reported as %s", async (status, kind) => {
    process.env.PLANTNET_API_KEY = "test-key";
    fetchMock.mockResolvedValue(new Response("{}", { status }));
    expect(await identifyPlant(photo())).toMatchObject({ ok: false, kind });
  });

  it("network errors are reported, not thrown", async () => {
    process.env.PLANTNET_API_KEY = "test-key";
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await identifyPlant(photo())).toMatchObject({ ok: false, kind: "service" });
  });

  it("parses candidates from a successful response", async () => {
    process.env.PLANTNET_API_KEY = "test-key";
    fetchMock.mockResolvedValue(
      Response.json({ results: [{ score: 0.91, species: { scientificNameWithoutAuthor: "Epipremnum aureum", commonNames: ["Pothos"] } }] }),
    );
    const res = await identifyPlant(photo());
    expect(res).toMatchObject({ ok: true, candidates: [{ scientificName: "Epipremnum aureum", score: 0.91 }] });
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("https://my-api.plantnet.org/v2/identify/all");
  });
});

describe("Open Pet Food Facts service", () => {
  it("without OPFF_CONTACT_EMAIL it returns a configuration error and makes no request", async () => {
    delete process.env.OPFF_CONTACT_EMAIL;
    expect(await lookupProduct("012345678905")).toMatchObject({ ok: false, kind: "config" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("vision service", () => {
  it("without ANTHROPIC_MODEL it returns a configuration error naming the variable", async () => {
    process.env.ANTHROPIC_API_KEY = "test-key";
    delete process.env.ANTHROPIC_MODEL;
    const res = await identifyItem(new Uint8Array([1]), "image/jpeg");
    expect(res).toMatchObject({ ok: false, kind: "config" });
    expect(res.ok ? "" : res.error).toContain("ANTHROPIC_MODEL");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
