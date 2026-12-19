import { AUTHORIZED_DOWNLOAD_HOSTS } from "../config/sources";
import type { DownloadItem } from "../domain";
import { readJson, writeJson } from "./local";

const META_KEY = "downloads";
const DB_NAME = "maceflix-downloads";
const DB_VERSION = 1;
const STORE = "files";

const controllers = new Map<string, AbortController>();

function listMeta(): DownloadItem[] {
  return readJson<DownloadItem[]>(META_KEY, []);
}

function saveMeta(items: DownloadItem[]): void {
  writeJson(META_KEY, items);
}

export function listDownloads(): DownloadItem[] {
  return listMeta().sort((a, b) => b.createdAt - a.createdAt);
}

/** Downloads are only allowed from hosts you explicitly authorized. */
export function canDownload(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return AUTHORIZED_DOWNLOAD_HOSTS.includes(parsed.hostname);
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) {
      reject(new Error("Offline storage is not available in this browser."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open offline storage."));
  });
}

async function putBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save the download."));
  });
  db.close();
}

export async function getDownloadBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(id);
      request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return blob;
  } catch {
    return null;
  }
}

async function deleteBlob(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    /* ignore */
  }
}

function updateMeta(id: string, patch: Partial<DownloadItem>): DownloadItem[] {
  const items = listMeta().map((item) => (item.id === id ? { ...item, ...patch, updatedAt: Date.now() } : item));
  saveMeta(items);
  return items;
}

export interface DownloadInput {
  id: string;
  title: string;
  poster: string | null;
  url: string;
}

/**
 * Really downloads an authorized file, reporting progress. Files are stored
 * as blobs in IndexedDB so they can be played offline.
 */
export async function startDownload(
  input: DownloadInput,
  onUpdate: (items: DownloadItem[]) => void,
): Promise<void> {
  if (!canDownload(input.url)) {
    throw new Error("This file is not from an authorized download source.");
  }

  const existing = listMeta().find((item) => item.id === input.id);
  const item: DownloadItem = existing ?? {
    id: input.id,
    title: input.title,
    poster: input.poster,
    url: input.url,
    status: "queued",
    progress: 0,
    sizeBytes: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  saveMeta([{ ...item, status: "downloading", progress: 0 }, ...listMeta().filter((entry) => entry.id !== input.id)]);
  onUpdate(listDownloads());

  const controller = new AbortController();
  controllers.set(input.id, controller);

  try {
    const response = await fetch(input.url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Download failed (${response.status}).`);
    if (!canDownload(response.url)) {
      throw new Error("The download redirected to a source that is not authorized.");
    }
    const total = Number(response.headers.get("content-length")) || null;
    updateMeta(input.id, { sizeBytes: total });

    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          updateMeta(input.id, { progress: total ? Math.min(0.99, received / total) : 0.5 });
          onUpdate(listDownloads());
        }
      }
    }

    const blob = new Blob(chunks as BlobPart[], {
      type: response.headers.get("content-type") ?? "video/mp4",
    });
    if (!blob.size) throw new Error("The downloaded file was empty.");
    await putBlob(input.id, blob);
    onUpdate(updateMeta(input.id, { status: "done", progress: 1, sizeBytes: blob.size, error: undefined }));
  } catch (error) {
    const message =
      error instanceof DOMException && error.name === "AbortError"
        ? "Download cancelled."
        : error instanceof Error
          ? error.message
          : "Download failed.";
    onUpdate(updateMeta(input.id, { status: "error", error: message }));
  } finally {
    controllers.delete(input.id);
  }
}

export function cancelDownload(id: string): void {
  controllers.get(id)?.abort();
}

export async function deleteDownload(id: string): Promise<DownloadItem[]> {
  cancelDownload(id);
  await deleteBlob(id);
  const items = listMeta().filter((item) => item.id !== id);
  saveMeta(items);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function clearDownloads(): Promise<void> {
  for (const item of listMeta()) {
    cancelDownload(item.id);
    await deleteBlob(item.id);
  }
  saveMeta([]);
}

export interface StorageInfo {
  usage: number;
  quota: number;
  persisted: boolean;
}

export async function storageInfo(): Promise<StorageInfo> {
  const estimate = navigator.storage?.estimate ? await navigator.storage.estimate() : {};
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0, persisted };
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "Unknown size";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** index;
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}
