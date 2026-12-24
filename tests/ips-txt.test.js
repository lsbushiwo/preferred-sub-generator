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

test("/ips.txt 多地区输出且德国机房不进名单", async () => {
  const env = envWithSnapshot();
  env.SUB_LANDING = "HKG,TPE,SIN,US,AMS,LHR,CDG";
  const now = new Date().toISOString();
  env.SUB_KV = { get: async () => JSON.stringify({ updatedAt: now, CUAt: now, CU: [
    { address: "192.0.2.10", port: 443, rtt: 120, colo: "TPE" },
    { address: "192.0.2.11", port: 443, rtt: 180, colo: "LAX" },
    { address: "192.0.2.12", port: 443, rtt: 90, colo: "FRA" },
    { address: "192.0.2.13", port: 443, rtt: 250, colo: "AMS" },
  ] }) };
  const text = await (await handleIpsTxt(new Request("https://x/ips.txt"), env)).text();
  assert.match(text, /台湾台北/);
  assert.match(text, /美国洛杉矶/);
  assert.match(text, /荷兰阿姆斯特丹/);
  assert.doesNotMatch(text, /德国|FRA/);
});

test("/ips.txt 非香港 1000 内保留、1001 排除", async () => {
  const env = envWithSnapshot();
  env.SUB_LANDING = "HKG,US,AMS";
  const now = new Date().toISOString();
  env.SUB_KV = { get: async () => JSON.stringify({ updatedAt: now, CUAt: now, CU: [
    { address: "192.0.2.20", port: 443, rtt: 1000, colo: "LAX" },
    { address: "192.0.2.21", port: 443, rtt: 1001, colo: "AMS" },
    { address: "192.0.2.22", port: 443, rtt: 301, colo: "HKG" },
  ] }) };
  const text = await (await handleIpsTxt(new Request("https://x/ips.txt"), env)).text();
  assert.match(text, /美国洛杉矶/);
  assert.doesNotMatch(text, /荷兰|HK香港/);
});
