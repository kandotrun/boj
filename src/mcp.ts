import { BojApiError, fetchSeriesData, searchSeries, type FetchContext } from "./boj";
import {
  formatPresetsMarkdown,
  formatSearchMarkdown,
  formatSeriesListMarkdown,
} from "./format";
import { listPresets, resolveIndicator } from "./presets";
import {
  getSkillMetadata,
  SKILL_CONTENT,
  SKILL_DESCRIPTION,
  SKILL_NAME,
  SKILL_URI,
} from "./skill";

export const MCP_SERVER_NAME = "boj-mcp";
export const MCP_SERVER_VERSION = "1.0.0";
export const MCP_PROTOCOL_VERSION = "2025-03-26";
export const MCP_SKILLS_EXTENSION = "io.modelcontextprotocol/skills";
export const MCP_INSTRUCTIONS =
  "Read skill://boj-mcp/SKILL.md for BOJ preset slugs, Japanese aliases, and DB codes; start with get_indicator.";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required?: string[];
  };
  annotations: {
    readOnlyHint: true;
    openWorldHint: true;
  };
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "get_indicator",
    description:
      "Fetch BOJ data by preset/alias (usdjpy,ドル円,call_rate,cgpi,m2,tankan) or DB:CODE.",
    inputSchema: {
      type: "object",
      properties: {
        indicator: { type: "string", description: "Slug, alias, or DB:CODE" },
        from: { type: "string", description: "Start (YYYY-MM/Q1)" },
        to: { type: "string", description: "End date" },
        limit: { type: "integer", description: "Max pts (12, <=60)" },
      },
      required: ["indicator"],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "list_presets",
    description: "List built-in BOJ presets, aliases, and codes.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string", description: "fx|rates|prices|money|tankan|bop" },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "search_series",
    description: "Search BOJ series in a DB (FM08,FM01,IR01,IR04,MD01,MD02,PR02).",
    inputSchema: {
      type: "object",
      properties: {
        db: { type: "string", description: "DB code" },
        query: { type: "string", description: "Keyword" },
        frequency: { type: "string", description: "DAILY|MONTHLY|QUARTERLY|ANNUAL" },
        limit: { type: "integer", description: "Max rows (15)" },
      },
      required: ["db"],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "get_series",
    description: "Fetch BOJ series by DB and code(s).",
    inputSchema: {
      type: "object",
      properties: {
        db: { type: "string", description: "DB code" },
        code: { type: "string", description: "Code(s), comma-separated" },
        from: { type: "string", description: "Start date" },
        to: { type: "string", description: "End date" },
        limit: { type: "integer", description: "Max pts (20, <=60)" },
      },
      required: ["db", "code"],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
];

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

function okResponse(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: "2.0", id, result };
}

function errorResponse(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  };
}

function asString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

async function handleToolCall(
  name: string,
  args: Record<string, unknown>,
  ctx?: FetchContext,
): Promise<{ content: Array<{ type: "text"; text: string }>; isError?: true }> {
  try {
    if (name === "get_indicator") {
      const indicator = asString(args.indicator)?.trim();
      if (!indicator) {
        return {
          content: [{ type: "text", text: "Error: `indicator` is required." }],
          isError: true,
        };
      }
      const resolved = resolveIndicator(indicator);
      if (!resolved) {
        return {
          content: [
            {
              type: "text",
              text: `Unknown indicator "${indicator}". Call list_presets to see built-in slugs/aliases, or pass DB:CODE (e.g. FM08:FXERD04).`,
            },
          ],
          isError: true,
        };
      }

      const from = asString(args.from);
      const to = asString(args.to);
      const limit = asNumber(args.limit);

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
              ctx,
            })
          : await fetchSeriesData({
              db: resolved.db,
              code: resolved.code,
              from,
              to,
              limit,
              defaultLimit: 12,
              ctx,
            });

      const text = formatSeriesListMarkdown(
        seriesList,
        resolved.kind === "preset" ? resolved.preset.slug : undefined,
      );
      return { content: [{ type: "text", text }] };
    }

    if (name === "list_presets") {
      const category = asString(args.category);
      const presets = listPresets(category);
      return { content: [{ type: "text", text: formatPresetsMarkdown(presets, category) }] };
    }

    if (name === "search_series") {
      const db = asString(args.db)?.trim();
      if (!db) {
        return {
          content: [{ type: "text", text: "Error: `db` is required (e.g. FM08, FM01, IR04, MD02, PR02)." }],
          isError: true,
        };
      }
      const result = await searchSeries({
        db,
        query: asString(args.query),
        frequency: asString(args.frequency),
        limit: asNumber(args.limit),
        excludeDiscontinued: true,
        ctx,
      });
      return { content: [{ type: "text", text: formatSearchMarkdown(result) }] };
    }

    if (name === "get_series") {
      const db = asString(args.db)?.trim();
      const code = asString(args.code)?.trim();
      if (!db || !code) {
        return {
          content: [{ type: "text", text: "Error: both `db` and `code` are required." }],
          isError: true,
        };
      }
      const seriesList = await fetchSeriesData({
        db,
        code,
        from: asString(args.from),
        to: asString(args.to),
        limit: asNumber(args.limit),
        defaultLimit: 20,
        ctx,
      });
      return { content: [{ type: "text", text: formatSeriesListMarkdown(seriesList) }] };
    }

    return {
      content: [{ type: "text", text: `Unknown tool: "${name}"` }],
      isError: true,
    };
  } catch (err) {
    const msg =
      err instanceof BojApiError
        ? `BOJ API Error (${err.messageId ?? err.status}): ${err.message}`
        : `Error: ${err instanceof Error ? err.message : String(err)}`;
    return { content: [{ type: "text", text: msg }], isError: true };
  }
}

export async function dispatchJsonRpc(
  req: JsonRpcRequest,
  ctx?: FetchContext,
): Promise<JsonRpcResponse | null> {
  if (req?.id != null && typeof req.id !== "string" && typeof req.id !== "number") {
    return errorResponse(null, -32600, "Invalid Request: invalid id");
  }
  if (!req || req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return errorResponse(null, -32600, "Invalid Request");
  }

  // Notifications (no id) get no JSON-RPC response
  const isNotification = req.id === undefined;
  const id = req.id ?? null;

  if (req.method.startsWith("notifications/")) {
    return null;
  }

  const params = (req.params ?? {}) as Record<string, unknown>;

  switch (req.method) {
    case "initialize": {
      const requestedVersion = asString(params.protocolVersion);
      return okResponse(id, {
        protocolVersion: requestedVersion || MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: {},
          resources: {},
          extensions: {
            [MCP_SKILLS_EXTENSION]: {},
          },
        },
        serverInfo: {
          name: MCP_SERVER_NAME,
          version: MCP_SERVER_VERSION,
        },
        instructions: MCP_INSTRUCTIONS,
      });
    }

    case "ping": {
      return okResponse(id, {});
    }

    case "server/discover": {
      const meta = await getSkillMetadata();
      return okResponse(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        serverInfo: {
          name: MCP_SERVER_NAME,
          version: MCP_SERVER_VERSION,
        },
        capabilities: {
          tools: {},
          resources: {},
          extensions: {
            [MCP_SKILLS_EXTENSION]: {},
          },
        },
        extensions: [MCP_SKILLS_EXTENSION],
        skills: [
          {
            name: meta.name,
            description: meta.description,
            uri: meta.uri,
            version: meta.version,
            digest: meta.digest,
            byteLength: meta.byteLength,
          },
        ],
      });
    }

    case "tools/list": {
      return okResponse(id, { tools: MCP_TOOLS });
    }

    case "tools/call": {
      const toolName = asString(params.name);
      if (!toolName) {
        return errorResponse(id, -32602, "Invalid params: `name` is required");
      }
      const toolArgs =
        params.arguments && typeof params.arguments === "object"
          ? (params.arguments as Record<string, unknown>)
          : {};
      const result = await handleToolCall(toolName, toolArgs, ctx);
      return okResponse(id, result);
    }

    case "skills/list": {
      const meta = await getSkillMetadata();
      return okResponse(id, {
        resultType: "complete",
        ttlMs: 86_400_000,
        cacheScope: "public",
        skills: [
          {
            name: meta.name,
            description: meta.description,
            uri: meta.uri,
            version: meta.version,
            license: meta.license,
            digest: meta.digest,
            byteLength: meta.byteLength,
          },
        ],
      });
    }

    case "skills/get": {
      const name = asString(params.name)?.trim();
      const uri = asString(params.uri)?.trim();
      const matches =
        (name && name === SKILL_NAME) ||
        (uri && uri === SKILL_URI);
      if (!matches) {
        return errorResponse(id, -32002, `Skill not found: ${name ?? uri ?? "(missing)"}`);
      }
      const meta = await getSkillMetadata();
      return okResponse(id, {
        resultType: "complete",
        skill: {
          name: meta.name,
          description: meta.description,
          uri: meta.uri,
          version: meta.version,
          license: meta.license,
          digest: meta.digest,
          byteLength: meta.byteLength,
          content: SKILL_CONTENT,
        },
      });
    }

    case "resources/list": {
      return okResponse(id, {
        resources: [
          {
            uri: SKILL_URI,
            name: SKILL_NAME,
            description: SKILL_DESCRIPTION,
            mimeType: "text/markdown",
          },
        ],
      });
    }

    case "resources/read": {
      const uri = asString(params.uri)?.trim();
      if (uri !== SKILL_URI) {
        return errorResponse(id, -32002, `Resource not found: ${uri ?? "(missing)"}`);
      }
      return okResponse(id, {
        contents: [
          {
            uri: SKILL_URI,
            mimeType: "text/markdown",
            text: SKILL_CONTENT,
          },
        ],
      });
    }

    default: {
      if (isNotification) return null;
      return errorResponse(id, -32601, `Method not found: ${req.method}`);
    }
  }
}

export async function handleMcpPost(request: Request, ctx?: FetchContext): Promise<Response> {
  const accept = (request.headers.get("accept") || "*/*").toLowerCase();
  const acceptsJson =
    accept.includes("application/json") ||
    accept.includes("*/*") ||
    accept.includes("application/*") ||
    accept === "";
  const acceptsSse = accept.includes("text/event-stream");

  if (!acceptsJson && !acceptsSse) {
    return new Response(
      JSON.stringify(
        errorResponse(null, -32600, "Not Acceptable: Accept must include application/json or text/event-stream"),
      ),
      {
        status: 406,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify(errorResponse(null, -32700, "Parse error: invalid JSON")), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
  };

  if (Array.isArray(body)) {
    if (body.length === 0) {
      return new Response(JSON.stringify(errorResponse(null, -32600, "Invalid Request: empty batch")), {
        status: 400,
        headers,
      });
    }
    const responses = (
      await Promise.all(body.map((item) => dispatchJsonRpc(item as JsonRpcRequest, ctx)))
    ).filter((r): r is JsonRpcResponse => r !== null);

    if (responses.length === 0) {
      return new Response(null, { status: 202, headers: { "MCP-Protocol-Version": MCP_PROTOCOL_VERSION } });
    }
    return new Response(JSON.stringify(responses), { status: 200, headers });
  }

  const response = await dispatchJsonRpc(body as JsonRpcRequest, ctx);
  if (response === null) {
    return new Response(null, { status: 202, headers: { "MCP-Protocol-Version": MCP_PROTOCOL_VERSION } });
  }
  return new Response(JSON.stringify(response), { status: 200, headers });
}
