export const ACCEPTED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

export type AcceptedImageMimeType = (typeof ACCEPTED_IMAGE_MIME_TYPES)[number];

export const ACCEPTED_IMAGE_EXTENSIONS_LABEL = 'JPG, PNG, WebP o AVIF';

export const MAX_UPLOAD_FILE_SIZE_MB = 12;
export const MAX_UPLOAD_FILE_BYTES = MAX_UPLOAD_FILE_SIZE_MB * 1024 * 1024;

export const MIN_PHOTO_DIMENSION_PX = 400;
export const RECOMMENDED_PHOTO_MIN_DIMENSION_PX = 700;
export const MAX_PHOTO_DIMENSION_PX = 16000;
export const AI_INPUT_MAX_DIMENSION_PX = 1280;

export const MIN_BOOK_PHOTOS = 10;
export const MAX_BOOK_PHOTOS = 15;
// Complete coloring book = up to 15 interior photo pages + 1 custom cover page
export const PROJECTED_BOOK_PAGES = 16;

export const COVER_TITLE_MAX_LENGTH = 40;
export const ORDER_PRICE_EUR = 19;
export const ORDER_ESTIMATED_DELIVERY = '15–30 minuti';
export const SUPPORT_EMAIL = 'support.monkeyteam@gmail.com';

export const ALLOWED_THEME_IDS = [
  'pirati',
  'unicorni',
  'draghi',
  'spazio',
  'dinosauri',
  'principessa',
] as const;

export type ThemeId = (typeof ALLOWED_THEME_IDS)[number];

export function isAllowedThemeId(value: string): value is ThemeId {
  return (ALLOWED_THEME_IDS as readonly string[]).includes(value);
}

export const SUPPORTED_PROVIDER_IDS = ['gemini', 'openai'] as const;

export type ProviderId = (typeof SUPPORTED_PROVIDER_IDS)[number];

export const ALLOWED_COLORING_MODES = ['fedele', 'creativa'] as const;

export type ColoringStyleMode = (typeof ALLOWED_COLORING_MODES)[number];

export const DEFAULT_COLORING_MODE: ColoringStyleMode = 'fedele';

export function isColoringStyleMode(value: string): value is ColoringStyleMode {
  return (ALLOWED_COLORING_MODES as readonly string[]).includes(value);
}

export const ALLOWED_AGE_GROUPS = ['1-2', '3-4', '5-7', '8+'] as const;

export type ColoringAgeGroup = (typeof ALLOWED_AGE_GROUPS)[number];

export const DEFAULT_AGE_GROUP: ColoringAgeGroup = '3-4';

export function isColoringAgeGroup(value: string): value is ColoringAgeGroup {
  return (ALLOWED_AGE_GROUPS as readonly string[]).includes(value);
}

export const PRINT_PDF_LAYOUTS = ['1-up', '2-up', '4-up'] as const;

export type PrintPdfLayout = (typeof PRINT_PDF_LAYOUTS)[number];

export function isPrintPdfLayout(value: string): value is PrintPdfLayout {
  return (PRINT_PDF_LAYOUTS as readonly string[]).includes(value);
}

export const DEFAULT_FREE_BOOK_TARGET_PAGES = 4;
export const MAX_FREE_BOOK_PAGES = 8;
export const FREE_BOOK_ACCENT_TONES = [
  'yellow',
  'mint',
  'pink',
  'lavender',
  'sky',
] as const;

export type FreeBookAccentTone = (typeof FREE_BOOK_ACCENT_TONES)[number];

export function isFreeBookAccentTone(
  value: string
): value is FreeBookAccentTone {
  return (FREE_BOOK_ACCENT_TONES as readonly string[]).includes(value);
}

export const LANDING_EXAMPLE_CATEGORIES = [
  'Animali',
  'Giocattoli',
  'Paesaggi',
  'Persone',
] as const;

export type LandingExampleCategory =
  (typeof LANDING_EXAMPLE_CATEGORIES)[number];

export const MAX_LANDING_EXAMPLES = 24;

export function isLandingExampleCategory(
  value: string
): value is LandingExampleCategory {
  return (LANDING_EXAMPLE_CATEGORIES as readonly string[]).includes(value);
}

export const FEEDBACK_MIN_RATING = 1;
export const FEEDBACK_MAX_RATING = 5;
export const FEEDBACK_COMMENT_MAX_LENGTH = 1000;
export const FEEDBACK_GENERAL_MAX_LENGTH = 1500;
export const FEEDBACK_ADMIN_DEFAULT_LIMIT = 200;
export const FEEDBACK_ADMIN_MAX_LIMIT = 500;

export const FEEDBACK_SOURCES = ['post_generation', 'landing_generic'] as const;

export type FeedbackSource = (typeof FEEDBACK_SOURCES)[number];

export function isFeedbackSource(value: string): value is FeedbackSource {
  return (FEEDBACK_SOURCES as readonly string[]).includes(value);
}

export const SOCIAL_POST_CHANNELS = ['pinterest'] as const;

export type SocialPostChannel = (typeof SOCIAL_POST_CHANNELS)[number];

export function isSocialPostChannel(value: string): value is SocialPostChannel {
  return (SOCIAL_POST_CHANNELS as readonly string[]).includes(value);
}

export const SOCIAL_POST_KINDS = ['before_after', 'free_drawing'] as const;

export type SocialPostKind = (typeof SOCIAL_POST_KINDS)[number];

export function isSocialPostKind(value: string): value is SocialPostKind {
  return (SOCIAL_POST_KINDS as readonly string[]).includes(value);
}

export const SOCIAL_POST_STATUSES = ['draft', 'ready', 'published'] as const;

export type SocialPostStatus = (typeof SOCIAL_POST_STATUSES)[number];

export function isSocialPostStatus(value: string): value is SocialPostStatus {
  return (SOCIAL_POST_STATUSES as readonly string[]).includes(value);
}

export const SOCIAL_POST_SOURCE_KINDS = [
  'landing_example',
  'free_book_page',
  'ready_drawing',
  'custom_upload',
] as const;

export type SocialPostSourceKind = (typeof SOCIAL_POST_SOURCE_KINDS)[number];

export function isSocialPostSourceKind(
  value: string
): value is SocialPostSourceKind {
  return (SOCIAL_POST_SOURCE_KINDS as readonly string[]).includes(value);
}

export const PINTEREST_PIN_WIDTH = 1000;
export const PINTEREST_PIN_HEIGHT = 1500;
export const PINTEREST_CREATE_PIN_URL =
  'https://www.pinterest.com/pin-creation-tool/';

export const PINTEREST_SEO_BOARDS = [
  'Disegni da colorare gratis A4 (PDF)',
  'Foto trasformate in disegni da colorare',
  'Disegni animali da colorare (cani e gatti)',
  'Attività creative per bambini 2-8 anni',
] as const;

export const SOCIAL_OVERLAY_HEADLINE_MAX_LENGTH = 60;
export const SOCIAL_SEO_TITLE_MAX_LENGTH = 100;
export const SOCIAL_SEO_DESCRIPTION_MAX_LENGTH = 500;
export const SOCIAL_BOARD_MAX_LENGTH = 100;
export const SOCIAL_URL_MAX_LENGTH = 300;
export const SOCIAL_NOTES_MAX_LENGTH = 300;
