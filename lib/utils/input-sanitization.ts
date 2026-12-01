/**
 * Shared input sanitization and validation utilities for plain-text description
 * and customer name fields. Strips/rejects special characters that could
 * conflict with system reserved syntax or injection patterns.
 */

/**
 * Allowed characters for person/customer full names:
 * Latin letters (including Filipino Ñ/ñ), spaces, and periods (e.g. "Ma. Elena", "Juan D. Cruz Jr.").
 */
export const SAFE_NAME_REGEX = /^[a-zA-ZñÑ\s.]+$/;

/**
 * Allowed characters for free-text description, complaint, and reason boxes:
 * Alphanumeric characters (including Filipino Ñ/ñ), whitespace/newlines, commas, and periods.
 * Blocks all special/reserved characters such as < > { } [ ] ; ' " ` \ / | $ % ^ & * = + ~ @ # ! ? _ ( ) : -
 */
export const SAFE_DESCRIPTION_REGEX = /^[a-zA-Z0-9ñÑ\s.,]+$/;

const DISALLOWED_NAME_CHARS_REGEX = /[^a-zA-ZñÑ\s.]/g;
const DISALLOWED_DESCRIPTION_CHARS_REGEX = /[^a-zA-Z0-9ñÑ\s.,]/g;

/**
 * Strips numbers and special characters from a full name input value.
 */
export function sanitizeNameInput(value: string): string {
  return value.replace(DISALLOWED_NAME_CHARS_REGEX, '');
}

/**
 * Strips special characters from a description, complaint, or reason text value.
 */
export function sanitizeDescriptionInput(value: string): string {
  return value.replace(DISALLOWED_DESCRIPTION_CHARS_REGEX, '');
}

/**
 * Returns true if the value contains characters disallowed in a full name field.
 */
export function hasDisallowedNameChars(value: string): boolean {
  return value.length > 0 && !SAFE_NAME_REGEX.test(value);
}

/**
 * Returns true if the value contains characters disallowed in a description field.
 */
export function hasDisallowedDescriptionChars(value: string): boolean {
  return value.length > 0 && !SAFE_DESCRIPTION_REGEX.test(value);
}
