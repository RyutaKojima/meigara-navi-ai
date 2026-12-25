import { Type, type FunctionDeclaration } from "@google/genai";
import {
  GET_UNIVERSE_SUMMARY_TOOL_NAME,
  LOOKUP_STOCKS_TOOL_NAME,
  PRESENT_PROPOSALS_TOOL_NAME,
  SCREEN_STOCKS_TOOL_NAME,
} from "./toolNames";

export {
  GET_UNIVERSE_SUMMARY_TOOL_NAME,
  LOOKUP_STOCKS_TOOL_NAME,
  PRESENT_PROPOSALS_TOOL_NAME,
  SCREEN_STOCKS_TOOL_NAME,
};

const SORT_FIELD_ENUM = [
  "dividendYield",
  "per",
  "pbr",
  "roe",
  "equityRatio",
  "revenueGrowth",
  "price",
  "marketCap",
];

export const screenStocksDeclaration: FunctionDeclaration = {
  name: SCREEN_STOCKS_TOOL_NAME,
  description:
    "ユーザーのブラウザ内IndexedDBに保存されている日本株データベースを、数値条件・業種・市場区分・キーワード・除外コードで正確にフィルタリング・ソートして上位銘柄を抽出します。定量フィルタの条件相談だけを希望されている場合は先に数値条件案を提示して合意後に呼び出し、AI個別提案の母集団抽出や具体的な条件検索では積極的に活用してください。",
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
        description:
          "株価の上限（円）。1単元=100株で予算を考える場合は上限を100で割った値を指定",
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
        description:
          "自己資本比率の下限（%）。例: 40〜50。注意: 銀行・保険業は業種特性上5〜20%前後になるため除外されやすい",
      },
      maxEquityRatio: {
        type: Type.NUMBER,
        description: "自己資本比率の上限（%）",
      },
      minRevenueGrowth: {
        type: Type.NUMBER,
        description: "売上高成長率（前年比 %）の下限。例: 10",
      },
      keywords: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "銘柄名・業種・事業概要に対する OR 部分一致キーワード配列（例: ['半導体', 'AI', '通信']）。最大8件",
      },
      excludeCodes: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "結果から除外したい証券コード一覧（例: ウォッチリスト既保存銘柄を外して分散候補を探す場合）",
      },
      sortBy: {
        type: Type.STRING,
        description:
          "並び替え項目。dividendYield, per, pbr, roe, equityRatio, revenueGrowth, price, marketCap のいずれか",
        enum: SORT_FIELD_ENUM,
      },
      sortOrder: {
        type: Type.STRING,
        description: "並び順（asc: 昇順 / desc: 降順）",
        enum: ["asc", "desc"],
      },
      limit: {
        type: Type.INTEGER,
        description: "取得件数（1〜10、デフォルトは6。定性厳選の母集団抽出なら8〜10推奨）",
      },
    },
  },
};

export const lookupStocksDeclaration: FunctionDeclaration = {
  name: LOOKUP_STOCKS_TOOL_NAME,
  description:
    "証券コード（完全一致）や銘柄名・事業キーワード（部分一致）を指定して、データベース収録銘柄の正確な最新指標・事業概要を取得します。個別銘柄の深掘り・比較や、提案したい候補の実数値確認に使用してください。",
  parameters: {
    type: Type.OBJECT,
    properties: {
      codes: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "完全一致で検索する証券コード一覧（例: ['7203', '9433']）。'JP:' や '.T' 付きでも自動正規化されます",
      },
      queries: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "銘柄名・業種・事業概要に部分一致検索するキーワード一覧（例: ['トヨタ', '通信', '半導体']）",
      },
      sector: {
        type: Type.STRING,
        description: "キーワード検索対象を特定業種に絞る場合の部分一致名",
      },
      limit: {
        type: Type.INTEGER,
        description: "返却上限件数（1〜20、デフォルトは10）",
      },
    },
  },
};

export const getUniverseSummaryDeclaration: FunctionDeclaration = {
  name: GET_UNIVERSE_SUMMARY_TOOL_NAME,
  description:
    "データベース全体の構成（総件数・業種別/市場別内訳）と収録銘柄のコンパクトカタログを取得します。80銘柄以下のサンプル環境かつ条件未指定時は全銘柄カタログを返すため、定量フィルタにとらわれずAIならではの個別提案を1ターンで検討する際に最適です。",
  parameters: {
    type: Type.OBJECT,
    properties: {
      sector: {
        type: Type.STRING,
        description: "特定業種のみを詳しく見たい場合の部分一致フィルタ",
      },
      keyword: {
        type: Type.STRING,
        description: "銘柄名・業種・事業概要のキーワードフィルタ",
      },
      sortBy: {
        type: Type.STRING,
        description: "並び替え基準項目（未指定時は時価総額降順）",
        enum: SORT_FIELD_ENUM,
      },
      limit: {
        type: Type.INTEGER,
        description: "フィルタ時または大規模DB時の返却件数（1〜30、デフォルトは20）",
      },
    },
  },
};

export const presentProposalsDeclaration: FunctionDeclaration = {
  name: PRESENT_PROPOSALS_TOOL_NAME,
  description:
    "DB実数値（定量）とビジネスモデル・競争優位性・リスク等の定性分析を統合した「AI個別・詳細銘柄提案カード」をUIに構造化表示します。銘柄の個別提案・テーマ提案・方針/ウォッチリストに基づく厳選・深掘り比較を行う際に呼び出してください。",
  parameters: {
    type: Type.OBJECT,
    required: ["title", "summary", "proposals"],
    properties: {
      title: {
        type: Type.STRING,
        description: "提案セットの見出し（例: '安定と成長を補完し合う3つのビジネスモデル'）",
      },
      summary: {
        type: Type.STRING,
        description: "選定全体の狙い・なぜこの組み合わせにしたのかの要約（2〜3文）",
      },
      selectionAxes: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          "定量フィルタ以外の定性選定軸ラベル（2〜5個、例: ['価格決定力', 'ストック収益', '業種分散']）",
      },
      proposals: {
        type: Type.ARRAY,
        description: "厳選した個別提案銘柄（通常2〜4銘柄、最大6銘柄）",
        items: {
          type: Type.OBJECT,
          required: [
            "code",
            "name",
            "headline",
            "fitReason",
            "qualitativeStrengths",
            "quantitativeReading",
            "risksAndCounterpoints",
            "checkpoints",
          ],
          properties: {
            code: {
              type: Type.STRING,
              description: "証券コード（例: '9433'）。DB収録銘柄を優先",
            },
            name: {
              type: Type.STRING,
              description: "銘柄名",
            },
            sector: {
              type: Type.STRING,
              description: "業種名（DB未収録時や補足用）",
            },
            headline: {
              type: Type.STRING,
              description: "一言の着眼点・ポジション要約（20〜40文字目安）",
            },
            fitReason: {
              type: Type.STRING,
              description:
                "ユーザーの要望・投資方針プロフィール・ウォッチリストとの具体的な接点（補完関係や予算感など）",
            },
            qualitativeStrengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                "定性面の強み・競争優位性・参入障壁・価格決定力・収益構造（2〜4点、具体的に）",
            },
            quantitativeReading: {
              type: Type.STRING,
              description:
                "ツールから返却された実数値（PER・PBR・配当利回り・ROE・自己資本比率・売上成長率）を、業種特性や事業モデルと結びつけて読み解く解説",
            },
            risksAndCounterpoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                "懸念点・反論視点・シナリオ崩れの条件（為替・金利・規制・バリュートラップ・競争激化など2〜4点）",
            },
            checkpoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                "決算短信・IR・中期経営計画で確認すべき具体的チェックポイント（DBにない配当性向やセグメント別動向など2〜4点）",
            },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                "定性的な特徴を表す短いタグ（2〜4個、例: ['ストック型', '累進配当志向', '内需ディフェンシブ']）",
            },
            watchlistMemoDraft: {
              type: Type.STRING,
              description:
                "ユーザーがワンタップでウォッチリスト保存する際の初期メモ案（1〜2文、着眼点と確認リスクの要約）",
            },
          },
        },
      },
    },
  },
};

export const ALL_STOCK_TOOLS: FunctionDeclaration[] = [
  screenStocksDeclaration,
  lookupStocksDeclaration,
  getUniverseSummaryDeclaration,
  presentProposalsDeclaration,
];
