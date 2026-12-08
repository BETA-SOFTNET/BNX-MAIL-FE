/**
 * BNX Mail email domain validation utility.
 * Restricts account addition to valid @bnxmail.com email addresses.
 */

export const BNX_DOMAIN_ERROR_MESSAGE =
  "Only BNX Mail email addresses (@bnxmail.com) are allowed. External email accounts are not supported.";

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

/**
 * Validates that an email address is non-empty, well-formed,
 * and belongs to the @bnxmail.com domain (case-insensitive, trimmed).
 *
 * @param {string} rawEmail
 * @returns {{ isValid: boolean, normalizedEmail: string, error: string }}
 */
export const validateBnxMailAddress = (rawEmail) => {
  const trimmed = typeof rawEmail === "string" ? rawEmail.trim() : "";

  if (!trimmed) {
    return {
      isValid: false,
      normalizedEmail: "",
      error: "Email address is required.",
    };
  }

  if (!STRICT_EMAIL_REGEX.test(trimmed)) {
    return {
      isValid: false,
      normalizedEmail: "",
      error: BNX_DOMAIN_ERROR_MESSAGE,
    };
  }

  if (!trimmed.toLowerCase().endsWith("@bnxmail.com")) {
    return {
      isValid: false,
      normalizedEmail: "",
      error: BNX_DOMAIN_ERROR_MESSAGE,
    };
  }

  return {
    isValid: true,
    normalizedEmail: trimmed.toLowerCase(),
    error: "",
  };
};
