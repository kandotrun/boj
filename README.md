# boj — 日本銀行 公式時系列統計データ API & MCP (`boj.2-38.com`)

日本銀行（BOJ）の公式「時系列統計データ検索サイト API（`https://www.stat-search.boj.or.jp/api/v1`）」を、**AI エージェント向けのトークン効率重視なコンパクト Markdown / JSON** および **SEP-2640（Skills over MCP）準拠の読み取り専用 Streamable HTTP MCP サーバー**として配信する Cloudflare Workers + Hono プロジェクトです。

- **Web / Docs**: https://boj.2-38.com/
- **MCP Endpoint**: `https://boj.2-38.com/mcp`（Streamable HTTP・認証不要・読み取り専用）
- **Discovery**: https://boj.2-38.com/.well-known/mcp.json
- **Agent Skill**: https://boj.2-38.com/skill.md（`skill://boj-mcp/SKILL.md`）

## 主な特徴

- **プリセット & 日本語エイリアス解決**: `usdjpy` / `ドル円`、`call_rate` / `政策金利`、`cgpi` / `企業物価`、`m2` / `マネーストック`、`tankan_large_mfg` / `大企業製造業`、`current_account` / `経常収支` など 23 指標に加え、`DB:CODE`（例: `FM08:FXERD04`）を直接指定可能。
- **トークン効率の最適化**: 期間省略時は頻度に応じた直近ウィンドウを自動設定し、土日祝日などの `null` 値を除外。最新値・前期比（増減・％）・レンジを要約したコンパクトな Markdown テーブルのみを返します。
- **巨大メタデータ保護**: 短観（`CO`: 約154MB）や企業物価（`PR01`: 約20MB）、国際収支（`BP01`: 約12MB）の検索でも Workers が OOM しないよう、主要系列カタログへの安全なフォールバックと 4MB 上限ガードを備えています。
- **エッジキャッシュ**: Cloudflare Edge Cache で日次 30 分・月次/四半期 6 時間・メタデータ 24 時間キャッシュ。

## MCP クライアント接続

### Claude Code
```sh
claude mcp add --transport http boj https://boj.2-38.com/mcp
```

### OpenAI Codex CLI
```sh
codex mcp add boj --url https://boj.2-38.com/mcp
```

### Gemini CLI
```sh
gemini mcp add --transport http boj https://boj.2-38.com/mcp
```

### Orca / 汎用 MCP JSON
```json
{
  "mcpServers": {
    "boj": {
      "url": "https://boj.2-38.com/mcp"
    }
  }
}
```

## Skills over MCP（SEP-2640）

`io.modelcontextprotocol/skills` 拡張に準拠しています（`server/discover`、`skills/list`、`skills/get`、`resources/list`、`resources/read`）。スキル本体は [`skills/boj-mcp/SKILL.md`](skills/boj-mcp/SKILL.md) を単一ソースとし、SHA-256 ダイジェスト付きで配信されます。

```sh
# Agent Skills CLI で導入
npx skills add kandotrun/boj

# 直接取得
curl -s https://boj.2-38.com/skill.md
```

## AI エージェントにそのまま貼る導入プロンプト

```text
日本銀行（BOJ）の公式時系列統計データ（為替・金利・物価・マネーストック・短観・国際収支）を取得できる読み取り専用MCPサーバー「boj.2-38.com」をセットアップしてください。

1. MCPサーバーを追加（認証不要・Streamable HTTP）:
   - URL: https://boj.2-38.com/mcp
   - 検出情報: https://boj.2-38.com/.well-known/mcp.json
2. （任意）Agent Skill を導入:
   - npx skills add kandotrun/boj
   - または https://boj.2-38.com/skill.md を参照（SEP-2640 skill://boj-mcp/SKILL.md 対応）
3. 導入確認として get_indicator(indicator="ドル円") と get_indicator(indicator="call_rate") を実行し、最新値を要約してください。
```

## 提供 MCP ツール（4ツール・読み取り専用）

| ツール | 役割 |
| --- | --- |
| `get_indicator` | プリセットスラッグ・日本語エイリアス・`DB:CODE` で公式統計を取得 |
| `list_presets` | カテゴリ別（`fx`, `rates`, `prices`, `money`, `tankan`, `bop`）に内蔵プリセット一覧を表示 |
| `search_series` | 指定 BOJ DB 内の系列コードを検索（デフォルトで更新停止系列を除外） |
| `get_series` | 任意の `db` と `code`（カンマ区切り複数指定可）を直接取得 |

## REST API 使用例

```sh
# ヘルスチェック
curl -s https://boj.2-38.com/health

# プリセット一覧（JSON / Markdown）
curl -s https://boj.2-38.com/v1/presets
curl -s https://boj.2-38.com/v1/presets?format=md

# 指標取得（スラッグ / 日本語 / .md / DB:CODE）
curl -s https://boj.2-38.com/v1/indicators/usdjpy.md
curl -s "https://boj.2-38.com/v1/indicators/%E3%83%89%E3%83%AB%E5%86%86?limit=10"
curl -s "https://boj.2-38.com/v1/indicators/tankan_large_mfg?from=2023-Q1&format=md"

# 任意の DB / 系列コードを直接取得
curl -s "https://boj.2-38.com/v1/series/FM08/FXERD04,FXERD01?limit=5&format=md"

# メタデータ検索
curl -s "https://boj.2-38.com/v1/search?db=FM08&q=%E3%83%89%E3%83%AB&frequency=DAILY&limit=10"
```

## 開発・テスト

```sh
npm ci
npm run typecheck
npm test
npx wrangler deploy --dry-run
```

## Feedback / 要望・不具合報告

不具合報告や機能要望は、人間・AI エージェントのどちらからでも統一窓口へ送れます（個人情報や API キーなどの秘密情報は含めないでください）。

- 仕様・Web 案内: https://kan.2-38.com/feedback
- AI エージェント向けスキル: https://kan.2-38.com/SKILL.md
- 公開 MCP: `https://kan.2-38.com/mcp`（`get_feedback_challenge` → `submit_feedback`、`project: "kandotrun/boj"`）

## 出典・免責

- データ出典: **日本銀行「時系列統計データ検索サイト」**（`https://www.stat-search.boj.or.jp/`）
- 本リポジトリおよび `boj.2-38.com` は非公式の読み取り専用ラッパーであり、日本銀行の公式サービスではありません。
