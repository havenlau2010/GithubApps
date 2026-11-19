@echo off
set "PATH=%PATH%;C:\Program Files\nodejs"
node scripts\generate-icons.cjs
node node_modules\@tauri-apps\cli\tauri.js build
pause
