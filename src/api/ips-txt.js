import { CN_VERIFIED_KEY, readSnapshot, SNAPSHOT_ISPS, snapshotList } from "./cn-verified.js";

// GET /ips.txt：给只支持优选 API 文本列表的面板用。
// 默认按部署配置 SUB_DEFAULT_ISP / SUB_LANDING 输出国内实测名单，
// 也可用 ?isp=CU&colo=HKG&n=200&max=300 覆盖。只输出已证明落地机房、
// 且实测延迟不超过 max（默认 300ms）的条目，300 以内的全要。
export async function handleIpsTxt(request, env) {
  const url = new URL(request.url);
  const ispParam = String(url.searchParams.get("isp") || env.SUB_DEFAULT_ISP || "CU").toUpperCase();
  const isp = SNAPSHOT_ISPS.includes(ispParam) ? ispParam : "CU";
  const colo = String(url.searchParams.get("colo") || env.SUB_LANDING || "HKG")
    .split(",")[0]
    .trim()
    .toUpperCase();
  const nParam = Number.parseInt(url.searchParams.get("n") || "200", 10);
  const limit = Number.isFinite(nParam) ? Math.min(200, Math.max(1, nParam)) : 200;
  const maxParam = Number.parseFloat(url.searchParams.get("max") || "300");
  const maxRtt = Number.isFinite(maxParam) && maxParam > 0 ? maxParam : 300;

  const snapshot = await readSnapshot(env.SUB_KV, CN_VERIFIED_KEY);
  const seen = new Set();
  const rows = [];
  for (const item of snapshotList(snapshot, isp)) {
    if (String(item.colo || "").toUpperCase() !== colo) continue;
    const port = Number(item.port) || 443;
    const key = `${item.address}:${port}`;
    if (seen.has(key)) continue;
    const rtt = Number(item.rtt);
    if (!Number.isFinite(rtt) || rtt > maxRtt) continue;
    seen.add(key);
    rows.push({ address: item.address, port, rtt });
  }
  rows.sort((a, b) => a.rtt - b.rtt);

  if (!rows.length) {
    return new Response("no verified nodes yet\n", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const label = colo === "HKG" ? "HK香港" : colo;
  const body = rows
    .slice(0, limit)
    .map((row, index) => `${row.address}:${row.port}#${label}${String(index + 1).padStart(2, "0")} ${Math.round(row.rtt)}ms`)
    .join("\n") + "\n";
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
