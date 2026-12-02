export const PREVIEW_DESIGN_PATH = '/preview';

export function isPreviewDesignPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  return normalized === PREVIEW_DESIGN_PATH;
}
