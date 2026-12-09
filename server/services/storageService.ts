import crypto from 'crypto';
import path from 'path';
import { getSupabaseAdmin } from '../config/supabase.ts';

export type StorageBucketName =
  | 'academic-materials'
  | 'recorded-lectures'
  | 'pyq-papers'
  | 'admission-docs'
  | 'student-submissions';

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function sanitizeStorageFileName(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const base = path
    .basename(originalName, path.extname(originalName))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
  return `${base || 'file'}${ext}`;
}

export async function uploadToSupabaseStorage(params: {
  bucket: StorageBucketName;
  folder: string;
  originalName: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<{ storagePath: string; checksum: string }> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error('Supabase Storage is not configured.');
  }

  const safeName = sanitizeStorageFileName(params.originalName);
  const safeFolder = params.folder.replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '');
  const storagePath = `${safeFolder ? `${safeFolder}/` : ''}${crypto.randomUUID()}_${safeName}`;
  const checksum = computeSha256(params.buffer);

  const { error } = await admin.storage
    .from(params.bucket)
    .upload(storagePath, params.buffer, {
      contentType: params.mimeType || 'application/octet-stream',
      upsert: false,
    });

  if (error) {
    throw new Error(`Supabase Storage upload failed (${params.bucket}): ${error.message}`);
  }

  return { storagePath, checksum };
}

export async function deleteFromSupabaseStorage(
  bucket: string,
  storagePath: string
): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error('Supabase Storage is not configured.');
  }
  if (!bucket || !storagePath) {
    throw new Error('Supabase Storage bucket and path are required for deletion.');
  }

  const { error } = await admin.storage.from(bucket).remove([storagePath]);
  if (error) {
    throw new Error(`Supabase Storage deletion failed (${bucket}): ${error.message}`);
  }
}

export async function createSignedStorageUrl(
  bucket: string,
  storagePath: string,
  expiresInSec = 600
): Promise<string> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error('Supabase Storage is not configured.');
  }
  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUrl(storagePath, expiresInSec);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Unable to create signed download URL.');
  }
  return data.signedUrl;
}

export async function downloadFromSupabaseStorage(
  bucket: string,
  storagePath: string
): Promise<Buffer> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error('Supabase Storage is not configured.');
  }
  const { data, error } = await admin.storage.from(bucket).download(storagePath);
  if (error || !data) {
    throw new Error(error?.message || 'Failed to download file from Supabase Storage.');
  }
  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
