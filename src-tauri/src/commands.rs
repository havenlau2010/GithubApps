use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{self, BufWriter, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Instant;
use tauri::ipc::Channel;
use walkdir::WalkDir;

#[derive(Debug, Serialize, Deserialize)]
pub struct InstallResponse {
    pub success: boolean,
    #[serde(rename = "installPath")]
    pub install_path: String,
    #[serde(rename = "executablePath")]
    pub executable_path: String,
    pub error: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallProgressPayload {
    pub stage: String,
    pub percent: u8,
    pub text: String,
    pub loaded_bytes: u64,
    pub total_bytes: u64,
    pub speed_bytes_per_sec: f64,
    pub eta_seconds: Option<u64>,
    pub extracted_files: Option<usize>,
    pub total_files: Option<usize>,
}

type boolean = bool;

fn format_mb(bytes: u64) -> String {
    format!("{:.1} MB", bytes as f64 / (1024.0 * 1024.0))
}

/// Download asset from URL and unpack/save to target directory with real-time progress
#[tauri::command]
pub async fn install_app(
    app_id: String,
    download_url: String,
    asset_name: String,
    target_dir: String,
    on_event: Channel<InstallProgressPayload>,
) -> Result<InstallResponse, String> {
    let target_path = PathBuf::from(&target_dir);
    if !target_path.exists() {
        fs::create_dir_all(&target_path)
            .map_err(|e| format!("创建目标目录失败: {}", e))?;
    }

    let _ = on_event.send(InstallProgressPayload {
        stage: "connecting".to_string(),
        percent: 2,
        text: format!("正在连接 GitHub 服务器下载 {}...", asset_name),
        loaded_bytes: 0,
        total_bytes: 0,
        speed_bytes_per_sec: 0.0,
        eta_seconds: None,
        extracted_files: None,
        total_files: None,
    });

    // 1. Download asset via streaming chunks
    let client = reqwest::Client::builder()
        .user_agent("GitApp-Hub")
        .build()
        .map_err(|e| format!("创建网络请求客户端失败: {}", e))?;

    let mut response = client
        .get(&download_url)
        .send()
        .await
        .map_err(|e| format!("下载网络请求失败: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("下载失败，HTTP状态码: {}", response.status()));
    }

    let total_bytes = response.content_length().unwrap_or(0);
    let downloaded_file_path = target_path.join(&asset_name);

    let file = File::create(&downloaded_file_path)
        .map_err(|e| format!("创建本地文件失败: {}", e))?;
    let mut writer = BufWriter::new(file);

    let mut loaded_bytes: u64 = 0;
    let mut last_emit = Instant::now();
    let mut window_bytes: u64 = 0;
    let mut ema_speed: f64 = 0.0;

    let _ = on_event.send(InstallProgressPayload {
        stage: "downloading".to_string(),
        percent: 5,
        text: format!("开始下载 {}...", asset_name),
        loaded_bytes: 0,
        total_bytes,
        speed_bytes_per_sec: 0.0,
        eta_seconds: None,
        extracted_files: None,
        total_files: None,
    });

    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("读取下载数据流失败: {}", e))?
    {
        writer
            .write_all(&chunk)
            .map_err(|e| format!("写入磁盘失败: {}", e))?;

        let chunk_len = chunk.len() as u64;
        loaded_bytes += chunk_len;
        window_bytes += chunk_len;

        let elapsed = last_emit.elapsed().as_secs_f64();
        if elapsed >= 0.12 || (total_bytes > 0 && loaded_bytes >= total_bytes) {
            if elapsed > 0.0 {
                let instant_speed = window_bytes as f64 / elapsed;
                ema_speed = if ema_speed <= 0.0 {
                    instant_speed
                } else {
                    0.35 * instant_speed + 0.65 * ema_speed
                };
            }
            window_bytes = 0;
            last_emit = Instant::now();

            let pct: u8 = if total_bytes > 0 {
                (5.0 + (loaded_bytes as f64 / total_bytes as f64) * 70.0)
                    .round()
                    .clamp(5.0, 75.0) as u8
            } else {
                let loaded_mb = loaded_bytes as f64 / (1024.0 * 1024.0);
                (5.0 + 65.0 * (1.0 - 1.0 / (1.0 + loaded_mb / 20.0)))
                    .round()
                    .clamp(5.0, 70.0) as u8
            };

            let eta_seconds = if total_bytes > 0 && ema_speed > 1.0 {
                Some(((total_bytes.saturating_sub(loaded_bytes)) as f64 / ema_speed).ceil() as u64)
            } else {
                None
            };

            let text = if total_bytes > 0 {
                format!(
                    "正在下载 {} ({} / {})",
                    asset_name,
                    format_mb(loaded_bytes),
                    format_mb(total_bytes)
                )
            } else {
                format!("正在下载 {} ({})", asset_name, format_mb(loaded_bytes))
            };

            let _ = on_event.send(InstallProgressPayload {
                stage: "downloading".to_string(),
                percent: pct,
                text,
                loaded_bytes,
                total_bytes,
                speed_bytes_per_sec: ema_speed,
                eta_seconds,
                extracted_files: None,
                total_files: None,
            });
        }
    }

    writer
        .flush()
        .map_err(|e| format!("刷新磁盘缓存失败: {}", e))?;
    drop(writer);

    let lower_name = asset_name.to_lowercase();

    // 2. Extract if zip
    if lower_name.ends_with(".zip") {
        let zip_path = downloaded_file_path.clone();
        let extract_dir = target_path.clone();
        let channel_clone = on_event.clone();

        let _ = on_event.send(InstallProgressPayload {
            stage: "installing".to_string(),
            percent: 76,
            text: "下载完成，正在准备解压安装包...".to_string(),
            loaded_bytes,
            total_bytes,
            speed_bytes_per_sec: 0.0,
            eta_seconds: None,
            extracted_files: None,
            total_files: None,
        });

        tokio::task::spawn_blocking(move || -> Result<(), String> {
            let zip_file =
                File::open(&zip_path).map_err(|e| format!("打开 Zip 文件失败: {}", e))?;
            let mut archive =
                zip::ZipArchive::new(zip_file).map_err(|e| format!("解析 Zip 失败: {}", e))?;

            let total_files = archive.len();
            let mut last_extract_emit = Instant::now();

            for i in 0..total_files {
                let mut file = archive
                    .by_index(i)
                    .map_err(|e| format!("读取压缩条目失败: {}", e))?;
                let outpath = match file.enclosed_name() {
                    Some(path) => extract_dir.join(path),
                    None => continue,
                };

                if file.is_dir() {
                    fs::create_dir_all(&outpath).ok();
                } else {
                    if let Some(p) = outpath.parent() {
                        if !p.exists() {
                            fs::create_dir_all(p).ok();
                        }
                    }
                    let mut outfile = File::create(&outpath)
                        .map_err(|e| format!("写入解压文件失败: {}", e))?;
                    io::copy(&mut file, &mut outfile).ok();
                }

                if last_extract_emit.elapsed().as_secs_f64() >= 0.1 || i + 1 == total_files {
                    last_extract_emit = Instant::now();
                    let pct = (76 + ((i + 1) * 19 / total_files.max(1))) as u8;
                    let _ = channel_clone.send(InstallProgressPayload {
                        stage: "installing".to_string(),
                        percent: pct.min(95),
                        text: format!("正在解压安装文件 ({}/{})...", i + 1, total_files),
                        loaded_bytes,
                        total_bytes,
                        speed_bytes_per_sec: 0.0,
                        eta_seconds: None,
                        extracted_files: Some(i + 1),
                        total_files: Some(total_files),
                    });
                }
            }
            Ok(())
        })
        .await
        .map_err(|e| format!("解压任务异常中断: {}", e))??;
    } else {
        let _ = on_event.send(InstallProgressPayload {
            stage: "installing".to_string(),
            percent: 88,
            text: "下载完成，正在配置可执行文件...".to_string(),
            loaded_bytes,
            total_bytes,
            speed_bytes_per_sec: 0.0,
            eta_seconds: None,
            extracted_files: None,
            total_files: None,
        });
    }

    // 3. Detect main executable
    let _ = on_event.send(InstallProgressPayload {
        stage: "installing".to_string(),
        percent: 96,
        text: "正在智能识别主可执行文件 (.exe)...".to_string(),
        loaded_bytes,
        total_bytes,
        speed_bytes_per_sec: 0.0,
        eta_seconds: None,
        extracted_files: None,
        total_files: None,
    });

    let executable_path = find_main_executable(&target_path, &app_id)
        .unwrap_or(downloaded_file_path);

    let _ = on_event.send(InstallProgressPayload {
        stage: "completed".to_string(),
        percent: 100,
        text: "安装完成！主程序已就绪。".to_string(),
        loaded_bytes,
        total_bytes,
        speed_bytes_per_sec: 0.0,
        eta_seconds: Some(0),
        extracted_files: None,
        total_files: None,
    });

    Ok(InstallResponse {
        success: true,
        install_path: target_path.to_string_lossy().to_string(),
        executable_path: executable_path.to_string_lossy().to_string(),
        error: None,
    })
}

/// Heuristically find the primary executable file in a folder
fn find_main_executable(folder: &Path, app_id: &str) -> Option<PathBuf> {
    let mut exe_files: Vec<PathBuf> = Vec::new();

    // Scan up to depth 5 to handle nested release directory structures
    for entry in WalkDir::new(folder).max_depth(5).into_iter().filter_map(|e| e.ok()) {
        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = path.extension() {
                if ext.to_string_lossy().eq_ignore_ascii_case("exe") {
                    let file_name = path.file_name().unwrap().to_string_lossy().to_lowercase();
                    // Filter out uninstaller and update utilities
                    if !file_name.contains("unins")
                        && !file_name.contains("update")
                        && !file_name.contains("crash")
                        && !file_name.contains("daemon")
                    {
                        exe_files.push(path.to_path_buf());
                    }
                }
            }
        }
    }

    if exe_files.is_empty() {
        return None;
    }

    // Sort priority:
    // 1. Matches repository name
    // 2. Larger file size (main GUI apps are usually bigger than helper utilities)
    let parts: Vec<&str> = app_id.split('_').collect();
    let repo_part = parts.last().cloned().unwrap_or("").to_lowercase();

    exe_files.sort_by(|a, b| {
        let a_name = a.file_name().unwrap().to_string_lossy().to_lowercase();
        let b_name = b.file_name().unwrap().to_string_lossy().to_lowercase();

        let a_matches = !repo_part.is_empty() && a_name.contains(&repo_part);
        let b_matches = !repo_part.is_empty() && b_name.contains(&repo_part);

        if a_matches && !b_matches {
            std::cmp::Ordering::Less
        } else if !a_matches && b_matches {
            std::cmp::Ordering::Greater
        } else {
            let a_len = fs::metadata(a).map(|m| m.len()).unwrap_or(0);
            let b_len = fs::metadata(b).map(|m| m.len()).unwrap_or(0);
            b_len.cmp(&a_len)
        }
    });

    Some(exe_files[0].clone())
}

/// Launch the installed app executable detached on Windows
#[tauri::command]
pub fn launch_app(executable_path: String) -> Result<bool, String> {
    let mut path = PathBuf::from(&executable_path);

    // If specified path does not exist, look for any .exe in its parent folder
    if !path.exists() {
        if let Some(parent) = path.parent() {
            if parent.exists() {
                if let Some(detected) = find_main_executable(parent, "") {
                    path = detected;
                }
            }
        }
    }

    if !path.exists() {
        return Err(format!("可执行文件未找到: {}", executable_path));
    }

    let work_dir = path.parent().unwrap_or(&path);
    let full_path = path.to_string_lossy().to_string();

    #[cfg(target_os = "windows")]
    {
        // Use cmd /c start "" "full_path"
        // 1. Avoids OS error 740 (Elevation required)
        // 2. Correctly detaches process
        // 3. Handles spaces and quotes safely
        Command::new("cmd")
            .current_dir(work_dir)
            .args(["/c", "start", "", &full_path])
            .spawn()
            .map_err(|e| format!("启动程序失败: {}", e))?;
    }

    #[cfg(not(target_os = "windows"))]
    {
        Command::new(&path)
            .current_dir(work_dir)
            .spawn()
            .map_err(|e| format!("启动程序失败: {}", e))?;
    }

    Ok(true)
}

/// Open target directory in Windows File Explorer
#[tauri::command]
pub fn open_directory(dir_path: String) -> Result<bool, String> {
    let path = PathBuf::from(&dir_path);
    if !path.exists() {
        fs::create_dir_all(&path).ok();
    }

    Command::new("explorer")
        .arg(&dir_path)
        .spawn()
        .map_err(|e| format!("打开目录失败: {}", e))?;

    Ok(true)
}

/// Uninstall app: kill process and remove directory
#[tauri::command]
pub fn uninstall_app(install_path: String, executable_path: String) -> Result<bool, String> {
    // 1. Attempt taskkill if running
    if let Some(file_name) = PathBuf::from(&executable_path).file_name() {
        let exe_str = file_name.to_string_lossy();
        let _ = Command::new("taskkill")
            .args(["/F", "/IM", &exe_str])
            .output();
    }

    // 2. Remove directory
    let dir = PathBuf::from(&install_path);
    if dir.exists() {
        fs::remove_dir_all(&dir)
            .map_err(|e| format!("删除安装目录失败: {}", e))?;
    }

    Ok(true)
}
