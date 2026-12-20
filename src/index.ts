import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import {
  BOJ_API_BASE,
  BojApiError,
  fetchSeriesData,
  searchSeries,
  type FetchContext,
} from "./boj";
import {
  formatPresetsMarkdown,
  formatSearchMarkdown,
  formatSeriesListMarkdown,
} from "./format";
import { renderDocsHtml } from "./html";
import {
  handleMcpPost,
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  MCP_SKILLS_EXTENSION,
  MCP_TOOLS,
} from "./mcp";
import { CATEGORIES, KNOWN_DBS, listPresets, resolveIndicator } from "./presets";
import {
  SKILL_CONTENT,
  SKILL_NAME,
  SKILL_URI,
  SKILL_URL,
} from "./skill";

const app = new Hono();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "HEAD", "OPTIONS", "DELETE"],
    allowHeaders: ["Content-Type", "Accept", "Mcp-Session-Id", "MCP-Protocol-Version"],
    exposeHeaders: ["MCP-Protocol-Version", "Mcp-Session-Id"],
    maxAge: 86400,
  }),
);

function getFetchCtx(c: Context): FetchContext | undefined {
  try {
    const ec = c.executionCtx;
    if (ec && typeof ec.waitUntil === "function") {
      return { waitUntil: (p) => ec.waitUntil(p) };
    }
  } catch {
    // No ExecutionContext in tests/non-Workers environments
  }
  return undefined;
}

function wantsMarkdown(c: Context, forceMd = false): boolean {
  if (forceMd) return true;
  const fmt = (c.req.query("format") || "").toLowerCase();
  if (fmt === "md" || fmt === "markdown") return true;
  if (fmt === "json") return false;
  const accept = (c.req.header("accept") || "").toLowerCase();
  return accept.includes("text/markdown");
}

function parseOptionalInt(val: string | undefined): number | undefined {
  if (!val || val.trim() === "") return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function respondBojError(c: Context, err: unknown): Response {
  if (err instanceof BojApiError) {
    const status = err.status === 400 || err.status === 404 ? err.status : 502;
    return c.json(
      {
        error: err.message,
        messageId: err.messageId,
      },
      status,
    );
  }
  return c.json(
    { error: err instanceof Error ? err.message : "Internal Server Error" },
    500,
  );
}

// Root: HTML docs or JSON API directory when Accept: application/json
app.get("/", (c) => {
  const accept = (c.req.header("accept") || "").toLowerCase();
  const fmt = (c.req.query("format") || "").toLowerCase();
  if (fmt === "json" || (accept.includes("application/json") && !accept.includes("text/html"))) {
    return c.json({
      service: "boj.2-38.com",
      description: "Bank of Japan (日本銀行) Official Time-Series Statistical Data API & SEP-2640 Read-Only MCP Server",
      upstream: BOJ_API_BASE,
      mcp: "https://boj.2-38.com/mcp",
      discovery: "https://boj.2-38.com/.well-known/mcp.json",
      skill: SKILL_URL,
      repository: "https://github.com/kandotrun/boj",
      feedback: {
        url: "https://kan.2-38.com/feedback",
        skillUrl: "https://kan.2-38.com/SKILL.md",
        mcpEndpoint: "https://kan.2-38.com/mcp",
        project: "kandotrun/boj",
      },
      endpoints: {
        health: "/health",
        presets: "/v1/presets",
        indicator: "/v1/indicators/:name",
        series: "/v1/series/:db/:code",
        search: "/v1/search?db=FM08&q=...",
        mcp: "/mcp",
        skill: "/skill.md",
      },
    });
  }
  return c.html(renderDocsHtml(), 200, {
    "Cache-Control": "public, max-age=300",
  });
});

// Health
app.get("/health", (c) =>
  c.json({
    ok: true,
    service: "boj.2-38.com",
    upstream: BOJ_API_BASE,
  }),
);

// Skill endpoints (exact bytes of skills/boj-mcp/SKILL.md)
const serveSkill = (c: Context) =>
  c.body(SKILL_CONTENT, 200, {
    "Content-Type": "text/markdown; charset=utf-8",
    "Cache-Control": "public, max-age=3600",
  });

app.get("/skill.md", serveSkill);
app.get("/SKILL.md", serveSkill);

// MCP Discovery JSON
app.get("/.well-known/mcp.json", (c) =>
  c.json(
    {
      name: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
      protocolVersion: MCP_PROTOCOL_VERSION,
      endpoint: "https://boj.2-38.com/mcp",
      transport: "streamable-http",
      auth: "none",
      readOnly: true,
      extensions: [MCP_SKILLS_EXTENSION],
      skills: [
        {
          name: SKILL_NAME,
          uri: SKILL_URI,
          url: SKILL_URL,
        },
      ],
      repository: "https://github.com/kandotrun/boj",
      tools: MCP_TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
      })),
    },
    200,
    { "Cache-Control": "public, max-age=3600" },
  ),
);

// REST: Presets
app.get("/v1/presets", (c) => {
  const category = c.req.query("category");
  const presets = listPresets(category);
  if (wantsMarkdown(c)) {
    return c.body(formatPresetsMarkdown(presets, category), 200, {
      "Content-Type": "text/markdown; charset=utf-8",
    });
  }
  return c.json({
    categories: CATEGORIES,
    databases: KNOWN_DBS,
    count: presets.length,
    presets,
  });
});

// REST: Indicator (supports .md suffix, ?format=md, Accept: text/markdown)
app.get("/v1/indicators/:name", async (c) => {
  const rawParam = c.req.param("name");
  const hasMdSuffix = rawParam.toLowerCase().endsWith(".md");
  const indicatorName = hasMdSuffix ? rawParam.slice(0, -3) : rawParam;

  const resolved = resolveIndicator(indicatorName);
  if (!resolved) {
    return c.json(
      {
        error: `Unknown indicator "${indicatorName}". See /v1/presets or pass DB:CODE (e.g. FM08:FXERD04).`,
      },
      404,
    );
  }

  const from = c.req.query("from");
  const to = c.req.query("to");
  const limit = parseOptionalInt(c.req.query("limit"));

  try {
    const seriesList =
      resolved.kind === "preset"
        ? await fetchSeriesData({
            db: resolved.preset.db,
            code: resolved.preset.code,
            frequencyHint: resolved.preset.frequency,
            from,
            to,
            limit,
            defaultLimit: 12,
            ctx: getFetchCtx(c),
          })
        : await fetchSeriesData({
            db: resolved.db,
            code: resolved.code,
            from,
            to,
            limit,
            defaultLimit: 12,
            ctx: getFetchCtx(c),
          });

    const slug = resolved.kind === "preset" ? resolved.preset.slug : undefined;

    if (wantsMarkdown(c, hasMdSuffix)) {
      return c.body(formatSeriesListMarkdown(seriesList, slug), 200, {
        "Content-Type": "text/markdown; charset=utf-8",
      });
    }

    return c.json({
      indicator: slug ?? `${resolved.kind === "direct" ? `${resolved.db}:${resolved.code}` : ""}`,
      source: "日本銀行 時系列統計データ検索サイト",
      series: seriesList.length === 1 ? seriesList[0] : seriesList,
    });
  } catch (err) {
    return respondBojError(c, err);
  }
});

// REST: Direct series
app.get("/v1/series/:db/:code", async (c) => {
  const db = c.req.param("db");
  const rawCode = c.req.param("code");
  const hasMdSuffix = rawCode.toLowerCase().endsWith(".md");
  const code = hasMdSuffix ? rawCode.slice(0, -3) : rawCode;

  const from = c.req.query("from");
  const to = c.req.query("to");
  const limit = parseOptionalInt(c.req.query("limit"));

  try {
    const seriesList = await fetchSeriesData({
      db,
      code,
      from,
      to,
      limit,
      defaultLimit: 20,
      ctx: getFetchCtx(c),
    });

    if (wantsMarkdown(c, hasMdSuffix)) {
      return c.body(formatSeriesListMarkdown(seriesList), 200, {
        "Content-Type": "text/markdown; charset=utf-8",
      });
    }

    return c.json({
      db: db.toUpperCase(),
      source: "日本銀行 時系列統計データ検索サイト",
      series: seriesList.length === 1 ? seriesList[0] : seriesList,
    });
  } catch (err) {
    return respondBojError(c, err);
  }
});

// REST: Search metadata
app.get("/v1/search", async (c) => {
  const db = c.req.query("db");
  if (!db || !db.trim()) {
    return c.json(
      {
        error: "Query parameter `db` is required (e.g. ?db=FM08&q=ドル).",
        knownDatabases: KNOWN_DBS,
      },
      400,
    );
  }

  const query = c.req.query("q") ?? c.req.query("query");
  const frequency = c.req.query("frequency");
  const excludeParam = (c.req.query("excludeDiscontinued") ?? "true").toLowerCase();
  const excludeDiscontinued = excludeParam !== "false" && excludeParam !== "0";
  const limit = parseOptionalInt(c.req.query("limit"));

  try {
    const result = await searchSeries({
      db,
      query,
      frequency,
      excludeDiscontinued,
      limit,
      ctx: getFetchCtx(c),
    });

    if (wantsMarkdown(c)) {
      return c.body(formatSearchMarkdown(result), 200, {
        "Content-Type": "text/markdown; charset=utf-8",
      });
    }

    return c.json(result);
  } catch (err) {
    return respondBojError(c, err);
  }
});

// MCP Streamable HTTP endpoint
app.post("/mcp", async (c) => handleMcpPost(c.req.raw, getFetchCtx(c)));

app.get("/mcp", (c) =>
  c.json(
    {
      error: "Use POST /mcp with JSON-RPC 2.0 payloads (Streamable HTTP stateless mode).",
      discovery: "https://boj.2-38.com/.well-known/mcp.json",
    },
    405,
    { Allow: "POST, OPTIONS, DELETE" },
  ),
);

app.delete("/mcp", (c) => c.body(null, 204));

app.notFound((c) => c.json({ error: "Not Found" }, 404));

export default app;
