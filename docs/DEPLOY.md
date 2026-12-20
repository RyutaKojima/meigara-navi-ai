# デプロイ・環境変数設定ガイド

本ドキュメントでは、「銘柄ナビAI (`meigara-navi-ai`)」の本番デプロイおよび外部連携の設定手順をまとめます。

## Fin-core API 連携設定

銘柄ナビAI は、個人用・共通金融データハブ API **「Fin-core」** から日本株スナップショットを取得し、バージョン比較によってブラウザ内 IndexedDB のキャッシュを自動更新できます。

Fin-core 側は CORS 未設定かつ Bearer 認証必須のため、ブラウザから直接アクセスせず、Next.js のサーバー側プロキシ（`GET /api/stocks/meta`、`GET /api/stocks/snapshot`）を経由します。

環境変数が未設定の場合は自動的に `public/data/stocks.json`（ローカルサンプル）へフォールバックして動作します。

### 必要な環境変数

| 変数名 | 必須 | 公開範囲 | 説明 |
| --- | --- | --- | --- |
| `FIN_CORE_API_URL` | 連携時必須 | サーバー側専用 | Fin-core API のベース URL（例: `https://fin-core.<subdomain>.workers.dev`。末尾スラッシュは自動で正規化されます） |
| `FIN_CORE_READ_API_KEY` | 連携時必須 | サーバー側専用 | Fin-core の読み取り専用 Bearer API キー |

### 1. ローカル開発時の設定（`.env.local`）

リポジトリ直下に `.env.local` を作成（または既存ファイルへ追記）し、以下の 2 行を設定します。`.env.local` は `.gitignore` 対象のため Git にはコミットされません。

```env
FIN_CORE_API_URL=https://fin-core.<subdomain>.workers.dev
FIN_CORE_READ_API_KEY=<Fin-coreの読み取り専用APIキー>
```

設定後、開発サーバーを再起動してください。

```bash
npm run dev
```

### 2. Vercel での設定（Environment Variables）

1. Vercel ダッシュボードで `meigara-navi-ai` プロジェクトを開く。
2. **Settings** → **Environment Variables** を開く。
3. 以下の 2 つの環境変数を追加する（必要に応じて Production / Preview / Development を選択）。
   - `FIN_CORE_API_URL`: Fin-core API のベース URL
   - `FIN_CORE_READ_API_KEY`: Fin-core の読み取り専用 API キー
4. **Deployments** タブから最新デプロイを **Redeploy** する（環境変数の変更は再デプロイ後から反映されます）。

### 3. 反映確認手順

再デプロイ（またはローカル再起動）後、ブラウザでアプリを開き以下を確認します。

1. ヘッダー右上の銘柄ステータスバッジに **「Fin-core連携中」** と最新の銘柄件数が表示されていること。
2. 右サイドバー（モバイルは下部タブ）の **「投資方針設定」** → **「銘柄データソース」** カードで、以下が表示されていること。
   - バッジが **「Fin-core連携中」** になっていること
   - **格納銘柄数** が Fin-core 側の最新件数と一致していること
   - **データ基準日** に最新の `data_date`（`YYYY-MM-DD`）が表示されていること
3. **「最新データを手動同期」** ボタンを押下し、同期完了通知が表示されること。

※ Fin-core 側でデータが 0 件（未投入）の場合や通信エラー時は、画面が壊れないよう既存 IndexedDB キャッシュまたは `public/data/stocks.json` へフォールバックします。

### 4. セキュリティ上の注意点

- **`NEXT_PUBLIC_` プレフィックスは絶対に付けないでください。** `FIN_CORE_API_URL` および `FIN_CORE_READ_API_KEY` は Next.js Route Handler（サーバー側）のみで使用し、ブラウザ側のバンドルへ露出させません。
- **`ADMIN_API_KEY` はクライアントアプリ（`meigara-navi-ai`）には絶対に設定しないでください。** 必ず最小権限の読み取り専用キー（`FIN_CORE_READ_API_KEY`）のみを設定してください。
- 認証キーをソースコードや Issue / PR コメント、スクリーンショットへ含めないよう注意してください。
