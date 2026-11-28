import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_MB, MAX_IMAGES } from '../../utils/constants';

/** Client-side checks before upload (the server checks again). Returns { valid, errors }. */
export function checkFiles(files, existingCount) {
  const valid = [];
  const errors = [];
  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type))
      errors.push(`${file.name}: only JPG, PNG or WebP images are allowed.`);
    else if (file.size > MAX_IMAGE_MB * 1024 * 1024)
      errors.push(`${file.name}: file is larger than ${MAX_IMAGE_MB} MB.`);
    else if (existingCount + valid.length >= MAX_IMAGES)
      errors.push(`${file.name}: a listing can have at most ${MAX_IMAGES} photos.`);
    else valid.push(file);
  }
  return { valid, errors };
}
