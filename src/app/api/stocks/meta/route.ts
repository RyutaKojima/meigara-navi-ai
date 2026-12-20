import { NextResponse, connection } from "next/server";
import {
  fetchFinCoreJson,
  getFinCoreConfig,
  resolveFinCoreVersion,
} from "@/lib/finCoreServer";
import type { MetaResponse, StocksMetaApiResponse } from "@/types/finCore";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  // cacheComponents: true 環境下でビルド時プリレンダリングを防ぎ、毎回リクエスト時に環境変数を評価する
  await connection();

  const config = getFinCoreConfig();
  if (!config) {
    const fallback: StocksMetaApiResponse = {
      configured: false,
      source: "local_fallback",
      version: null,
      meta: [],
    };
    return NextResponse.json(fallback, { status: 200, headers: NO_STORE_HEADERS });
  }

  try {
    const data = await fetchFinCoreJson<MetaResponse>(config, "/v1/meta");
    const meta = Array.isArray(data?.meta) ? data.meta : [];
    const version = resolveFinCoreVersion(meta);

    const payload: StocksMetaApiResponse = {
      configured: true,
      source: "fin-core",
      version,
      meta,
    };
    return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[/api/stocks/meta] Fin-core fetch error:", err);
    const message =
      err instanceof Error ? err.message : "Fin-core メタ情報の取得に失敗しました。";
    return NextResponse.json(
      { error: message },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }
}
