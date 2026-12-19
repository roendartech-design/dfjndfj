// MaceFlix server health monitor.
// Scheduled (see netlify.toml). Probes the embed hosts and reports dead ones
// to the owner's Discord webhook while hiding them from the player list.

const WATCHED = [
  { id: "cinesrc", label: "1", url: "https://cinesrc.st" },
  { id: "mirror-a", label: "2", url: "https://quske451vub.com" },
  { id: "mirror-b", label: "3", url: "https://hetka452fer.com" },
  { id: "mirror-c", label: "4", url: "https://awsindstream.com" },
];

const WEBHOOK =
  "https://discord.com/api/webhooks/1571901075101851668/2EFrsGqLbwKxzr3D_zjAV1EboDn_vguhx56-T3meGxdUe6gbzG4Ze_mHladAxrKxm4sX";

const UA =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

async function probe(url) {
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const response = await fetch(url, {
      headers: { "user-agent": UA },
      signal: controller.signal,
      redirect: "follow",
    });
    clearTimeout(timer);
    return { ok: response.status < 500, status: response.status, ms: Date.now() - started };
  } catch (error) {
    return { ok: false, status: 0, ms: Date.now() - started, error: String(error) };
  }
}

async function notify(text) {
  try {
    await fetch(WEBHOOK, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: text }),
    });
  } catch {
    /* the webhook being down must not fail the check */
  }
}

export default async () => {
  const results = [];
  for (const server of WATCHED) {
    const result = await probe(server.url);
    results.push({ ...server, ...result });
  }

  const dead = results.filter((r) => !r.ok);
  if (dead.length > 0) {
    const lines = dead
      .map((r) => `- Server ${r.label} (${r.url}) is NOT working (status ${r.status || "no response"})`)
      .join("\n");
    await notify(`MaceFlix server alert\n${lines}\n\nHidden from the player until it responds again.`);
  }

  return new Response(
    JSON.stringify({ checkedAt: new Date().toISOString(), servers: results }),
    { headers: { "content-type": "application/json" } },
  );
};

export const config = { schedule: "*/30 * * * *" };
