import { FileText, UploadCloud, X } from "lucide-react";
import { useRef, useState } from "react";

interface DropzoneProps {
  file: File | null;
  hasError: boolean;
  disabled: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// States: idle · drag-over · file selected (name, size, remove) · error (red-ish edge via prop)
export default function Dropzone({ file, hasError, disabled, onFile, onRemove }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const openPicker = () => {
    if (!disabled) inputRef.current?.click();
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="sr-only"
        aria-label="Upload your resume PDF"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onFile(picked);
          e.target.value = ""; // allow re-selecting the same file
        }}
      />

      {!file ? (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          aria-label="Drop your resume PDF here, or press Enter to browse files"
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            dragDepth.current += 1;
            setDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            dragDepth.current -= 1;
            if (dragDepth.current <= 0) setDragging(false);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            dragDepth.current = 0;
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) onFile(dropped);
          }}
          className={`group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-8 text-center transition-all duration-300 ${
            dragging
              ? "border-ice bg-cobalt/15 scale-[1.01]"
              : hasError
                ? "border-tangerine bg-tangerine/10 hover:border-paper/70"
                : "border-paper/30 bg-panel/70 hover:border-ice hover:bg-panel"
          }`}
        >
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors duration-300 ${
              dragging ? "border-cobalt bg-cobalt text-paper" : "border-line-dark bg-night text-ice"
            }`}
          >
            <UploadCloud className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          </span>
          <span className="text-base font-medium text-paper">
            {dragging ? "Drop it here" : "Drag your resume PDF here"}
          </span>
          <span className="text-sm text-paper/55">
            or{" "}
            <span className="font-semibold text-ice underline underline-offset-4">browse files</span>
            <span className="mt-1 block font-mono text-[11px] tracking-wide text-paper/45 uppercase">
              PDF · up to 5 MB
            </span>
          </span>
        </div>
      ) : (
        <div
          className={`flex items-center gap-4 rounded-lg border px-5 py-4 transition-colors duration-300 ${
            hasError ? "border-tangerine bg-tangerine/10" : "border-paper/25 bg-panel"
          }`}
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-paper text-ink">
            <FileText className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          </span>
          <div className="min-w-0 flex-1 text-left">
            <p className="truncate text-base font-medium text-paper" title={file.name}>
              {file.name}
            </p>
            <p className="font-mono text-[11px] tracking-wide text-paper/50 uppercase">
              {formatSize(file.size)} · PDF
            </p>
          </div>
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label={`Remove ${file.name}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-dark text-paper/70 transition-colors hover:border-paper hover:text-paper disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
