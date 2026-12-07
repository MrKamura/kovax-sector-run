// Generates placeholder PWA icons (dark background with "K")
// Run: node scripts/generate-pwa-icons.js
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

// Minimal PNG generator for solid color images
function createMinimalPNG(width, height, r, g, b) {
  // PNG signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type (RGB)
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const ihdrChunk = createChunk("IHDR", ihdr);

  // IDAT chunk (image data)
  const rawData = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const offset = y * (1 + width * 3);
    rawData[offset] = 0; // filter none
    for (let x = 0; x < width; x++) {
      const pxOffset = offset + 1 + x * 3;
      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
    }
  }

  const compressed = zlib.deflateSync(rawData);
  const idatChunk = createChunk("IDAT", compressed);

  // IEND chunk
  const iendChunk = createChunk("IEND", Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuffer = Buffer.from(type, "ascii");
  const crcData = Buffer.concat([typeBuffer, data]);

  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcData), 0);

  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const publicDir = path.join(__dirname, "..", "public");

// Dark background (#0b0c0f = 11, 12, 15)
const bgColor = [11, 12, 15];

// 192x192
fs.writeFileSync(
  path.join(publicDir, "pwa-192x192.png"),
  createMinimalPNG(192, 192, ...bgColor)
);
console.log("Created pwa-192x192.png");

// 512x512
fs.writeFileSync(
  path.join(publicDir, "pwa-512x512.png"),
  createMinimalPNG(512, 512, ...bgColor)
);
console.log("Created pwa-512x512.png");

// Apple touch icon (180x180)
fs.writeFileSync(
  path.join(publicDir, "apple-touch-icon.png"),
  createMinimalPNG(180, 180, ...bgColor)
);
console.log("Created apple-touch-icon.png");

console.log("Done! Replace with actual game icons when ready.");