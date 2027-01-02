import type { ComponentChildren } from 'preact';
import { Name } from './Name';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon';

/** Panel nederst på skjermen. Lukkes med tilbakeknappen, Escape eller trykk utenfor. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  // Telefonens tilbakeknapp lukker arket. Uten dette kan nettleseren gå til forrige skjerm i stedet.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const nav = (window as { navigation?: EventTarget }).navigation;
    const back = (e: Event) => {
      const n = e as Event & { navigationType: string; userInitiated: boolean }, open = document.querySelectorAll('dialog[open]');
      if (n.navigationType !== 'traverse' || !n.userInitiated || !n.cancelable || n.defaultPrevented || open[open.length - 1] !== ref.current) return;
      n.preventDefault(); close.current();
    };
    nav?.addEventListener('navigate', back);
    return () => nav?.removeEventListener('navigate', back);
  }, []);
  return (
    <dialog ref={ref} class="sheet" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div class="sheet-body">
        <header class="row between">
          <h2><Name>{title}</Name></h2>
          <button class="icon" aria-label="Lukk" onClick={onClose}><Icon name="lukk" /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
