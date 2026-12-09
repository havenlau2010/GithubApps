/**
 * Format byte count into human-readable MB / KB / GB string.
 */
export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Format transfer speed in bytes/sec into human-readable speed string.
 */
export function formatSpeed(bytesPerSec?: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '--';
  if (bytesPerSec < 1024) return `${Math.round(bytesPerSec)} B/s`;
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}

/**
 * Format ETA seconds into readable Chinese duration.
 */
export function formatEta(seconds?: number): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '';
  }
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `剩余 ${rounded} 秒`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins < 60) return `剩余 ${mins} 分 ${secs} 秒`;
  const hours = Math.floor(mins / 60);
  return `剩余 ${hours} 小时 ${mins % 60} 分`;
}
