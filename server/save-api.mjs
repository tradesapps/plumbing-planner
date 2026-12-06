/**
 * Optional file store. The browser app runs without this.
 *   node server/save-api.mjs
 * Then set VITE_SAVE_API=http://127.0.0.1:8787
 */
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

const port = Number(process.env.PORT || 8787);
const dir = path.join(process.cwd(), "server", "data");

const server = createServer(async (req, res) => {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
  res.setHeader("access-control-allow-headers", "content-type");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);
  if (req.method === "POST" && url.pathname === "/api/projects") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString("utf8");
    JSON.parse(body);
    await mkdir(dir, { recursive: true });
    const id = randomUUID();
    await writeFile(path.join(dir, `${id}.json`), body);
    res.writeHead(201, { "content-type": "application/json" });
    res.end(JSON.stringify({ id }));
    return;
  }
  const match = url.pathname.match(/^\/api\/projects\/([a-z0-9-]+)$/i);
  if (req.method === "GET" && match) {
    try {
      const text = await readFile(path.join(dir, `${match[1]}.json`), "utf8");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(text);
    } catch {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "not found" }));
    }
    return;
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`DWV save stub on http://127.0.0.1:${port}`);
});
