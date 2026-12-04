import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const FAVICON_PATH = path.resolve(ROOT_DIR, 'web-app/public/favicon.svg');
const ICONS_DIR = path.resolve(ROOT_DIR, 'web-app/public/icons');

const BRAND_RED = '#B83B1F';

const BOOK_PATHS = `
  <path
    d="M8.5 9.5C8.5 8.67157 9.17157 8 10 8H15.5V23.5H10C9.17157 23.5 8.5 22.8284 8.5 22V9.5Z"
    stroke="#FFFFFF"
    stroke-width="2"
    stroke-linejoin="round"
  />
  <path
    d="M23.5 9.5C23.5 8.67157 22.8284 8 22 8H16.5V23.5H22C22.8284 23.5 23.5 22.8284 23.5 22V9.5Z"
    stroke="#FFFFFF"
    stroke-width="2"
    stroke-linejoin="round"
  />
`;

/**
 * Builds an opaque square SVG with the white open-book motif scaled around center (16, 16).
 * @param {number} scale
 * @returns {Buffer}
 */
function buildOpaqueSquareSvg(scale) {
  const translateAfter = 16;
  const translateBefore = -16;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <rect width="32" height="32" fill="${BRAND_RED}" />
  <g transform="translate(${translateAfter} ${translateAfter}) scale(${scale}) translate(${translateBefore} ${translateBefore})">
    ${BOOK_PATHS}
  </g>
</svg>`;
  return Buffer.from(svg, 'utf8');
}

async function generateIcons() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  const faviconSvg = fs.readFileSync(FAVICON_PATH);

  await sharp(faviconSvg, { density: 512 })
    .resize(192, 192)
    .png({ compressionLevel: 9 })
    .toFile(path.join(ICONS_DIR, 'icon-192.png'));

  await sharp(faviconSvg, { density: 512 })
    .resize(512, 512)
    .png({ compressionLevel: 9 })
    .toFile(path.join(ICONS_DIR, 'icon-512.png'));

  const maskableSvg = buildOpaqueSquareSvg(0.72);
  await sharp(maskableSvg, { density: 512 })
    .resize(512, 512)
    .flatten({ background: BRAND_RED })
    .png({ compressionLevel: 9 })
    .toFile(path.join(ICONS_DIR, 'icon-maskable-512.png'));

  const appleSvg = buildOpaqueSquareSvg(0.85);
  await sharp(appleSvg, { density: 512 })
    .resize(180, 180)
    .flatten({ background: BRAND_RED })
    .png({ compressionLevel: 9 })
    .toFile(path.join(ICONS_DIR, 'apple-touch-icon.png'));

  console.log('Generated PWA PNG icons in web-app/public/icons/');
}

await generateIcons();
