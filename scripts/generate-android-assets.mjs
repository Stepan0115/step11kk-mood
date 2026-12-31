// Генерация иконок лаунчера и экранов запуска Android из design/дневник настроения.webp.
// Запуск: pnpm android:assets (или node scripts/generate-android-assets.mjs)
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'design', 'дневник настроения.webp');
const res = resolve(root, 'android', 'app', 'src', 'main', 'res');
const background = '#1E1F23';

const densities = {
  mdpi: 1,
  hdpi: 1.5,
  xhdpi: 2,
  xxhdpi: 3,
  xxxhdpi: 4,
};

async function roundedPng(size, radiusRatio = 0.24) {
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * radiusRatio}" fill="#ffffff"/></svg>`,
  );
  return sharp(source)
    .resize(size, size, { fit: 'cover', kernel: 'lanczos3' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function circlePng(size) {
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#ffffff"/></svg>`,
  );
  return sharp(source)
    .resize(size, size, { fit: 'cover', kernel: 'lanczos3' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function writeRes(relative, data) {
  const target = resolve(res, relative);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
}

// ---------- Иконки лаунчера ----------
for (const [name, scale] of Object.entries(densities)) {
  const legacy = Math.round(48 * scale);
  const adaptive = Math.round(108 * scale);

  // Классическая квадратная иконка (со скруглением) и круглая.
  const square = await roundedPng(legacy, 0.22);
  await writeRes(`mipmap-${name}/ic_launcher.png`, square);
  await writeRes(`mipmap-${name}/ic_launcher_round.png`, await circlePng(legacy));

  // Передний план адаптивной иконки: исходник на весь холст 108dp.
  // Сердце находится в безопасной зоне, фон совпадает с @color/ic_launcher_background.
  await writeRes(
    `mipmap-${name}/ic_launcher_foreground.png`,
    await sharp(source)
      .resize(adaptive, adaptive, { fit: 'cover', kernel: 'lanczos3' })
      .png({ compressionLevel: 9 })
      .toBuffer(),
  );
}
await writeRes(
  'values/ic_launcher_background.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${background}</color>
</resources>
`,
);

// ---------- Экраны запуска ----------
const splashes = [
  ['drawable/splash.png', 480, 320],
  ['drawable-land-mdpi/splash.png', 480, 320],
  ['drawable-land-hdpi/splash.png', 800, 480],
  ['drawable-land-xhdpi/splash.png', 1280, 720],
  ['drawable-land-xxhdpi/splash.png', 1600, 960],
  ['drawable-land-xxxhdpi/splash.png', 1920, 1280],
  ['drawable-port-mdpi/splash.png', 320, 480],
  ['drawable-port-hdpi/splash.png', 480, 800],
  ['drawable-port-xhdpi/splash.png', 720, 1280],
  ['drawable-port-xxhdpi/splash.png', 960, 1600],
  ['drawable-port-xxxhdpi/splash.png', 1280, 1920],
];

async function buildSplash(width, height) {
  const min = Math.min(width, height);
  const iconSize = Math.round(min * (width >= height ? 0.4 : 0.3));
  const cx = width / 2;
  const cy = height / 2;
  const backdrop = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2B333D"/>
      <stop offset="0.5" stop-color="#1A2027"/>
      <stop offset="1" stop-color="#0E1115"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.42" r="0.55">
      <stop offset="0" stop-color="#9FB2C8" stop-opacity="0.34"/>
      <stop offset="0.55" stop-color="#6F8298" stop-opacity="0.1"/>
      <stop offset="1" stop-color="#6F8298" stop-opacity="0"/>
    </radialGradient>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="${Math.round(iconSize * 0.06)}" stdDeviation="${Math.round(iconSize * 0.08)}" flood-color="#000000" flood-opacity="0.5"/>
    </filter>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <rect width="${width}" height="${height}" fill="url(#glow)"/>
  <circle cx="${cx}" cy="${cy}" r="${iconSize * 0.6}" fill="#FFFFFF" fill-opacity="0.05" filter="url(#shadow)"/>
</svg>`);

  const icon = await roundedPng(iconSize, 0.24);
  return sharp(backdrop)
    .composite([{ input: icon, left: Math.round(cx - iconSize / 2), top: Math.round(cy - iconSize / 2) }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

for (const [relative, width, height] of splashes) {
  await writeRes(relative, await buildSplash(width, height));
}

// Цвет фона для системного splash и темы.
await writeRes(
  'values/splash_colors.xml',
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="splash_background">#0E1115</color>
</resources>
`,
);

console.log('Android-иконки и экраны запуска обновлены из design/дневник настроения.webp');
