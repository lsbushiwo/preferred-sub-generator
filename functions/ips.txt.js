import { handleIpsTxt } from "../src/api/ips-txt.js";

export async function onRequestGet({ request, env }) {
  return handleIpsTxt(request, env);
}
