import { Type, type FunctionDeclaration } from "@google/genai";

export const SCREEN_STOCKS_TOOL_NAME = "screen_stocks";

export const screenStocksDeclaration: FunctionDeclaration = {
  name: SCREEN_STOCKS_TOOL_NAME,
  description:
    "ユーザーのブラウザ内IndexedDBに保存されている日本株データベース（40銘柄）を、数値条件・業種・市場区分で正確にフィルタリング・ソートして上位銘柄を抽出します。曖昧な要望（「潰れにくい高配当株」など）の場合は、必ず先に具体的な数値条件案をユーザーへ提示して合意を得てから呼び出してください。",
  parameters: {
    type: Type.OBJECT,
    properties: {
      sector: {
        type: Type.STRING,
        description:
          "業種名の部分一致フィルタ（例: 銀行, 輸送用機器, 情報・通信, 電気機器, 医薬品, 食料品, 小売, 卸売, 建設, 化学, 保険, 機械, 不動産, 鉄鋼）",
      },
      market: {
        type: Type.STRING,
        description: "市場区分フィルタ（プライム / スタンダード / グロース）",
      },
      minPrice: {
        type: Type.NUMBER,
        description: "株価の下限（円）",
      },
      maxPrice: {
        type: Type.NUMBER,
        description: "株価の上限（円）。1単元=100株で予算を考える場合は上限を100で割った値を指定",
      },
      minPer: {
        type: Type.NUMBER,
        description: "予想PERの下限（倍）",
      },
      maxPer: {
        type: Type.NUMBER,
        description: "予想PERの上限（倍）。割安検索の例: 15",
      },
      minPbr: {
        type: Type.NUMBER,
        description: "実績PBRの下限（倍）",
      },
      maxPbr: {
        type: Type.NUMBER,
        description: "実績PBRの上限（倍）。1倍割れ検索の例: 1.0",
      },
      minDividendYield: {
        type: Type.NUMBER,
        description: "予想配当利回りの下限（%）。例: 3.5",
      },
      maxDividendYield: {
        type: Type.NUMBER,
        description: "予想配当利回りの上限（%）",
      },
      minRoe: {
        type: Type.NUMBER,
        description: "ROE（自己資本利益率）の下限（%）。例: 10",
      },
      maxRoe: {
        type: Type.NUMBER,
        description: "ROEの上限（%）",
      },
      minEquityRatio: {
        type: Type.NUMBER,
        description: "自己資本比率の下限（%）。例: 40〜50。注意: 銀行・保険業は業種特性上5〜20%前後になるため除外されやすい",
      },
      maxEquityRatio: {
        type: Type.NUMBER,
        description: "自己資本比率の上限（%）",
      },
      minRevenueGrowth: {
        type: Type.NUMBER,
        description: "売上高成長率（前年比 %）の下限。例: 10",
      },
      sortBy: {
        type: Type.STRING,
        description:
          "並び替え項目。dividendYield, per, pbr, roe, equityRatio, revenueGrowth, price, marketCap のいずれか",
        enum: [
          "dividendYield",
          "per",
          "pbr",
          "roe",
          "equityRatio",
          "revenueGrowth",
          "price",
          "marketCap",
        ],
      },
      sortOrder: {
        type: Type.STRING,
        description: "並び順（asc: 昇順 / desc: 降順）",
        enum: ["asc", "desc"],
      },
      limit: {
        type: Type.INTEGER,
        description: "取得件数（1〜10、デフォルトは6）",
      },
    },
  },
};
