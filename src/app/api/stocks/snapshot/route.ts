import { NextResponse, connection } from "next/server";
import {
  fetchFinCoreJson,
  getFinCoreConfig,
  mapFinCoreAssetToStock,
  resolveLatestDataDate,
} from "@/lib/finCoreServer";
import type {
  AssetSnapshotResponse,
  StocksSnapshotApiResponse,
} from "@/types/finCore";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  // cacheComponents: true 環境下でビルド時プリレンダリングを防ぎ、毎回リクエスト時に環境変数を評価する
  await connection();

  const config = getFinCoreConfig();
  if (!config) {
    const fallback: StocksSnapshotApiResponse = {
      configured: false,
      source: "local_fallback",
      version: null,
      latestUpdatedAt: null,
      latestDataDate: null,
      count: 0,
      assets: [],
    };
    return NextResponse.json(fallback, { status: 200, headers: NO_STORE_HEADERS });
  }

  try {
    const data = await fetchFinCoreJson<AssetSnapshotResponse>(
      config,
      "/v1/assets/snapshot?country=JP&asset_type=stock"
    );

    const rawAssets = Array.isArray(data?.assets) ? data.assets : [];
    const assets = rawAssets.map(mapFinCoreAssetToStock);
    const latestDataDate = resolveLatestDataDate(rawAssets);
    const latestUpdatedAt = data?.meta?.latest_updated_at ?? null;

    const payload: StocksSnapshotApiResponse = {
      configured: true,
      source: "fin-core",
      version: latestUpdatedAt,
      latestUpdatedAt,
      latestDataDate,
      count: assets.length,
      assets,
    };
    return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[/api/stocks/snapshot] Fin-core fetch error:", err);
    const message =
      err instanceof Error ? err.message : "Fin-core 銘柄スナップショットの取得に失敗しました。";
    return NextResponse.json(
      { error: message },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }
}
