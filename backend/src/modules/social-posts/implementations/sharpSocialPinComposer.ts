import sharp from 'sharp';
import {
  PINTEREST_PIN_HEIGHT,
  PINTEREST_PIN_WIDTH,
} from '../../../../../shared/config/index.ts';
import {
  SocialPostsError,
  type ComposeSocialPinInput,
  type ComposedSocialPinOutput,
  type SocialPinComposer,
} from '../socialPosts.interface.ts';

const MAX_PIN_DATA_URL_CHARS = 680_000;
const SVG_FONT_FAMILY =
  'DejaVu Sans, Liberation Sans, Noto Sans, Arial, sans-serif';

export const BEFORE_AFTER_DRAWING_BOX = {
  left: 244,
  top: 660,
  width: 512,
  height: 692,
} as const;

const COLORS = {
  bg: '#fff8d9',
  surface: '#ffffff',
  sky: '#e4f3ff',
  ink: '#24284f',
  inkMuted: '#454a6d',
  yellow: '#ffe680',
  mint: '#b4f0cb',
  pink: '#ffa3c4',
} as const;

export function escapeSvgXml(text: string): string {
  const cleaned = text.replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function wrapSvgTextLines(
  text: string,
  maxCharsPerLine: number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        break;
      }
      current =
        word.length > maxCharsPerLine
          ? `${word.slice(0, Math.max(1, maxCharsPerLine - 1))}…`
          : word;
    } else {
      lines.push(
        word.length > maxCharsPerLine
          ? `${word.slice(0, Math.max(1, maxCharsPerLine - 1))}…`
          : word
      );
      if (lines.length === maxLines) {
        current = '';
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }

  const joinedWords = lines.join(' ');
  if (
    normalized.length > joinedWords.length &&
    lines.length === maxLines &&
    !lines[maxLines - 1].endsWith('…')
  ) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] =
      last.length >= maxCharsPerLine
        ? `${last.slice(0, Math.max(1, maxCharsPerLine - 1))}…`
        : `${last}…`;
  }

  return lines;
}

function buildHeadlineTspans(
  lines: string[],
  centerX: number,
  firstLineY: number,
  lineHeight: number,
  fontSize = 44
): string {
  if (lines.length === 0) return '';
  return lines
    .map((line, index) => {
      const y = firstLineY + index * lineHeight;
      return `<text x="${centerX}" y="${y}" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="${fontSize}" font-weight="800" fill="${COLORS.ink}">${escapeSvgXml(line)}</text>`;
    })
    .join('');
}

function buildBeforeAfterBackgroundSvg(params: {
  headlineLines: string[];
  brandDomain: string;
}): Buffer {
  const headlineMarkup = buildHeadlineTspans(
    params.headlineLines,
    500,
    params.headlineLines.length > 1 ? 122 : 148,
    46,
    40
  );
  const footerText = escapeSvgXml(
    `${params.brandDomain} · Trasforma le tue foto in A4`
  );

  const svg = `<svg width="${PINTEREST_PIN_WIDTH}" height="${PINTEREST_PIN_HEIGHT}" viewBox="0 0 ${PINTEREST_PIN_WIDTH} ${PINTEREST_PIN_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${PINTEREST_PIN_WIDTH}" height="${PINTEREST_PIN_HEIGHT}" fill="${COLORS.bg}"/>
  <circle cx="88" cy="112" r="44" fill="${COLORS.sky}" opacity="0.95"/>
  <circle cx="914" cy="244" r="48" fill="${COLORS.pink}" opacity="0.34"/>
  <circle cx="110" cy="884" r="48" fill="${COLORS.pink}" opacity="0.30"/>
  <circle cx="892" cy="1080" r="54" fill="${COLORS.sky}" opacity="0.90"/>
  <circle cx="118" cy="1296" r="42" fill="${COLORS.mint}" opacity="0.55"/>

  <!-- Top Pill Badge -->
  <rect x="334" y="34" width="340" height="44" rx="10" fill="${COLORS.ink}"/>
  <rect x="330" y="30" width="340" height="44" rx="10" fill="${COLORS.yellow}" stroke="${COLORS.ink}" stroke-width="4"/>
  <text x="500" y="59" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="20" font-weight="800" letter-spacing="1.2" fill="${COLORS.ink}">DA FOTO A DISEGNO</text>

  <!-- Main Headline -->
  ${headlineMarkup}

  <!-- Top Photo Card Frame -->
  <rect x="188" y="200" width="640" height="360" rx="16" fill="${COLORS.ink}"/>
  <rect x="180" y="192" width="640" height="360" rx="16" fill="${COLORS.surface}" stroke="${COLORS.ink}" stroke-width="5"/>

  <!-- Bottom Vertical A4 Sheet Frame (540x720 portrait) -->
  <g transform="translate(500 1006) rotate(-2.2) translate(-500 -1006)">
    <rect x="234" y="648" width="540" height="720" rx="16" fill="${COLORS.mint}" stroke="${COLORS.ink}" stroke-width="4.5"/>
  </g>
  <rect x="238" y="654" width="540" height="720" rx="16" fill="${COLORS.ink}"/>
  <rect x="230" y="646" width="540" height="720" rx="16" fill="${COLORS.surface}" stroke="${COLORS.ink}" stroke-width="5"/>

  <!-- Footer CTA Pill -->
  <rect x="116" y="1402" width="776" height="66" rx="14" fill="${COLORS.ink}"/>
  <rect x="110" y="1396" width="776" height="66" rx="14" fill="${COLORS.sky}" stroke="${COLORS.ink}" stroke-width="4"/>
  <text x="498" y="1438" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="25" font-weight="800" fill="${COLORS.ink}">${footerText}</text>
</svg>`;

  return Buffer.from(svg, 'utf8');
}

function buildBeforeAfterBadgesSvg(): Buffer {
  const svg = `<svg width="${PINTEREST_PIN_WIDTH}" height="${PINTEREST_PIN_HEIGHT}" viewBox="0 0 ${PINTEREST_PIN_WIDTH} ${PINTEREST_PIN_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <!-- Corner label on photo -->
  <rect x="202" y="216" width="196" height="36" rx="8" fill="${COLORS.ink}"/>
  <rect x="198" y="212" width="196" height="36" rx="8" fill="${COLORS.yellow}" stroke="${COLORS.ink}" stroke-width="3.5"/>
  <text x="296" y="236" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="16" font-weight="800" fill="${COLORS.ink}">FOTO ORIGINALE</text>

  <!-- Center Arrow Divider Pill -->
  <rect x="284" y="579" width="440" height="48" rx="12" fill="${COLORS.ink}"/>
  <rect x="278" y="574" width="440" height="48" rx="12" fill="${COLORS.pink}" stroke="${COLORS.ink}" stroke-width="4"/>
  <text x="478" y="606" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="22" font-weight="800" fill="${COLORS.ink}">DA COLORARE A4</text>
  <path d="M642 587 L642 609 M632 600 L642 611 L652 600" fill="none" stroke="${COLORS.ink}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

  return Buffer.from(svg, 'utf8');
}

function buildFreeDrawingBackgroundSvg(params: {
  headlineLines: string[];
  brandDomain: string;
}): Buffer {
  const headlineMarkup = buildHeadlineTspans(
    params.headlineLines,
    500,
    params.headlineLines.length > 1 ? 150 : 172,
    52
  );
  const footerText = escapeSvgXml(
    `${params.brandDomain} · Scarica gratis in PDF A4`
  );

  const svg = `<svg width="${PINTEREST_PIN_WIDTH}" height="${PINTEREST_PIN_HEIGHT}" viewBox="0 0 ${PINTEREST_PIN_WIDTH} ${PINTEREST_PIN_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${PINTEREST_PIN_WIDTH}" height="${PINTEREST_PIN_HEIGHT}" fill="${COLORS.bg}"/>
  <circle cx="102" cy="138" r="52" fill="${COLORS.pink}" opacity="0.32"/>
  <circle cx="904" cy="212" r="46" fill="${COLORS.sky}" opacity="0.9"/>
  <circle cx="896" cy="1340" r="56" fill="${COLORS.mint}" opacity="0.45"/>

  <!-- Top Free Badge -->
  <rect x="334" y="48" width="340" height="50" rx="10" fill="${COLORS.ink}"/>
  <rect x="330" y="44" width="340" height="50" rx="10" fill="${COLORS.mint}" stroke="${COLORS.ink}" stroke-width="4"/>
  <text x="500" y="77" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="22" font-weight="800" letter-spacing="1.2" fill="${COLORS.ink}">GRATIS · A4 PDF</text>

  <!-- Main Headline -->
  ${headlineMarkup}

  <!-- Subtle stacked paper backing -->
  <g transform="translate(500 792) rotate(-2.2) translate(-500 -792)">
    <rect x="92" y="264" width="832" height="1054" rx="18" fill="${COLORS.yellow}" stroke="${COLORS.ink}" stroke-width="4.5"/>
  </g>

  <!-- Main Stylized A4 Paper Sheet -->
  <rect x="94" y="272" width="832" height="1054" rx="18" fill="${COLORS.ink}"/>
  <rect x="84" y="262" width="832" height="1054" rx="18" fill="${COLORS.surface}" stroke="${COLORS.ink}" stroke-width="5"/>

  <!-- Footer CTA Pill -->
  <rect x="116" y="1388" width="776" height="68" rx="14" fill="${COLORS.ink}"/>
  <rect x="110" y="1382" width="776" height="68" rx="14" fill="${COLORS.yellow}" stroke="${COLORS.ink}" stroke-width="4"/>
  <text x="498" y="1425" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="26" font-weight="800" fill="${COLORS.ink}">${footerText}</text>
</svg>`;

  return Buffer.from(svg, 'utf8');
}

function buildFreeDrawingBadgeSvg(): Buffer {
  const svg = `<svg width="${PINTEREST_PIN_WIDTH}" height="${PINTEREST_PIN_HEIGHT}" viewBox="0 0 ${PINTEREST_PIN_WIDTH} ${PINTEREST_PIN_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <rect x="656" y="280" width="236" height="44" rx="9" fill="${COLORS.ink}"/>
  <rect x="652" y="276" width="236" height="44" rx="9" fill="${COLORS.mint}" stroke="${COLORS.ink}" stroke-width="3.5"/>
  <text x="770" y="305" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="18" font-weight="800" fill="${COLORS.ink}">STAMPA GRATIS A4</text>
</svg>`;

  return Buffer.from(svg, 'utf8');
}

export class SharpSocialPinComposer implements SocialPinComposer {
  async composePinterestPin(
    input: ComposeSocialPinInput
  ): Promise<ComposedSocialPinOutput> {
    if (!input.drawingBuffer || input.drawingBuffer.length === 0) {
      throw new SocialPostsError(
        'Disegno sorgente mancante per comporre il Pin.',
        400,
        'missing_drawing'
      );
    }

    const headlineLines = wrapSvgTextLines(
      input.overlayHeadline || 'ColoraRicordi · Disegno da colorare',
      28,
      2
    );
    const brandDomain = input.brandDomain.trim() || 'coloraricordi.it';

    let composedPngBuffer: Buffer;

    if (input.kind === 'before_after') {
      if (!input.photoBuffer || input.photoBuffer.length === 0) {
        throw new SocialPostsError(
          'Per un Pin "Prima → Dopo" serve anche la foto originale.',
          400,
          'missing_photo'
        );
      }

      const [bgPng, badgesPng, photoCard, drawingCard] = await Promise.all([
        sharp(
          buildBeforeAfterBackgroundSvg({ headlineLines, brandDomain })
        )
          .png()
          .toBuffer(),
        sharp(buildBeforeAfterBadgesSvg()).png().toBuffer(),
        sharp(input.photoBuffer)
          .rotate()
          .resize({
            width: 620,
            height: 340,
            fit: 'cover',
            position: 'attention',
          })
          .png()
          .toBuffer(),
        sharp(input.drawingBuffer)
          .flatten({ background: '#ffffff' })
          .grayscale()
          .resize({
            width: BEFORE_AFTER_DRAWING_BOX.width,
            height: BEFORE_AFTER_DRAWING_BOX.height,
            fit: 'contain',
            background: '#ffffff',
          })
          .png()
          .toBuffer(),
      ]);

      composedPngBuffer = await sharp(bgPng)
        .composite([
          { input: photoCard, left: 190, top: 202 },
          {
            input: drawingCard,
            left: BEFORE_AFTER_DRAWING_BOX.left,
            top: BEFORE_AFTER_DRAWING_BOX.top,
          },
          { input: badgesPng, left: 0, top: 0 },
        ])
        .png()
        .toBuffer();
    } else {
      const [bgPng, badgePng, drawingCard] = await Promise.all([
        sharp(
          buildFreeDrawingBackgroundSvg({ headlineLines, brandDomain })
        )
          .png()
          .toBuffer(),
        sharp(buildFreeDrawingBadgeSvg()).png().toBuffer(),
        sharp(input.drawingBuffer)
          .flatten({ background: '#ffffff' })
          .grayscale()
          .resize({
            width: 776,
            height: 996,
            fit: 'contain',
            background: '#ffffff',
          })
          .png()
          .toBuffer(),
      ]);

      composedPngBuffer = await sharp(bgPng)
        .composite([
          { input: drawingCard, left: 112, top: 292 },
          { input: badgePng, left: 0, top: 0 },
        ])
        .png()
        .toBuffer();
    }

    const basePipeline = sharp(composedPngBuffer).flatten({
      background: COLORS.bg,
    });

    const passes: Array<{ quality: number; chromaSubsampling: '4:4:4' | '4:2:0' }> =
      [
        { quality: 90, chromaSubsampling: '4:4:4' },
        { quality: 84, chromaSubsampling: '4:2:0' },
        { quality: 78, chromaSubsampling: '4:2:0' },
        { quality: 70, chromaSubsampling: '4:2:0' },
      ];

    let pinDataUrl = '';
    for (const pass of passes) {
      const jpegBuf = await basePipeline
        .clone()
        .jpeg({
          quality: pass.quality,
          mozjpeg: true,
          chromaSubsampling: pass.chromaSubsampling,
        })
        .toBuffer();
      pinDataUrl = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
      if (pinDataUrl.length <= MAX_PIN_DATA_URL_CHARS) {
        break;
      }
    }

    const [previewBuf, thumbBuf] = await Promise.all([
      basePipeline
        .clone()
        .resize({ width: 500, height: 750, fit: 'fill' })
        .webp({ quality: 78 })
        .toBuffer(),
      basePipeline
        .clone()
        .resize({ width: 200, height: 300, fit: 'fill' })
        .webp({ quality: 72 })
        .toBuffer(),
    ]);

    return {
      pinDataUrl,
      pinMimeType: 'image/jpeg',
      pinWidth: PINTEREST_PIN_WIDTH,
      pinHeight: PINTEREST_PIN_HEIGHT,
      previewDataUrl: `data:image/webp;base64,${previewBuf.toString('base64')}`,
      thumbnailDataUrl: `data:image/webp;base64,${thumbBuf.toString('base64')}`,
    };
  }
}
