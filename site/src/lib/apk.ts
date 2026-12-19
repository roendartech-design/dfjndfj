const VERSION_FEED = "https://raw.githubusercontent.com/roendartech-design/dfjndfj/main/version.json";

export interface ApkFeed {
  versionCode: number | null;
  versionName: string | null;
  url: string | null;
  changelog: string | null;
  force: boolean;
}

function firstHttps(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && /^https:\/\//.test(value)) return value;
  }
  return null;
}

/**
 * Resolves the Android APK release from the auto-update feed. The feed is
 * fetched on demand (never at boot) and several common field names are
 * supported.
 */
export async function resolveApkFeed(): Promise<ApkFeed | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(VERSION_FEED, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    return {
      versionCode: typeof data.versionCode === "number" ? data.versionCode : null,
      versionName: typeof data.versionName === "string" ? data.versionName : null,
      url: firstHttps(data.apkUrl, data.apk, data.downloadUrl, data.url, data.updateUrl, data.link),
      changelog: typeof data.changelog === "string" ? data.changelog : null,
      force: data.force === true,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

