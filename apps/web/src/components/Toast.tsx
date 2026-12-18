import { dismissToast, useToast } from '@/state/toast';

export function ToastHost() {
  const t = useToast();
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {t && (
        <div className="toast" key={t.id} data-testid="toast">
          <span>{t.message}</span>
          {t.action && <button type="button" className="toast__action" onClick={() => { t.action!.run(); dismissToast(); }} data-testid="toast-action">{t.action.label}</button>}
          <button type="button" className="toast__close" onClick={dismissToast} aria-label="Dismiss">×</button>
        </div>
      )}
    </div>
  );
}
