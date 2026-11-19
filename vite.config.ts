import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { spawn, execSync } from "child_process";
import fs from "fs";
import path from "path";

/**
 * Recursively find main executable in directory
 */
function findMainExe(dir: string, appId: string = ""): string | null {
  if (!dir || !fs.existsSync(dir)) return null;
  const candidates: { fullPath: string; name: string; size: number }[] = [];

  function walk(currentDir: string, depth = 0) {
    if (depth > 5) return;
    try {
      const entries = fs.readdirSync(currentDir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath, depth + 1);
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".exe")) {
          const lower = entry.name.toLowerCase();
          if (
            !lower.includes("unins") &&
            !lower.includes("update") &&
            !lower.includes("crash") &&
            !lower.includes("daemon")
          ) {
            try {
              const stat = fs.statSync(fullPath);
              candidates.push({ fullPath, name: lower, size: stat.size });
            } catch (e) {}
          }
        }
      }
    } catch (e) {}
  }

  walk(dir);
  if (candidates.length === 0) return null;

  const repoName = (appId.split("_").pop() || "").toLowerCase();
  candidates.sort((a, b) => {
    const aMatches = repoName && a.name.includes(repoName);
    const bMatches = repoName && b.name.includes(repoName);
    if (aMatches && !bMatches) return -1;
    if (!aMatches && bMatches) return 1;
    return b.size - a.size;
  });

  return candidates[0].fullPath;
}

/**
 * Download file from URL (follows redirects)
 */
async function downloadFile(url: string, destPath: string): Promise<void> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      redirect: "follow",
    });
    if (!res.ok) {
      throw new Error(`HTTP状态码: ${res.status} ${res.statusText}`);
    }
    const arrayBuffer = await res.arrayBuffer();
    fs.writeFileSync(destPath, Buffer.from(arrayBuffer));
  } catch (err: any) {
    // Fallback: try curl.exe built into Windows
    try {
      execSync(`curl.exe -L -k -A "Mozilla/5.0" -o "${destPath}" "${url}"`, {
        timeout: 180000,
        stdio: "ignore",
      });
      if (!fs.existsSync(destPath) || fs.statSync(destPath).size === 0) {
        throw new Error("下载文件为空");
      }
    } catch (curlErr: any) {
      throw new Error(`下载失败: ${err?.message || curlErr?.message}`);
    }
  }
}

/**
 * Extract Zip on Windows using tar.exe or PowerShell
 */
function extractZip(zipPath: string, destDir: string): void {
  try {
    // Windows 10/11 native tar.exe can unpack zips very fast
    execSync(`tar.exe -xf "${zipPath}" -C "${destDir}"`, {
      timeout: 60000,
      stdio: "ignore",
    });
  } catch (tarErr) {
    // Fallback to powershell Expand-Archive
    execSync(
      `powershell.exe -NoProfile -Command "Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${destDir}' -Force"`,
      { timeout: 90000, stdio: "ignore" }
    );
  }
}

/**
 * Windows native bridge plugin for Vite dev mode.
 * Allows browser preview mode to actually execute Windows native actions:
 * - Real streaming progress download and unpacking into D:\Tools
 * - Launching applications via cmd /c start
 * - Opening directories in Windows Explorer
 * - Killing processes and uninstalling files
 */
function windowsBridgePlugin() {
  return {
    name: "windows-bridge",
    configureServer(server: any) {
      server.middlewares.use((req: any, res: any, next: any) => {
        // 1. Streaming Download & Install API (Server-Sent Events)
        if (req.url?.startsWith("/api/install-stream") && req.method === "GET") {
          const urlObj = new URL(req.url, "http://127.0.0.1:1420");
          const appId = urlObj.searchParams.get("appId") || "";
          const downloadUrl = urlObj.searchParams.get("downloadUrl") || "";
          const assetName = urlObj.searchParams.get("assetName") || "";
          const targetDir = urlObj.searchParams.get("targetDir") || "";

          res.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
            "Access-Control-Allow-Origin": "*",
          });

          const send = (data: any) => {
            res.write(`data: ${JSON.stringify(data)}\n\n`);
          };

          (async () => {
            try {
              if (!downloadUrl || !targetDir) {
                send({ type: "error", error: "缺少下载地址或目标目录" });
                return res.end();
              }

              send({
                type: "progress",
                stage: "downloading",
                percent: 5,
                text: `准备连接 GitHub 服务器下载 ${assetName}...`,
              });

              fs.mkdirSync(targetDir, { recursive: true });
              const downloadedFilePath = path.join(targetDir, assetName);

              // Streaming download via fetch
              const resp = await fetch(downloadUrl, {
                headers: {
                  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                },
                redirect: "follow",
              });

              if (!resp.ok) {
                throw new Error(`连接下载服务器失败，HTTP状态码: ${resp.status}`);
              }

              const totalBytes = Number(resp.headers.get("content-length")) || 0;
              const reader = (resp.body as any)?.getReader ? (resp.body as any).getReader() : null;
              const chunks: Uint8Array[] = [];
              let loadedBytes = 0;

              if (reader) {
                let lastSend = Date.now();
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  if (value) {
                    chunks.push(value);
                    loadedBytes += value.length;
                    const now = Date.now();
                    if (now - lastSend > 100 || loadedBytes === totalBytes) {
                      lastSend = now;
                      const pct =
                        totalBytes > 0
                          ? Math.min(70, Math.round((loadedBytes / totalBytes) * 70))
                          : Math.min(65, Math.round(loadedBytes / (1024 * 500)));
                      const loadedMb = (loadedBytes / (1024 * 1024)).toFixed(1);
                      const totalMb = totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(1) : "?";

                      send({
                        type: "progress",
                        stage: "downloading",
                        percent: Math.max(5, pct),
                        loadedBytes,
                        totalBytes,
                        text: `正在下载安装包 (${loadedMb} MB / ${totalMb} MB)...`,
                      });
                    }
                  }
                }
                fs.writeFileSync(downloadedFilePath, Buffer.concat(chunks));
              } else {
                const arrayBuffer = await resp.arrayBuffer();
                fs.writeFileSync(downloadedFilePath, Buffer.from(arrayBuffer));
              }

              send({
                type: "progress",
                stage: "installing",
                percent: 75,
                text: "下载完成，正在解压安装包至指定目录...",
              });

              // Extract if zip
              if (assetName.toLowerCase().endsWith(".zip")) {
                send({
                  type: "progress",
                  stage: "installing",
                  percent: 85,
                  text: "正在释放压缩包内容...",
                });
                try {
                  extractZip(downloadedFilePath, targetDir);
                } catch (unzipErr: any) {
                  console.warn("Unzip warning:", unzipErr);
                }
              }

              send({
                type: "progress",
                stage: "installing",
                percent: 95,
                text: "正在智能识别主可执行文件 (.exe)...",
              });

              const detectedExe =
                findMainExe(targetDir, appId) ||
                (assetName.toLowerCase().endsWith(".exe") ? downloadedFilePath : "");

              send({
                type: "done",
                stage: "completed",
                percent: 100,
                success: true,
                installPath: targetDir,
                executablePath: detectedExe || downloadedFilePath,
                text: "安装完成！主程序已就绪。",
              });
              res.end();
            } catch (err: any) {
              console.error("Stream install error:", err);
              send({ type: "error", error: err?.message || String(err) });
              res.end();
            }
          })();
          return;
        }

        // 2. Standard Install & Download API (Fallback)
        if (req.url === "/api/install" && req.method === "POST") {
          let body = "";
          req.on("data", (chunk: any) => (body += chunk));
          req.on("end", async () => {
            try {
              const { appId, downloadUrl, assetName, targetDir } = JSON.parse(body || "{}");
              if (!downloadUrl || !targetDir) {
                res.writeHead(400, { "Content-Type": "application/json" });
                return res.end(JSON.stringify({ success: false, error: "缺少必要参数" }));
              }

              fs.mkdirSync(targetDir, { recursive: true });
              const downloadedFilePath = path.join(targetDir, assetName);

              await downloadFile(downloadUrl, downloadedFilePath);

              if (assetName.toLowerCase().endsWith(".zip")) {
                try {
                  extractZip(downloadedFilePath, targetDir);
                } catch (unzipErr: any) {
                  console.warn("Unzip warning:", unzipErr);
                }
              }

              const detectedExe =
                findMainExe(targetDir, appId) ||
                (assetName.toLowerCase().endsWith(".exe") ? downloadedFilePath : "");

              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  success: true,
                  installPath: targetDir,
                  executablePath: detectedExe || downloadedFilePath,
                })
              );
            } catch (err: any) {
              console.error("Install API failed:", err);
              res.writeHead(500, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ success: false, error: err?.message || String(err) }));
            }
          });
          return;
        }

        // 3. Launch App API
        if (req.url === "/api/launch" && req.method === "POST") {
          let body = "";
          req.on("data", (chunk: any) => (body += chunk));
          req.on("end", () => {
            try {
              const { executablePath, installPath, appId } = JSON.parse(body || "{}");
              let targetPath = executablePath;
              let repaired = false;

              // If specified path does not exist, look for any .exe in installPath
              if ((!targetPath || !fs.existsSync(targetPath)) && installPath && fs.existsSync(installPath)) {
                const found = findMainExe(installPath, appId || "");
                if (found) {
                  targetPath = found;
                  repaired = true;
                }
              }

              if (!targetPath || !fs.existsSync(targetPath)) {
                res.writeHead(404, { "Content-Type": "application/json" });
                return res.end(
                  JSON.stringify({
                    success: false,
                    notInstalled: true,
                    error: `可执行文件未找到: ${targetPath || "未安装"}`,
                  })
                );
              }

              const workDir = path.dirname(targetPath);
              const proc = spawn("cmd.exe", ["/c", "start", "", targetPath], {
                cwd: workDir,
                detached: true,
                stdio: "ignore",
              });
              proc.unref();

              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  success: true,
                  repairedExecutablePath: repaired ? targetPath : undefined,
                })
              );
            } catch (err: any) {
              res.writeHead(500, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ success: false, error: err?.message || String(err) }));
            }
          });
          return;
        }

        // 4. Rescan Executable API
        if (req.url === "/api/rescan" && req.method === "POST") {
          let body = "";
          req.on("data", (chunk: any) => (body += chunk));
          req.on("end", () => {
            try {
              const { installPath, appId } = JSON.parse(body || "{}");
              if (!installPath || !fs.existsSync(installPath)) {
                res.writeHead(404, { "Content-Type": "application/json" });
                return res.end(JSON.stringify({ success: false, error: "安装目录不存在" }));
              }
              const found = findMainExe(installPath, appId || "");
              if (found) {
                res.writeHead(200, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ success: true, executablePath: found }));
              } else {
                res.writeHead(404, { "Content-Type": "application/json" });
                res.end(JSON.stringify({ success: false, error: "未在该目录中找到 .exe 程序" }));
              }
            } catch (err: any) {
              res.writeHead(500, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ success: false, error: err?.message || String(err) }));
            }
          });
          return;
        }

        // 5. Open Explorer Dir API
        if (req.url === "/api/open-dir" && req.method === "POST") {
          let body = "";
          req.on("data", (chunk: any) => (body += chunk));
          req.on("end", () => {
            try {
              const { dirPath } = JSON.parse(body || "{}");
              if (dirPath && fs.existsSync(dirPath)) {
                const proc = spawn("explorer.exe", [dirPath], {
                  detached: true,
                  stdio: "ignore",
                });
                proc.unref();
              }
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ success: true }));
            } catch (err: any) {
              res.writeHead(500, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ success: false, error: err?.message || String(err) }));
            }
          });
          return;
        }

        // 6. Uninstall API
        if (req.url === "/api/uninstall" && req.method === "POST") {
          let body = "";
          req.on("data", (chunk: any) => (body += chunk));
          req.on("end", () => {
            try {
              const { installPath, executablePath } = JSON.parse(body || "{}");
              if (executablePath) {
                const exeName = path.basename(executablePath);
                spawn("taskkill", ["/F", "/IM", exeName], { stdio: "ignore" });
              }
              if (installPath && fs.existsSync(installPath)) {
                fs.rmSync(installPath, { recursive: true, force: true });
              }
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ success: true }));
            } catch (err: any) {
              res.writeHead(500, { "Content-Type": "application/json" });
              res.end(JSON.stringify({ success: false, error: err?.message || String(err) }));
            }
          });
          return;
        }

        next();
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(async () => ({
  plugins: [react(), windowsBridgePlugin()],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
  },
}));
