import {
  LARGE_METADATA_DBS,
  type CuratedMetadataEntry,
  type Frequency,
} from "./presets";

export const BOJ_API_BASE = "https://www.stat-search.boj.or.jp/api/v1";
export const USER_AGENT = "boj.2-38.com/1.0";
export const MAX_METADATA_BYTES = 4 * 1024 * 1024; // 4 MB safety ceiling for Workers

export const CACHE_TTL_DAILY = 1800; // 30 minutes
export const CACHE_TTL_PERIODIC = 21600; // 6 hours
export const CACHE_TTL_METADATA = 86400; // 24 hours

export class BojApiError extends Error {
  readonly status: number;
  readonly messageId?: string;

  constructor(message: string, status = 502, messageId?: string) {
    super(message);
    this.name = "BojApiError";
    this.status = status;
    this.messageId = messageId;
  }
}

class MetadataTooLargeError extends Error {
  readonly byteLength: number;
  constructor(byteLength: number) {
    super(`Metadata payload too large (${byteLength} bytes)`);
    this.name = "MetadataTooLargeError";
    this.byteLength = byteLength;
  }
}

export interface BojDataSeriesRaw {
  SERIES_CODE: string;
  NAME_OF_TIME_SERIES_J?: string;
  NAME_OF_TIME_SERIES?: string;
  UNIT_J?: string;
  UNIT?: string;
  FREQUENCY?: string;
  CATEGORY_J?: string;
  CATEGORY?: string;
  LAST_UPDATE?: number | string;
  VALUES?: {
    SURVEY_DATES?: Array<number | string>;
    VALUES?: Array<number | string | null>;
  };
}

export interface BojDataResponseRaw {
  STATUS: number;
  MESSAGEID?: string;
  MESSAGE?: string;
  DATE?: string;
  NEXTPOSITION?: number | null;
  RESULTSET?: BojDataSeriesRaw[];
}

export interface BojMetadataEntryRaw {
  SERIES_CODE?: string;
  NAME_OF_TIME_SERIES_J?: string;
  NAME_OF_TIME_SERIES?: string;
  UNIT_J?: string;
  UNIT?: string;
  FREQUENCY?: string;
  CATEGORY_J?: string;
  CATEGORY?: string;
  START_OF_THE_TIME_SERIES?: string;
  END_OF_THE_TIME_SERIES?: string;
  LAST_UPDATE?: string;
}

export interface BojMetadataResponseRaw {
  STATUS: number;
  MESSAGEID?: string;
  MESSAGE?: string;
  DB?: string;
  RESULTSET?: BojMetadataEntryRaw[];
}

export interface Observation {
  date: string;
  value: number;
}

export interface SeriesSummary {
  latest: Observation | null;
  previous: Observation | null;
  delta: number | null;
  deltaPct: number | null;
  min: Observation | null;
  max: Observation | null;
}

export interface NormalizedSeries {
  db: string;
  code: string;
  name: string;
  unit: string;
  frequency: string;
  category: string;
  lastUpdate: string | null;
  totalObservations: number;
  observations: Observation[];
  summary: SeriesSummary;
}

export interface SearchSeriesItem {
  code: string;
  name: string;
  nameEn?: string;
  unit: string;
  frequency: string;
  category: string;
  endDate: string;
  discontinued: boolean;
}

export interface SearchSeriesResult {
  db: string;
  query: string | null;
  frequency: string | null;
  excludeDiscontinued: boolean;
  totalMatches: number;
  items: SearchSeriesItem[];
  curatedFallback: boolean;
  note?: string;
}

export interface FetchContext {
  waitUntil?: (promise: Promise<unknown>) => void;
}

export interface ParsedDateSpec {
  year: number;
  month?: number;
  day?: number;
  quarter?: number;
  half?: number;
}

export function cleanDisplayText(value: string | undefined | null): string {
  if (!value) return "";
  return value.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export function formatSurveyDate(raw: number | string, frequency?: string): string {
  const s = String(raw).trim();
  const freq = (frequency ?? "").toUpperCase();
  if (/^\d{8}$/.test(s)) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  if (/^\d{6}$/.test(s)) {
    const year = s.slice(0, 4);
    const part = s.slice(4, 6);
    if (freq === "QUARTERLY") {
      return `${year}-Q${Number(part)}`;
    }
    if (freq === "SEMIANNUAL") {
      return `${year}-H${Number(part)}`;
    }
    return `${year}-${part}`;
  }
  if (/^\d{4}$/.test(s)) {
    return s;
  }
  return s;
}

export function formatLastUpdate(raw: number | string | undefined | null): string | null {
  if (raw === undefined || raw === null || raw === "") return null;
  return formatSurveyDate(raw, "DAILY");
}

export function parseUserDate(input: string): ParsedDateSpec | null {
  const s = input.normalize("NFKC").trim().toUpperCase();
  if (!s) return null;

  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)
    ?? s.match(/^(\d{4})[-/]?(\d{2})[-/]?(\d{2})$/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (day >= 1 && day <= (days[month - 1] ?? 0)) {
      return { year, month, day };
    }
    return null;
  }

  m = s.match(/^(\d{4})-?Q([1-4])$/);
  if (m) {
    return { year: Number(m[1]), quarter: Number(m[2]) };
  }

  m = s.match(/^(\d{4})-?H([1-2])$/);
  if (m) {
    return { year: Number(m[1]), half: Number(m[2]) };
  }

  m = s.match(/^(\d{4})[-/]?(\d{2})$/);
  if (m) {
    const year = Number(m[1]);
    const part = Number(m[2]);
    if (part >= 1 && part <= 12) {
      return { year, month: part };
    }
    return null;
  }

  m = s.match(/^(\d{4})$/);
  if (m) {
    return { year: Number(m[1]) };
  }

  return null;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function resolveQuarter(spec: ParsedDateSpec, bound: "from" | "to"): number {
  if (spec.quarter !== undefined) return spec.quarter;
  if (spec.month !== undefined) return Math.ceil(spec.month / 3);
  if (spec.half !== undefined) {
    return bound === "from" ? (spec.half === 1 ? 1 : 3) : spec.half === 1 ? 2 : 4;
  }
  return bound === "from" ? 1 : 4;
}

function resolveHalf(spec: ParsedDateSpec, bound: "from" | "to"): number {
  if (spec.half !== undefined) return spec.half;
  if (spec.quarter !== undefined) return spec.quarter <= 2 ? 1 : 2;
  if (spec.month !== undefined) return spec.month <= 6 ? 1 : 2;
  return bound === "from" ? 1 : 2;
}

export function toBojDateParam(
  spec: ParsedDateSpec,
  bound: "from" | "to",
  frequency?: string,
): string {
  const freq = (frequency ?? "").toUpperCase();
  if (freq === "ANNUAL") {
    return String(spec.year);
  }
  if (freq === "QUARTERLY") {
    return `${spec.year}${pad2(resolveQuarter(spec, bound))}`;
  }
  if (freq === "SEMIANNUAL") {
    return `${spec.year}${pad2(resolveHalf(spec, bound))}`;
  }
  // DAILY, WEEKLY, MONTHLY, or unknown -> YYYYMM
  if (spec.month !== undefined) {
    return `${spec.year}${pad2(spec.month)}`;
  }
  if (spec.quarter !== undefined) {
    const m = bound === "from" ? (spec.quarter - 1) * 3 + 1 : spec.quarter * 3;
    return `${spec.year}${pad2(m)}`;
  }
  if (spec.half !== undefined) {
    const m = bound === "from" ? (spec.half === 1 ? 1 : 7) : spec.half === 1 ? 6 : 12;
    return `${spec.year}${pad2(m)}`;
  }
  return `${spec.year}${bound === "from" ? "01" : "12"}`;
}

function observationDateToNumericRange(
  formattedDate: string,
): { start: number; end: number } | null {
  let m = formattedDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const n = Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
    return { start: n, end: n };
  }
  m = formattedDate.match(/^(\d{4})-(\d{2})$/);
  if (m) {
    const base = Number(m[1]) * 10000 + Number(m[2]) * 100;
    return { start: base + 1, end: base + 31 };
  }
  m = formattedDate.match(/^(\d{4})-Q([1-4])$/);
  if (m) {
    const y = Number(m[1]) * 10000;
    const q = Number(m[2]);
    return { start: y + ((q - 1) * 3 + 1) * 100 + 1, end: y + q * 3 * 100 + 31 };
  }
  m = formattedDate.match(/^(\d{4})-H([1-2])$/);
  if (m) {
    const y = Number(m[1]) * 10000;
    const h = Number(m[2]);
    return { start: y + (h === 1 ? 101 : 701), end: y + (h === 1 ? 631 : 1231) };
  }
  m = formattedDate.match(/^(\d{4})$/);
  if (m) {
    const y = Number(m[1]) * 10000;
    return { start: y + 101, end: y + 1231 };
  }
  return null;
}

function boundSpecToNumeric(
  spec: ParsedDateSpec,
  bound: "from" | "to",
  frequency?: string,
): number {
  const freq = (frequency ?? "").toUpperCase();
  if (freq === "QUARTERLY") {
    const q = resolveQuarter(spec, bound);
    const month = bound === "from" ? (q - 1) * 3 + 1 : q * 3;
    return spec.year * 10000 + month * 100 + (bound === "from" ? 1 : 31);
  }
  if (freq === "SEMIANNUAL") {
    const h = resolveHalf(spec, bound);
    const month = bound === "from" ? (h === 1 ? 1 : 7) : h === 1 ? 6 : 12;
    return spec.year * 10000 + month * 100 + (bound === "from" ? 1 : 31);
  }
  if (spec.day !== undefined && spec.month !== undefined) {
    return spec.year * 10000 + spec.month * 100 + spec.day;
  }
  if (spec.month !== undefined) {
    return spec.year * 10000 + spec.month * 100 + (bound === "from" ? 1 : 31);
  }
  if (spec.quarter !== undefined) {
    const month = bound === "from" ? (spec.quarter - 1) * 3 + 1 : spec.quarter * 3;
    return spec.year * 10000 + month * 100 + (bound === "from" ? 1 : 31);
  }
  if (spec.half !== undefined) {
    const month = bound === "from" ? (spec.half === 1 ? 1 : 7) : spec.half === 1 ? 6 : 12;
    return spec.year * 10000 + month * 100 + (bound === "from" ? 1 : 31);
  }
  return spec.year * 10000 + (bound === "from" ? 101 : 1231);
}

export function computeDefaultDateRange(
  frequency: Frequency,
  now: Date = new Date(),
): { startDate: string; endDate: string } {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1; // 1..12

  if (frequency === "ANNUAL") {
    return { startDate: String(year - 10), endDate: String(year) };
  }
  if (frequency === "QUARTERLY") {
    return { startDate: `${year - 5}01`, endDate: `${year}04` };
  }
  if (frequency === "SEMIANNUAL") {
    return { startDate: `${year - 6}01`, endDate: `${year}02` };
  }

  const monthsBack = frequency === "DAILY" ? 3 : frequency === "WEEKLY" ? 6 : 24;
  const totalMonths = year * 12 + (month - 1) - monthsBack;
  const startYear = Math.floor(totalMonths / 12);
  const startMonth = (totalMonths % 12) + 1;

  return {
    startDate: `${startYear}${pad2(startMonth)}`,
    endDate: `${year}${pad2(month)}`,
  };
}

export function computeSummary(observations: Observation[]): SeriesSummary {
  if (observations.length === 0) {
    return {
      latest: null,
      previous: null,
      delta: null,
      deltaPct: null,
      min: null,
      max: null,
    };
  }

  const latest = observations[observations.length - 1]!;
  const previous = observations.length >= 2 ? observations[observations.length - 2]! : null;
  const delta = previous !== null ? roundNumber(latest.value - previous.value) : null;
  const deltaPct =
    previous !== null && previous.value !== 0
      ? roundNumber(((latest.value - previous.value) / Math.abs(previous.value)) * 100, 2)
      : null;

  let min = observations[0]!;
  let max = observations[0]!;
  for (const obs of observations) {
    if (obs.value < min.value) min = obs;
    if (obs.value > max.value) max = obs;
  }

  return { latest, previous, delta, deltaPct, min, max };
}

function roundNumber(n: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

export function normalizeSeriesRaw(
  db: string,
  raw: BojDataSeriesRaw,
  options: {
    fromSpec?: ParsedDateSpec | null;
    toSpec?: ParsedDateSpec | null;
    limit: number;
  },
): NormalizedSeries {
  const freq = (raw.FREQUENCY ?? "").toUpperCase();
  const dates = raw.VALUES?.SURVEY_DATES ?? [];
  const values = raw.VALUES?.VALUES ?? [];
  const len = Math.min(dates.length, values.length);

  const fromNum = options.fromSpec
    ? boundSpecToNumeric(options.fromSpec, "from", freq)
    : null;
  const toNum = options.toSpec
    ? boundSpecToNumeric(options.toSpec, "to", freq)
    : null;

  const filtered: Observation[] = [];
  for (let i = 0; i < len; i++) {
    const rawVal = values[i];
    if (rawVal === null || rawVal === undefined) continue;
    // Number() turns a blank string into zero, which would skew the latest change.
    if (typeof rawVal === "string" && rawVal.trim() === "") continue;
    const num = typeof rawVal === "number" ? rawVal : Number(rawVal);
    if (!Number.isFinite(num)) continue;

    const date = formatSurveyDate(dates[i]!, freq);
    if (fromNum !== null || toNum !== null) {
      const range = observationDateToNumericRange(date);
      if (range) {
        if (fromNum !== null && range.end < fromNum) continue;
        if (toNum !== null && range.start > toNum) continue;
      }
    }

    filtered.push({ date, value: num });
  }

  const totalObservations = filtered.length;
  const observations =
    filtered.length > options.limit
      ? filtered.slice(filtered.length - options.limit)
      : filtered;

  return {
    db: db.toUpperCase(),
    code: raw.SERIES_CODE,
    name: cleanDisplayText(raw.NAME_OF_TIME_SERIES_J || raw.NAME_OF_TIME_SERIES || raw.SERIES_CODE),
    unit: cleanDisplayText(raw.UNIT_J || raw.UNIT || ""),
    frequency: freq || "UNKNOWN",
    category: cleanDisplayText(raw.CATEGORY_J || raw.CATEGORY || ""),
    lastUpdate: formatLastUpdate(raw.LAST_UPDATE),
    totalObservations,
    observations,
    summary: computeSummary(observations),
  };
}

function getEdgeCache(): Cache | null {
  try {
    if (typeof caches !== "undefined" && caches && "default" in caches) {
      return (caches as unknown as { default: Cache }).default;
    }
  } catch {
    // Ignore in test/non-Workers environments
  }
  return null;
}

async function readTextWithByteLimit(res: Response, maxBytes?: number): Promise<string> {
  if (maxBytes === undefined) {
    return await res.text();
  }
  const contentLength = res.headers.get("content-length");
  if (contentLength) {
    const parsed = Number(contentLength);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      await res.body?.cancel().catch(() => undefined);
      throw new MetadataTooLargeError(parsed);
    }
  }
  if (!res.body) {
    const text = await res.text();
    const bytes = new TextEncoder().encode(text).byteLength;
    if (bytes > maxBytes) throw new MetadataTooLargeError(bytes);
    return text;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new MetadataTooLargeError(total);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

async function fetchBojJson<T extends { STATUS?: number; MESSAGEID?: string; MESSAGE?: string }>(
  url: string,
  options: {
    ttlSeconds?: number | ((json: T) => number);
    maxBytes?: number;
    ctx?: FetchContext;
  } = {},
): Promise<T> {
  const cache = getEdgeCache();
  const cacheKey = new Request(url, { method: "GET" });

  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        return (await cached.json()) as T;
      }
    } catch {
      // Fall through to live fetch
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
    });
  } catch (err) {
    throw new BojApiError(
      `Upstream BOJ API request failed: ${err instanceof Error ? err.message : String(err)}`,
      502,
    );
  }

  const text = await readTextWithByteLimit(res, options.maxBytes);
  let json: T;
  try {
    json = JSON.parse(text) as T;
  } catch {
    throw new BojApiError(
      `Upstream BOJ API returned non-JSON response (HTTP ${res.status})`,
      res.status >= 400 ? res.status : 502,
    );
  }

  const apiStatus = json.STATUS ?? res.status;
  if (res.status >= 400 || apiStatus >= 400) {
    const httpStatus = apiStatus >= 400 && apiStatus < 500 ? 400 : 502;
    throw new BojApiError(
      json.MESSAGE || `BOJ API error (${json.MESSAGEID ?? apiStatus})`,
      httpStatus,
      json.MESSAGEID,
    );
  }

  if (cache && options.ttlSeconds !== undefined) {
    const ttl =
      typeof options.ttlSeconds === "function"
        ? options.ttlSeconds(json)
        : options.ttlSeconds;
    if (ttl > 0) {
      const toCache = new Response(text, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": `public, s-maxage=${ttl}`,
        },
      });
      const putPromise = cache.put(cacheKey, toCache).catch(() => undefined);
      if (options.ctx?.waitUntil) {
        options.ctx.waitUntil(putPromise);
      } else {
        await putPromise;
      }
    }
  }

  return json;
}

const VALID_DB_RE = /^[A-Za-z0-9_]{2,12}$/;
const VALID_CODE_RE = /^[A-Za-z0-9_@.%+-]+(?:,[A-Za-z0-9_@.%+-]+)*$/;

export function clampLimit(raw: number | undefined, fallback: number, max = 60): number {
  if (raw === undefined || !Number.isFinite(raw)) return fallback;
  return Math.max(1, Math.min(max, Math.floor(raw)));
}

export interface FetchSeriesParams {
  db: string;
  code: string;
  frequencyHint?: Frequency;
  from?: string;
  to?: string;
  limit?: number;
  defaultLimit?: number;
  now?: Date;
  ctx?: FetchContext;
}

export async function fetchSeriesData(params: FetchSeriesParams): Promise<NormalizedSeries[]> {
  const db = params.db.trim().toUpperCase();
  const code = params.code.trim();
  if (!VALID_DB_RE.test(db)) {
    throw new BojApiError(`Invalid BOJ database code: "${params.db}"`, 400);
  }
  if (!VALID_CODE_RE.test(code)) {
    throw new BojApiError(`Invalid BOJ series code: "${params.code}"`, 400);
  }

  const limit = clampLimit(params.limit, params.defaultLimit ?? 20, 60);
  const fromSpec = params.from ? parseUserDate(params.from) : null;
  const toSpec = params.to ? parseUserDate(params.to) : null;

  if (params.from && !fromSpec) {
    throw new BojApiError(
      `Invalid "from" date: "${params.from}". Use YYYY-MM-DD, YYYY-MM, YYYY-Q1, or YYYY.`,
      400,
    );
  }
  if (params.to && !toSpec) {
    throw new BojApiError(
      `Invalid "to" date: "${params.to}". Use YYYY-MM-DD, YYYY-MM, YYYY-Q1, or YYYY.`,
      400,
    );
  }
  if (
    fromSpec &&
    toSpec &&
    boundSpecToNumeric(fromSpec, "from") > boundSpecToNumeric(toSpec, "to")
  ) {
    throw new BojApiError(
      `Invalid date range: "from" (${params.from!.trim()}) must not be later than "to" (${params.to!.trim()}).`,
      400,
    );
  }

  let startDate: string | undefined;
  let endDate: string | undefined;
  if (fromSpec || toSpec) {
    if (fromSpec) startDate = toBojDateParam(fromSpec, "from", params.frequencyHint);
    if (toSpec) endDate = toBojDateParam(toSpec, "to", params.frequencyHint);
  } else if (params.frequencyHint) {
    const def = computeDefaultDateRange(params.frequencyHint, params.now);
    startDate = def.startDate;
    endDate = def.endDate;
  }

  const buildUrl = (sd?: string, ed?: string, startPosition?: number): string => {
    const qs = new URLSearchParams({
      format: "json",
      lang: "jp",
      db,
      code,
    });
    if (sd) qs.set("startDate", sd);
    if (ed) qs.set("endDate", ed);
    if (startPosition !== undefined) qs.set("startPosition", String(startPosition));
    return `${BOJ_API_BASE}/getDataCode?${qs.toString()}`;
  };

  const ttlForResponse = (json: BojDataResponseRaw): number => {
    const freq = (json.RESULTSET?.[0]?.FREQUENCY ?? params.frequencyHint ?? "").toUpperCase();
    return freq === "DAILY" || freq === "WEEKLY" ? CACHE_TTL_DAILY : CACHE_TTL_PERIODIC;
  };

  const MAX_DATA_PAGES = 20;
  const fetchDataPages = async (sd?: string, ed?: string): Promise<BojDataSeriesRaw[]> => {
    const byCode = new Map<string, BojDataSeriesRaw>();
    const ordered: BojDataSeriesRaw[] = [];
    const seenPositions = new Set<number>();
    let nextPos: number | undefined;

    for (let page = 0; page < MAX_DATA_PAGES; page++) {
      const pageData = await fetchBojJson<BojDataResponseRaw>(buildUrl(sd, ed, nextPos), {
        ttlSeconds: ttlForResponse,
        ctx: params.ctx,
      });

      for (const entry of pageData.RESULTSET ?? []) {
        const existing = byCode.get(entry.SERIES_CODE);
        if (existing) {
          existing.VALUES = {
            SURVEY_DATES: [
              ...(existing.VALUES?.SURVEY_DATES ?? []),
              ...(entry.VALUES?.SURVEY_DATES ?? []),
            ],
            VALUES: [
              ...(existing.VALUES?.VALUES ?? []),
              ...(entry.VALUES?.VALUES ?? []),
            ],
          };
        } else {
          const copy: BojDataSeriesRaw = {
            ...entry,
            VALUES: entry.VALUES
              ? {
                  SURVEY_DATES: [...(entry.VALUES.SURVEY_DATES ?? [])],
                  VALUES: [...(entry.VALUES.VALUES ?? [])],
                }
              : undefined,
          };
          byCode.set(entry.SERIES_CODE, copy);
          ordered.push(copy);
        }
      }

      const rawNext = pageData.NEXTPOSITION;
      if (
        typeof rawNext !== "number" ||
        !Number.isInteger(rawNext) ||
        rawNext <= 0 ||
        seenPositions.has(rawNext)
      ) {
        break;
      }
      seenPositions.add(rawNext);
      nextPos = rawNext;
    }

    return ordered;
  };

  let sentStartDate = startDate;
  let sentEndDate = endDate;
  let resultSet: BojDataSeriesRaw[];
  try {
    resultSet = await fetchDataPages(sentStartDate, sentEndDate);
  } catch (err) {
    // If frequency wasn't known ahead of time and BOJ rejected the date format
    // (e.g., YYYYMM sent to QUARTERLY/ANNUAL series), retry without date params and filter client-side.
    if (
      err instanceof BojApiError &&
      (err.messageId === "M181015E" || err.messageId === "M181016E") &&
      (sentStartDate || sentEndDate)
    ) {
      sentStartDate = undefined;
      sentEndDate = undefined;
      resultSet = await fetchDataPages(undefined, undefined);
    } else {
      throw err;
    }
  }

  if (
    resultSet.length === 0 &&
    !params.frequencyHint &&
    sentStartDate &&
    /^\d{4}0[2-4]$/.test(sentStartDate)
  ) {
    // When frequency wasn't known ahead of time, a YYYY02..YYYY04 startDate (e.g. 202504 for 2025-Q2)
    // can be accepted by BOJ as a later quarter/half (2025-Q4) and return an empty RESULTSET.
    resultSet = await fetchDataPages(undefined, undefined);
  } else if (resultSet.length > 0 && (sentStartDate || sentEndDate) && (fromSpec || toSpec)) {
    // Check if BOJ interpreted YYYYMM bounds under a coarser actual frequency
    // (QUARTERLY / SEMIANNUAL / ANNUAL) in a way that truncated the requested window.
    let needsRefetch = false;
    const targetFreqs = new Set<string>();
    let allHaveKnownFreq = true;
    for (const series of resultSet) {
      const actualFreq = (series.FREQUENCY ?? "").trim().toUpperCase();
      if (!actualFreq) {
        allHaveKnownFreq = false;
        continue;
      }
      targetFreqs.add(actualFreq);
      const expectedStart = fromSpec ? toBojDateParam(fromSpec, "from", actualFreq) : undefined;
      const expectedEnd = toSpec ? toBojDateParam(toSpec, "to", actualFreq) : undefined;
      if (
        sentStartDate &&
        expectedStart &&
        (expectedStart.length !== sentStartDate.length || expectedStart < sentStartDate)
      ) {
        needsRefetch = true;
      }
      if (
        sentEndDate &&
        expectedEnd &&
        (expectedEnd.length !== sentEndDate.length || expectedEnd > sentEndDate)
      ) {
        needsRefetch = true;
      }
    }
    if (needsRefetch) {
      const refetchFreq = allHaveKnownFreq && targetFreqs.size === 1 ? [...targetFreqs][0] : undefined;
      const retryStart = refetchFreq && fromSpec ? toBojDateParam(fromSpec, "from", refetchFreq) : undefined;
      const retryEnd = refetchFreq && toSpec ? toBojDateParam(toSpec, "to", refetchFreq) : undefined;
      resultSet = await fetchDataPages(retryStart, retryEnd);
    }
  }

  if (resultSet.length === 0) {
    throw new BojApiError(`No series returned for ${db}:${code}`, 404);
  }

  return resultSet.map((series) =>
    normalizeSeriesRaw(db, series, { fromSpec, toSpec, limit }),
  );
}

const DISCONTINUED_TEXT_RE = /更新停止|廃止|終了|discontinued|suspended/i;

export function isDiscontinuedEntry(
  entry: { nameJa?: string; nameEn?: string; endDate?: string },
  currentYear: number,
): boolean {
  const name = `${entry.nameJa ?? ""} ${entry.nameEn ?? ""}`;
  if (DISCONTINUED_TEXT_RE.test(name)) return true;
  const end = (entry.endDate ?? "").trim();
  if (end && end !== "active") {
    const m = end.match(/^(\d{4})/);
    if (m) {
      const endYear = Number(m[1]);
      if (endYear < currentYear - 2) return true;
    }
  }
  return false;
}

function matchesSearchTokens(
  haystack: string,
  tokens: string[],
): boolean {
  if (tokens.length === 0) return true;
  const norm = haystack.normalize("NFKC").toLowerCase();
  return tokens.every((t) => norm.includes(t));
}

function searchCuratedEntries(
  db: string,
  entries: CuratedMetadataEntry[],
  options: {
    query: string | null;
    frequency: string | null;
    excludeDiscontinued: boolean;
    limit: number;
    note: string;
  },
): SearchSeriesResult {
  const tokens = (options.query ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const freqFilter = options.frequency ? options.frequency.toUpperCase() : null;

  const matched = entries.filter((e) => {
    if (options.excludeDiscontinued && e.discontinued) return false;
    if (freqFilter && e.frequency.toUpperCase() !== freqFilter) return false;
    return matchesSearchTokens(
      `${e.code} ${e.nameJa} ${e.nameEn} ${e.category} ${e.unit}`,
      tokens,
    );
  });

  return {
    db,
    query: options.query,
    frequency: freqFilter,
    excludeDiscontinued: options.excludeDiscontinued,
    totalMatches: matched.length,
    items: matched.slice(0, options.limit).map((e) => ({
      code: e.code,
      name: e.nameJa,
      nameEn: e.nameEn,
      unit: e.unit,
      frequency: e.frequency,
      category: e.category,
      endDate: e.endDate,
      discontinued: e.discontinued,
    })),
    curatedFallback: true,
    note: options.note,
  };
}

export interface SearchSeriesParams {
  db: string;
  query?: string;
  frequency?: string;
  excludeDiscontinued?: boolean;
  limit?: number;
  now?: Date;
  ctx?: FetchContext;
}

export async function searchSeries(params: SearchSeriesParams): Promise<SearchSeriesResult> {
  const db = params.db.trim().toUpperCase();
  if (!VALID_DB_RE.test(db)) {
    throw new BojApiError(`Invalid BOJ database code: "${params.db}"`, 400);
  }

  const query = params.query?.trim() ? params.query.trim() : null;
  const frequency = params.frequency?.trim() ? params.frequency.trim().toUpperCase() : null;
  const excludeDiscontinued = params.excludeDiscontinued !== false;
  const limit = clampLimit(params.limit, 15, 50);
  const currentYear = (params.now ?? new Date()).getUTCFullYear();

  const largeCatalog = LARGE_METADATA_DBS[db];
  if (largeCatalog) {
    return searchCuratedEntries(db, largeCatalog.entries, {
      query,
      frequency,
      excludeDiscontinued,
      limit,
      note: `${db}（${largeCatalog.nameJa}）の公式メタデータは約${largeCatalog.approxSizeMb}MB（約${largeCatalog.approxSeriesCount.toLocaleString("en-US")}系列）と巨大なため、代表的な主要系列を返しています。既知コードは get_series / get_indicator(DB:CODE) で直接取得できます。`,
    });
  }

  const url = `${BOJ_API_BASE}/getMetadata?format=json&lang=jp&db=${encodeURIComponent(db)}`;
  let raw: BojMetadataResponseRaw;
  try {
    raw = await fetchBojJson<BojMetadataResponseRaw>(url, {
      ttlSeconds: CACHE_TTL_METADATA,
      maxBytes: MAX_METADATA_BYTES,
      ctx: params.ctx,
    });
  } catch (err) {
    if (err instanceof MetadataTooLargeError) {
      return {
        db,
        query,
        frequency,
        excludeDiscontinued,
        totalMatches: 0,
        items: [],
        curatedFallback: true,
        note: `${db} のメタデータが上限（${Math.round(MAX_METADATA_BYTES / 1024 / 1024)}MB）を超過したため検索を省略しました。既知の系列コードは get_series(db="${db}", code="...") で直接取得してください。`,
      };
    }
    throw err;
  }

  const tokens = (query ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const matched: SearchSeriesItem[] = [];
  for (const row of raw.RESULTSET ?? []) {
    const code = (row.SERIES_CODE ?? "").trim();
    if (!code) continue; // Skip category header rows

    const nameJa = cleanDisplayText(row.NAME_OF_TIME_SERIES_J || row.NAME_OF_TIME_SERIES || code);
    const nameEn = cleanDisplayText(row.NAME_OF_TIME_SERIES || "");
    const freq = (row.FREQUENCY ?? "").trim().toUpperCase();
    const endDateRaw = (row.END_OF_THE_TIME_SERIES ?? "").trim();
    const discontinued = isDiscontinuedEntry(
      { nameJa, nameEn, endDate: endDateRaw },
      currentYear,
    );

    if (excludeDiscontinued && discontinued) continue;
    if (frequency && freq !== frequency) continue;

    const category = cleanDisplayText(row.CATEGORY_J || row.CATEGORY || "");
    const unit = cleanDisplayText(row.UNIT_J || row.UNIT || "");

    if (!matchesSearchTokens(`${code} ${nameJa} ${nameEn} ${category} ${unit}`, tokens)) {
      continue;
    }

    matched.push({
      code,
      name: nameJa,
      nameEn: nameEn || undefined,
      unit,
      frequency: freq || "UNKNOWN",
      category,
      endDate: endDateRaw ? formatSurveyDate(endDateRaw, freq) : "",
      discontinued,
    });
  }

  return {
    db,
    query,
    frequency,
    excludeDiscontinued,
    totalMatches: matched.length,
    items: matched.slice(0, limit),
    curatedFallback: false,
  };
}
