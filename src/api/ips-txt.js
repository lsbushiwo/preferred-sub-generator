import { CN_VERIFIED_KEY, readSnapshot, SNAPSHOT_ISPS, snapshotList } from "./cn-verified.js";
import { parseLandingColos, LANDING_ALIASES } from "../utils/landing.js";
import { formatColo } from "../utils/colo.js";

// GET /ips.txt：给只支持优选 API 文本列表的面板用。
// 默认按部署配置 SUB_DEFAULT_ISP / SUB_LANDING 输出国内实测名单，
// 也可用 ?isp=CU&colo=HKG&n=200&max=300 覆盖。只输出已证明落地机房、
// 且实测延迟不超过 max（默认 300ms）的条目，300 以内的全要。
export async function handleIpsTxt(request, env) {
  const url = new URL(request.url);
  const ispParam = String(url.searchParams.get("isp") || env.SUB_DEFAULT_ISP || "CU").toUpperCase();
  const isp = SNAPSHOT_ISPS.includes(ispParam) ? ispParam : "CU";
  const colos = parseLandingColos(url.searchParams.get("colo") || env.SUB_LANDING || "HKG");
  const nParam = Number.parseInt(url.searchParams.get("n") || "1000", 10);
  const limit = Number.isFinite(nParam) ? Math.min(1000, Math.max(1, nParam)) : 1000;
  const maxParam = Number.parseFloat(url.searchParams.get("max") || "300");
  const maxRtt = Number.isFinite(maxParam) && maxParam > 0 ? maxParam : 300;

  const snapshot = await readSnapshot(env.SUB_KV, CN_VERIFIED_KEY);
  const seen = new Set();
  const rows = [];
  for (const item of snapshotList(snapshot, isp)) {
    const colo = String(item.colo || "").toUpperCase();
    if (!colos || !colos.has(colo)) continue;
    const port = Number(item.port) || 443;
    const key = `${item.address}:${port}`;
    if (seen.has(key)) continue;
    const rtt = Number(item.rtt);
    const far = LANDING_ALIASES.US.includes(colo) || LANDING_ALIASES.EU.includes(colo);
    if (!Number.isFinite(rtt) || rtt > (far ? Math.max(maxRtt, 500) : maxRtt)) continue;
    seen.add(key);
    rows.push({ address: item.address, port, rtt, colo });
  }
  rows.sort((a, b) => a.rtt - b.rtt);

  if (!rows.length) {
    return new Response("no verified nodes yet\n", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const counters = new Map();
  const body = rows
    .slice(0, limit)
    .map((row) => {
      const index = (counters.get(row.colo) || 0) + 1;
      counters.set(row.colo, index);
      const label = row.colo === "HKG" ? "HK香港" : formatColo(row.colo).replace(/\s+/g, "");
      return `${row.address}:${row.port}#${label}${String(index).padStart(2, "0")} ${Math.round(row.rtt)}ms`;
    })
    .join("\n") + "\n";
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
