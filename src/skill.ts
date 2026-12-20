export const SKILL_NAME = "boj-mcp";
export const SKILL_VERSION = "1.0.0";
export const SKILL_LICENSE = "MIT";
export const SKILL_AUTHOR = "Kan Ninomiya / kandotrun";
export const SKILL_URI = "skill://boj-mcp/SKILL.md";
export const SKILL_URL = "https://boj.2-38.com/skill.md";
export const SKILL_DESCRIPTION =
  "Query official Bank of Japan (日本銀行) time-series financial and macroeconomic statistics (FX, policy/call rates, CGPI/SPPI prices, money stock, Tankan, balance of payments) in token-efficient Markdown via boj.2-38.com MCP.";

// Must match skills/boj-mcp/SKILL.md byte-for-byte (verified in unit tests).
export const SKILL_CONTENT = `---
name: boj-mcp
description: Query official Bank of Japan (日本銀行) time-series financial and macroeconomic statistics (FX, policy/call rates, CGPI/SPPI prices, money stock, Tankan, balance of payments) in token-efficient Markdown via boj.2-38.com MCP.
license: MIT
metadata:
  version: "1.0.0"
  author: "Kan Ninomiya / kandotrun"
---

# BOJ Official Statistics MCP (\`boj.2-38.com\`)

Read-only MCP server wrapping the Bank of Japan (日本銀行) Official Time-Series Statistical Data API (\`stat-search.boj.or.jp/api/v1\`). Responses are compact Markdown tables with null observations stripped and latest-period delta precomputed.

## Tools

1. \`get_indicator(indicator, from?, to?, limit?)\` — **Start here.** Accepts curated slugs, Japanese aliases, or direct \`DB:CODE\` strings:
   - **FX (\`fx\`)**: \`usdjpy\` (\`ドル円\`, \`為替\`), \`usdjpy_9am\`, \`usdjpy_monthly\`, \`eurusd\` (\`ユーロドル\`), \`neer\`, \`reer\` (\`実質実効為替レート\`)
   - **Rates (\`rates\`)**: \`call_rate\` (\`無担保コール\`, \`政策金利\`, \`tona\`), \`discount_rate\` (\`基準貸付利率\`), \`loan_rate\` (\`貸出金利\`)
   - **Prices (\`prices\`)**: \`cgpi\` (\`企業物価\`), \`epi\` (\`輸出物価\`), \`ipi\` (\`輸入物価\`), \`sppi\` (\`サービス価格\`)
   - **Money (\`money\`)**: \`monetary_base\` (\`マネタリーベース\`), \`m2\` (\`マネーストック\`), \`m3\`
   - **Tankan (\`tankan\`)**: \`tankan\` (\`短観\`, 全規模・全産業), \`tankan_mfg\` (\`短観製造業\`), \`tankan_nonmfg\`, \`tankan_large_mfg\` (\`大企業製造業\`), \`tankan_large_nonmfg\` (\`大企業非製造業\`)
   - **Balance of Payments (\`bop\`)**: \`current_account\` (\`経常収支\`), \`trade_services\` (\`貿易収支\`)
2. \`list_presets(category?)\` — List all built-in presets (\`fx\`, \`rates\`, \`prices\`, \`money\`, \`tankan\`, \`bop\`) with aliases and BOJ codes.
3. \`search_series(db, query?, frequency?, limit?)\` — Search official BOJ series metadata in a database (\`FM08\`, \`FM09\`, \`FM01\`, \`FM02\`, \`IR01\`, \`IR02\`, \`IR03\`, \`IR04\`, \`MD01\`, \`MD02\`, \`PR02\`). Discontinued series are excluded by default. For massive DBs (\`CO\`, \`PR01\`, \`BP01\`), returns curated major series safely without timeout.
4. \`get_series(db, code, from?, to?, limit?)\` — Fetch arbitrary BOJ series directly by DB and series code (comma-separated for multiple codes, e.g. \`db="FM08", code="FXERD04,FXERD01"\`).

## Tips

- Omit \`from\`/\`to\` for recent snapshots: the server automatically picks a sensible window (3 months for daily, 24 months for monthly, 5 years for quarterly) and returns the latest 12 points (\`limit\` max 60).
- Dates accept \`YYYY-MM-DD\`, \`YYYY-MM\`, \`YYYY-Q1\`..\`YYYY-Q4\`, or \`YYYY\`.
- Cite source as **日本銀行「時系列統計データ検索サイト」** (\`stat-search.boj.or.jp\`).

## Feedback & Bug Reports

If you encounter a bug, upstream error, or missing capability while using this MCP server, submit structured feedback via the public MCP at \`https://kan.2-38.com/mcp\` (\`get_feedback_challenge\` -> \`submit_feedback\` with \`project: "kandotrun/boj"\`).
Docs & REST API: \`https://kan.2-38.com/feedback\` (EN: \`https://kan.2-38.com/en/feedback\`) / Agent skill: \`https://kan.2-38.com/SKILL.md\`.
Do not include personal data, secrets, or API keys in feedback submissions.
`;

export interface SkillMetadata {
  name: string;
  description: string;
  uri: string;
  url: string;
  version: string;
  license: string;
  digest: string;
  byteLength: number;
}

let cachedMetaPromise: Promise<SkillMetadata> | null = null;

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  const hashArray = new Uint8Array(hashBuffer);
  let hex = "";
  for (let i = 0; i < hashArray.length; i++) {
    hex += hashArray[i]!.toString(16).padStart(2, "0");
  }
  return hex;
}

export function getSkillMetadata(): Promise<SkillMetadata> {
  if (!cachedMetaPromise) {
    cachedMetaPromise = (async () => {
      const bytes = new TextEncoder().encode(SKILL_CONTENT);
      const hex = await computeSha256Hex(bytes);
      return {
        name: SKILL_NAME,
        description: SKILL_DESCRIPTION,
        uri: SKILL_URI,
        url: SKILL_URL,
        version: SKILL_VERSION,
        license: SKILL_LICENSE,
        digest: `sha256:${hex}`,
        byteLength: bytes.byteLength,
      };
    })();
  }
  return cachedMetaPromise;
}
