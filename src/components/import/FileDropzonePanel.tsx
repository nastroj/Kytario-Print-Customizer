import React, { useCallback, useRef, useState } from 'react';
import { Button, Spinner } from '@primer/react';
import { UploadIcon } from '@primer/octicons-react';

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
      className={`rounded-lg border border-dashed px-4 py-6 sm:px-6 sm:py-8 text-center transition-colors ${
        isDragging
          ? 'border-[#0969da] bg-[#ddf4ff]/50'
          : 'border-[#d0d7de] bg-[#f6f8fa]/70 hover:bg-[#f6f8fa] hover:border-[#8c959f]'
      }`}
    >
      <div aria-live="polite" className="sr-only">
        {isDragging ? 'Release files to upload them' : ''}
      </div>

      <div className="flex flex-col items-center justify-center">
        <div
          className={`w-10 h-10 rounded-md border flex items-center justify-center mb-3 transition-colors ${
            isDragging
              ? 'bg-[#ddf4ff] border-[#54aeff]/50 text-[#0969da]'
              : 'bg-white border-[#d0d7de] text-[#424a53]'
          }`}
        >
          <UploadIcon size={18} />
        </div>
        <p className="text-sm font-semibold text-[#1f2328] mb-1">
          Upload Kytario .json or export .zip
        </p>
        <p id="dropzone-help" className="text-xs text-[#656d76] mb-4 max-w-sm leading-relaxed">
          Drag and drop single JSON files, multiple song files, or a full ZIP export (max{' '}
          {MAX_UPLOAD_SIZE_BYTES / 1024 / 1024} MB each).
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
