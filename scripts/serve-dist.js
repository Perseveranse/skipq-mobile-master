const fs = require("fs");
const http = require("http");
const path = require("path");

const port = Number(process.env.PORT || 8093);
const root = path.join(__dirname, "..", "dist");

const contentTypes = {
  ".css": "text/css",
  ".html": "text/html",
  ".ico": "image/x-icon",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

function sendFile(res, filePath) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
      return;
    }

    res.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(data);
  });
}

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const requestedPath = path.normalize(path.join(root, urlPath));

    if (!requestedPath.startsWith(root)) {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end("Forbidden");
      return;
    }

    fs.stat(requestedPath, (error, stat) => {
      if (!error && stat.isFile()) {
        sendFile(res, requestedPath);
        return;
      }

      const routeIndex = path.join(requestedPath, "index.html");
      if (!error && stat.isDirectory() && fs.existsSync(routeIndex)) {
        sendFile(res, routeIndex);
        return;
      }

      sendFile(res, path.join(root, "index.html"));
    });
  })
  .listen(port, () => {
    console.log(`Serving Expo web build at http://localhost:${port}`);
  });

