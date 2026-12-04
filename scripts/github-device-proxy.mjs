import http from "node:http"

const PORT = Number(process.env.PORT ?? 8788);
const ALLOW_ORIGIN = process.env.ALLOW_ORIGIN ?? "*";
const CLIENT_ID = process.env.GITHUB_CLIENT_ID ?? "";

if (!CLIENT_ID) {
  console.error("GITHUB_CLIENT_ID is required");
  process.exit(1);
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": ALLOW_ORIGIN,
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    "cache-control": "no-store"
  });
  response.end(body);
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function askGithub(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ ...payload, client_id: CLIENT_ID })
  });
  return { status: response.status, data: await response.json() };
}

const server = http.createServer(async (request, response) => {
  if (request.method === "OPTIONS") {
    sendJson(response, 204, {});
    return;
  }

  if (request.method !== "POST") {
    sendJson(response, 405, { error: "method_not_allowed" });
    return;
  }

  if (request.url === "/device/code") {
    const body = await readBody(request);
    const scope = typeof body.scope === "string" ? body.scope : "public_repo";
    const { status, data } = await askGithub("https://github.com/login/device/code", { scope });
    sendJson(response, status, data);
    return;
  }

  if (request.url === "/device/token") {
    const body = await readBody(request);
    const deviceCode = typeof body.deviceCode === "string" ? body.deviceCode : "";
    if (!deviceCode) {
      sendJson(response, 400, { error: "device_code_required" });
      return;
    }
    const { status, data } = await askGithub("https://github.com/login/oauth/access_token", {
      device_code: deviceCode,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code"
    });
    sendJson(response, status, data);
    return;
  }

  sendJson(response, 404, { error: "not_found" });
});

server.listen(PORT, () => {
  console.log(`github device proxy on http://127.0.0.1:${PORT}`);
});
