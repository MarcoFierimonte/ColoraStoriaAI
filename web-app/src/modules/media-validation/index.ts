import { BrowserPhotoValidator } from './implementations/browserPhotoValidator.ts';
import type {
  MediaValidator,
  PhotoValidationResult,
} from './mediaValidation.interface.ts';

export type {
  MediaValidator,
  PhotoValidationResult,
  RejectedPhoto,
  ValidatedPhoto,
} from './mediaValidation.interface.ts';
export {
  BrowserPhotoValidator,
  HEIC_UNSUPPORTED_MESSAGE,
  resolvePhotoUploadMimeType,
  type ImageDimensionsLoader,
} from './implementations/browserPhotoValidator.ts';

export const mediaValidator: MediaValidator = new BrowserPhotoValidator();

export function validateSinglePhotoFile(
  file: File
): Promise<PhotoValidationResult> {
  return mediaValidator.validateSinglePhoto(file);
}
