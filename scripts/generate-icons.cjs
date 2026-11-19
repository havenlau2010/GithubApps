const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(12 + len);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const typeAndData = chunk.subarray(4, 8 + len);
  chunk.writeUInt32BE(crc32(typeAndData), 8 + len);
  return chunk;
}

// Draw a stylized brand icon for GitApp Hub:
// Gradient rounded square (Indigo/Purple/Cyan) + white stylized Hub/Package cube
function generatePixels(size) {
  const pixels = Buffer.alloc(size * size * 4); // RGBA
  const radius = size * 0.22;
  const center = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Rounded rectangle test
      const dx = Math.max(0, Math.abs(x - center) - (center - radius));
      const dy = Math.max(0, Math.abs(y - center) - (center - radius));
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > radius) {
        pixels[idx] = 0;
        pixels[idx + 1] = 0;
        pixels[idx + 2] = 0;
        pixels[idx + 3] = 0;
        continue;
      }

      let alpha = 255;
      if (dist > radius - 1.5) {
        alpha = Math.max(0, Math.min(255, Math.round((radius - dist + 0.5) * 255)));
      }

      const t = (x + y) / (2 * size);
      let r = Math.round(59 + t * (139 - 59));
      let g = Math.round(130 + t * (92 - 130));
      let b = Math.round(246 + t * (246 - 246));

      const nx = (x - center) / (size * 0.45);
      const ny = (y - center) / (size * 0.45);

      const inCube = Math.abs(nx) + Math.abs(ny) < 0.65;
      const inInner = Math.abs(nx) + Math.abs(ny) < 0.2;
      const onBorder = Math.abs(Math.abs(nx) + Math.abs(ny) - 0.45) < 0.08;

      if (inInner || onBorder || (inCube && Math.abs(nx) < 0.07)) {
        r = 255;
        g = 255;
        b = 255;
      }

      pixels[idx] = r;
      pixels[idx + 1] = g;
      pixels[idx + 2] = b;
      pixels[idx + 3] = alpha;
    }
  }
  return pixels;
}

// Create PNG buffer
function createPng(size) {
  const pixels = generatePixels(size);
  const scanlines = Buffer.alloc(size * (size * 4 + 1));
  let scanIdx = 0;

  for (let y = 0; y < size; y++) {
    scanlines[scanIdx++] = 0;
    const rowStart = y * size * 4;
    pixels.copy(scanlines, scanIdx, rowStart, rowStart + size * 4);
    scanIdx += size * 4;
  }

  const header = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const ihdrChunk = createChunk('IHDR', ihdr);
  const idatChunk = createChunk('IDAT', zlib.deflateSync(scanlines));
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([header, ihdrChunk, idatChunk, iendChunk]);
}

// Create ICO buffer (multi-resolution 32x32 & 256x256 PNG wrapped)
function createIco() {
  const png256 = createPng(256);
  const png32 = createPng(32);

  const images = [
    { width: 32, height: 32, buf: png32 },
    { width: 0, height: 0, buf: png256 },
  ];

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = 6 + images.length * 16;
  const entries = [];
  const buffers = [];

  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry[0] = img.width;
    entry[1] = img.height;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(img.buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    buffers.push(img.buf);
    offset += img.buf.length;
  }

  return Buffer.concat([header, ...entries, ...buffers]);
}

function main() {
  const rootDir = path.resolve(__dirname, '..');
  const iconsDir = path.join(rootDir, 'src-tauri', 'icons');
  const publicDir = path.join(rootDir, 'public');

  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  console.log('[GitApp Hub] Generating application icon assets...');

  // 1. Root app-icon.png (512x512)
  const png512 = createPng(512);
  fs.writeFileSync(path.join(rootDir, 'app-icon.png'), png512);

  // 2. Public svg
  const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#6366f1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
</svg>`;
  fs.writeFileSync(path.join(publicDir, 'vite.svg'), svgContent);

  // 3. Tauri required files
  fs.writeFileSync(path.join(iconsDir, '32x32.png'), createPng(32));
  fs.writeFileSync(path.join(iconsDir, '128x128.png'), createPng(128));
  fs.writeFileSync(path.join(iconsDir, '128x128@2x.png'), createPng(256));
  fs.writeFileSync(path.join(iconsDir, 'icon.ico'), createIco());
  fs.writeFileSync(path.join(iconsDir, 'icon.icns'), png512);

  const squareSizes = [30, 44, 71, 89, 107, 142, 150, 284, 310];
  for (const s of squareSizes) {
    fs.writeFileSync(path.join(iconsDir, `Square${s}x${s}Logo.png`), createPng(s));
  }
  fs.writeFileSync(path.join(iconsDir, 'StoreLogo.png'), createPng(50));

  console.log('[GitApp Hub] Icons successfully created in:', iconsDir);
}

main();
