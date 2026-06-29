// Self-contained icon generator for the desktop shell template.
//
// Renders the brand mark to a set of PNGs and wraps them into the
// Apple `.icns` and Windows `.ico` containers that `tauri.conf.json`
// references. No npm dependencies — the script uses Node's built-in
// `zlib` for the PNG deflate stream and writes every container
// header itself.
//
// Design language (see scripts/assets/source-icon.svg for the
// hand-authored reference):
//   - rounded square plate
//   - top-left → bottom-right blue gradient
//   - centered white "launcher" triangle
//   - small orange accent dot in the bottom-right corner
//
// Run:
//   node scripts/generate-icons.mjs
//   node scripts/generate-icons.mjs --check        # verify outputs
//                                                # match what would
//                                                # be regenerated
//
// Outputs (in src-tauri/icons/):
//   32x32.png
//   128x128.png
//   128x128@2x.png          (256×256)
//   icon.png                (1024×1024 master)
//   icon.icns               (multi-size Apple container)
//   icon.ico                (multi-size Windows container)

import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OUT_DIR = join(ROOT, 'src-tauri', 'icons');

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

/**
 * Lifts a linear gradient between two hex colors. Returns a function
 * that maps `t ∈ [0, 1]` to a `[r, g, b, a]` tuple (premultiplied on a
 * white background so the result is what a typical renderer would
 * composite).
 */
function makeGradient(stops) {
  const parsed = stops.map((stop) => ({
    t: stop.t,
    rgb: hexToRgb(stop.color),
  }));
  parsed.sort((a, b) => a.t - b.t);

  return (t) => {
    const clamped = Math.min(1, Math.max(0, t));
    for (let index = 0; index < parsed.length - 1; index += 1) {
      const current = parsed[index];
      const next = parsed[index + 1];
      if (clamped >= current.t && clamped <= next.t) {
        const span = next.t - current.t || 1;
        const local = (clamped - current.t) / span;
        return {
          r: Math.round(current.rgb.r + (next.rgb.r - current.rgb.r) * local),
          g: Math.round(current.rgb.g + (next.rgb.g - current.rgb.g) * local),
          b: Math.round(current.rgb.b + (next.rgb.b - current.rgb.b) * local),
        };
      }
    }
    return parsed[parsed.length - 1].rgb;
  };
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const value = Number.parseInt(clean, 16);
  return {
    r: (value >> 16) & 0xff,
    g: (value >> 8) & 0xff,
    b: value & 0xff,
  };
}

// Diagonal gradient, matches the SVG `plate` linearGradient (0,0)→(1,1).
const PLATE_GRADIENT = makeGradient([
  { t: 0, color: '#0a84ff' },
  { t: 1, color: '#0060df' },
]);

const TRIANGLE_GRADIENT = makeGradient([
  { t: 0, color: '#ffffff' },
  { t: 1, color: '#dbeefe' },
]);

const ACCENT_ORANGE = hexToRgb('#f59e0b');

/**
 * Render the brand mark into a freshly allocated RGBA pixel buffer.
 *
 * @param {number} size square edge length in pixels
 * @returns {Buffer} length `size*size*4`, RGBA8, top-left origin
 */
function renderPlate(size) {
  const buffer = Buffer.alloc(size * size * 4);
  const radius = Math.round(size * 0.22);
  const plateSize = size;
  const accentVisible = size >= 64;
  const accentRadius = Math.max(2, Math.round(size * 0.078));
  const accentOffset = Math.round(size * 0.766);

  // Triangle (centered "play" arrow, optically nudged left of geometric
  // center because a right-pointing triangle feels right-heavy).
  const tri = {
    top: { x: 0.375 * size, y: 0.297 * size },
    right: { x: 0.734 * size, y: 0.5 * size },
    bottom: { x: 0.375 * size, y: 0.703 * size },
  };

  for (let y = 0; y < plateSize; y += 1) {
    for (let x = 0; x < plateSize; x += 1) {
      const inside = roundedSquareHit(x, y, size, radius);
      if (!inside) {
        continue;
      }

      // Plate gradient (diagonal)
      const gradient = PLATE_GRADIENT((x + y) / (2 * size));

      // Subtle top highlight
      const highlight = y < size * 0.5 ? 0.08 * (1 - y / (size * 0.5)) : 0;

      let r = Math.min(255, Math.round(gradient.r + 255 * highlight));
      let g = Math.min(255, Math.round(gradient.g + 255 * highlight));
      let b = Math.min(255, Math.round(gradient.b + 255 * highlight));

      // Triangle fill
      if (pointInTriangle(x, y, tri.top, tri.right, tri.bottom)) {
        const triT = ((x - tri.top.x) + (y - tri.top.y)) / size;
        const triColor = TRIANGLE_GRADIENT(triT);
        r = triColor.r;
        g = triColor.g;
        b = triColor.b;

        // 1px white outline for visual lift
        if (distanceToTriangleEdge(x, y, tri) <= Math.max(1, size / 96)) {
          r = 255;
          g = 255;
          b = 255;
        }
      }

      // Orange accent dot
      if (accentVisible) {
        const dx = x - accentOffset;
        const dy = y - accentOffset;
        if (dx * dx + dy * dy <= accentRadius * accentRadius) {
          r = ACCENT_ORANGE.r;
          g = ACCENT_ORANGE.g;
          b = ACCENT_ORANGE.b;
          // tiny white sparkle
          if (size >= 96) {
            const sx = x - (accentOffset - accentRadius * 0.25);
            const sy = y - (accentOffset - accentRadius * 0.25);
            if (sx * sx + sy * sy <= (accentRadius * 0.3) ** 2) {
              r = 255;
              g = 255;
              b = 255;
            }
          }
        }
      }

      const offset = (y * plateSize + x) * 4;
      buffer[offset] = r;
      buffer[offset + 1] = g;
      buffer[offset + 2] = b;
      buffer[offset + 3] = 255;
    }
  }

  return buffer;
}

function roundedSquareHit(x, y, size, radius) {
  if (x < 0 || y < 0 || x >= size || y >= size) {
    return false;
  }
  if (x >= radius && x < size - radius && y < size) {
    return true;
  }
  if (y >= radius && y < size - radius && x < size) {
    return true;
  }
  // Check the four rounded corners.
  const corners = [
    { cx: radius, cy: radius },
    { cx: size - radius - 1, cy: radius },
    { cx: radius, cy: size - radius - 1 },
    { cx: size - radius - 1, cy: size - radius - 1 },
  ];
  for (const corner of corners) {
    if (Math.abs(x - corner.cx) < radius && Math.abs(y - corner.cy) < radius) {
      const dx = x - corner.cx;
      const dy = y - corner.cy;
      if (dx * dx + dy * dy <= radius * radius) {
        return true;
      }
    }
  }
  return false;
}

function sign(p1x, p1y, p2x, p2y, p3x, p3y) {
  return (p1x - p3x) * (p2y - p3y) - (p2x - p3x) * (p1y - p3y);
}

function pointInTriangle(px, py, a, b, c) {
  const d1 = sign(px, py, a.x, a.y, b.x, b.y);
  const d2 = sign(px, py, b.x, b.y, c.x, c.y);
  const d3 = sign(px, py, c.x, c.y, a.x, a.y);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function distanceToTriangleEdge(px, py, tri) {
  return Math.min(
    pointToSegment(px, py, tri.top, tri.right),
    pointToSegment(px, py, tri.right, tri.bottom),
    pointToSegment(px, py, tri.bottom, tri.top),
  );
}

function pointToSegment(px, py, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / lengthSquared));
  const projectionX = a.x + t * dx;
  const projectionY = a.y + t * dy;
  const ex = px - projectionX;
  const ey = py - projectionY;
  return Math.sqrt(ex * ex + ey * ey);
}

// ---------------------------------------------------------------------------
// PNG encoder (RGBA8)
// ---------------------------------------------------------------------------

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function encodePng(pixels, width, height) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Build raw scanlines (one filter byte per row, all-zero = None).
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idatData = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', idatData),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuffer, data]);
  const crcValue = crc32(crcInput);
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crcValue, 0);
  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

// ---------------------------------------------------------------------------
// .icns encoder
// ---------------------------------------------------------------------------

// macOS Big Sur prefers PNG-encoded sizes; we embed 16, 32, 64, 128, 256,
// 512 to cover the OS selector and the Finder @1x/@2x display rules.
const ICNS_SIZES = [16, 32, 64, 128, 256, 512];

function icnsType(size) {
  // icns type codes for PNG-encoded sizes
  return {
    16: 'icp4',
    32: 'icp5',
    64: 'icp6',
    128: 'ic07',
    256: 'ic08',
    512: 'ic09',
  }[size];
}

function encodeIcns(sizePngs) {
  const chunks = [];
  let totalPayload = 0;
  for (const { size, png } of sizePngs) {
    const type = icnsType(size);
    if (!type) {
      throw new Error(`icns: unsupported size ${size}`);
    }
    const length = Buffer.alloc(4);
    length.writeUInt32BE(png.length + 8, 0);
    chunks.push({ type, data: png, length });
    totalPayload += png.length + 8;
  }
  const header = Buffer.alloc(8);
  header.write('icns', 0, 'ascii');
  header.writeUInt32BE(totalPayload + 8, 4);
  return Buffer.concat([
    header,
    ...chunks.flatMap(({ type, data, length }) => [
      Buffer.from(type, 'ascii'),
      length,
      data,
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// .ico encoder
// ---------------------------------------------------------------------------

function encodeIco(sizePngs) {
  const reserved = Buffer.from([0, 0]);
  const type = Buffer.from([1, 0]); // 1 = icon
  const count = Buffer.alloc(2);
  count.writeUInt16LE(sizePngs.length, 0);

  const directoryEntries = [];
  for (const { size, png } of sizePngs) {
    const width = size >= 256 ? 0 : size;
    const height = size >= 256 ? 0 : size;
    const entry = Buffer.alloc(16);
    entry[0] = width; // 0 means 256
    entry[1] = height;
    entry[2] = 0; // palette
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(0, 12); // offset (filled below)
    directoryEntries.push(entry);
  }

  const headerSize = 6 + directoryEntries.length * 16;
  let cursor = headerSize;
  for (const entry of directoryEntries) {
    entry.writeUInt32LE(cursor, 12);
    cursor += entry.readUInt32LE(8);
  }

  return Buffer.concat([
    reserved,
    type,
    count,
    ...directoryEntries,
    ...sizePngs.map(({ png }) => png),
  ]);
}

// ---------------------------------------------------------------------------
// Driver
// ---------------------------------------------------------------------------

function buildPng(size) {
  return encodePng(renderPlate(size), size, size);
}

const OUTPUTS = [
  { name: '32x32.png', size: 32 },
  { name: '128x128.png', size: 128 },
  { name: '128x128@2x.png', size: 256 },
  { name: 'icon.png', size: 1024 },
];

function ensureOutputs() {
  mkdirSync(OUT_DIR, { recursive: true });
  const generated = [];
  for (const { name, size } of OUTPUTS) {
    const png = buildPng(size);
    const path = join(OUT_DIR, name);
    writeFileSync(path, png);
    generated.push({ path, bytes: png.length, size, name });
  }

  const icnsSizes = ICNS_SIZES.filter((size) => size <= 512).map((size) => ({
    size,
    png: buildPng(size),
  }));
  const icns = encodeIcns(icnsSizes);
  const icnsPath = join(OUT_DIR, 'icon.icns');
  writeFileSync(icnsPath, icns);
  generated.push({ path: icnsPath, bytes: icns.length, size: 0, name: 'icon.icns' });

  const icoSizes = [16, 32, 48, 64, 128, 256].map((size) => ({
    size,
    png: buildPng(size),
  }));
  const ico = encodeIco(icoSizes);
  const icoPath = join(OUT_DIR, 'icon.ico');
  writeFileSync(icoPath, ico);
  generated.push({ path: icoPath, bytes: ico.length, size: 0, name: 'icon.ico' });

  return generated;
}

function checkOutputs() {
  const violations = [];
  for (const { name, size } of OUTPUTS) {
    const path = join(OUT_DIR, name);
    if (!existsSync(path)) {
      violations.push(`${name}: missing`);
      continue;
    }
    const actual = readFileSync(path);
    const expected = buildPng(size);
    if (!actual.equals(expected)) {
      violations.push(`${name}: out of date with scripts/generate-icons.mjs`);
    }
  }

  const icnsPath = join(OUT_DIR, 'icon.icns');
  if (existsSync(icnsPath)) {
    const actual = readFileSync(icnsPath);
    const expected = encodeIcns(
      ICNS_SIZES.map((size) => ({ size, png: buildPng(size) })),
    );
    if (!actual.equals(expected)) {
      violations.push('icon.icns: out of date');
    }
  } else {
    violations.push('icon.icns: missing');
  }

  const icoPath = join(OUT_DIR, 'icon.ico');
  if (existsSync(icoPath)) {
    const actual = readFileSync(icoPath);
    const expected = encodeIco(
      [16, 32, 48, 64, 128, 256].map((size) => ({ size, png: buildPng(size) })),
    );
    if (!actual.equals(expected)) {
      violations.push('icon.ico: out of date');
    }
  } else {
    violations.push('icon.ico: missing');
  }
  return violations;
}

const args = new Set(process.argv.slice(2));
if (args.has('--check')) {
  const violations = checkOutputs();
  if (violations.length > 0) {
    console.error('Icons are out of date:');
    for (const violation of violations) {
      console.error(`- ${violation}`);
    }
    process.exit(1);
  }
  console.log('Icons are in sync with scripts/generate-icons.mjs.');
} else {
  const generated = ensureOutputs();
  console.log('Generated icons:');
  for (const entry of generated) {
    const rel = relative(process.cwd(), entry.path);
    console.log(`  ${rel} (${entry.bytes} bytes)`);
  }
}
