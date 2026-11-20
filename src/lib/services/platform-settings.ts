import "server-only";

import {
  getPublicAppConfig,
  isSupabasePrivilegedConfigured,
} from "@/lib/config/env";
import { auditLogService } from "@/lib/services/foundation";
import {
  PLATFORM_LOGO_BUCKET,
  buildControlledLogoPath,
  hasValidImageSignature,
  validateLogoFileMetadata,
} from "@/lib/storage/logo";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";

export interface PlatformBranding {
  platformName: string;
  logoPath: string | null;
  logoUrl: string | null;
  updatedAt: string | null;
}

export function buildPublicLogoUrl(logoPath: string | null): string | null {
  if (!logoPath) return null;
  const { supabaseUrl } = getPublicAppConfig();
  if (!supabaseUrl) return null;
  const cleanRoot = supabaseUrl.replace(/\/+$/, "");
  return `${cleanRoot}/storage/v1/object/public/${PLATFORM_LOGO_BUCKET}/${logoPath}`;
}

/**
 * Reads platform branding from `public.platform_settings` (singleton id = 1).
 * Safely falls back to app env defaults if Supabase is not configured yet.
 */
export async function getPlatformBranding(): Promise<PlatformBranding> {
  const { appName } = getPublicAppConfig();

  if (!isSupabasePrivilegedConfigured()) {
    return {
      platformName: appName,
      logoPath: null,
      logoUrl: null,
      updatedAt: null,
    };
  }

  try {
    const supabase = createSupabasePrivilegedClient();
    const { data, error } = await supabase
      .from("platform_settings")
      .select("platform_name, logo_path, updated_at")
      .eq("id", 1)
      .maybeSingle();

    if (error || !data) {
      return {
        platformName: appName,
        logoPath: null,
        logoUrl: null,
        updatedAt: null,
      };
    }

    return {
      platformName: data.platform_name,
      logoPath: data.logo_path,
      logoUrl: buildPublicLogoUrl(data.logo_path),
      updatedAt: data.updated_at,
    };
  } catch {
    return {
      platformName: appName,
      logoPath: null,
      logoUrl: null,
      updatedAt: null,
    };
  }
}

export async function updatePlatformName(params: {
  platformName: string;
  adminId: string;
}): Promise<PlatformBranding> {
  const supabase = createSupabasePrivilegedClient();
  const trimmed = params.platformName.trim();

  const { data, error } = await supabase
    .from("platform_settings")
    .upsert(
      {
        id: 1,
        platform_name: trimmed,
      },
      { onConflict: "id" },
    )
    .select("platform_name, logo_path, updated_at")
    .single();

  if (error || !data) {
    throw new Error(
      `Gagal memperbarui nama platform: ${error?.message ?? "Unknown error"}`,
    );
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "platform_settings.name_updated",
    entityType: "platform_settings",
    metadata: { platform_name: trimmed },
  });

  return {
    platformName: data.platform_name,
    logoPath: data.logo_path,
    logoUrl: buildPublicLogoUrl(data.logo_path),
    updatedAt: data.updated_at,
  };
}

export async function uploadPlatformLogo(params: {
  file: File;
  adminId: string;
}): Promise<PlatformBranding> {
  const validation = validateLogoFileMetadata({
    mimeType: params.file.type,
    sizeBytes: params.file.size,
  });

  if (!validation.valid || !validation.mimeType) {
    throw new Error(validation.error ?? "File logo tidak valid.");
  }

  const arrayBuffer = await params.file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  if (!hasValidImageSignature(bytes, validation.mimeType)) {
    throw new Error(
      "Isi file tidak cocok dengan format gambar yang diizinkan (PNG, JPG, WEBP).",
    );
  }

  const supabase = createSupabasePrivilegedClient();

  const { data: current } = await supabase
    .from("platform_settings")
    .select("platform_name, logo_path")
    .eq("id", 1)
    .maybeSingle();

  const newPath = buildControlledLogoPath(validation.mimeType);

  const { error: uploadError } = await supabase.storage
    .from(PLATFORM_LOGO_BUCKET)
    .upload(newPath, bytes, {
      contentType: validation.mimeType,
      upsert: false,
      cacheControl: "3600",
    });

  if (uploadError) {
    throw new Error(`Gagal mengunggah logo ke Storage: ${uploadError.message}`);
  }

  const { data: updated, error: updateError } = await supabase
    .from("platform_settings")
    .update({ logo_path: newPath })
    .eq("id", 1)
    .select("platform_name, logo_path, updated_at")
    .single();

  if (updateError || !updated) {
    // Rollback orphaned upload if DB update failed.
    await supabase.storage.from(PLATFORM_LOGO_BUCKET).remove([newPath]);
    throw new Error(
      `Gagal menyimpan path logo: ${updateError?.message ?? "Unknown error"}`,
    );
  }

  // Safely clean up previous logo file after DB update succeeded.
  if (current?.logo_path && current.logo_path !== newPath) {
    await supabase.storage
      .from(PLATFORM_LOGO_BUCKET)
      .remove([current.logo_path]);
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "platform_settings.logo_updated",
    entityType: "platform_settings",
    metadata: {
      logo_path: newPath,
      mime_type: validation.mimeType,
      size_bytes: params.file.size,
    },
  });

  return {
    platformName: updated.platform_name,
    logoPath: updated.logo_path,
    logoUrl: buildPublicLogoUrl(updated.logo_path),
    updatedAt: updated.updated_at,
  };
}

export async function deletePlatformLogo(params: {
  adminId: string;
}): Promise<PlatformBranding> {
  const supabase = createSupabasePrivilegedClient();

  const { data: current } = await supabase
    .from("platform_settings")
    .select("logo_path")
    .eq("id", 1)
    .maybeSingle();

  const { data: updated, error: updateError } = await supabase
    .from("platform_settings")
    .update({ logo_path: null })
    .eq("id", 1)
    .select("platform_name, logo_path, updated_at")
    .single();

  if (updateError || !updated) {
    throw new Error(
      `Gagal menghapus referensi logo: ${updateError?.message ?? "Unknown error"}`,
    );
  }

  if (current?.logo_path) {
    await supabase.storage
      .from(PLATFORM_LOGO_BUCKET)
      .remove([current.logo_path]);
  }

  await auditLogService.record({
    adminId: params.adminId,
    action: "platform_settings.logo_deleted",
    entityType: "platform_settings",
    metadata: { previous_logo_path: current?.logo_path ?? null },
  });

  return {
    platformName: updated.platform_name,
    logoPath: null,
    logoUrl: null,
    updatedAt: updated.updated_at,
  };
}
