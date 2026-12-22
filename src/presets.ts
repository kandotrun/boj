export type CategoryId = "fx" | "rates" | "prices" | "money" | "tankan" | "bop";

export type Frequency =
  | "DAILY"
  | "WEEKLY"
  | "MONTHLY"
  | "QUARTERLY"
  | "SEMIANNUAL"
  | "ANNUAL";

export interface Preset {
  slug: string;
  category: CategoryId;
  db: string;
  code: string;
  frequency: Frequency;
  nameJa: string;
  nameEn: string;
  unit: string;
  aliases: string[];
}

export interface CategoryInfo {
  id: CategoryId;
  nameJa: string;
  nameEn: string;
}

export const CATEGORIES: CategoryInfo[] = [
  { id: "fx", nameJa: "為替", nameEn: "FX Rates" },
  { id: "rates", nameJa: "金利", nameEn: "Interest Rates" },
  { id: "prices", nameJa: "物価", nameEn: "Prices" },
  { id: "money", nameJa: "通貨量", nameEn: "Money Supply" },
  { id: "tankan", nameJa: "短観", nameEn: "Tankan" },
  { id: "bop", nameJa: "国際収支", nameEn: "Balance of Payments" },
];

export const PRESETS: Preset[] = [
  // FX
  {
    slug: "usdjpy",
    category: "fx",
    db: "FM08",
    code: "FXERD04",
    frequency: "DAILY",
    nameJa: "東京市場 ドル・円 スポット 17時時点",
    nameEn: "USD/JPY Spot 17:00 JST",
    unit: "円/ドル",
    aliases: ["ドル円", "米ドル", "為替", "usd/jpy", "usd_jpy", "usdjpy17", "fx"],
  },
  {
    slug: "usdjpy_9am",
    category: "fx",
    db: "FM08",
    code: "FXERD01",
    frequency: "DAILY",
    nameJa: "東京市場 ドル・円 スポット 9時時点",
    nameEn: "USD/JPY Spot 9:00 JST",
    unit: "円/ドル",
    aliases: ["ドル円9時", "usdjpy9"],
  },
  {
    slug: "usdjpy_monthly",
    category: "fx",
    db: "FM08",
    code: "FXERM07",
    frequency: "MONTHLY",
    nameJa: "東京市場 ドル・円 スポット 17時時点（月中平均）",
    nameEn: "USD/JPY Spot 17:00 Monthly Avg",
    unit: "円/ドル",
    aliases: ["ドル円月次", "ドル円平均", "usdjpy_m"],
  },
  {
    slug: "eurusd",
    category: "fx",
    db: "FM08",
    code: "FXERD34",
    frequency: "DAILY",
    nameJa: "東京市場 ユーロ・ドル スポット 17時時点",
    nameEn: "EUR/USD Spot 17:00 JST",
    unit: "ドル/ユーロ",
    aliases: ["ユーロドル", "eur/usd", "eur_usd"],
  },
  {
    slug: "neer",
    category: "fx",
    db: "FM09",
    code: "FX180110001",
    frequency: "MONTHLY",
    nameJa: "名目実効為替レート指数",
    nameEn: "Nominal Effective Exchange Rate",
    unit: "2020年=100",
    aliases: ["名目実効為替レート", "名目実効"],
  },
  {
    slug: "reer",
    category: "fx",
    db: "FM09",
    code: "FX180110002",
    frequency: "MONTHLY",
    nameJa: "実質実効為替レート指数",
    nameEn: "Real Effective Exchange Rate",
    unit: "2020年=100",
    aliases: ["実質実効為替レート", "実質実効", "実効為替"],
  },

  // Interest Rates
  {
    slug: "call_rate",
    category: "rates",
    db: "FM01",
    code: "STRDCLUCON",
    frequency: "DAILY",
    nameJa: "無担保コールO/N物レート（平均値）",
    nameEn: "Uncollateralized Overnight Call Rate (TONA)",
    unit: "年%",
    aliases: ["無担保コール", "コールレート", "政策金利", "短期金利", "tona", "tonar", "call"],
  },
  {
    slug: "discount_rate",
    category: "rates",
    db: "IR01",
    code: "MADR1Z@D",
    frequency: "DAILY",
    nameJa: "基準割引率・基準貸付利率",
    nameEn: "Basic Discount Rate and Basic Loan Rate",
    unit: "年%",
    aliases: ["基準貸付利率", "基準割引率", "公定歩合", "lombard"],
  },
  {
    slug: "loan_rate",
    category: "rates",
    db: "IR04",
    code: "DLLR2CIDBNL1",
    frequency: "MONTHLY",
    nameJa: "貸出約定平均金利（新規・総合・国内銀行）",
    nameEn: "Average Contract Interest Rates on Loans (New, Domestic Banks)",
    unit: "年%",
    aliases: ["貸出金利", "貸出約定平均金利", "銀行貸出金利"],
  },

  // Prices
  {
    slug: "cgpi",
    category: "prices",
    db: "PR01",
    code: "PRCG20_2200000000",
    frequency: "MONTHLY",
    nameJa: "国内企業物価指数（総平均）",
    nameEn: "Corporate Goods Price Index (Domestic, All Commodities)",
    unit: "2020年=100",
    aliases: ["企業物価", "企業物価指数", "国内企業物価", "卸売物価", "ppi"],
  },
  {
    slug: "epi",
    category: "prices",
    db: "PR01",
    code: "PRCG20_2400000000",
    frequency: "MONTHLY",
    nameJa: "輸出物価指数（円ベース・総平均）",
    nameEn: "Export Price Index (Yen Basis, All Commodities)",
    unit: "2020年=100",
    aliases: ["輸出物価", "輸出物価指数", "export_price"],
  },
  {
    slug: "ipi",
    category: "prices",
    db: "PR01",
    code: "PRCG20_2600000000",
    frequency: "MONTHLY",
    nameJa: "輸入物価指数（円ベース・総平均）",
    nameEn: "Import Price Index (Yen Basis, All Commodities)",
    unit: "2020年=100",
    aliases: ["輸入物価", "輸入物価指数", "import_price"],
  },
  {
    slug: "sppi",
    category: "prices",
    db: "PR02",
    code: "PRCS20_5200000000",
    frequency: "MONTHLY",
    nameJa: "企業向けサービス価格指数（総平均）",
    nameEn: "Services Producer Price Index (All Items)",
    unit: "2020年=100",
    aliases: ["サービス価格", "サービス価格指数", "企業向けサービス価格"],
  },

  // Money Supply
  {
    slug: "monetary_base",
    category: "money",
    db: "MD01",
    code: "MABS1AN11",
    frequency: "MONTHLY",
    nameJa: "マネタリーベース平均残高",
    nameEn: "Monetary Base (Average Amounts Outstanding)",
    unit: "億円",
    aliases: ["マネタリーベース", "ベースマネー", "mb"],
  },
  {
    slug: "m2",
    category: "money",
    db: "MD02",
    code: "MAM1NAM2M2MO",
    frequency: "MONTHLY",
    nameJa: "マネーストック M2（平均残高）",
    nameEn: "Money Stock M2 (Average Amounts Outstanding)",
    unit: "億円",
    aliases: ["マネーストック", "マネーストックm2", "money_supply"],
  },
  {
    slug: "m3",
    category: "money",
    db: "MD02",
    code: "MAM1NAM3M3MO",
    frequency: "MONTHLY",
    nameJa: "マネーストック M3（平均残高）",
    nameEn: "Money Stock M3 (Average Amounts Outstanding)",
    unit: "億円",
    aliases: ["マネーストックm3"],
  },

  // Tankan
  {
    slug: "tankan",
    category: "tankan",
    db: "CO",
    code: "TK99F0000601GCQ00000",
    frequency: "QUARTERLY",
    nameJa: "短観 業況判断DI（全規模・全産業・実績）",
    nameEn: "Tankan Business Conditions DI (All Enterprises, All Industries)",
    unit: "%ポイント",
    aliases: ["短観", "日銀短観", "業況判断", "業況di"],
  },
  {
    slug: "tankan_mfg",
    category: "tankan",
    db: "CO",
    code: "TK99F1000601GCQ00000",
    frequency: "QUARTERLY",
    nameJa: "短観 業況判断DI（全規模・製造業・実績）",
    nameEn: "Tankan Business Conditions DI (All Enterprises, Manufacturing)",
    unit: "%ポイント",
    aliases: ["短観製造業", "製造業di"],
  },
  {
    slug: "tankan_nonmfg",
    category: "tankan",
    db: "CO",
    code: "TK99F2000601GCQ00000",
    frequency: "QUARTERLY",
    nameJa: "短観 業況判断DI（全規模・非製造業・実績）",
    nameEn: "Tankan Business Conditions DI (All Enterprises, Nonmanufacturing)",
    unit: "%ポイント",
    aliases: ["短観非製造業", "非製造業di"],
  },
  {
    slug: "tankan_large_mfg",
    category: "tankan",
    db: "CO",
    code: "TK99F1000601GCQ01000",
    frequency: "QUARTERLY",
    nameJa: "短観 業況判断DI（大企業・製造業・実績）",
    nameEn: "Tankan Business Conditions DI (Large Enterprises, Manufacturing)",
    unit: "%ポイント",
    aliases: ["大企業製造業", "短観大企業製造業", "大企業製造業di"],
  },
  {
    slug: "tankan_large_nonmfg",
    category: "tankan",
    db: "CO",
    code: "TK99F2000601GCQ01000",
    frequency: "QUARTERLY",
    nameJa: "短観 業況判断DI（大企業・非製造業・実績）",
    nameEn: "Tankan Business Conditions DI (Large Enterprises, Nonmanufacturing)",
    unit: "%ポイント",
    aliases: ["大企業非製造業", "短観大企業非製造業", "大企業非製造業di"],
  },

  // Balance of Payments
  {
    slug: "current_account",
    category: "bop",
    db: "BP01",
    code: "BPBP6JYNCB",
    frequency: "MONTHLY",
    nameJa: "国際収支 経常収支",
    nameEn: "Balance of Payments: Current Account",
    unit: "億円",
    aliases: ["経常収支", "国際収支", "bop"],
  },
  {
    slug: "trade_services",
    category: "bop",
    db: "BP01",
    code: "BPBP6JYNTS",
    frequency: "MONTHLY",
    nameJa: "国際収支 貿易・サービス収支",
    nameEn: "Balance of Payments: Trade and Services Balance",
    unit: "億円",
    aliases: ["貿易サービス収支", "貿易収支", "trade_balance"],
  },
];

export interface CuratedMetadataEntry {
  code: string;
  nameJa: string;
  nameEn: string;
  unit: string;
  frequency: Frequency;
  category: string;
  endDate: string;
  discontinued: boolean;
}

export interface LargeDbCatalog {
  db: string;
  approxSizeMb: number;
  approxSeriesCount: number;
  nameJa: string;
  entries: CuratedMetadataEntry[];
}

export const LARGE_METADATA_DBS: Record<string, LargeDbCatalog> = {
  CO: {
    db: "CO",
    approxSizeMb: 154,
    approxSeriesCount: 168000,
    nameJa: "短観（全国企業短期経済観測調査）",
    entries: [
      {
        code: "TK99F0000601GCQ00000",
        nameJa: "D.I./業況/全規模/全産業/実績",
        nameEn: "Business Conditions DI / All Enterprises / All Industries / Actual",
        unit: "%ポイント",
        frequency: "QUARTERLY",
        category: "短観",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "TK99F1000601GCQ00000",
        nameJa: "D.I./業況/全規模/製造業/実績",
        nameEn: "Business Conditions DI / All Enterprises / Manufacturing / Actual",
        unit: "%ポイント",
        frequency: "QUARTERLY",
        category: "短観",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "TK99F2000601GCQ00000",
        nameJa: "D.I./業況/全規模/非製造業/実績",
        nameEn: "Business Conditions DI / All Enterprises / Nonmanufacturing / Actual",
        unit: "%ポイント",
        frequency: "QUARTERLY",
        category: "短観",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "TK99F0000601GCQ01000",
        nameJa: "D.I./業況/大企業/全産業/実績",
        nameEn: "Business Conditions DI / Large Enterprises / All Industries / Actual",
        unit: "%ポイント",
        frequency: "QUARTERLY",
        category: "短観",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "TK99F1000601GCQ01000",
        nameJa: "D.I./業況/大企業/製造業/実績",
        nameEn: "Business Conditions DI / Large Enterprises / Manufacturing / Actual",
        unit: "%ポイント",
        frequency: "QUARTERLY",
        category: "短観",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "TK99F2000601GCQ01000",
        nameJa: "D.I./業況/大企業/非製造業/実績",
        nameEn: "Business Conditions DI / Large Enterprises / Nonmanufacturing / Actual",
        unit: "%ポイント",
        frequency: "QUARTERLY",
        category: "短観",
        endDate: "active",
        discontinued: false,
      },
    ],
  },
  PR01: {
    db: "PR01",
    approxSizeMb: 20,
    approxSeriesCount: 32000,
    nameJa: "企業物価指数（CGPI）",
    entries: [
      {
        code: "PRCG20_2200000000",
        nameJa: "[国内企業物価指数] 総平均",
        nameEn: "Domestic Corporate Goods Price Index / All Commodities",
        unit: "2020年=100",
        frequency: "MONTHLY",
        category: "企業物価指数",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "PRCG20_2200000000%",
        nameJa: "[国内企業物価指数] 総平均（前年比）",
        nameEn: "Domestic Corporate Goods Price Index / All Commodities (YoY)",
        unit: "%",
        frequency: "MONTHLY",
        category: "企業物価指数",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "PRCG20_2400000000",
        nameJa: "[輸出物価指数/円ベース] 総平均",
        nameEn: "Export Price Index (Yen Basis) / All Commodities",
        unit: "2020年=100",
        frequency: "MONTHLY",
        category: "企業物価指数",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "PRCG20_2600000000",
        nameJa: "[輸入物価指数/円ベース] 総平均",
        nameEn: "Import Price Index (Yen Basis) / All Commodities",
        unit: "2020年=100",
        frequency: "MONTHLY",
        category: "企業物価指数",
        endDate: "active",
        discontinued: false,
      },
    ],
  },
  BP01: {
    db: "BP01",
    approxSizeMb: 12,
    approxSeriesCount: 18300,
    nameJa: "国際収支統計",
    entries: [
      {
        code: "BPBP6JYNCB",
        nameJa: "経常収支",
        nameEn: "Current Account",
        unit: "億円",
        frequency: "MONTHLY",
        category: "国際収支",
        endDate: "active",
        discontinued: false,
      },
      {
        code: "BPBP6JYNTS",
        nameJa: "貿易・サービス収支",
        nameEn: "Trade and Services Balance",
        unit: "億円",
        frequency: "MONTHLY",
        category: "国際収支",
        endDate: "active",
        discontinued: false,
      },
    ],
  },
};

export const KNOWN_DBS: Array<{ db: string; nameJa: string }> = [
  { db: "FM08", nameJa: "外国為替市況" },
  { db: "FM09", nameJa: "実効為替レート" },
  { db: "FM01", nameJa: "無担保コールO/N物レート" },
  { db: "FM02", nameJa: "短期金融市場金利" },
  { db: "IR01", nameJa: "基準割引率・基準貸付利率" },
  { db: "IR02", nameJa: "預金種類別店頭表示金利の平均年利率等" },
  { db: "IR03", nameJa: "定期預金の預入期間別平均金利" },
  { db: "IR04", nameJa: "貸出約定平均金利" },
  { db: "MD01", nameJa: "マネタリーベース" },
  { db: "MD02", nameJa: "マネーストック" },
  { db: "PR01", nameJa: "企業物価指数（CGPI）" },
  { db: "PR02", nameJa: "企業向けサービス価格指数（SPPI）" },
  { db: "CO", nameJa: "短観（全国企業短期経済観測調査）" },
  { db: "BP01", nameJa: "国際収支統計" },
];

export function normalizeKey(raw: string): string {
  return raw
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\s/_・\-]+/g, "");
}

export type ResolvedIndicator =
  | { kind: "preset"; preset: Preset }
  | { kind: "direct"; db: string; code: string };

const DIRECT_CODE_RE = /^([A-Za-z0-9_]{2,12}):([A-Za-z0-9_@.%+-]+(?:,[A-Za-z0-9_@.%+-]+)*)$/;

export function resolveIndicator(input: string): ResolvedIndicator | null {
  const trimmed = input.normalize("NFKC").trim();
  if (!trimmed) return null;

  // 1. Direct DB:CODE syntax (e.g. FM08:FXERD04 or FM08:FXERD04,FXERD01)
  const directMatch = trimmed.match(DIRECT_CODE_RE);
  if (directMatch) {
    const db = directMatch[1]!.toUpperCase();
    const code = directMatch[2]!;
    return { kind: "direct", db, code };
  }

  const key = normalizeKey(trimmed);
  if (!key) return null;

  // 2. Exact slug or alias match
  for (const preset of PRESETS) {
    if (normalizeKey(preset.slug) === key) {
      return { kind: "preset", preset };
    }
    for (const alias of preset.aliases) {
      if (normalizeKey(alias) === key) {
        return { kind: "preset", preset };
      }
    }
  }

  // 3. Exact Japanese or English name match
  for (const preset of PRESETS) {
    if (normalizeKey(preset.nameJa) === key || normalizeKey(preset.nameEn) === key) {
      return { kind: "preset", preset };
    }
  }

  // 4. Ranked partial match on slug / aliases / Japanese or English name
  // Prefer the longest matched token, then query-inside-haystack, then tighter coverage.
  let bestPreset: Preset | null = null;
  let bestMatchedLen = 0;
  let bestQueryInHaystack = 0;
  let bestCoverage = 0;

  for (const preset of PRESETS) {
    const haystacks = [
      normalizeKey(preset.slug),
      ...preset.aliases.map(normalizeKey),
      normalizeKey(preset.nameJa),
      normalizeKey(preset.nameEn),
    ];

    for (const h of haystacks) {
      if (!h) continue;
      let matchedLen = 0;
      let queryInHaystack = 0;
      let coverage = 0;

      if (h.includes(key)) {
        matchedLen = key.length;
        queryInHaystack = 1;
        coverage = key.length / h.length;
      } else if (key.length >= 2 && key.includes(h) && h.length >= 2) {
        matchedLen = h.length;
        queryInHaystack = 0;
        coverage = h.length / key.length;
      } else {
        continue;
      }

      const isBetter =
        matchedLen > bestMatchedLen ||
        (matchedLen === bestMatchedLen &&
          (queryInHaystack > bestQueryInHaystack ||
            (queryInHaystack === bestQueryInHaystack && coverage > bestCoverage)));

      if (isBetter) {
        bestPreset = preset;
        bestMatchedLen = matchedLen;
        bestQueryInHaystack = queryInHaystack;
        bestCoverage = coverage;
      }
    }
  }

  if (bestPreset) {
    return { kind: "preset", preset: bestPreset };
  }

  return null;
}

export function listPresets(category?: string): Preset[] {
  if (!category || !category.trim()) return PRESETS;
  const norm = normalizeKey(category);
  return PRESETS.filter((p) => {
    const cat = CATEGORIES.find((c) => c.id === p.category);
    return (
      normalizeKey(p.category) === norm ||
      (cat && (normalizeKey(cat.nameJa) === norm || normalizeKey(cat.nameEn).includes(norm)))
    );
  });
}
