import { ORDER_CONFIG } from '../../../config/orderConfig.ts';
import type {
  MediaValidator,
  PhotoValidationResult,
} from '../mediaValidation.interface.ts';

const EXTENSION_TO_MIME: Readonly<Record<string, string>> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

const HEIC_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);

export const HEIC_UNSUPPORTED_MESSAGE =
  'Formato HEIC/HEIF (iPhone) non supportato direttamente. Seleziona una foto JPG, PNG, WebP o AVIF oppure esporta/salva la foto come JPG (su iPhone: Impostazioni → Fotocamera → Formati → Più compatibile).';

function extractLowerExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot < 0) return '';
  return trimmed.slice(lastDot).toLowerCase();
}

export function resolvePhotoUploadMimeType(
  fileName: string,
  fileType: string
): { mimeType?: string; rejectedReason?: string } {
  const normalizedType = fileType.trim().toLowerCase();
  const ext = extractLowerExtension(fileName);

  if (
    HEIC_MIME_TYPES.has(normalizedType) ||
    ext === '.heic' ||
    ext === '.heif'
  ) {
    return { rejectedReason: HEIC_UNSUPPORTED_MESSAGE };
  }

  if (normalizedType) {
    if (ORDER_CONFIG.acceptedMimeTypes.includes(normalizedType)) {
      return { mimeType: normalizedType };
    }
    return {
      rejectedReason: `Formato non supportato. Usa solo ${ORDER_CONFIG.acceptedExtensionsLabel}.`,
    };
  }

  const fallbackMime = EXTENSION_TO_MIME[ext];
  if (fallbackMime && ORDER_CONFIG.acceptedMimeTypes.includes(fallbackMime)) {
    return { mimeType: fallbackMime };
  }

  return {
    rejectedReason: `Formato non supportato. Usa solo ${ORDER_CONFIG.acceptedExtensionsLabel}.`,
  };
}

export type ImageDimensionsLoader = (
  url: string
) => Promise<{ width: number; height: number }>;

function loadImageDimensions(
  url: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      reject(new Error('Impossibile leggere il file immagine'));
    };
    img.src = url;
  });
}

export class BrowserPhotoValidator implements MediaValidator {
  private readonly loadDimensions: ImageDimensionsLoader;

  constructor(loadDimensions: ImageDimensionsLoader = loadImageDimensions) {
    this.loadDimensions = loadDimensions;
  }

  async validateSinglePhoto(file: File): Promise<PhotoValidationResult> {
    const maxBytes = ORDER_CONFIG.maxFileSizeMb * 1024 * 1024;
    const minWidth = ORDER_CONFIG.minWidthPx;
    const minHeight = ORDER_CONFIG.minHeightPx;

    const resolvedMime = resolvePhotoUploadMimeType(file.name, file.type);
    if (!resolvedMime.mimeType) {
      return {
        rejected: {
          fileName: file.name,
          reason:
            resolvedMime.rejectedReason ??
            `Formato non supportato. Usa solo ${ORDER_CONFIG.acceptedExtensionsLabel}.`,
        },
      };
    }

    if (file.size > maxBytes) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return {
        rejected: {
          fileName: file.name,
          reason: `File troppo pesante (${sizeMb} MB). Il limite è ${ORDER_CONFIG.maxFileSizeMb} MB.`,
        },
      };
    }

    let inMemoryFile: File;
    try {
      const buffer = await file.arrayBuffer();
      inMemoryFile = new File([buffer], file.name, {
        type: resolvedMime.mimeType,
        lastModified: file.lastModified,
      });
    } catch {
      return {
        rejected: {
          fileName: file.name,
          reason: 'File danneggiato o non leggibile dal dispositivo.',
        },
      };
    }

    const previewUrl = URL.createObjectURL(inMemoryFile);
    try {
      const { width, height } = await this.loadDimensions(previewUrl);
      if (width < minWidth || height < minHeight) {
        URL.revokeObjectURL(previewUrl);
        return {
          rejected: {
            fileName: file.name,
            reason: `Risoluzione troppo bassa (${width} × ${height} px). Servono almeno ${minWidth} × ${minHeight} px.`,
          },
        };
      }

      const minSide = Math.min(width, height);
      const qualityWarning =
        minSide < ORDER_CONFIG.recommendedMinDimensionPx
          ? `Risoluzione moderata (${width} × ${height} px): per tratti e volti ancora più nitidi consigliamo almeno ${ORDER_CONFIG.recommendedMinDimensionPx} px.`
          : undefined;

      return {
        accepted: {
          id: `${inMemoryFile.name}-${inMemoryFile.size}-${Date.now()}`,
          file: inMemoryFile,
          name: inMemoryFile.name,
          sizeBytes: inMemoryFile.size,
          width,
          height,
          previewUrl,
          qualityWarning,
        },
      };
    } catch {
      URL.revokeObjectURL(previewUrl);
      return {
        rejected: {
          fileName: file.name,
          reason: 'File danneggiato o non leggibile come immagine.',
        },
      };
    }
  }
}
