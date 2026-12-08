import { GoogleGenAI, Type } from '@google/genai';
import {
  PINTEREST_SEO_BOARDS,
  SOCIAL_BOARD_MAX_LENGTH,
  SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH,
  SOCIAL_SEO_DESCRIPTION_MAX_LENGTH,
  SOCIAL_SEO_TITLE_MAX_LENGTH,
} from '../../../../../shared/config/index.ts';
import type {
  GeneratedSocialCopy,
  SocialCopyGenerationInput,
  SocialCopyGenerator,
} from '../socialPosts.interface.ts';

export const DEFAULT_SOCIAL_COPY_MODEL = 'gemini-3.1-flash-lite';

const THEME_LABELS_IT: Record<string, string> = {
  pirati: 'Pirati',
  unicorni: 'Unicorni',
  draghi: 'Draghi',
  spazio: 'Spazio',
  dinosauri: 'Dinosauri',
  principessa: 'Principessa',
};

function clampText(raw: unknown, maxLen: number, fallback: string): string {
  const cleaned =
    typeof raw === 'string'
      ? raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
      : '';
  const value = cleaned || fallback;
  return value.length <= maxLen
    ? value
    : `${value.slice(0, maxLen - 1).trim()}…`;
}

function normalizeKeywords(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const cleaned = raw
    .map((entry) =>
      String(entry ?? '')
        .replace(/#/g, '')
        .trim()
        .toLowerCase()
    )
    .filter((entry) => entry.length >= 2 && entry.length <= 40);
  const unique = Array.from(new Set(cleaned)).slice(0, 6);
  return unique.length >= 2 ? unique : fallback;
}

function pickDefaultBoard(input: SocialCopyGenerationInput): string {
  if (input.kind === 'before_after') {
    return PINTEREST_SEO_BOARDS[1];
  }
  const lower = `${input.subjectTitle} ${input.categoryLabel ?? ''}`.toLowerCase();
  if (
    input.categoryLabel === 'Animali' ||
    /(gatt|can|cucciol|animal)/.test(lower)
  ) {
    return PINTEREST_SEO_BOARDS[2];
  }
  return PINTEREST_SEO_BOARDS[0];
}

export function buildFallbackSocialCopy(
  input: SocialCopyGenerationInput
): GeneratedSocialCopy {
  const cleanSubject =
    input.subjectTitle.replace(/\s+/g, ' ').trim() || 'Disegno da colorare';
  const themeLabel = input.themeId
    ? (THEME_LABELS_IT[input.themeId] ?? input.themeId)
    : undefined;
  const suggestedBoard = pickDefaultBoard(input);
  const notesHint = input.customNotes?.trim();

  if (input.kind === 'before_after') {
    const overlayHeadline = clampText(
      `Da foto a disegno: ${cleanSubject}`,
      SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH,
      'Da foto a disegno da colorare'
    );
    const seoTitle = clampText(
      themeLabel
        ? `${cleanSubject}: foto trasformata in disegno ${themeLabel} da colorare A4`
        : `${cleanSubject}: foto trasformata in pagina da colorare A4`,
      SOCIAL_SEO_TITLE_MAX_LENGTH,
      'Foto trasformata in disegno da colorare A4'
    );
    const seoDescription = clampText(
      `Guarda come una foto di ${cleanSubject.toLowerCase()} diventa un disegno in bianco e nero pronto da stampare in PDF A4 e colorare${themeLabel ? ` a tema ${themeLabel}` : ''}.${notesHint ? ` Ideale per ${notesHint}.` : ''} Carica la tua foto su ColoraRicordi e crea un’attività creativa per bambini in pochi secondi.`,
      SOCIAL_SEO_DESCRIPTION_MAX_LENGTH,
      'Trasforma una foto in una pagina da colorare in PDF A4 su ColoraRicordi.'
    );
    return {
      overlayHeadline,
      seoTitle,
      seoDescription,
      suggestedBoard,
      keywords: [
        'foto trasformata in disegno',
        'disegni da colorare a4',
        'attività creative bambini',
        themeLabel ? `disegni ${themeLabel.toLowerCase()}` : 'colorare per bambini',
        'pdf da stampare',
      ],
      copySource: 'fallback',
      model: null,
    };
  }

  const overlayHeadline = clampText(
    `${cleanSubject} da colorare gratis`,
    SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH,
    'Disegno gratis da colorare A4'
  );
  const seoTitle = clampText(
    themeLabel
      ? `${cleanSubject} (${themeLabel}): disegno da colorare gratis in PDF A4`
      : `${cleanSubject}: disegno da colorare gratis da stampare in PDF A4`,
    SOCIAL_SEO_TITLE_MAX_LENGTH,
    'Disegno da colorare gratis A4 PDF'
  );
  const seoDescription = clampText(
    `Scarica gratis il disegno di ${cleanSubject.toLowerCase()} in formato PDF A4 pronto da stampare e colorare${input.bookTitle ? ` dalla raccolta "${input.bookTitle}"` : ''}.${notesHint ? ` Perfetto per ${notesHint}.` : ''} Linee nitide in bianco e nero per bambini, genitori e maestre su ColoraRicordi.`,
    SOCIAL_SEO_DESCRIPTION_MAX_LENGTH,
    'Scarica gratis disegni da colorare A4 in PDF su ColoraRicordi.'
  );

  return {
    overlayHeadline,
    seoTitle,
    seoDescription,
    suggestedBoard,
    keywords: [
      'disegni da colorare gratis',
      'disegni da colorare a4 pdf',
      'attività bambini da stampare',
      themeLabel ? `disegno ${themeLabel.toLowerCase()}` : 'disegni per bambini',
      'schede da colorare',
    ],
    copySource: 'fallback',
    model: null,
  };
}

export class GeminiSocialCopyGenerator implements SocialCopyGenerator {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly createClient: (apiKey: string) => GoogleGenAI;

  constructor(options?: {
    apiKey?: string;
    model?: string;
    createClient?: (apiKey: string) => GoogleGenAI;
  }) {
    this.apiKey = options?.apiKey?.trim() ?? '';
    this.model = options?.model?.trim() || DEFAULT_SOCIAL_COPY_MODEL;
    this.createClient =
      options?.createClient ??
      ((apiKey: string) =>
        new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        }));
  }

  async generatePinterestCopy(
    input: SocialCopyGenerationInput
  ): Promise<GeneratedSocialCopy> {
    const fallback = buildFallbackSocialCopy(input);
    if (!this.apiKey) {
      return fallback;
    }

    const themeLabel = input.themeId
      ? (THEME_LABELS_IT[input.themeId] ?? input.themeId)
      : 'nessun tema fantasy';
    const boardsList = PINTEREST_SEO_BOARDS.map((b) => `- ${b}`).join('\n');

    const prompt = [
      'Sei un esperto SEO Pinterest italiano per ColoraRicordi (web app che trasforma foto in pagine da colorare A4 e offre disegni gratuiti da stampare).',
      'Genera un kit copy in italiano naturale, chiaro e orientato alle ricerche di genitori e maestre (niente clickbait, niente promesse false, niente hashtag eccessivi).',
      `Tipo di Pin: ${input.kind === 'before_after' ? 'Prima -> Dopo (foto trasformata in disegno B/N, link a /#crea)' : 'Disegno gratuito da scaricare e stampare A4 (link a /#libri-gratuiti)'}.`,
      `Soggetto: ${input.subjectTitle}.`,
      input.categoryLabel ? `Categoria: ${input.categoryLabel}.` : '',
      input.mode ? `Stile: ${input.mode} (tema: ${themeLabel}).` : '',
      input.bookTitle ? `Raccolta libro gratuito: ${input.bookTitle}.` : '',
      input.customNotes ? `Note stagionali/editoriali: ${input.customNotes}.` : '',
      `Link destinazione: ${input.destinationUrl}.`,
      'Bacheche SEO consigliate (scegli la più pertinente o proponine una stagionale coerente):',
      boardsList,
      'Limiti rigorosi:',
      `- overlayHeadline: titolo brevissimo per il testo sopra il Pin (max ${SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH} caratteri, 3-6 parole).`,
      `- seoTitle: titolo Pin Pinterest SEO (max ${SOCIAL_SEO_TITLE_MAX_LENGTH} caratteri).`,
      `- seoDescription: descrizione SEO chiara con invito naturale al clic/salvataggio (max ${SOCIAL_SEO_DESCRIPTION_MAX_LENGTH} caratteri).`,
      `- suggestedBoard: nome bacheca consigliata (max ${SOCIAL_BOARD_MAX_LENGTH} caratteri).`,
      '- keywords: array di 4-6 parole chiave italiane senza #.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const ai = this.createClient(this.apiKey);
      const response = await ai.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          temperature: 0.6,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overlayHeadline: { type: Type.STRING },
              seoTitle: { type: Type.STRING },
              seoDescription: { type: Type.STRING },
              suggestedBoard: { type: Type.STRING },
              keywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'overlayHeadline',
              'seoTitle',
              'seoDescription',
              'suggestedBoard',
              'keywords',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return fallback;
      }

      const parsed = JSON.parse(rawText) as {
        overlayHeadline?: unknown;
        seoTitle?: unknown;
        seoDescription?: unknown;
        suggestedBoard?: unknown;
        keywords?: unknown;
      };

      return {
        overlayHeadline: clampText(
          parsed.overlayHeadline,
          SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH,
          fallback.overlayHeadline
        ),
        seoTitle: clampText(
          parsed.seoTitle,
          SOCIAL_SEO_TITLE_MAX_LENGTH,
          fallback.seoTitle
        ),
        seoDescription: clampText(
          parsed.seoDescription,
          SOCIAL_SEO_DESCRIPTION_MAX_LENGTH,
          fallback.seoDescription
        ),
        suggestedBoard: clampText(
          parsed.suggestedBoard,
          SOCIAL_BOARD_MAX_LENGTH,
          fallback.suggestedBoard
        ),
        keywords: normalizeKeywords(parsed.keywords, fallback.keywords),
        copySource: 'gemini',
        model: this.model,
      };
    } catch (error) {
      console.warn('[SOCIAL_POSTS] Gemini copy fallback:', error);
      return fallback;
    }
  }
}
