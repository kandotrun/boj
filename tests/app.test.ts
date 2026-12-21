import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../src/index";
import { MCP_SKILLS_EXTENSION, MCP_TOOLS } from "../src/mcp";
import { getSkillMetadata, SKILL_CONTENT, SKILL_NAME, SKILL_URI } from "../src/skill";

const MOCK_USDJPY_RESPONSE = {
  STATUS: 200,
  MESSAGEID: "M181000I",
  RESULTSET: [
    {
      SERIES_CODE: "FXERD04",
      NAME_OF_TIME_SERIES_J: "東京市場　ドル・円　スポット　17時時点",
      UNIT_J: "￥／＄",
      FREQUENCY: "DAILY",
      CATEGORY_J: "外国為替市況",
      LAST_UPDATE: 20261211,
      VALUES: {
        SURVEY_DATES: [20261207, 20261208, 20261209, 20261210],
        VALUES: [null, 160.5, 161.22, null],
      },
    },
  ],
};

const MOCK_FM08_METADATA = {
  STATUS: 200,
  DB: "FM08",
  RESULTSET: [
    {
      SERIES_CODE: "",
      NAME_OF_TIME_SERIES_J: "外国為替相場状況(日次)",
      FREQUENCY: "",
      END_OF_THE_TIME_SERIES: "",
    },
    {
      SERIES_CODE: "FXERD04",
      NAME_OF_TIME_SERIES_J: "東京市場　ドル・円　スポット　17時時点",
      NAME_OF_TIME_SERIES: "US.Dollar/Yen Spot Rate at 17:00 in JST",
      UNIT_J: "￥／＄",
      FREQUENCY: "DAILY",
      CATEGORY_J: "外国為替市況",
      END_OF_THE_TIME_SERIES: "20261209",
    },
    {
      SERIES_CODE: "FXERD37",
      NAME_OF_TIME_SERIES_J: "（更新停止）東京市場　ドル・円　オプション出来高（2012年1月31日まで）",
      NAME_OF_TIME_SERIES: "(Discontinued) FX Options",
      UNIT_J: "百万ドル",
      FREQUENCY: "DAILY",
      CATEGORY_J: "外国為替市況",
      END_OF_THE_TIME_SERIES: "20120131",
    },
  ],
};

function mockUpstreamFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes("/getDataCode")) {
      return new Response(JSON.stringify(MOCK_USDJPY_RESPONSE), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/getMetadata") && url.includes("db=FM08")) {
      return new Response(JSON.stringify(MOCK_FM08_METADATA), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ STATUS: 400, MESSAGEID: "M181005E", MESSAGE: "DB名が正しくありません。" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  });
}

async function mcpPost(
  payload: unknown,
  accept = "application/json, text/event-stream",
): Promise<Response> {
  return app.request("https://boj.2-38.com/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: accept,
    },
    body: JSON.stringify(payload),
  });
}

describe("SEP-2640 SKILL.md byte-for-byte sync and digest", () => {
  it("matches skills/boj-mcp/SKILL.md byte-for-byte with src/skill.ts and /skill.md", async () => {
    const diskBytes = readFileSync(resolve(process.cwd(), "skills/boj-mcp/SKILL.md"));
    const diskText = diskBytes.toString("utf8");

    expect(SKILL_CONTENT).toBe(diskText);

    const expectedSha = `sha256:${createHash("sha256").update(diskBytes).digest("hex")}`;
    const meta = await getSkillMetadata();
    expect(meta.digest).toBe(expectedSha);
    expect(meta.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(meta.byteLength).toBe(diskBytes.byteLength);

    for (const path of ["/skill.md", "/SKILL.md"]) {
      const res = await app.request(`https://boj.2-38.com${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
      const body = await res.text();
      expect(body).toBe(diskText);
    }
  });
});

describe("REST API endpoints", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("serves HTML docs at / and JSON directory when Accept: application/json", async () => {
    const htmlRes = await app.request("https://boj.2-38.com/");
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("content-type")).toContain("text/html");
    const html = await htmlRes.text();
    expect(html).toContain("boj.2-38.com");
    expect(html).toContain("SEP-2640");
    expect(html).toContain("npx skills add kandotrun/boj");
    expect(html).toContain("日本銀行");

    const jsonRes = await app.request("https://boj.2-38.com/", {
      headers: { Accept: "application/json" },
    });
    expect(jsonRes.status).toBe(200);
    const dir = (await jsonRes.json()) as Record<string, unknown>;
    expect(dir.service).toBe("boj.2-38.com");
    expect(dir.mcp).toBe("https://boj.2-38.com/mcp");
  });

  it("serves /health and /.well-known/mcp.json with open CORS", async () => {
    const health = await app.request("https://boj.2-38.com/health");
    expect(health.status).toBe(200);
    expect(health.headers.get("access-control-allow-origin")).toBe("*");
    expect(await health.json()).toEqual({
      ok: true,
      service: "boj.2-38.com",
      upstream: "https://www.stat-search.boj.or.jp/api/v1",
    });

    const discoveryRes = await app.request("https://boj.2-38.com/.well-known/mcp.json");
    expect(discoveryRes.status).toBe(200);
    const discovery = (await discoveryRes.json()) as Record<string, unknown>;
    expect(discovery.endpoint).toBe("https://boj.2-38.com/mcp");
    expect(discovery.transport).toBe("streamable-http");
    expect(discovery.auth).toBe("none");
    expect(discovery.readOnly).toBe(true);
    expect(discovery.extensions).toEqual([MCP_SKILLS_EXTENSION]);
    expect(discovery.skills).toEqual([
      { name: SKILL_NAME, uri: SKILL_URI, url: "https://boj.2-38.com/skill.md" },
    ]);
    expect(discovery.repository).toBe("https://github.com/kandotrun/boj");
    expect(Array.isArray(discovery.tools)).toBe(true);
  });

  it("serves /v1/presets in JSON and Markdown", async () => {
    const jsonRes = await app.request("https://boj.2-38.com/v1/presets?category=fx");
    expect(jsonRes.status).toBe(200);
    const data = (await jsonRes.json()) as { count: number; presets: Array<{ slug: string }> };
    expect(data.count).toBeGreaterThanOrEqual(4);

    const mdRes = await app.request("https://boj.2-38.com/v1/presets?format=md");
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const md = await mdRes.text();
    expect(md).toContain("`usdjpy`");
    expect(md).toContain("FM08:FXERD04");
  });

  it("serves /v1/indicators/:name in JSON, .md suffix, and Japanese alias", async () => {
    mockUpstreamFetch();

    const jsonRes = await app.request("https://boj.2-38.com/v1/indicators/%E3%83%89%E3%83%AB%E5%86%86");
    expect(jsonRes.status).toBe(200);
    const json = (await jsonRes.json()) as {
      indicator: string;
      series: { code: string; observations: Array<{ date: string; value: number }>; summary: { delta: number } };
    };
    expect(json.indicator).toBe("usdjpy");
    expect(json.series.code).toBe("FXERD04");
    expect(json.series.observations).toHaveLength(2);
    expect(json.series.summary.delta).toBe(0.72);

    const mdRes = await app.request("https://boj.2-38.com/v1/indicators/usdjpy.md");
    expect(mdRes.status).toBe(200);
    expect(mdRes.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const md = await mdRes.text();
    expect(md).toContain("161.22");
    expect(md).toContain("| 2026-12-09 | 161.22 |");

    const notFound = await app.request("https://boj.2-38.com/v1/indicators/no_such_indicator");
    expect(notFound.status).toBe(404);
  });

  it("serves /v1/series/:db/:code and /v1/search with discontinued filtering", async () => {
    mockUpstreamFetch();

    const seriesRes = await app.request("https://boj.2-38.com/v1/series/FM08/FXERD04?format=md");
    expect(seriesRes.status).toBe(200);
    expect(await seriesRes.text()).toContain("FM08:FXERD04");

    const searchActive = await app.request("https://boj.2-38.com/v1/search?db=FM08&q=%E3%83%89%E3%83%AB");
    expect(searchActive.status).toBe(200);
    const activeJson = (await searchActive.json()) as { items: Array<{ code: string }> };
    expect(activeJson.items.map((i) => i.code)).toEqual(["FXERD04"]);

    const searchAll = await app.request(
      "https://boj.2-38.com/v1/search?db=FM08&q=%E3%83%89%E3%83%AB&excludeDiscontinued=false",
    );
    const allJson = (await searchAll.json()) as { items: Array<{ code: string }> };
    expect(allJson.items.map((i) => i.code)).toEqual(["FXERD04", "FXERD37"]);

    const missingDb = await app.request("https://boj.2-38.com/v1/search");
    expect(missingDb.status).toBe(400);
  });
});

describe("MCP Streamable HTTP & SEP-2640", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces tools/list JSON length <= 1,800 chars with 4 read-only tools", async () => {
    const res = await mcpPost({ jsonrpc: "2.0", id: 1, method: "tools/list" }, "application/json");
    expect(res.status).toBe(200);
    const payload = (await res.json()) as { result: { tools: typeof MCP_TOOLS } };
    const fullEnvelopeJson = JSON.stringify(payload);
    const toolsJson = JSON.stringify(payload.result);
    expect(fullEnvelopeJson.length).toBeLessThanOrEqual(1800);
    expect(toolsJson.length).toBeLessThanOrEqual(1800);
    expect(payload.result.tools).toHaveLength(4);
    expect(payload.result.tools.map((t) => t.name)).toEqual([
      "get_indicator",
      "list_presets",
      "search_series",
      "get_series",
    ]);
    for (const tool of payload.result.tools) {
      expect(tool.annotations).toEqual({ readOnlyHint: true, openWorldHint: true });
    }
  });

  it("handles initialize, notifications/initialized, server/discover, skills/list, skills/get, resources/*", async () => {
    const initRes = await mcpPost({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } },
    });
    expect(initRes.status).toBe(200);
    const init = (await initRes.json()) as {
      result: {
        capabilities: { tools: object; resources: object; extensions: Record<string, object> };
        instructions: string;
      };
    };
    expect(init.result.capabilities.extensions[MCP_SKILLS_EXTENSION]).toEqual({});
    expect(init.result.instructions).toContain(SKILL_URI);
    expect(init.result.instructions).not.toContain("\n");

    const notifRes = await mcpPost({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(notifRes.status).toBe(202);

    const discoverRes = await mcpPost({ jsonrpc: "2.0", id: 2, method: "server/discover" });
    const discover = (await discoverRes.json()) as {
      result: { extensions: string[]; skills: Array<{ name: string; digest: string }> };
    };
    expect(discover.result.extensions).toContain(MCP_SKILLS_EXTENSION);
    expect(discover.result.skills[0]?.name).toBe(SKILL_NAME);

    const listRes = await mcpPost({ jsonrpc: "2.0", id: 3, method: "skills/list" });
    const list = (await listRes.json()) as {
      result: {
        resultType: string;
        ttlMs: number;
        cacheScope: string;
        skills: Array<{ name: string; uri: string; digest: string; byteLength: number }>;
      };
    };
    const meta = await getSkillMetadata();
    expect(list.result.resultType).toBe("complete");
    expect(list.result.ttlMs).toBeGreaterThan(0);
    expect(list.result.cacheScope).toBe("public");
    expect(list.result.skills[0]?.digest).toBe(meta.digest);
    expect(list.result.skills[0]?.byteLength).toBe(meta.byteLength);

    const getRes = await mcpPost({
      jsonrpc: "2.0",
      id: 4,
      method: "skills/get",
      params: { name: SKILL_NAME },
    });
    const got = (await getRes.json()) as {
      result: { resultType: string; skill: { content: string; digest: string } };
    };
    expect(got.result.resultType).toBe("complete");
    expect(got.result.skill.content).toBe(SKILL_CONTENT);
    expect(got.result.skill.digest).toBe(meta.digest);

    const missingSkill = await mcpPost({
      jsonrpc: "2.0",
      id: 5,
      method: "skills/get",
      params: { name: "nonexistent" },
    });
    const missingSkillJson = (await missingSkill.json()) as { error: { code: number } };
    expect(missingSkillJson.error.code).toBe(-32002);

    const resList = await mcpPost({ jsonrpc: "2.0", id: 6, method: "resources/list" });
    const resListJson = (await resList.json()) as {
      result: { resources: Array<{ uri: string; mimeType: string }> };
    };
    expect(resListJson.result.resources[0]?.uri).toBe(SKILL_URI);

    const resRead = await mcpPost({
      jsonrpc: "2.0",
      id: 7,
      method: "resources/read",
      params: { uri: SKILL_URI },
    });
    const resReadJson = (await resRead.json()) as {
      result: { contents: Array<{ uri: string; text: string }> };
    };
    expect(resReadJson.result.contents[0]?.text).toBe(SKILL_CONTENT);

    const missingRes = await mcpPost({
      jsonrpc: "2.0",
      id: 8,
      method: "resources/read",
      params: { uri: "skill://unknown/SKILL.md" },
    });
    expect(((await missingRes.json()) as { error: { code: number } }).error.code).toBe(-32002);
  });

  it("executes all 4 MCP tools returning compact Markdown without structuredContent", async () => {
    mockUpstreamFetch();

    const indRes = await mcpPost({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: { name: "get_indicator", arguments: { indicator: "ドル円" } },
    });
    const ind = (await indRes.json()) as {
      result: { content: Array<{ type: string; text: string }>; structuredContent?: unknown };
    };
    expect(ind.result.structuredContent).toBeUndefined();
    expect(ind.result.content[0]?.type).toBe("text");
    expect(ind.result.content[0]?.text).toContain("161.22");
    expect(ind.result.content[0]?.text).toContain("| Date | Value |");

    const presetsRes = await mcpPost({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "list_presets", arguments: { category: "tankan" } },
    });
    const presets = (await presetsRes.json()) as {
      result: { content: Array<{ text: string }>; structuredContent?: unknown };
    };
    expect(presets.result.structuredContent).toBeUndefined();
    expect(presets.result.content[0]?.text).toContain("tankan_large_mfg");

    const searchRes = await mcpPost({
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: { name: "search_series", arguments: { db: "FM08", query: "ドル" } },
    });
    const search = (await searchRes.json()) as {
      result: { content: Array<{ text: string }>; structuredContent?: unknown };
    };
    expect(search.result.structuredContent).toBeUndefined();
    expect(search.result.content[0]?.text).toContain("FXERD04");
    expect(search.result.content[0]?.text).not.toContain("FXERD37");

    const seriesRes = await mcpPost({
      jsonrpc: "2.0",
      id: 13,
      method: "tools/call",
      params: { name: "get_series", arguments: { db: "FM08", code: "FXERD04" } },
    });
    const series = (await seriesRes.json()) as {
      result: { content: Array<{ text: string }>; structuredContent?: unknown };
    };
    expect(series.result.structuredContent).toBeUndefined();
    expect(series.result.content[0]?.text).toContain("FM08:FXERD04");
  });

  it("returns 400 on REST and isError on MCP when from is later than to without contacting BOJ", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected upstream BOJ API fetch"));

    const restRes = await app.request(
      "https://boj.2-38.com/v1/indicators/usdjpy?from=2026-12-10&to=2026-12-08",
    );
    expect(restRes.status).toBe(400);
    const restBody = (await restRes.json()) as { error: string };
    expect(restBody.error).toContain("from");

    const mcpRes = await mcpPost({
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: {
        name: "get_indicator",
        arguments: { indicator: "usdjpy", from: "2026-12-10", to: "2026-12-08" },
      },
    });
    const mcpBody = (await mcpRes.json()) as {
      result: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(mcpBody.result.isError).toBe(true);
    expect(mcpBody.result.content[0]?.text).toContain("from");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
