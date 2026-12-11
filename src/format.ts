import type { NormalizedSeries, SearchSeriesResult } from "./boj";
import { CATEGORIES, type Preset } from "./presets";

function formatNumber(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString("en-US");
  const abs = Math.abs(n);
  const maxFrac = abs >= 1000 ? 2 : abs >= 10 ? 3 : 4;
  return n.toLocaleString("en-US", { maximumFractionDigits: maxFrac });
}

function formatSigned(n: number): string {
  const prefix = n > 0 ? "+" : "";
  return `${prefix}${formatNumber(n)}`;
}

export function formatSingleSeriesMarkdown(
  series: NormalizedSeries,
  presetSlug?: string,
): string {
  const lines: string[] = [];
  const label = presetSlug ? `${presetSlug} / ${series.db}:${series.code}` : `${series.db}:${series.code}`;
  lines.push(`# ${series.name} (${label})`);

  const { latest, previous, delta, deltaPct, min, max } = series.summary;
  const metaParts: string[] = [];
  if (series.unit) metaParts.push(`Unit: ${series.unit}`);
  metaParts.push(`Freq: ${series.frequency}`);
  if (series.lastUpdate) metaParts.push(`Updated: ${series.lastUpdate}`);
  lines.push(metaParts.join(" | "));

  if (latest) {
    let summaryLine = `Latest (${latest.date}): **${formatNumber(latest.value)}**`;
    if (previous !== null && delta !== null) {
      const pctPart = deltaPct !== null ? ` (${formatSigned(deltaPct)}%)` : "";
      summaryLine += ` | Prev (${previous.date}): ${formatNumber(previous.value)} | Δ ${formatSigned(delta)}${pctPart}`;
    }
    if (min && max) {
      summaryLine += ` | Range: ${formatNumber(min.value)}..${formatNumber(max.value)}`;
    }
    lines.push(summaryLine);
  } else {
    lines.push("No non-null observations found in the requested period.");
  }

  if (series.observations.length > 0) {
    lines.push("");
    lines.push("| Date | Value |");
    lines.push("| --- | ---: |");
    for (const obs of series.observations) {
      lines.push(`| ${obs.date} | ${formatNumber(obs.value)} |`);
    }
  }

  return lines.join("\n");
}

export function formatSeriesListMarkdown(
  seriesList: NormalizedSeries[],
  presetSlug?: string,
): string {
  return seriesList
    .map((s) => formatSingleSeriesMarkdown(s, seriesList.length === 1 ? presetSlug : undefined))
    .join("\n\n");
}

export function formatPresetsMarkdown(presets: Preset[], category?: string): string {
  const lines: string[] = [];
  lines.push(
    category
      ? `# BOJ Indicator Presets (${category})`
      : "# BOJ Indicator Presets (日本銀行 主要統計プリセット)",
  );

  if (presets.length === 0) {
    lines.push("No matching presets. Categories: fx, rates, prices, money, tankan, bop.");
    return lines.join("\n");
  }

  for (const cat of CATEGORIES) {
    const group = presets.filter((p) => p.category === cat.id);
    if (group.length === 0) continue;
    lines.push("");
    lines.push(`## ${cat.id} — ${cat.nameJa}`);
    lines.push("| Slug | Aliases | Code | Freq | Name |");
    lines.push("| --- | --- | --- | --- | --- |");
    for (const p of group) {
      const aliases = p.aliases.slice(0, 3).join(", ");
      lines.push(`| \`${p.slug}\` | ${aliases} | ${p.db}:${p.code} | ${p.frequency} | ${p.nameJa} |`);
    }
  }

  return lines.join("\n");
}

export function formatSearchMarkdown(result: SearchSeriesResult): string {
  const lines: string[] = [];
  const headerParts = [`# BOJ Series Search: ${result.db}`];
  if (result.query) headerParts.push(`q="${result.query}"`);
  if (result.frequency) headerParts.push(`freq=${result.frequency}`);
  lines.push(headerParts.join(" | "));

  lines.push(
    `Matches: ${result.items.length}/${result.totalMatches}${result.curatedFallback ? " (curated)" : ""}`,
  );
  if (result.note) {
    lines.push(`> ${result.note}`);
  }

  if (result.items.length === 0) {
    lines.push("No matching series found.");
    return lines.join("\n");
  }

  lines.push("");
  lines.push("| Code | Freq | Unit | End | Name |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const item of result.items) {
    lines.push(
      `| \`${item.code}\` | ${item.frequency} | ${item.unit || "-"} | ${item.endDate || "-"} | ${item.name} |`,
    );
  }

  return lines.join("\n");
}
