/**
 * Utility functions for form and input validation across AWS SBG LJIET
 */

export interface MobileValidationResult {
  isValid: boolean;
  cleanNumber: string;
  error?: string;
}

/**
 * Validates an Indian mobile number according to official telecom specs:
 * 1. Total Length: Exactly 10 digits (excluding country code).
 * 2. Starting Digit: Must begin with digits 6, 7, 8, or 9.
 */
export function validateIndianMobileNumber(input: string): MobileValidationResult {
  if (!input || typeof input !== "string") {
    return {
      isValid: false,
      cleanNumber: "",
      error: "Mobile number is required.",
    };
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return {
      isValid: false,
      cleanNumber: "",
      error: "Mobile number cannot be empty.",
    };
  }

  // Strip common separation characters: spaces, hyphens, dots, parentheses
  let digits = trimmed.replace(/[\s\-\(\)\.]/g, "");

  // Strip international prefixes if provided (+91, 0091, 91 (when 12 digits), or leading 0 (when 11 digits))
  if (digits.startsWith("+91")) {
    digits = digits.slice(3);
  } else if (digits.startsWith("0091")) {
    digits = digits.slice(4);
  } else if (digits.startsWith("91") && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length === 11) {
    digits = digits.slice(1);
  }

  // Check for non-digit characters
  if (!/^\d+$/.test(digits)) {
    return {
      isValid: false,
      cleanNumber: digits,
      error: "Mobile number must contain only numeric digits (0-9).",
    };
  }

  // Total Length check: Exactly 10 digits
  if (digits.length !== 10) {
    return {
      isValid: false,
      cleanNumber: digits,
      error: `Mobile number must be exactly 10 digits (excluding country code). You entered ${digits.length} digits.`,
    };
  }

  // Starting Digit check: Must begin with 6, 7, 8, or 9
  const firstDigit = digits.charAt(0);
  if (!/^[6-9]$/.test(firstDigit)) {
    return {
      isValid: false,
      cleanNumber: digits,
      error: `Mobile number must start with 6, 7, 8, or 9. (${firstDigit} is not allowed).`,
    };
  }

  return {
    isValid: true,
    cleanNumber: digits,
  };
}

export const GENDER_OPTIONS = ["Male", "Female", "Other"] as const;
export type GenderOption = (typeof GENDER_OPTIONS)[number];

export const FOOD_OPTIONS = ["Regular", "Jain"] as const;
export type FoodOption = (typeof FOOD_OPTIONS)[number];

export function isValidGender(value: unknown): value is GenderOption {
  return typeof value === "string" && GENDER_OPTIONS.includes(value as GenderOption);
}

export function isValidFoodOption(value: unknown): value is FoodOption {
  return typeof value === "string" && FOOD_OPTIONS.includes(value as FoodOption);
}
