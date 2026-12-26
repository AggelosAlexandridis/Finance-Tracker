import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

interface Options {
  confirmLabel?: string;
  danger?: boolean;
}

type Confirm = (message: string, options?: Options) => Promise<boolean>;

interface Request extends Required<Options> {
  message: string;
  resolve: (ok: boolean) => void;
}

const ConfirmContext = createContext<Confirm>(() => Promise.resolve(false));

export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);

  const confirm = useCallback<Confirm>(
    (message, { confirmLabel = 'OK', danger = false } = {}) =>
      new Promise((resolve) => setRequest({ message, confirmLabel, danger, resolve })),
    [],
  );

  const answer = (ok: boolean) => {
    request?.resolve(ok);
    setRequest(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && <ConfirmDialog {...request} onAnswer={answer} />}
    </ConfirmContext.Provider>
  );
}

function ConfirmDialog({ message, confirmLabel, danger, onAnswer }: Omit<Request, 'resolve'> & { onAnswer: (ok: boolean) => void }) {
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onAnswer(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onAnswer]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onAnswer(false)}>
      <div className="modal card confirm-dialog" role="alertdialog" aria-modal="true" aria-describedby="confirm-message">
        <p id="confirm-message">{message}</p>
        <div className="form-actions">
          <button onClick={() => onAnswer(false)}>Cancel</button>
          <button ref={confirmRef} className={danger ? 'danger-solid' : 'primary'} onClick={() => onAnswer(true)}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
