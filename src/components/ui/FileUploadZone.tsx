import React, { useRef, useState } from 'react';
import { AlertCircle, FileUp, X } from 'lucide-react';

interface FileUploadZoneProps {
  id: string;
  label: string;
  accept: string;
  maxSizeMb: number;
  helperText: string;
  file: File | null;
  onFileSelect: (file: File | null) => void;
  uploadProgress?: number | null;
}

export function FileUploadZone({
  id,
  label,
  accept,
  maxSizeMb,
  helperText,
  file,
  onFileSelect,
  uploadProgress,
}: FileUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const validateAndSet = (picked: File | null) => {
    setLocalError(null);
    if (!picked) {
      onFileSelect(null);
      return;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    if (picked.size > maxBytes) {
      setLocalError(`File exceeds the ${maxSizeMb} MB limit (${(picked.size / 1024 / 1024).toFixed(1)} MB).`);
      return;
    }

    const allowedExts = accept
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.startsWith('.'));

    if (allowedExts.length > 0) {
      const lowerName = picked.name.toLowerCase();
      if (!allowedExts.some((ext) => lowerName.endsWith(ext))) {
        setLocalError(`Unsupported file format. Allowed: ${allowedExts.join(', ')}`);
        return;
      }
    }

    onFileSelect(picked);
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-[#303030] block">
        {label}
      </label>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          validateAndSet(e.dataTransfer.files?.[0] ?? null);
        }}
        className={`rounded-xl border border-dashed p-4 transition-colors ${
          dragging
            ? 'border-[#E78733] bg-[#F8DFCA]/45'
            : 'border-[#D5C6AE] bg-[#FDF9F2] hover:border-[#C96B25]'
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(e) => validateAndSet(e.target.files?.[0] ?? null)}
        />

        {!file ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full py-3 flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-xl bg-[#F8DFCA]/70 text-[#C96B25] flex items-center justify-center">
              <FileUp className="w-5 h-5" />
            </span>
            <span className="text-sm font-semibold text-[#303030]">
              Click to choose a file or drag and drop
            </span>
            <span className="text-xs text-[#6B6358]">
              {helperText} · Max {maxSizeMb} MB
            </span>
          </button>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#303030] truncate">{file.name}</p>
              <p className="text-xs text-[#6B6358] tabular-nums">
                {(file.size / 1024 / 1024).toFixed(2)} MB · Ready to upload
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (inputRef.current) inputRef.current.value = '';
                validateAndSet(null);
              }}
              aria-label="Remove selected file"
              className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#6B6358] hover:text-[#303030] hover:bg-[#EFE6D8] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {typeof uploadProgress === 'number' && uploadProgress > 0 && (
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#6B6358] tabular-nums">
              <span>Uploading to Supabase Storage...</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#EFE6D8] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#E78733] transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {localError && (
        <p className="text-xs text-[#A6352B] flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{localError}</span>
        </p>
      )}
    </div>
  );
}
