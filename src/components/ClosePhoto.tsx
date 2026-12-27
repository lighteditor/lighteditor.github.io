import { X } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';

export function ClosePhoto({ mobile = false }: { mobile?: boolean }) {
  const meta = useEditorStore((s) => s.meta);
  const busy = useEditorStore((s) => !!s.loadingText);
  const discard = useEditorStore((s) => s.discardSession);
  if (!meta) return null;
  return (
    <button
      type="button"
      className={mobile ? 'mobile-tab' : 'footer-btn'}
      disabled={busy}
      aria-label="Close photo"
      title="Close photo and clear the saved session"
      onClick={() => {
        if (
          window.confirm(
            'Close this photo and clear its saved session? Unsaved edits will be lost. Your original file and separate library copies will remain.',
          )
        )
          void discard();
      }}
    >
      <X size={18} strokeWidth={1.75} />
      <span className={mobile ? undefined : 'tool-label'}>{mobile ? 'Close' : 'Close photo'}</span>
    </button>
  );
}
