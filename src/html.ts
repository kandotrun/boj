import { CATEGORIES, PRESETS } from "./presets";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderDocsHtml(): string {
  const presetRows = CATEGORIES.map((cat) => {
    const items = PRESETS.filter((p) => p.category === cat.id);
    const rows = items
      .map(
        (p) => `<tr>
          <td><code>${escapeHtml(p.slug)}</code></td>
          <td>${escapeHtml(p.aliases.slice(0, 3).join(" / "))}</td>
          <td><code>${escapeHtml(p.db)}:${escapeHtml(p.code)}</code></td>
          <td>${escapeHtml(p.frequency)}</td>
          <td><a href="/v1/indicators/${encodeURIComponent(p.slug)}?format=md">${escapeHtml(p.nameJa)}</a></td>
        </tr>`,
      )
      .join("");
    return `<h3>${escapeHtml(cat.nameJa)} (<code>${escapeHtml(cat.id)}</code>)</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Slug</th><th>日本語エイリアス</th><th>BOJコード</th><th>頻度</th><th>系列名（Markdown表示）</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }).join("");

  const aiPrompt = `日本銀行（BOJ）の公式時系列統計データ（為替・金利・物価・マネーストック・短観・国際収支）を取得できる読み取り専用MCPサーバー「boj.2-38.com」をセットアップしてください。

1. MCPサーバーを追加（認証不要・Streamable HTTP）:
   - URL: https://boj.2-38.com/mcp
   - 検出情報: https://boj.2-38.com/.well-known/mcp.json
2. （任意）Agent Skill を導入:
   - npx skills add kandotrun/boj
   - または https://boj.2-38.com/skill.md を参照（SEP-2640 skill://boj-mcp/SKILL.md 対応）
3. 導入確認として get_indicator(indicator="ドル円") と get_indicator(indicator="call_rate") を実行し、最新値を要約してください。`;

  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>boj.2-38.com — 日本銀行 公式時系列統計 API &amp; MCP</title>
  <meta name="description" content="日本銀行 時系列統計データ公式APIをAI向けトークン効率重視のコンパクトMarkdown / JSON ＆ SEP-2640準拠 Streamable HTTP MCPで配信" />
  <style>
    :root {
      --bg: #ffffff;
      --fg: #111827;
      --muted: #4b5563;
      --card: #f8fafc;
      --border: #e5e7eb;
      --accent: #1d4ed8;
      --accent-soft: #eff6ff;
      --code-bg: #f1f5f9;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0b1120;
        --fg: #f3f4f6;
        --muted: #9ca3af;
        --card: #111827;
        --border: #1f2937;
        --accent: #60a5fa;
        --accent-soft: #172554;
        --code-bg: #1e293b;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--fg);
      line-height: 1.65;
    }
    main {
      max-width: 920px;
      margin: 0 auto;
      padding: 2.25rem 1.25rem 4rem;
    }
    header { margin-bottom: 2rem; border-bottom: 1px solid var(--border); padding-bottom: 1.25rem; }
    .badge-row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
    .badge {
      display: inline-block;
      font-size: 0.78rem;
      font-weight: 600;
      padding: 0.2rem 0.6rem;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
      border: 1px solid var(--border);
    }
    h1 { font-size: 1.9rem; margin: 0 0 0.4rem; letter-spacing: -0.02em; }
    h2 { font-size: 1.3rem; margin: 2.2rem 0 0.8rem; padding-bottom: 0.35rem; border-bottom: 1px solid var(--border); }
    h3 { font-size: 1.02rem; margin: 1.4rem 0 0.5rem; }
    p { margin: 0.5rem 0 0.9rem; color: var(--fg); }
    .muted { color: var(--muted); }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.88em;
      background: var(--code-bg);
      padding: 0.12rem 0.35rem;
      border-radius: 4px;
    }
    .code-block {
      position: relative;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 0.9rem 1rem;
      margin: 0.75rem 0 1.1rem;
      overflow-x: auto;
    }
    .code-block pre {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.85rem;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .copy-btn {
      position: absolute;
      top: 0.55rem;
      right: 0.55rem;
      font-size: 0.75rem;
      padding: 0.25rem 0.6rem;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--fg);
      cursor: pointer;
    }
    .copy-btn:hover { border-color: var(--accent); color: var(--accent); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.9rem; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1rem;
    }
    .table-wrap { overflow-x: auto; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
      margin-bottom: 1rem;
    }
    th, td {
      text-align: left;
      padding: 0.48rem 0.65rem;
      border-bottom: 1px solid var(--border);
    }
    th { background: var(--card); font-weight: 600; }
    footer {
      margin-top: 3rem;
      padding-top: 1.25rem;
      border-top: 1px solid var(--border);
      font-size: 0.85rem;
      color: var(--muted);
    }
  </style>
</head>
<body>
<main>
  <header>
    <div class="badge-row">
      <span class="badge">Read-Only MCP</span>
      <span class="badge">Streamable HTTP</span>
      <span class="badge">SEP-2640 Skills over MCP</span>
      <span class="badge">Auth: None</span>
    </div>
    <h1>boj.2-38.com</h1>
    <p class="muted">日本銀行（BOJ）公式 時系列統計データ API（為替・金利・物価・マネーストック・短観・国際収支）を、AI エージェント向けのコンパクト Markdown / JSON および SEP-2640 準拠 MCP で配信するエッジ API です。</p>
    <p>
      <a href="/v1/presets?format=md">プリセット一覧 (MD)</a> ·
      <a href="/v1/indicators/usdjpy?format=md">ドル円最新 (MD)</a> ·
      <a href="/skill.md">SKILL.md</a> ·
      <a href="/.well-known/mcp.json">.well-known/mcp.json</a> ·
      <a href="/health">/health</a> ·
      <a href="https://github.com/kandotrun/boj" rel="noopener">GitHub</a>
    </p>
  </header>

  <section>
    <h2>MCP クライアント設定（Streamable HTTP）</h2>
    <p>エンドポイント: <code>https://boj.2-38.com/mcp</code>（認証不要・読み取り専用・4ツール）</p>
    <div class="grid">
      <div class="card">
        <h3>Claude Code</h3>
        <div class="code-block">
          <button class="copy-btn" data-copy>Copy</button>
          <pre>claude mcp add --transport http boj https://boj.2-38.com/mcp</pre>
        </div>
      </div>
      <div class="card">
        <h3>OpenAI Codex CLI</h3>
        <div class="code-block">
          <button class="copy-btn" data-copy>Copy</button>
          <pre>codex mcp add boj --url https://boj.2-38.com/mcp</pre>
        </div>
      </div>
      <div class="card">
        <h3>Gemini CLI</h3>
        <div class="code-block">
          <button class="copy-btn" data-copy>Copy</button>
          <pre>gemini mcp add --transport http boj https://boj.2-38.com/mcp</pre>
        </div>
      </div>
      <div class="card">
        <h3>Orca / MCP JSON</h3>
        <div class="code-block">
          <button class="copy-btn" data-copy>Copy</button>
          <pre>{
  "mcpServers": {
    "boj": { "url": "https://boj.2-38.com/mcp" }
  }
}</pre>
        </div>
      </div>
    </div>
  </section>

  <section>
    <h2>Skills over MCP (SEP-2640)</h2>
    <p><code>io.modelcontextprotocol/skills</code> 拡張に完全準拠しており、対応クライアントは <code>skills/list</code>・<code>skills/get</code>・<code>resources/read</code>（<code>skill://boj-mcp/SKILL.md</code>）から SHA-256 ダイジェスト付きでスキル定義を自動取得できます。</p>
    <div class="code-block">
      <button class="copy-btn" data-copy>Copy</button>
      <pre># Agent Skills CLI で導入
npx skills add kandotrun/boj

# 直接 SKILL.md を取得
curl -s https://boj.2-38.com/skill.md</pre>
    </div>
  </section>

  <section>
    <h2>AI エージェントにそのまま貼る導入プロンプト</h2>
    <p class="muted">お使いのコーディングエージェントやチャット AI にそのまま貼り付けて導入・動作確認できます。</p>
    <div class="code-block">
      <button class="copy-btn" data-copy>Copy</button>
      <pre>${escapeHtml(aiPrompt)}</pre>
    </div>
  </section>

  <section>
    <h2>REST API（curl 例）</h2>
    <div class="code-block">
      <button class="copy-btn" data-copy>Copy</button>
      <pre># プリセット一覧（JSON / Markdown）
curl -s https://boj.2-38.com/v1/presets
curl -s https://boj.2-38.com/v1/presets?format=md

# 指標取得（スラッグ・日本語エイリアス・DB:CODE 対応）
curl -s https://boj.2-38.com/v1/indicators/usdjpy.md
curl -s "https://boj.2-38.com/v1/indicators/%E3%83%89%E3%83%AB%E5%86%86?limit=10"
curl -s "https://boj.2-38.com/v1/indicators/tankan_large_mfg?from=2023-Q1&amp;format=md"

# 任意の BOJ DB / 系列コードを直接取得
curl -s "https://boj.2-38.com/v1/series/FM08/FXERD04,FXERD01?limit=5&amp;format=md"

# メタデータ検索（デフォルトで更新停止系列を除外）
curl -s "https://boj.2-38.com/v1/search?db=FM08&amp;q=%E3%83%89%E3%83%AB&amp;frequency=DAILY&amp;limit=10"</pre>
    </div>
  </section>

  <section>
    <h2>対応プリセット一覧</h2>
    ${presetRows}
  </section>

  <footer>
    <p>データ出典: <a href="https://www.stat-search.boj.or.jp/" rel="noopener">日本銀行 時系列統計データ検索サイト</a>（公式 API <code>https://www.stat-search.boj.or.jp/api/v1</code>）</p>
    <p>本サービスは非公式の読み取り専用ラッパーであり、日本銀行の公式サービスではありません。投資・経済判断の際は日本銀行公式発表をご確認ください。</p>
      <p>Feedback / 要望・不具合報告: <a href="https://kan.2-38.com/feedback" target="_blank" rel="noopener noreferrer">kan.2-38.com/feedback</a>（AI エージェントは <a href="https://kan.2-38.com/SKILL.md" target="_blank" rel="noopener noreferrer">SKILL.md</a> / <code>https://kan.2-38.com/mcp</code>）</p>
  </footer>
</main>
<script>
document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const pre = btn.parentElement.querySelector("pre");
    if (!pre) return;
    try {
      await navigator.clipboard.writeText(pre.textContent || "");
      const old = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(() => { btn.textContent = old; }, 1400);
    } catch {}
  });
});
</script>
</body>
</html>`;
}
