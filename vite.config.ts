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
 * Extract Zip on Windows asynchronously with periodic heartbeat callback
 */
function runProcessAsync(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { stdio: "ignore" });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
    });
  });
}

async function extractZipAsync(
  zipPath: string,
  destDir: string,
  onHeartbeat?: (elapsedSec: number) => void
): Promise<void> {
  const start = Date.now();
  const timer = setInterval(() => {
    onHeartbeat?.(Math.floor((Date.now() - start) / 1000));
  }, 400);

  try {
    try {
      await runProcessAsync("tar.exe", ["-xf", zipPath, "-C", destDir]);
    } catch {
      await runProcessAsync("powershell.exe", [
        "-NoProfile",
        "-Command",
        `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
      ]);
    }
  } finally {
    clearInterval(timer);
  }
}

/**
 * Extract Zip synchronously (used by non-streaming fallback endpoint)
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
                stage: "connecting",
                percent: 2,
                text: `正在连接 GitHub 服务器下载 ${assetName}...`,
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
              let loadedBytes = 0;

              send({
                type: "progress",
                stage: "downloading",
                percent: 5,
                loadedBytes: 0,
                totalBytes,
                speedBytesPerSec: 0,
                text: `开始下载 ${assetName}...`,
              });

              if (reader) {
                const fileStream = fs.createWriteStream(downloadedFilePath);
                let lastSend = Date.now();
                let windowBytes = 0;
                let emaSpeed = 0;

                try {
                  while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    if (value) {
                      const buf = Buffer.from(value);
                      if (!fileStream.write(buf)) {
                        await new Promise<void>((resolve) => fileStream.once("drain", resolve));
                      }
                      loadedBytes += value.length;
                      windowBytes += value.length;

                      const now = Date.now();
                      const elapsedSec = (now - lastSend) / 1000;
                      if (elapsedSec >= 0.12 || (totalBytes > 0 && loadedBytes >= totalBytes)) {
                        if (elapsedSec > 0) {
                          const instantSpeed = windowBytes / elapsedSec;
                          emaSpeed = emaSpeed <= 0 ? instantSpeed : 0.35 * instantSpeed + 0.65 * emaSpeed;
                        }
                        windowBytes = 0;
                        lastSend = now;

                        const pct =
                          totalBytes > 0
                            ? Math.min(75, Math.max(5, Math.round(5 + (loadedBytes / totalBytes) * 70)))
                            : Math.min(70, Math.round(5 + 65 * (1 - 1 / (1 + loadedBytes / (20 * 1024 * 1024)))));

                        const etaSeconds =
                          totalBytes > 0 && emaSpeed > 1
                            ? Math.ceil(Math.max(0, totalBytes - loadedBytes) / emaSpeed)
                            : undefined;

                        const loadedMb = (loadedBytes / (1024 * 1024)).toFixed(1);
                        const totalMb = totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(1) : "";

                        send({
                          type: "progress",
                          stage: "downloading",
                          percent: pct,
                          loadedBytes,
                          totalBytes,
                          speedBytesPerSec: emaSpeed,
                          etaSeconds,
                          text: totalMb
                            ? `正在下载 ${assetName} (${loadedMb} MB / ${totalMb} MB)`
                            : `正在下载 ${assetName} (${loadedMb} MB)`,
                        });
                      }
                    }
                  }
                } finally {
                  await new Promise<void>((resolve, reject) => {
                    fileStream.on("error", reject);
                    fileStream.end(() => resolve());
                  });
                }
              } else {
                const arrayBuffer = await resp.arrayBuffer();
                loadedBytes = arrayBuffer.byteLength;
                fs.writeFileSync(downloadedFilePath, Buffer.from(arrayBuffer));
              }

              send({
                type: "progress",
                stage: "installing",
                percent: 76,
                loadedBytes,
                totalBytes,
                text: "下载完成，正在准备解压与部署...",
              });

              // Extract if zip asynchronously with heartbeat updates
              if (assetName.toLowerCase().endsWith(".zip")) {
                send({
                  type: "progress",
                  stage: "installing",
                  percent: 78,
                  loadedBytes,
                  totalBytes,
                  text: "正在释放压缩包内容...",
                });
                try {
                  await extractZipAsync(downloadedFilePath, targetDir, (elapsedSec) => {
                    const simulatedPct = Math.min(93, 78 + Math.floor(elapsedSec * 1.5));
                    send({
                      type: "progress",
                      stage: "installing",
                      percent: simulatedPct,
                      loadedBytes,
                      totalBytes,
                      text: `正在释放压缩包内容 (已耗时 ${elapsedSec} 秒)...`,
                    });
                  });
                } catch (unzipErr: any) {
                  console.warn("Unzip warning:", unzipErr);
                }
              }

              send({
                type: "progress",
                stage: "installing",
                percent: 96,
                loadedBytes,
                totalBytes,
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
