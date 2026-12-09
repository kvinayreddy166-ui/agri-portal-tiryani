/**
 * Shared document action layer for the whole PWA.
 *
 * Goals:
 * - Downloads must work on desktop, Android Chrome, iOS Safari and installed
 *   PWA (standalone) mode.
 * - Blob/object URLs must live long enough for the browser to start the
 *   download or open the viewer (premature revoke = silent failure on mobile).
 * - `window.open` after an async gap is popup-blocked on mobile, so preview
 *   falls back to a real download when a new tab cannot be opened.
 * - Async failures must surface to the user instead of leaving a dead button.
 */

const REVOKE_DELAY_MS = 60_000;

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

function anchorDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/**
 * Downloads a Blob with a preserved filename.
 *
 * On mobile browsers and installed-PWA mode the `<a download>` blob click is
 * frequently ignored (iOS Safari, Android WebView/PWA), so we prefer the Web
 * Share API with a File — it opens the native share/save sheet where the user
 * can save to Files/Drive/Downloads. Desktop keeps the direct download.
 */
export function downloadBlobFile(blob: Blob, filename: string): void {
  const mobile = isMobileDevice() || isStandalonePwa();
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };

  if (mobile && typeof nav.canShare === 'function' && typeof nav.share === 'function') {
    try {
      const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
      if (nav.canShare({ files: [file] })) {
        nav.share({ files: [file], title: filename }).catch((error: unknown) => {
          // AbortError = user dismissed the share sheet; anything else means
          // share is unusable here, so fall back to the anchor download.
          if ((error as DOMException | undefined)?.name !== 'AbortError') {
            anchorDownload(blob, filename);
          }
        });
        return;
      }
    } catch {
      // Fall through to the anchor download.
    }
  }

  anchorDownload(blob, filename);
}

export type BlobPreviewResult = 'opened' | 'downloaded' | 'failed';

/**
 * Opens a generated Blob (e.g. PDF) for preview.
 *
 * Desktop: opens the blob in a new tab via `window.open` (sync callers only —
 * after an `await`, popup blockers may reject it, so we fall back).
 * Mobile / installed PWA / popup blocked: downloads the file instead — the OS
 * viewer opens it, which is the only reliable "preview" on those platforms.
 */
export function openBlobPreview(blob: Blob, filename: string): BlobPreviewResult {
  if (isMobileDevice() || isStandalonePwa()) {
    try {
      downloadBlobFile(blob, filename);
      return 'downloaded';
    } catch (error) {
      console.error('Blob download fallback failed:', error);
      return 'failed';
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank', 'noopener');
    if (win) {
      window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
      return 'opened';
    }
    // Popup blocked — fall back to a real download.
    URL.revokeObjectURL(url);
    downloadBlobFile(blob, filename);
    return 'downloaded';
  } catch (error) {
    console.error('Blob preview failed, falling back to download:', error);
    try {
      downloadBlobFile(blob, filename);
      return 'downloaded';
    } catch (fallbackError) {
      console.error('Download fallback also failed:', fallbackError);
      return 'failed';
    }
  }
}

/**
 * Opens an external/remote URL in a new tab. Falls back to a same-tab
 * navigation-less anchor click when `window.open` is blocked (mobile/PWA).
 */
export function openExternalUrl(url: string): boolean {
  try {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (win) return true;
  } catch (error) {
    console.warn('window.open blocked:', error);
  }
  try {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch (error) {
    console.error('Anchor fallback failed:', error);
    return false;
  }
}

/** Human-readable message for a failed document action. */
export function documentActionErrorMessage(error: unknown, fallback = 'The document could not be generated. Please check your connection and try again.'): string {
  if (error instanceof Error && error.message) return `${fallback} (${error.message})`;
  return fallback;
}

/**
 * Saves a jsPDF document as a named file. Uses a Blob + programmatic
 * `<a download>` click so it works on desktop, Android Chrome, iOS Safari
 * and installed-PWA mode (where `doc.save()` can silently fail).
 */
export async function savePdfDocument(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  doc: { output: (type?: any) => any },
  fileName: string,
): Promise<Blob> {
  const blob = doc.output('blob') as Blob;
  downloadBlobFile(blob, fileName);
  return blob;
}

/**
 * Saves an XLSX workbook as a named file. Equivalent to `XLSX.writeFile`
 * but routed through the shared blob downloader so it also works on
 * mobile browsers and installed-PWA mode.
 */
export async function saveWorkbookFile(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  XLSX: { write: (workbook: any, options: any) => any },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  workbook: any,
  fileName: string,
): Promise<Blob> {
  const bookType = fileName.toLowerCase().endsWith('.xls') ? 'xls' : 'xlsx';
  const data = XLSX.write(workbook, { bookType, type: 'array' }) as ArrayBuffer | Uint8Array;
  const mime = bookType === 'xls' ? 'application/vnd.ms-excel' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const blob = new Blob([data as unknown as BlobPart], { type: mime });
  downloadBlobFile(blob, fileName);
  return blob;
}

export interface OpenDownloadedFileSource {
  blob?: Blob;
  url?: string;
  filename: string;
  mimeType?: string;
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

export function inferDocumentMimeType(filename: string, explicitMime?: string): string {
  if (explicitMime && explicitMime !== 'application/octet-stream') return explicitMime;
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return EXTENSION_MIME_MAP[ext] || explicitMime || 'application/octet-stream';
}

/**
 * Opens a just-downloaded file (PDF, DOCX, XLSX, XLS, JPG, PNG) across
 * desktop browsers, Android/iOS mobile browsers, and installed PWA mode.
 * Falls back cleanly if direct opening is blocked or unsupported.
 */
export async function openDownloadedFile(source: OpenDownloadedFileSource): Promise<boolean> {
  const mime = inferDocumentMimeType(source.filename, source.mimeType || source.blob?.type);
  const rawBlob = source.blob
    ? (source.blob.type === mime ? source.blob : new Blob([source.blob], { type: mime }))
    : undefined;

  const mobileOrPwa = isMobileDevice() || isStandalonePwa();
  const isBrowserPreviewable = mime === 'application/pdf' || mime.startsWith('image/');

  // Mobile / installed PWA: Web Share API opens the OS app chooser (PDF viewer, Word, Excel, Gallery).
  if (mobileOrPwa && rawBlob) {
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };
    if (typeof nav.canShare === 'function' && typeof nav.share === 'function') {
      try {
        const file = new File([rawBlob], source.filename, { type: mime });
        if (nav.canShare({ files: [file] })) {
          await nav.share({ files: [file], title: source.filename });
          return true;
        }
      } catch (error) {
        if ((error as DOMException | undefined)?.name === 'AbortError') return true;
        // Fall through to URL/download fallback below.
      }
    }
  }

  let createdUrl: string | null = null;
  const targetUrl = rawBlob ? (createdUrl = URL.createObjectURL(rawBlob)) : source.url;
  if (!targetUrl) return false;

  const scheduleRevoke = () => {
    if (createdUrl) {
      const toRevoke = createdUrl;
      window.setTimeout(() => URL.revokeObjectURL(toRevoke), REVOKE_DELAY_MS);
    }
  };

  // Desktop previewable files (PDF, JPG, PNG) or remote authorized URLs: open in new tab.
  if (isBrowserPreviewable || (!rawBlob && source.url)) {
    try {
      const win = window.open(targetUrl, '_blank', 'noopener,noreferrer');
      if (win) {
        scheduleRevoke();
        return true;
      }
    } catch {
      // Fall through to anchor fallback.
    }
  }

  // Fallback for Office files (DOCX/XLSX/XLS) on desktop or when popup is blocked:
  // trigger an anchor click (with download attribute for blobs) so the OS/browser opens/saves it.
  try {
    const link = document.createElement('a');
    link.href = targetUrl;
    if (rawBlob || !isBrowserPreviewable) {
      link.download = source.filename;
    } else {
      link.target = '_blank';
    }
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    scheduleRevoke();
    return true;
  } catch (error) {
    console.error('Failed to open downloaded file:', error);
    if (createdUrl) URL.revokeObjectURL(createdUrl);
    return false;
  }
}

export function createOpenDownloadAction(source: OpenDownloadedFileSource): { label: string; onClick: () => void } {
  return {
    label: 'OPEN',
    onClick: () => {
      void openDownloadedFile(source);
    },
  };
}
