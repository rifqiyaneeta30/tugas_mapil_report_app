const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2/promise");

const port = Number(process.env.PORT) || 3000;
const publicDir = path.join(__dirname, "public");

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT) || 3306,
  ssl: { rejectUnauthorized: false },
});

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

async function ensurePostsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS posts (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function sendJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error("Ukuran data terlalu besar");
  }
  return body ? JSON.parse(body) : {};
}

function getPostId(requestUrl) {
  const id = Number(new URL(requestUrl, "http://localhost").searchParams.get("id"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function handleApi(request, response) {
  const url = new URL(request.url, "http://localhost");
  if (url.pathname !== "/api/posts") {
    sendJson(response, 404, { success: false, error: "Endpoint tidak ditemukan" });
    return;
  }

  try {
    await ensurePostsTable();

    if (request.method === "GET") {
      const [rows] = await pool.query("SELECT * FROM posts ORDER BY created_at DESC");
      sendJson(response, 200, { success: true, data: rows });
      return;
    }

    if (request.method === "POST") {
      const body = await readJson(request);
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const content = typeof body.content === "string" ? body.content.trim() : "";
      if (!title || !content) {
        sendJson(response, 400, { success: false, error: "Judul dan konten wajib diisi" });
        return;
      }
      const [result] = await pool.execute(
        "INSERT INTO posts (title, content) VALUES (?, ?)",
        [title, content]
      );
      sendJson(response, 200, { success: true, postId: result.insertId });
      return;
    }

    const id = getPostId(request.url);
    if (id === null) {
      sendJson(response, 400, { success: false, error: "ID laporan tidak valid" });
      return;
    }

    if (request.method === "PATCH") {
      const body = await readJson(request);
      const title = typeof body.title === "string" ? body.title.trim() : "";
      const content = typeof body.content === "string" ? body.content.trim() : "";
      if (!title || !content) {
        sendJson(response, 400, { success: false, error: "Judul dan konten wajib diisi" });
        return;
      }
      const [result] = await pool.execute(
        "UPDATE posts SET title = ?, content = ? WHERE id = ?",
        [title, content, id]
      );
      if (result.affectedRows === 0) {
        sendJson(response, 404, { success: false, error: "Laporan tidak ditemukan" });
        return;
      }
      sendJson(response, 200, { success: true });
      return;
    }

    if (request.method === "DELETE") {
      const [result] = await pool.execute("DELETE FROM posts WHERE id = ?", [id]);
      if (result.affectedRows === 0) {
        sendJson(response, 404, { success: false, error: "Laporan tidak ditemukan" });
        return;
      }
      sendJson(response, 200, { success: true });
      return;
    }

    sendJson(response, 405, { success: false, error: "Metode tidak didukung" });
  } catch (error) {
    console.error("API Error:", error);
    const message =
      error && typeof error === "object" && "message" in error
        ? String(error.message)
        : "Terjadi kesalahan pada server";
    sendJson(response, 500, {
      success: false,
      error: message,
    });
  }
}

function serveStatic(request, response) {
  const url = new URL(request.url, "http://localhost");
  let pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  pathname = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(publicDir, pathname.replace(/^[/\\]+/, ""));

  if (!filePath.startsWith(publicDir)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404);
      response.end("Not Found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
    });
    response.end(data);
  });
}

const server = http.createServer((request, response) => {
  if (request.url.startsWith("/api/")) {
    void handleApi(request, response);
  } else {
    serveStatic(request, response);
  }
});

server.listen(port, () => {
  console.log(`Public Report berjalan di http://localhost:${port}`);
});
