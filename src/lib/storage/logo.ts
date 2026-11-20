import { randomUUID } from "node:crypto";

export const PLATFORM_LOGO_BUCKET = "platform-logos";
export const PLATFORM_LOGO_MAX_BYTES = 2 * 1024 * 1024; // 2 MiB

export const ALLOWED_LOGO_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type AllowedLogoMimeType = (typeof ALLOWED_LOGO_MIME_TYPES)[number];

const MIME_TO_EXTENSION: Record<AllowedLogoMimeType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export interface LogoValidationResult {
  valid: boolean;
  error?: string;
  mimeType?: AllowedLogoMimeType;
  extension?: string;
}

export function isAllowedLogoMimeType(
  mimeType: string,
): mimeType is AllowedLogoMimeType {
  return (ALLOWED_LOGO_MIME_TYPES as readonly string[]).includes(mimeType);
}

/**
 * Validates platform logo uploads on the server before interacting with Supabase Storage.
 * Explicitly rejects SVG and unsupported file types to prevent stored XSS.
 */
export function validateLogoFileMetadata(input: {
  mimeType: string;
  sizeBytes: number;
}): LogoValidationResult {
  const normalizedMime = input.mimeType.trim().toLowerCase();

  if (!isAllowedLogoMimeType(normalizedMime)) {
    return {
      valid: false,
      error:
        "Format logo tidak didukung. Gunakan file PNG, JPG/JPEG, atau WEBP.",
    };
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      valid: false,
      error: "File logo kosong atau tidak valid.",
    };
  }

  if (input.sizeBytes > PLATFORM_LOGO_MAX_BYTES) {
    return {
      valid: false,
      error: "Ukuran file logo melebihi batas maksimum 2 MB.",
    };
  }

  return {
    valid: true,
    mimeType: normalizedMime,
    extension: MIME_TO_EXTENSION[normalizedMime],
  };
}

/**
 * Validates binary magic bytes so a renamed executable/HTML/SVG cannot spoof PNG/JPEG/WEBP.
 */
export function hasValidImageSignature(
  bytes: Uint8Array,
  mimeType: AllowedLogoMimeType,
): boolean {
  if (bytes.length < 12) return false;

  if (mimeType === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  // RIFF....WEBP
  return (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}

/**
 * Generates a controlled storage object path under the `logos/` folder,
 * matching the Supabase Storage RLS policy.
 */
export function buildControlledLogoPath(mimeType: AllowedLogoMimeType): string {
  const ext = MIME_TO_EXTENSION[mimeType];
  return `logos/${randomUUID()}.${ext}`;
}
