const VERSION_FEED = "https://raw.githubusercontent.com/roendartech-design/dfjndfj/main/version.json";

/**
 * Resolves the Android APK link from the auto-update feed. The feed is fetched
 * on demand (never at boot) and several common field names are supported.
 */
export async function resolveApkLink(): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(VERSION_FEED, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as Record<string, unknown>;
    const candidates = [data.apkUrl, data.apk, data.downloadUrl, data.url, data.updateUrl, data.link];
    for (const candidate of candidates) {
      if (typeof candidate === "string" && /^https:\/\//.test(candidate)) return candidate;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
