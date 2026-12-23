import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeDefaultDateRange,
  computeSummary,
  fetchSeriesData,
  formatSurveyDate,
  isDiscontinuedEntry,
  MAX_METADATA_BYTES,
  normalizeSeriesRaw,
  parseUserDate,
  searchSeries,
  toBojDateParam,
} from "../src/boj";
import { listPresets, PRESETS, resolveIndicator } from "../src/presets";

describe("presets and indicator resolution", () => {
  it("resolves English slugs, Japanese aliases, fullwidth, and symbols", () => {
    expect(resolveIndicator("usdjpy")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy", db: "FM08", code: "FXERD04" },
    });
    expect(resolveIndicator("ドル円")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy" },
    });
    expect(resolveIndicator("USD/JPY")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy" },
    });
    expect(resolveIndicator("Ｍ２")).toMatchObject({
      kind: "preset",
      preset: { slug: "m2", db: "MD02", code: "MAM1NAM2M2MO" },
    });
    expect(resolveIndicator("政策金利")).toMatchObject({
      kind: "preset",
      preset: { slug: "call_rate", db: "FM01", code: "STRDCLUCON" },
    });
    expect(resolveIndicator("実質実効為替レート")).toMatchObject({
      kind: "preset",
      preset: { slug: "reer", db: "FM09", code: "FX180110002" },
    });
    expect(resolveIndicator("大企業製造業")).toMatchObject({
      kind: "preset",
      preset: { slug: "tankan_large_mfg", db: "CO", code: "TK99F1000601GCQ01000" },
    });
    expect(resolveIndicator("経常収支")).toMatchObject({
      kind: "preset",
      preset: { slug: "current_account", db: "BP01", code: "BPBP6JYNCB" },
    });
  });

  it("parses direct DB:CODE syntax including special chars and multi-code", () => {
    expect(resolveIndicator("FM08:FXERD04")).toEqual({
      kind: "direct",
      db: "FM08",
      code: "FXERD04",
    });
    expect(resolveIndicator("ir01:MADR1Z@D")).toEqual({
      kind: "direct",
      db: "IR01",
      code: "MADR1Z@D",
    });
    expect(resolveIndicator("PR01:PRCG20_2200000000%")).toEqual({
      kind: "direct",
      db: "PR01",
      code: "PRCG20_2200000000%",
    });
    expect(resolveIndicator("FM08:FXERD04,FXERD01")).toEqual({
      kind: "direct",
      db: "FM08",
      code: "FXERD04,FXERD01",
    });
  });

  it("returns null for unknown indicators", () => {
    expect(resolveIndicator("")).toBeNull();
    expect(resolveIndicator("completely_unknown_xyz_999")).toBeNull();
  });

  it("resolves every preset by its own slug, Japanese name, and English name", () => {
    for (const preset of PRESETS) {
      expect(resolveIndicator(preset.slug), `slug=${preset.slug}`).toMatchObject({
        kind: "preset",
        preset: { slug: preset.slug },
      });
      expect(resolveIndicator(preset.nameJa), `nameJa=${preset.nameJa}`).toMatchObject({
        kind: "preset",
        preset: { slug: preset.slug },
      });
      expect(resolveIndicator(preset.nameEn), `nameEn=${preset.nameEn}`).toMatchObject({
        kind: "preset",
        preset: { slug: preset.slug },
      });
    }
  });

  it("prefers more specific partial preset matches over earlier generic aliases", () => {
    expect(resolveIndicator("ドル円9時時点")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy_9am" },
    });
    expect(resolveIndicator("USD/JPY 9:00")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy_9am" },
    });
    expect(resolveIndicator("ドル円月次平均")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy_monthly" },
    });
    expect(resolveIndicator("短観大企業製造業DI")).toMatchObject({
      kind: "preset",
      preset: { slug: "tankan_large_mfg" },
    });
    expect(resolveIndicator("短観大企業非製造業DI")).toMatchObject({
      kind: "preset",
      preset: { slug: "tankan_large_nonmfg" },
    });
    expect(resolveIndicator("日銀短観 製造業")).toMatchObject({
      kind: "preset",
      preset: { slug: "tankan_mfg" },
    });
    expect(resolveIndicator("日銀短観 非製造業")).toMatchObject({
      kind: "preset",
      preset: { slug: "tankan_nonmfg" },
    });
    expect(resolveIndicator("マネーストック M3 平均")).toMatchObject({
      kind: "preset",
      preset: { slug: "m3" },
    });
    expect(resolveIndicator("国際収支 貿易サービス収支")).toMatchObject({
      kind: "preset",
      preset: { slug: "trade_services" },
    });
    // Generic queries still resolve to the primary representative indicator in PRESETS order
    expect(resolveIndicator("ドル円スポット")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy", code: "FXERD04" },
    });
    expect(resolveIndicator("USD/JPY Spot")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy", code: "FXERD04" },
    });
    expect(resolveIndicator("東京市場 ドル・円 スポット")).toMatchObject({
      kind: "preset",
      preset: { slug: "usdjpy", code: "FXERD04" },
    });
    expect(resolveIndicator("Effective Exchange Rate")).toMatchObject({
      kind: "preset",
      preset: { slug: "neer" },
    });
    expect(resolveIndicator("ユーロ")).toMatchObject({
      kind: "preset",
      preset: { slug: "eurusd" },
    });
    expect(resolveIndicator("非製造業")).toMatchObject({
      kind: "preset",
      preset: { slug: "tankan_nonmfg" },
    });
  });

  it("lists presets filtered by English or Japanese category", () => {
    expect(listPresets().length).toBe(PRESETS.length);
    const fx = listPresets("fx");
    expect(fx.length).toBeGreaterThanOrEqual(4);
    expect(fx.every((p) => p.category === "fx")).toBe(true);
    expect(listPresets("短観").every((p) => p.category === "tankan")).toBe(true);
  });
});

describe("date formatting, parsing, and default ranges", () => {
  it("formats BOJ survey dates cleanly", () => {
    expect(formatSurveyDate(20261209, "DAILY")).toBe("2026-12-09");
    expect(formatSurveyDate("202611", "MONTHLY")).toBe("2026-11");
    expect(formatSurveyDate(202603, "QUARTERLY")).toBe("2026-Q3");
    expect(formatSurveyDate(202602, "SEMIANNUAL")).toBe("2026-H2");
    expect(formatSurveyDate(2026, "ANNUAL")).toBe("2026");
  });

  it("normalizes user dates to BOJ startDate/endDate parameters", () => {
    const d1 = parseUserDate("2026-11-15")!;
    expect(toBojDateParam(d1, "from", "DAILY")).toBe("202611");

    const q1 = parseUserDate("2025-Q3")!;
    expect(toBojDateParam(q1, "from", "QUARTERLY")).toBe("202503");
    expect(toBojDateParam(q1, "from", "MONTHLY")).toBe("202507");
    expect(toBojDateParam(q1, "to", "MONTHLY")).toBe("202509");

    const y1 = parseUserDate("2024")!;
    expect(toBojDateParam(y1, "from", "ANNUAL")).toBe("2024");
    expect(toBojDateParam(y1, "from", "QUARTERLY")).toBe("202401");
    expect(toBojDateParam(y1, "to", "QUARTERLY")).toBe("202404");
  });

  it("computes sensible default windows per frequency", () => {
    const now = new Date("2026-12-11T00:00:00Z");
    expect(computeDefaultDateRange("DAILY", now)).toEqual({
      startDate: "202609",
      endDate: "202612",
    });
    expect(computeDefaultDateRange("MONTHLY", now)).toEqual({
      startDate: "202412",
      endDate: "202612",
    });
    expect(computeDefaultDateRange("QUARTERLY", now)).toEqual({
      startDate: "202101",
      endDate: "202604",
    });
    expect(computeDefaultDateRange("ANNUAL", now)).toEqual({
      startDate: "2016",
      endDate: "2026",
    });
  });
});

describe("observation filtering and summary math", () => {
  it("strips nulls/empty values, applies date bounds and limit, and calculates delta", () => {
    const normalized = normalizeSeriesRaw(
      "FM08",
      {
        SERIES_CODE: "FXERD04",
        NAME_OF_TIME_SERIES_J: "東京市場　ドル・円　スポット　17時時点",
        UNIT_J: "￥／＄",
        FREQUENCY: "DAILY",
        LAST_UPDATE: 20261211,
        VALUES: {
          SURVEY_DATES: [20261205, 20261206, 20261207, 20261208, 20261209, 20261210],
          VALUES: [null, null, 158.0, 160.0, 162.0, null],
        },
      },
      {
        fromSpec: parseUserDate("2026-12-08"),
        toSpec: null,
        limit: 12,
      },
    );

    expect(normalized.name).toBe("東京市場 ドル・円 スポット 17時時点");
    expect(normalized.lastUpdate).toBe("2026-12-11");
    expect(normalized.observations).toEqual([
      { date: "2026-12-08", value: 160 },
      { date: "2026-12-09", value: 162 },
    ]);
    expect(normalized.summary.latest).toEqual({ date: "2026-12-09", value: 162 });
    expect(normalized.summary.previous).toEqual({ date: "2026-12-08", value: 160 });
    expect(normalized.summary.delta).toBe(2);
    expect(normalized.summary.deltaPct).toBe(1.25);
    expect(normalized.summary.min).toEqual({ date: "2026-12-08", value: 160 });
    expect(normalized.summary.max).toEqual({ date: "2026-12-09", value: 162 });
  });

  it("handles zero previous value without NaN/Infinity", () => {
    const summary = computeSummary([
      { date: "2026-Q1", value: 0 },
      { date: "2026-Q2", value: 5 },
    ]);
    expect(summary.delta).toBe(5);
    expect(summary.deltaPct).toBeNull();
  });
});

describe("discontinued detection and BOJ client behaviors", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("identifies discontinued series by marker text or stale endDate", () => {
    expect(
      isDiscontinuedEntry(
        { nameJa: "（更新停止）東京市場 ドル・円", endDate: "20120131" },
        2026,
      ),
    ).toBe(true);
    expect(
      isDiscontinuedEntry({ nameJa: "旧統計", endDate: "202112" }, 2026),
    ).toBe(true);
    expect(
      isDiscontinuedEntry({ nameJa: "東京市場 ドル・円 スポット", endDate: "20261209" }, 2026),
    ).toBe(false);
  });

  it("retries without BOJ date params when M181015E/M181016E occurs on unknown frequency", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            STATUS: 400,
            MESSAGEID: "M181016E",
            MESSAGE: "指定した終了期の設定形式が期種と一致しません。",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            STATUS: 200,
            RESULTSET: [
              {
                SERIES_CODE: "TK99F0000601GCQ00000",
                NAME_OF_TIME_SERIES_J: "D.I./業況/全規模/全産業/実績",
                UNIT_J: "%ポイント",
                FREQUENCY: "QUARTERLY",
                LAST_UPDATE: 20261002,
                VALUES: {
                  SURVEY_DATES: [202401, 202402, 202501, 202603],
                  VALUES: [18, 19, 20, 21],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const series = await fetchSeriesData({
      db: "CO",
      code: "TK99F0000601GCQ00000",
      from: "2025-01",
      to: "2026-12",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(series[0]?.observations).toEqual([
      { date: "2025-Q1", value: 20 },
      { date: "2026-Q3", value: 21 },
    ]);
  });

  it("uses curated fallback for CO/PR01/BP01 without fetching giant upstream payloads", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    const res = await searchSeries({ db: "CO", query: "大企業 製造業" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.curatedFallback).toBe(true);
    expect(res.items.some((i) => i.code === "TK99F1000601GCQ01000")).toBe(true);
    expect(res.note).toContain("154MB");
  });

  it("safely guards against unexpectedly oversized metadata responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("{}", {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(MAX_METADATA_BYTES + 1024),
        },
      }),
    );

    const res = await searchSeries({ db: "CUSTOMDB", query: "test" });
    expect(res.curatedFallback).toBe(true);
    expect(res.items).toEqual([]);
    expect(res.note).toContain("上限");
  });
});

describe("blank BOJ observations", () => {
  it("keeps reported zeros and skips whitespace placeholders in the latest period", () => {
    const series = normalizeSeriesRaw("FM08", {
      SERIES_CODE: "FXERD04",
      FREQUENCY: "DAILY",
      VALUES: {
        SURVEY_DATES: [20261207, 20261208, 20261209, 20261210],
        VALUES: ["1.5", " 0 ", "   ", "　"],
      },
    }, { limit: 2 });
    expect(series.observations).toEqual([
      { date: "2026-12-07", value: 1.5 },
      { date: "2026-12-08", value: 0 },
    ]);
    expect(series.summary.delta).toBe(-1.5);
    expect(series.summary.deltaPct).toBe(-100);
  });
});

it("rejects impossible daily bounds but preserves Gregorian leap days", () => {
  expect(parseUserDate("2026-04-31")).toBeNull();
  expect(parseUserDate("19000229")).toBeNull();
  expect(parseUserDate("2000/02/29")).toEqual({ year: 2000, month: 2, day: 29 });
});

it("reports an increase when a rate crosses zero from below", () => {
  const summary = computeSummary([
    { date: "2026-Q1", value: -0.25 },
    { date: "2026-Q2", value: 0.125 },
  ]);
  expect(summary.delta).toBe(0.375);
  expect(summary.deltaPct).toBe(150);
});

it("maps calendar months chronologically for quarterly and semiannual bounds", () => {
  expect(toBojDateParam(parseUserDate("2025-02")!, "from", "QUARTERLY")).toBe("202501");
  expect(toBojDateParam(parseUserDate("2025-03-15")!, "from", "QUARTERLY")).toBe("202501");
  expect(toBojDateParam(parseUserDate("2025-04")!, "to", "QUARTERLY")).toBe("202502");
  expect(toBojDateParam(parseUserDate("2025-02")!, "from", "SEMIANNUAL")).toBe("202501");
  expect(toBojDateParam(parseUserDate("2025-07-01")!, "to", "SEMIANNUAL")).toBe("202502");

  const quarterly = normalizeSeriesRaw(
    "CO",
    {
      SERIES_CODE: "TK99F0000601GCQ00000",
      FREQUENCY: "QUARTERLY",
      VALUES: {
        SURVEY_DATES: [202501, 202502, 202503, 202504],
        VALUES: [10, 11, 12, 13],
      },
    },
    {
      fromSpec: parseUserDate("2025-03"),
      toSpec: parseUserDate("2025-05"),
      limit: 12,
    },
  );
  expect(quarterly.observations).toEqual([
    { date: "2025-Q1", value: 10 },
    { date: "2025-Q2", value: 11 },
  ]);

  const semiannual = normalizeSeriesRaw(
    "EX",
    {
      SERIES_CODE: "SEMI01",
      FREQUENCY: "SEMIANNUAL",
      VALUES: {
        SURVEY_DATES: [202501, 202502],
        VALUES: [100, 200],
      },
    },
    {
      fromSpec: parseUserDate("2025-02"),
      toSpec: parseUserDate("2025-03"),
      limit: 12,
    },
  );
  expect(semiannual.observations).toEqual([{ date: "2025-H1", value: 100 }]);
});

describe("unknown-frequency quarterly/semiannual date-bound refetch", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("refetches with corrected BOJ bounds when YYYYMM startDate silently truncates a quarterly series", async () => {
    const allDates = [202501, 202502, 202503, 202504];
    const allValues = [10, 11, 12, 13];
    const seenUrls: string[] = [];

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      seenUrls.push(url);
      const u = new URL(url);
      const sd = u.searchParams.get("startDate");
      const ed = u.searchParams.get("endDate");
      const dates: number[] = [];
      const vals: number[] = [];
      for (let i = 0; i < allDates.length; i++) {
        const d = String(allDates[i]!);
        if (sd && d < sd) continue;
        if (ed && d > ed) continue;
        dates.push(allDates[i]!);
        vals.push(allValues[i]!);
      }
      return new Response(
        JSON.stringify({
          STATUS: 200,
          RESULTSET: [
            {
              SERIES_CODE: "TK99F0000601GCQ00000",
              FREQUENCY: "QUARTERLY",
              VALUES: { SURVEY_DATES: dates, VALUES: vals },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const series = await fetchSeriesData({
      db: "CO",
      code: "TK99F0000601GCQ00000",
      from: "2025-02",
      to: "2025-03",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryUrl = new URL(seenUrls[1]!);
    expect(retryUrl.searchParams.get("startDate")).toBe("202501");
    expect(retryUrl.searchParams.get("endDate")).toBe("202501");
    expect(series[0]?.observations).toEqual([{ date: "2025-Q1", value: 10 }]);
  });

  it("refetches when YYYYMM startDate silently truncates a semiannual series", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            STATUS: 200,
            RESULTSET: [
              {
                SERIES_CODE: "SEMI01",
                FREQUENCY: "SEMIANNUAL",
                VALUES: { SURVEY_DATES: [202502], VALUES: [200] },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            STATUS: 200,
            RESULTSET: [
              {
                SERIES_CODE: "SEMI01",
                FREQUENCY: "SEMIANNUAL",
                VALUES: { SURVEY_DATES: [202501, 202502], VALUES: [100, 200] },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const series = await fetchSeriesData({
      db: "EX",
      code: "SEMI01",
      from: "2025-02",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(series[0]?.observations).toEqual([
      { date: "2025-H1", value: 100 },
      { date: "2025-H2", value: 200 },
    ]);
  });

  it("recovers quarterly observations when misinterpreted YYYYMM startDate yields an empty RESULTSET", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ STATUS: 200, MESSAGEID: "M181030I", RESULTSET: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            STATUS: 200,
            RESULTSET: [
              {
                SERIES_CODE: "TK99F0000601GCQ00000",
                FREQUENCY: "QUARTERLY",
                VALUES: { SURVEY_DATES: [202501, 202502, 202503], VALUES: [10, 11, 12] },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    const series = await fetchSeriesData({
      db: "CO",
      code: "TK99F0000601GCQ00000",
      from: "2025-Q2",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(series[0]?.observations).toEqual([
      { date: "2025-Q2", value: 11 },
      { date: "2025-Q3", value: 12 },
    ]);
  });

  it("does not refetch when initial YYYYMM bounds already cover the quarterly period", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          STATUS: 200,
          RESULTSET: [
            {
              SERIES_CODE: "TK99F0000601GCQ00000",
              FREQUENCY: "QUARTERLY",
              VALUES: { SURVEY_DATES: [202501, 202502, 202503], VALUES: [10, 11, 12] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const series = await fetchSeriesData({
      db: "CO",
      code: "TK99F0000601GCQ00000",
      from: "2025-01",
      to: "2025-03",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(series[0]?.observations).toEqual([{ date: "2025-Q1", value: 10 }]);
  });

  it("follows NEXTPOSITION pages during frequency-corrected refetches without dropping trailing series", async () => {
    const seenUrls: string[] = [];
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(async (input) => {
        seenUrls.push(String(input));
        return new Response(
          JSON.stringify({
            STATUS: 200,
            NEXTPOSITION: null,
            RESULTSET: [
              { SERIES_CODE: "S1", FREQUENCY: "QUARTERLY", VALUES: { SURVEY_DATES: [202502], VALUES: [11] } },
              { SERIES_CODE: "S2", FREQUENCY: "QUARTERLY", VALUES: { SURVEY_DATES: [202502], VALUES: [21] } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      })
      .mockImplementationOnce(async (input) => {
        seenUrls.push(String(input));
        return new Response(
          JSON.stringify({
            STATUS: 200,
            NEXTPOSITION: 2,
            RESULTSET: [
              { SERIES_CODE: "S1", FREQUENCY: "QUARTERLY", VALUES: { SURVEY_DATES: [202501, 202502], VALUES: [10, 11] } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      })
      .mockImplementationOnce(async (input) => {
        seenUrls.push(String(input));
        return new Response(
          JSON.stringify({
            STATUS: 200,
            NEXTPOSITION: null,
            RESULTSET: [
              { SERIES_CODE: "S2", FREQUENCY: "QUARTERLY", VALUES: { SURVEY_DATES: [202501, 202502], VALUES: [20, 21] } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      });

    const series = await fetchSeriesData({
      db: "FF",
      code: "S1,S2",
      from: "2025-02",
      to: "2025-03",
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(new URL(seenUrls[2]!).searchParams.get("startPosition")).toBe("2");
    expect(series.map((s) => s.code)).toEqual(["S1", "S2"]);
    expect(series[0]?.observations).toEqual([{ date: "2025-Q1", value: 10 }]);
    expect(series[1]?.observations).toEqual([{ date: "2025-Q1", value: 20 }]);
  });

  it("does not retry empty RESULTSET when startDate cannot overshoot a coarser frequency", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ STATUS: 200, MESSAGEID: "M181030I", RESULTSET: [] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      fetchSeriesData({
        db: "CO",
        code: "TK99F0000601GCQ00000",
        from: "2025-01",
      }),
    ).rejects.toMatchObject({ status: 404 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("inverted date bound validation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects inverted daily, monthly, quarterly, semiannual, and yearly bounds before calling BOJ API", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected upstream BOJ API fetch"));

    const invertedPairs: Array<[string, string]> = [
      ["2026-12-10", "2026-12-08"],
      ["2026-06", "2025-12"],
      ["2025-Q3", "2025-05"],
      ["2025-04", "2025-Q1"],
      ["2025-H2", "2025-Q2"],
      ["2026", "2025"],
    ];

    for (const [from, to] of invertedPairs) {
      await expect(
        fetchSeriesData({
          db: "FM08",
          code: "FXERD04",
          frequencyHint: "DAILY",
          from,
          to,
        }),
      ).rejects.toMatchObject({ status: 400 });
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("allows overlapping cross-granularity bounds and equal bounds", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(
        JSON.stringify({
          STATUS: 200,
          RESULTSET: [
            {
              SERIES_CODE: "FXERD04",
              FREQUENCY: "DAILY",
              VALUES: { SURVEY_DATES: [20250215], VALUES: [152.5] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const validPairs: Array<[string, string]> = [
      ["2025-02-15", "2025-02-15"],
      ["2025-02", "2025-Q1"],
      ["2025-Q1", "2025-02"],
      ["2025-02-15", "2025-02"],
      ["2025-02", "2025-02-15"],
    ];

    for (const [from, to] of validPairs) {
      const res = await fetchSeriesData({
        db: "FM08",
        code: "FXERD04",
        frequencyHint: "DAILY",
        from,
        to,
      });
      expect(res[0]?.observations).toEqual([{ date: "2025-02-15", value: 152.5 }]);
    }

    expect(fetchMock).toHaveBeenCalledTimes(validPairs.length);
  });
});
