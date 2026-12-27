import { ImagePlus } from 'lucide-react';

export function CanvasEmptyState({
  onOpenPhoto,
  onOpenSample,
  disabled,
}: {
  onOpenPhoto: () => void;
  onOpenSample: () => void;
  disabled: boolean;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        <ImagePlus size={24} strokeWidth={1.75} />
      </div>
      <h2 className="empty-title">Drop a photo here</h2>
      <button type="button" className="btn-primary" onClick={onOpenPhoto}>
        Open photo
      </button>
      <button type="button" className="btn-secondary" onClick={onOpenSample} disabled={disabled}>
        Try a sample photo
      </button>
      <p className="empty-hint">
        JPEG, PNG, WebP, TIFF or supported RAW. This browser remembers your last photo. Use Close
        photo to clear it.
      </p>
    </div>
  );
}
