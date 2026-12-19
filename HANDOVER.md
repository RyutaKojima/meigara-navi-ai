# HANDOVER.md — 銘柄ナビAI (MeigaraNavi)

次セッションで **Google Drive (`appDataFolder`) 同期** をスムーズに組み込むための引き継ぎドキュメントです。

## 1. プロジェクト概要・技術スタック
- **アプリ名**: 銘柄ナビAI (`meigara-navi-ai`)
- **目的**: 専門知識がないユーザーでも、AIと対話しながら投資軸を言語化し、正確な財務データに基づいて日本株をスクリーニング・評価・学習できるMVP
- **技術スタック**:
  - Next.js 16 (App Router, TypeScript)
  - Tailwind CSS v4
  - Gemini API (`@google/genai` SDK, サーバー側 Route Handler `/api/chat` 経由)
  - Dexie.js (`meigara-navi-ai` IndexedDB) + `localStorage`
  - 外部DBなし（完全クライアント永続化）
  - アイコン: `lucide-react`

## 2. ディレクトリ構成

```text
meigara-navi-ai/
├── public/
│   └── data/
│       └── stocks.json            # 読み取り専用サンプル銘柄データ（40銘柄）
├── scripts/
│   └── fetch-jquants.ts           # J-Quants API (Free) から stocks.json を生成する雛形
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   └── chat/
│   │   │       └── route.ts       # Gemini API プロキシ（x-gemini-api-key ヘッダーのみ使用）
│   │   ├── globals.css            # テーマトークン・ユーティリティ
│   │   ├── layout.tsx             # 日本語メタデータ・フォント設定 (Inter / Noto Sans JP)
│   │   └── page.tsx               # ルートページ
│   ├── components/
│   │   ├── ApiKeyModal.tsx        # Gemini APIキー・モデル設定モーダル（localStorage保存/削除）
│   │   ├── ChatPanel.tsx          # チャットUI・条件バッジ・検索結果カード・IME対応入力欄
│   │   ├── Header.tsx             # タイトル「銘柄ナビAI」・APIキー設定・キャッシュ件数・モバイルタブ
│   │   ├── MarkdownText.tsx       # 安全な簡易Markdownレンダラー（HTML注入なし）
│   │   ├── MeigaraNaviApp.tsx     # アプリ全体統合コンテナ（useLiveQuery 購読）
│   │   ├── ProfilePanel.tsx       # 投資方針設定UI
│   │   ├── StockCard.tsx          # 銘柄カード・ワンタップ保存・メモ編集
│   │   └── WatchlistPanel.tsx     # ウォッチリスト一覧・メモ編集・削除・深掘り質問
│   ├── lib/
│   │   ├── apiKeyStorage.ts       # ブラウザ localStorage の APIキー・モデル読み書き/削除
│   │   ├── chatClient.ts          # クライアント側 Function Calling ループ制御
│   │   ├── db.ts                  # Dexie.js スキーマ & CRUD / stocksキャッシュ初期化
│   │   ├── screener.ts            # 純粋TSスクリーニング・ソート・バッジ整形エンジン
│   │   ├── sync.ts                # ★ Google Drive 同期アダプタの差し込み口
│   │   ├── systemPrompt.ts        # 「銘柄ナビAI」システムプロンプト生成
│   │   └── tools.ts               # Gemini FunctionDeclaration (screen_stocks)
│   └── types/
│       ├── stock.ts               # Stock / ScreeningCriteria / CriteriaBadge / ScreeningResult
│       └── user.ts                # UserProfile / ChatMessageRecord / WatchlistItem
├── .env.example                   # 環境変数メモ（APIキー設定は不要）
└── HANDOVER.md                    # 本ファイル
```

## 3. IndexedDB スキーマ (`DB_NAME = "meigara-navi-ai"`, version 1)

`src/lib/db.ts` で定義されています。全テーブルのレコードに主キー `id` と更新日時 `updatedAt`（UNIX ms）を保持しています。

| テーブル | インデックス定義 | 同期対象 | 説明 |
| --- | --- | :---: | --- |
| `stocks` | `&id, code, sector, market, dividendYield, per, pbr, roe, equityRatio, updatedAt` | ✕ | `public/data/stocks.json` 由来の読み取り専用キャッシュ |
| `profile` | `&id, updatedAt` | ◯ | 投資方針（固定 `id: "default"`） |
| `chats` | `&id, sessionId, role, createdAt, updatedAt` | ◯ | チャット履歴と各応答に紐づく条件バッジ・抽出結果スナップショット |
| `watchlist` | `&id, stockCode, createdAt, updatedAt` | ◯ | 気になる銘柄（`id: "stock-${code}"`）と選定理由メモ |

### `localStorage` キー
- `meigara-navi-ai:stocks-version`: `stocks.json` キャッシュのバージョン（`STOCKS_CACHE_VERSION`）
- `meigara-navi-ai:stocks-cached-at`: 最終キャッシュ時刻（UNIX ms）
- `meigara-navi-ai:last-sync-at`: 最終同期時刻（UNIX ms、`src/lib/sync.ts` で更新）
- `meigara-navi-ai:gemini-api-key`: ユーザーが画面から入力した Gemini API キー（**Google Drive `appDataFolder` 同期の対象外**）
- `meigara-navi-ai:gemini-model`: ユーザーが選択した Gemini モデル名（**同期対象外**、デフォルト: `gemini-2.5-flash`）

## 4. AIスクリーニング処理フロー（クライアント側 Function Calling）

1. ユーザーが画面右上の「APIキー設定」から自身の Gemini API キーを `localStorage` に保存する
2. ユーザーがチャットで要望を送信（`ChatPanel` → `MeigaraNaviApp.handleSend` → `runChatTurn`）
3. クライアントが `/api/chat` へ `x-gemini-api-key` / `x-gemini-model` ヘッダー付きで `{ contents, profile }` を POST
4. `/api/chat` がヘッダーの API キーのみを使って `GoogleGenAI` を呼び出し、`screen_stocks` ツール定義を渡す（サーバー環境変数 `GEMINI_API_KEY` へのフォールバックはなし。未指定時は HTTP 401）
5. 「潰れにくい高配当株」等の曖昧な要望はシステムプロンプトにより条件合意の質問を返し、条件が確定した時点で `function_call` (`screen_stocks`) を返す
   - レスポンスには `candidates[0].content` を `modelContent` として含め、`thoughtSignature` 等の内部フィールドを保持したまま次ターンへ送る
6. ブラウザ側（`src/lib/chatClient.ts`）が IndexedDB の `db.stocks.toArray()` に対して `executeScreening()` を実行し、正確にフィルタ・ソートして上位1〜10件を抽出
7. 抽出結果を `functionResponse` として再度 `/api/chat` へ送信し、返却値のみを用いた解説と懸念点・リスク（反論視点）を生成させる
8. UIに条件バッジ・銘柄カード一覧・AI解説を保存・表示する

> **バンドル分離メモ**: `src/lib/chatClient.ts` は `@google/genai` から `type { Content }` のみ参照し、ツール名定数は文字列として定義しているため、クライアントバンドルに SDK ランタイムを含めません。

## 5. Google Drive (`appDataFolder`) 同期アダプタの差し込み口

`src/lib/sync.ts` に以下のインターフェースとヘルパーを実装済みです。

- `SyncSnapshot`: `{ schemaVersion: 1, exportedAt, profile, chats, watchlist }`
- `SyncAdapter`: `{ provider, getStatus(), pull(), push(snapshot) }`
- `exportLocalSnapshot()`: Dexie から `profile` / `chats` / `watchlist` を JSON 化
- `importLocalSnapshot(remote)`: `updatedAt` ベースの Last-Write-Wins (LWW) でローカルへマージ
- `localSyncAdapter`: MVP 用の未接続スタブ

> **注意**: `localStorage` の `meigara-navi-ai:gemini-api-key` と `meigara-navi-ai:gemini-model` はセキュリティ上の理由から `SyncSnapshot` に含めないでください。

### 次セッションでの実装ステップ
1. Google Identity Services (GIS) または NextAuth 等で `https://www.googleapis.com/auth/drive.appdata` スコープの OAuth 認証を追加する
2. `src/lib/googleDriveSync.ts` に `SyncAdapter` を実装した `GoogleDriveSyncAdapter` を作成する
   - ファイル名例: `meigara-navi-ai-sync-v1.json`（`parents: ["appDataFolder"]`）
   - `pull()`: Drive `appDataFolder` からファイルを検索・ダウンロードし `SyncSnapshot` として返す
   - `push(snapshot)`: 既存ファイルがあれば `PATCH /upload/drive/v3/files/{fileId}`、なければ `POST /upload/drive/v3/files` で保存する
3. 削除同期（tombstone）が必要になった場合は、`chats` / `watchlist` に `deletedAt?: number` を追加し、`importLocalSnapshot()` の LWW 判定に組み込む
4. `ProfilePanel.tsx` の同期ステータス表示（現在 `CloudOff` の案内カード）またはヘッダーに「Google Drive に接続 / 今すぐ同期」ボタンを配置し、`localSyncAdapter` を差し替える

## 6. セットアップ・起動・Vercelデプロイ・検証手順

### ローカル起動
```bash
npm install
npm run dev
```
ブラウザで開いたら、右上の「APIキー設定」からご自身の Gemini API キーを入力して利用します（`.env.local` の作成は不要です）。

### Vercel デプロイ
外部DBおよびサーバー側 `GEMINI_API_KEY` が不要なため、GitHub リポジトリを Vercel にインポートして**環境変数を一切設定せずにそのままデプロイ可能**です。必要に応じてデフォルトモデルのみ `GEMINI_MODEL` で指定できます。

### 検証 / データ更新コマンド
```bash
# 型チェック / Lint / 本番ビルド
npx tsc --noEmit
npm run lint
npm run build

# （将来）J-Quants API Free から銘柄データを更新
JQUANTS_REFRESH_TOKEN="<token>" npx tsx scripts/fetch-jquants.ts
```

### PR 作成ワークフロー
- 実装と上記検証（`npx tsc --noEmit` / `npm run lint` / `npm run build`）が完了したら、追加指示を待たずにフィーチャーブランチ作成 → コミット → プッシュ → `main` 向け Pull Request 作成まで自律的に進めます（詳細は `AGENTS.md` を参照）。


## 7. 注意事項
- `public/data/stocks.json` の数値は MVP 検証用のサンプルデータです。本番利用時は `scripts/fetch-jquants.ts` 等で最新データへ置き換え、`src/lib/db.ts` の `STOCKS_CACHE_VERSION` を更新してください。
- 使用モデルは画面の「APIキー設定」モーダルから `gemini-2.5-flash` / `gemini-2.5-pro` / `gemini-4-hydrogen` / `gemini-4-helium` 等へ切り替え可能です（`models/` プレフィックス付き入力は自動正規化されます）。
- APIキーは各ブラウザの `localStorage` に保存されるため、共有PCで利用した後は「キーを削除」ボタンから削除してください。
