// Генерация всех иконок приложения из design/дневник настроения.webp (стеклянное сердце).
// Запуск: pnpm icons
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'design', 'дневник настроения.webp');
const publicDir = resolve(root, 'public');
const iconsDir = resolve(publicDir, 'icons');

await mkdir(iconsDir, { recursive: true });

const png = (size, { crop = false } = {}) => {
  const pipeline = sharp(source);
  if (crop) {
    // Для мелких иконок слегка приближаем сердце, чтобы оно читалось в 16–48px.
    pipeline.extract({ left: 160, top: 160, width: 704, height: 704 });
  }
  return pipeline
    .resize(size, size, { fit: 'cover', kernel: 'lanczos3' })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
};

/** Собирает .ico из PNG-кадров (поддерживается всеми современными браузерами и Windows). */
function buildIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(frames.length, 4);

  const entries = [];
  let offset = 6 + frames.length * 16;
  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(frame.size >= 256 ? 0 : frame.size, 0);
    entry.writeUInt8(frame.size >= 256 ? 0 : frame.size, 1);
    entry.writeUInt8(0, 2); // palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(frame.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += frame.data.length;
  }
  return Buffer.concat([header, ...entries, ...frames.map((frame) => frame.data)]);
}

const outputs = [];

async function writeOut(relativePath, data) {
  const target = resolve(publicDir, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  outputs.push(`${relativePath} (${(data.length / 1024).toFixed(1)} КБ)`);
}

// PWA-иконки — полный кадр (сердце уже в безопасной зоне).
await writeOut('icons/icon-192.png', await png(192));
await writeOut('icons/icon-512.png', await png(512));
// Maskable: контент в центральной зоне, фон совпадает с исходным тёмным фоном.
await writeOut('icons/maskable-512.png', await png(512));
await writeOut('apple-touch-icon.png', await png(180));
await writeOut('favicon-32.png', await png(32, { crop: true }));
await writeOut('icons/icon-48.png', await png(48, { crop: true }));

const icoFrames = await Promise.all(
  [16, 32, 48].map(async (size) => ({ size, data: await png(size, { crop: true }) })),
);
await writeOut('favicon.ico', buildIco(icoFrames));

// Проверяем, что исходник читается и имеет квадратные пропорции.
const meta = await sharp(await readFile(source)).metadata();
if (meta.width !== meta.height) {
  console.warn(`Внимание: исходник ${meta.width}×${meta.height} не квадратный — иконки обрезаны по центру.`);
}

console.log('Иконки сгенерированы:\n' + outputs.map((line) => `  • ${line}`).join('\n'));
