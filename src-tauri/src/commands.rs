use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{self, Cursor};
use std::path::{Path, PathBuf};
use std::process::Command;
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

type boolean = bool;

/// Download asset from URL and unpack/save to target directory
#[tauri::command]
pub async fn install_app(
    app_id: String,
    download_url: String,
    asset_name: String,
    target_dir: String,
) -> Result<InstallResponse, String> {
    let target_path = PathBuf::from(&target_dir);
    if !target_path.exists() {
        fs::create_dir_all(&target_path)
            .map_err(|e| format!("创建目标目录失败: {}", e))?;
    }

    // 1. Download asset
    let client = reqwest::Client::builder()
        .user_agent("GitApp-Hub")
        .build()
        .map_err(|e| format!("创建网络请求客户端失败: {}", e))?;

    let response = client
        .get(&download_url)
        .send()
        .await
        .map_err(|e| format!("下载网络请求失败: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("下载失败，HTTP状态码: {}", response.status()));
    }

    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("读取文件内容失败: {}", e))?;

    let lower_name = asset_name.to_lowercase();

    // 2. Extract or save file
    if lower_name.ends_with(".zip") {
        let cursor = Cursor::new(bytes);
        let mut archive =
            zip::ZipArchive::new(cursor).map_err(|e| format!("解压 Zip 失败: {}", e))?;

        for i in 0..archive.len() {
            let mut file = archive
                .by_index(i)
                .map_err(|e| format!("读取压缩条目失败: {}", e))?;
            let outpath = match file.enclosed_name() {
                Some(path) => target_path.join(path),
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
        }
    } else {
        // Direct file (e.g. standalone .exe or installer)
        let file_path = target_path.join(&asset_name);
        fs::write(&file_path, bytes)
            .map_err(|e| format!("写入磁盘失败: {}", e))?;
    }

    // 3. Detect main executable
    let executable_path = find_main_executable(&target_path, &app_id)
        .unwrap_or_else(|| target_path.join(&asset_name));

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
