import React, { useCallback, useRef, useState } from 'react';
import { Button, Spinner } from '@primer/react';
import {
  UploadIcon,
  BookIcon,
  FileZipIcon,
  FileIcon,
} from '@primer/octicons-react';

/** Maximum accepted file size (25 MB) — larger files are rejected with a clear message. */
export const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024;

const ACCEPTED_EXTENSIONS = ['.json', '.zip'];
const ACCEPTED_MIME_TYPES = [
  'application/json',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
];

export interface FileValidationError {
  fileName: string;
  reason: string;
}

/** Validate a list of uploaded files (type + size). Returns per-file errors. */
export function validateUploadFiles(files: File[]): FileValidationError[] {
  const errors: FileValidationError[] = [];
  for (const file of files) {
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
    const typeOk = ACCEPTED_EXTENSIONS.includes(ext) || ACCEPTED_MIME_TYPES.includes(file.type);
    if (!typeOk) {
      errors.push({
        fileName: file.name,
        reason: 'Unsupported file type. Only .json and .zip files are accepted.',
      });
      continue;
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      errors.push({
        fileName: file.name,
        reason: `File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum size is ${MAX_UPLOAD_SIZE_BYTES / 1024 / 1024} MB.`,
      });
    }
    if (file.size === 0) {
      errors.push({ fileName: file.name, reason: 'File is empty.' });
    }
  }
  return errors;
}

interface FileDropzonePanelProps {
  /** Called with the list of files that passed validation. */
  onFilesAccepted: (files: File[]) => void;
  /** Called when one or more files fail validation. */
  onValidationErrors?: (errors: FileValidationError[]) => void;
  isProcessing: boolean;
}

/**
 * GitHub Primer Drag & drop / browse panel for Kytario JSON and ZIP exports.
 */
export function FileDropzonePanel({
  onFilesAccepted,
  onValidationErrors,
  isProcessing,
}: FileDropzonePanelProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  const acceptFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      const errors = validateUploadFiles(files);
      if (errors.length > 0) {
        onValidationErrors?.(errors);
      }
      const validFiles = files.filter((f) => !errors.some((e) => e.fileName === f.name));
      if (validFiles.length > 0) {
        onFilesAccepted(validFiles);
      }
    },
    [onFilesAccepted, onValidationErrors],
  );

  const handleDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragging(false);
      if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
      acceptFiles(e.dataTransfer.files);
    },
    [acceptFiles],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!e.target.files || e.target.files.length === 0) return;
      acceptFiles(e.target.files);
      e.target.value = '';
    },
    [acceptFiles],
  );

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative overflow-hidden border-2 border-dashed rounded-xl p-8 sm:p-10 text-center transition-all duration-200 ${
        isDragging
          ? 'border-[#0969da] bg-[#ddf4ff]/60 shadow-sm'
          : 'border-[#d0d7de] hover:border-[#0969da] bg-[#f6f8fa]'
      }`}
    >
      <div aria-live="polite" className="sr-only">
        {isDragging ? 'Release files to upload them' : ''}
      </div>

      {/* Subtle decorative icons */}
      <div
        aria-hidden="true"
        className={`absolute top-5 left-6 text-[#656d76]/20 transition-transform duration-300 ${isDragging ? 'scale-110 -translate-y-1' : ''}`}
      >
        <BookIcon size={36} />
      </div>
      <div
        aria-hidden="true"
        className={`absolute bottom-6 right-6 text-[#656d76]/20 transition-transform duration-300 ${isDragging ? 'scale-110 translate-y-1' : ''}`}
      >
        <FileZipIcon size={42} />
      </div>
      <div
        aria-hidden="true"
        className="absolute top-1/2 right-10 text-[#656d76]/15"
      >
        <FileIcon size={30} />
      </div>

      <div className="relative z-10 flex flex-col items-center justify-center">
        <div
          className={`w-14 h-14 rounded-xl border flex items-center justify-center mb-4 transition-colors ${
            isDragging
              ? 'bg-[#ddf4ff] border-[#54aeff]/40 text-[#0969da]'
              : 'bg-white border-[#d0d7de] text-[#0969da]'
          }`}
        >
          <UploadIcon size={24} />
        </div>
        <p className="text-base font-semibold text-[#1f2328] mb-1">
          Drag and drop your Kytario .json or export .zip here
        </p>
        <p id="dropzone-help" className="text-xs sm:text-sm text-[#656d76] mb-5 max-w-sm">
          Supports single JSON, multiple song files, or full Kytario export ZIP archives (max{' '}
          {MAX_UPLOAD_SIZE_BYTES / 1024 / 1024} MB each)
        </p>

        <input
          ref={inputRef}
          type="file"
          accept=".json,.zip,application/json,application/zip,application/x-zip-compressed,text/plain"
          multiple
          disabled={isProcessing}
          onChange={handleChange}
          aria-describedby="dropzone-help"
          className="hidden"
        />

        <Button
          type="button"
          variant="primary"
          size="medium"
          disabled={isProcessing}
          leadingVisual={isProcessing ? () => <Spinner size="small" /> : () => <UploadIcon size={16} />}
          onClick={() => inputRef.current?.click()}
        >
          {isProcessing ? 'Reading & Processing...' : 'Browse File(s)'}
        </Button>
      </div>
    </div>
  );
}
