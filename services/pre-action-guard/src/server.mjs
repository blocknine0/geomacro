import http from "node:http";
import { handlePreActionGuardRequest } from "./api.mjs";

const port = Number(process.env.PORT || 8788);
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const url = `http://127.0.0.1:${port}${req.url || "/"}`;
  const request = new Request(url, {
    method: req.method,
    headers: req.headers,
    ...(req.method !== "GET" && req.method !== "HEAD" ? { body } : {})
  });
  const response = await handlePreActionGuardRequest(request, process.env);
  res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
  const outBuf = Buffer.from(await response.arrayBuffer());
  res.end(outBuf);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Pre-Action Guard listening on http://127.0.0.1:${port}`);
});
