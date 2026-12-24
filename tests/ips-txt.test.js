import assert from "node:assert/strict";
import test from "node:test";
import { handleIpsTxt } from "../src/api/ips-txt.js";

function envWithSnapshot() {
  const now = new Date().toISOString();
  const snapshot = {
    updatedAt: now,
    CUAt: now,
    CU: [
      { address: "192.0.2.2", port: 443, rtt: 88.4, colo: "HKG" },
      { address: "192.0.2.1", port: 8443, rtt: 61.2, colo: "HKG" },
      { address: "192.0.2.3", port: 443, rtt: 40, colo: "NRT" },
      { address: "192.0.2.4", port: 443, rtt: 301, colo: "HKG" },
      { address: "192.0.2.5", port: 443, rtt: 300, colo: "HKG" },
      { address: "192.0.2.1", port: 8443, rtt: 62, colo: "HKG" },
    ],
  };
  return {
    SUB_DEFAULT_ISP: "CU",
    SUB_LANDING: "HKG",
    SUB_KV: { get: async () => JSON.stringify(snapshot) },
  };
}

test("/ips.txt 只输出指定运营商与落地机房并按延迟排序", async () => {
  const res = await handleIpsTxt(new Request("https://x/ips.txt"), envWithSnapshot());
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "192.0.2.1:8443#HK香港01 61ms\n192.0.2.2:443#HK香港02 88ms\n192.0.2.5:443#HK香港03 300ms\n");
});

test("/ips.txt 无已验证节点时返回 503", async () => {
  const env = envWithSnapshot();
  env.SUB_KV = { get: async () => null };
  const res = await handleIpsTxt(new Request("https://x/ips.txt"), env);
  assert.equal(res.status, 503);
});
