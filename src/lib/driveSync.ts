"use client";

import type { ChatMessageRecord, UserProfile, WatchlistItem } from "@/types/user";
import {
  exportLocalSnapshot,
  getLastSyncedAt,
  importLocalSnapshot,
  mergeSnapshots,
  setLastSyncedAt,
  type MergeStats,
  type SyncAdapter,
  type SyncSnapshot,
  type SyncStatus,
} from "./sync";

/**
 * Google Drive appDataFolder のみへアクセスする非機密（Non-sensitive）スコープ。
 */
export const GOOGLE_DRIVE_APPDATA_SCOPE =
  "https://www.googleapis.com/auth/drive.appdata";

const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";
const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3/files";

export const DRIVE_FILES = {
  profile: "profile.json",
  watchlist: "watchlist.json",
  chats: "chats.json",
} as const;

const DRIVE_SYNC_ENABLED_KEY = "meigara-navi-ai:drive-sync-enabled";
const DRIVE_TOKEN_STORAGE_KEY = "meigara-navi-ai:drive-token";
const TOKEN_EXPIRY_BUFFER_MS = 60_000;

interface StoredDriveToken {
  accessToken: string;
  expiresAt: number;
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}

interface GisErrorResponse {
  type?: string;
  message?: string;
}

interface GisTokenClient {
  requestAccessToken(overrideConfig?: {
    prompt?: "" | "consent" | "select_account" | "none";
  }): void;
}

interface GisOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: GisTokenResponse) => void;
    error_callback?: (error: GisErrorResponse) => void;
  }): GisTokenClient;
  revoke(accessToken: string, done?: () => void): void;
}

interface WindowWithGoogle extends Window {
  google?: {
    accounts?: {
      oauth2?: GisOAuth2;
    };
  };
}

interface DriveFileMetadata {
  id: string;
  name: string;
  modifiedTime?: string;
}

interface DriveProfileFile {
  schemaVersion: 1;
  updatedAt: number;
  record: UserProfile | null;
}

interface DriveWatchlistFile {
  schemaVersion: 1;
  updatedAt: number;
  records: WatchlistItem[];
}

interface DriveChatsFile {
  schemaVersion: 1;
  updatedAt: number;
  records: ChatMessageRecord[];
}

export type DriveSyncConnectionState =
  | "unconfigured"
  | "disconnected"
  | "connected"
  | "expired";

export interface DriveSyncState {
  configured: boolean;
  state: DriveSyncConnectionState;
  expiresAt: number | null;
  lastSyncedAt: number | null;
  message: string;
}

export interface DriveBackupResult {
  pushedAt: number;
  hasProfile: boolean;
  watchlistCount: number;
  chatsCount: number;
  mergedFromRemote: MergeStats;
}

export interface DriveRestoreResult {
  pulledAt: number;
  hasRemoteData: boolean;
  mergedProfiles: number;
  mergedChats: number;
  mergedWatchlist: number;
}

export class DriveAuthExpiredError extends Error {
  constructor(
    message = "Google Drive のアクセストークンの有効期限が切れました。再度認可してください。"
  ) {
    super(message);
    this.name = "DriveAuthExpiredError";
  }
}

let inMemoryToken: StoredDriveToken | null = null;
let gisLoadPromise: Promise<void> | null = null;

export function getGoogleClientId(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(getGoogleClientId());
}

function getOAuth2(): GisOAuth2 | null {
  if (typeof window === "undefined") return null;
  return (window as WindowWithGoogle).google?.accounts?.oauth2 ?? null;
}

function readStoredToken(): StoredDriveToken | null {
  if (inMemoryToken) {
    return inMemoryToken;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DRIVE_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDriveToken>;
    if (
      typeof parsed.accessToken === "string" &&
      parsed.accessToken.length > 0 &&
      typeof parsed.expiresAt === "number" &&
      Number.isFinite(parsed.expiresAt)
    ) {
      inMemoryToken = {
        accessToken: parsed.accessToken,
        expiresAt: parsed.expiresAt,
      };
      return inMemoryToken;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: StoredDriveToken): void {
  inMemoryToken = token;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DRIVE_TOKEN_STORAGE_KEY, JSON.stringify(token));
  } catch {
    // sessionStorage が使えない環境ではメモリ保持のみ
  }
}

function clearStoredToken(): void {
  inMemoryToken = null;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(DRIVE_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function isTokenValid(token: StoredDriveToken | null): token is StoredDriveToken {
  if (!token) return false;
  return Date.now() < token.expiresAt - TOKEN_EXPIRY_BUFFER_MS;
}

function getValidAccessToken(): string | null {
  const token = readStoredToken();
  if (!isTokenValid(token)) {
    return null;
  }
  return token.accessToken;
}

export function isDriveSyncEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DRIVE_SYNC_ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

function setDriveSyncEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(DRIVE_SYNC_ENABLED_KEY, "1");
    } else {
      window.localStorage.removeItem(DRIVE_SYNC_ENABLED_KEY);
    }
  } catch {
    // ignore
  }
}

export function getDriveSyncState(): DriveSyncState {
  const configured = isGoogleDriveConfigured();
  const lastSyncedAt = getLastSyncedAt();

  if (!configured) {
    return {
      configured: false,
      state: "unconfigured",
      expiresAt: null,
      lastSyncedAt,
      message: "NEXT_PUBLIC_GOOGLE_CLIENT_ID が未設定のため無効です。",
    };
  }

  const token = readStoredToken();
  if (isTokenValid(token)) {
    return {
      configured: true,
      state: "connected",
      expiresAt: token.expiresAt,
      lastSyncedAt,
      message: "Google Drive（appDataFolder）に接続中です。",
    };
  }

  if (isDriveSyncEnabled()) {
    return {
      configured: true,
      state: "expired",
      expiresAt: null,
      lastSyncedAt,
      message:
        "アクセストークンの有効期限が切れました。再度認可して接続してください。",
    };
  }

  return {
    configured: true,
    state: "disconnected",
    expiresAt: null,
    lastSyncedAt,
    message: "未接続（データはブラウザ内 IndexedDB のみに保存されています）。",
  };
}

/**
 * 接続／再認可操作時のみ GIS スクリプトを遅延ロードする。
 * オフライン・未接続状態では外部通信を一切発生させない。
 */
function loadGisScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("Google Drive 同期はブラウザ環境でのみ利用できます。")
    );
  }
  if (getOAuth2()) {
    return Promise.resolve();
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`
    );

    const handleLoad = () => {
      if (getOAuth2()) {
        resolve();
      } else {
        gisLoadPromise = null;
        reject(new Error("Google Identity Services の初期化に失敗しました。"));
      }
    };

    const handleError = () => {
      gisLoadPromise = null;
      reject(
        new Error(
          "Google 認証スクリプトの読み込みに失敗しました。ネットワーク接続を確認してください。"
        )
      );
    };

    if (existingScript) {
      if (existingScript.dataset.loaded === "true" && getOAuth2()) {
        resolve();
        return;
      }
      existingScript.addEventListener("load", handleLoad, { once: true });
      existingScript.addEventListener("error", handleError, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      "load",
      () => {
        script.dataset.loaded = "true";
        handleLoad();
      },
      { once: true }
    );
    script.addEventListener("error", handleError, { once: true });
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function connectGoogleDrive(options?: {
  prompt?: "" | "consent" | "select_account";
}): Promise<DriveSyncState> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error(
      "Google OAuth クライアントID（NEXT_PUBLIC_GOOGLE_CLIENT_ID）が設定されていません。"
    );
  }

  await loadGisScript();
  const oauth2 = getOAuth2();
  if (!oauth2) {
    throw new Error("Google Identity Services が利用できません。");
  }

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finishResolve = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_DRIVE_APPDATA_SCOPE,
      callback: (response) => {
        if (response.error) {
          finishReject(
            new Error(
              response.error_description ||
                `Google 認可がキャンセルまたは失敗しました (${response.error})。`
            )
          );
          return;
        }
        if (!response.access_token) {
          finishReject(
            new Error("アクセストークンを取得できませんでした。")
          );
          return;
        }

        const parsedExpiresIn = Number(response.expires_in);
        const expiresInSec =
          Number.isFinite(parsedExpiresIn) && parsedExpiresIn > 0
            ? parsedExpiresIn
            : 3600;

        writeStoredToken({
          accessToken: response.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        });
        setDriveSyncEnabled(true);
        finishResolve();
      },
      error_callback: (error) => {
        if (error.type === "popup_closed") {
          finishReject(new Error("認証ポップアップが閉じられました。"));
          return;
        }
        if (error.type === "popup_failed_to_open") {
          finishReject(
            new Error(
              "認証ポップアップを開けませんでした。ポップアップブロックを解除して再度お試しください。"
            )
          );
          return;
        }
        finishReject(
          new Error(error.message || "Google 認証エラーが発生しました。")
        );
      },
    });

    tokenClient.requestAccessToken({ prompt: options?.prompt ?? "" });
  });

  return getDriveSyncState();
}

export async function disconnectGoogleDrive(): Promise<DriveSyncState> {
  const token = readStoredToken();
  const oauth2 = getOAuth2();

  if (token?.accessToken && oauth2) {
    await new Promise<void>((resolve) => {
      try {
        oauth2.revoke(token.accessToken, () => resolve());
      } catch {
        resolve();
      }
    });
  }

  clearStoredToken();
  setDriveSyncEnabled(false);

  return getDriveSyncState();
}

function requireActiveToken(): string {
  const accessToken = getValidAccessToken();
  if (!accessToken) {
    throw new DriveAuthExpiredError();
  }
  return accessToken;
}

async function fetchWithAuth(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);

  const res = await fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (res.status === 401) {
    clearStoredToken();
    throw new DriveAuthExpiredError();
  }

  return res;
}

async function listAppDataFiles(
  accessToken: string
): Promise<Map<string, DriveFileMetadata>> {
  const params = new URLSearchParams({
    spaces: "appDataFolder",
    fields: "files(id,name,modifiedTime)",
    pageSize: "100",
  });

  const res = await fetchWithAuth(
    `${DRIVE_API_BASE}?${params.toString()}`,
    accessToken
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `Google Drive のファイル一覧取得に失敗しました (HTTP ${res.status})${
        detail ? `: ${detail.slice(0, 120)}` : ""
      }`
    );
  }

  const data = (await res.json()) as { files?: DriveFileMetadata[] };
  const fileMap = new Map<string, DriveFileMetadata>();

  for (const file of data.files ?? []) {
    if (!file.id || !file.name) continue;
    const prev = fileMap.get(file.name);
    if (!prev) {
      fileMap.set(file.name, file);
      continue;
    }
    const prevTime = prev.modifiedTime ? Date.parse(prev.modifiedTime) : 0;
    const nextTime = file.modifiedTime ? Date.parse(file.modifiedTime) : 0;
    if (nextTime >= prevTime) {
      fileMap.set(file.name, file);
    }
  }

  return fileMap;
}

async function downloadJsonFile<T>(
  accessToken: string,
  fileId: string
): Promise<T> {
  const res = await fetchWithAuth(
    `${DRIVE_API_BASE}/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );

  if (!res.ok) {
    throw new Error(
      `Google Drive からのファイル読み込みに失敗しました (HTTP ${res.status})。`
    );
  }

  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Google Drive 上のバックアップJSONの形式が不正です。");
  }
}

async function upsertJsonFile(
  accessToken: string,
  fileName: string,
  payload: unknown,
  existingFileId?: string
): Promise<DriveFileMetadata> {
  const jsonBody = JSON.stringify(payload);

  if (existingFileId) {
    const res = await fetchWithAuth(
      `${DRIVE_UPLOAD_BASE}/${encodeURIComponent(
        existingFileId
      )}?uploadType=media&fields=id,name,modifiedTime`,
      accessToken,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
        },
        body: jsonBody,
      }
    );

    if (!res.ok) {
      throw new Error(
        `${fileName} の更新に失敗しました (HTTP ${res.status})。`
      );
    }
    return (await res.json()) as DriveFileMetadata;
  }

  const boundary = `meigara-navi-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}`;
  const metadata = JSON.stringify({
    name: fileName,
    parents: ["appDataFolder"],
    mimeType: "application/json",
  });

  const multipartBody = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    metadata,
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    jsonBody,
    `--${boundary}--`,
    "",
  ].join("\r\n");

  const res = await fetchWithAuth(
    `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,name,modifiedTime`,
    accessToken,
    {
      method: "POST",
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!res.ok) {
    throw new Error(`${fileName} の作成に失敗しました (HTTP ${res.status})。`);
  }
  return (await res.json()) as DriveFileMetadata;
}

function normalizeProfile(raw: unknown): UserProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<UserProfile>;
  if (typeof candidate.id !== "string" || typeof candidate.updatedAt !== "number") {
    return null;
  }
  return candidate as UserProfile;
}

function normalizeRecordArray<T extends { id: string; updatedAt: number }>(
  raw: unknown
): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is T =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as Partial<T>).id === "string" &&
      typeof (item as Partial<T>).updatedAt === "number"
  );
}

/**
 * SyncAdapter 実装: Google Drive の appDataFolder に
 * profile.json / watchlist.json / chats.json を分割保存・取得する。
 */
export const googleDriveSyncAdapter: SyncAdapter = {
  provider: "google-drive",

  async getStatus(): Promise<SyncStatus> {
    const state = getDriveSyncState();
    return {
      provider: "google-drive",
      connected: state.state === "connected",
      lastSyncedAt: state.lastSyncedAt,
      message: state.message,
    };
  },

  async pull() {
    const accessToken = requireActiveToken();
    const pulledAt = Date.now();
    const fileMap = await listAppDataFiles(accessToken);

    const profileMeta = fileMap.get(DRIVE_FILES.profile);
    const watchlistMeta = fileMap.get(DRIVE_FILES.watchlist);
    const chatsMeta = fileMap.get(DRIVE_FILES.chats);

    if (!profileMeta && !watchlistMeta && !chatsMeta) {
      return { snapshot: null, pulledAt };
    }

    const [profileFile, watchlistFile, chatsFile] = await Promise.all([
      profileMeta
        ? downloadJsonFile<Partial<DriveProfileFile>>(accessToken, profileMeta.id)
        : Promise.resolve(null),
      watchlistMeta
        ? downloadJsonFile<Partial<DriveWatchlistFile>>(
            accessToken,
            watchlistMeta.id
          )
        : Promise.resolve(null),
      chatsMeta
        ? downloadJsonFile<Partial<DriveChatsFile>>(accessToken, chatsMeta.id)
        : Promise.resolve(null),
    ]);

    const snapshot: SyncSnapshot = {
      schemaVersion: 1,
      exportedAt: pulledAt,
      profile: profileFile ? normalizeProfile(profileFile.record) : null,
      watchlist: watchlistFile
        ? normalizeRecordArray<WatchlistItem>(watchlistFile.records)
        : [],
      chats: chatsFile
        ? normalizeRecordArray<ChatMessageRecord>(chatsFile.records)
        : [],
    };

    return { snapshot, pulledAt };
  },

  async push(snapshot: SyncSnapshot) {
    const accessToken = requireActiveToken();
    const pushedAt = Date.now();
    const fileMap = await listAppDataFiles(accessToken);

    const profilePayload: DriveProfileFile = {
      schemaVersion: 1,
      updatedAt: pushedAt,
      record: snapshot.profile,
    };
    const watchlistPayload: DriveWatchlistFile = {
      schemaVersion: 1,
      updatedAt: pushedAt,
      records: snapshot.watchlist,
    };
    const chatsPayload: DriveChatsFile = {
      schemaVersion: 1,
      updatedAt: pushedAt,
      records: snapshot.chats,
    };

    const [profileRes, watchlistRes, chatsRes] = await Promise.all([
      upsertJsonFile(
        accessToken,
        DRIVE_FILES.profile,
        profilePayload,
        fileMap.get(DRIVE_FILES.profile)?.id
      ),
      upsertJsonFile(
        accessToken,
        DRIVE_FILES.watchlist,
        watchlistPayload,
        fileMap.get(DRIVE_FILES.watchlist)?.id
      ),
      upsertJsonFile(
        accessToken,
        DRIVE_FILES.chats,
        chatsPayload,
        fileMap.get(DRIVE_FILES.chats)?.id
      ),
    ]);

    setLastSyncedAt(pushedAt);

    const revisionParts = [
      profileRes.modifiedTime,
      watchlistRes.modifiedTime,
      chatsRes.modifiedTime,
    ].filter(Boolean);

    return {
      pushedAt,
      remoteRevision:
        revisionParts.length > 0 ? revisionParts.join("|") : undefined,
    };
  },
};

/**
 * 手動バックアップ:
 * 既存の Drive データがある場合は `updatedAt` 単位で先にマージし、
 * 他端末のより新しいレコードを上書き消失させないように保存する。
 */
export async function backupToGoogleDrive(): Promise<DriveBackupResult> {
  requireActiveToken();

  const localSnapshot = await exportLocalSnapshot();
  const pullResult = await googleDriveSyncAdapter.pull();

  let finalSnapshot = localSnapshot;
  let mergedFromRemote: MergeStats = {
    mergedProfiles: 0,
    mergedChats: 0,
    mergedWatchlist: 0,
  };

  if (pullResult.snapshot) {
    const mergeResult = mergeSnapshots(localSnapshot, pullResult.snapshot);
    finalSnapshot = mergeResult.merged;
    mergedFromRemote = mergeResult.stats;

    const remoteUpdatedCount =
      mergedFromRemote.mergedProfiles +
      mergedFromRemote.mergedChats +
      mergedFromRemote.mergedWatchlist;

    if (remoteUpdatedCount > 0) {
      await importLocalSnapshot(finalSnapshot);
    }
  }

  const pushResult = await googleDriveSyncAdapter.push(finalSnapshot);

  return {
    pushedAt: pushResult.pushedAt,
    hasProfile: Boolean(finalSnapshot.profile),
    watchlistCount: finalSnapshot.watchlist.length,
    chatsCount: finalSnapshot.chats.length,
    mergedFromRemote,
  };
}

/**
 * 手動復元:
 * Drive 上の分割ファイルを取得し、`updatedAt` ベースのレコード単位マージで
 * ローカル IndexedDB に反映する。
 */
export async function restoreFromGoogleDrive(): Promise<DriveRestoreResult> {
  requireActiveToken();

  const pullResult = await googleDriveSyncAdapter.pull();
  if (!pullResult.snapshot) {
    return {
      pulledAt: pullResult.pulledAt,
      hasRemoteData: false,
      mergedProfiles: 0,
      mergedChats: 0,
      mergedWatchlist: 0,
    };
  }

  const stats = await importLocalSnapshot(pullResult.snapshot);
  return {
    pulledAt: pullResult.pulledAt,
    hasRemoteData: true,
    ...stats,
  };
}
