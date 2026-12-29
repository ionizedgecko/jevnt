import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon';

/** Panel nederst på skjermen. Lukkes med tilbakeknappen, Escape eller trykk utenfor. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} class="sheet" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div class="sheet-body">
        <header class="row between">
          <h2>{title}</h2>
          <button class="icon" aria-label="Lukk" onClick={onClose}><Icon name="lukk" /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
