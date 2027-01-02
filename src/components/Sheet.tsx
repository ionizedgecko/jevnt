import type { ComponentChildren } from 'preact';
import { Name } from './Name';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon';

/** Panel nederst på skjermen, eller over hele skjermen med `full`. Ligger alltid over tastaturet. Lukkes med tilbakeknappen, Escape eller trykk utenfor. */
export function Sheet({ title, onClose, full, children }: { title: string; full?: boolean; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  // Tastaturet dekker bunnen av siden uten å gjøre den lavere. Arket flyttes opp like mye.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => ref.current?.style.setProperty('--kb', `${view.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`);
    fit();
    view.addEventListener('resize', fit); view.addEventListener('scroll', fit);
    return () => { view.removeEventListener('resize', fit); view.removeEventListener('scroll', fit); };
  }, []);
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
    <dialog ref={ref} class={full ? 'sheet full' : 'sheet'} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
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
