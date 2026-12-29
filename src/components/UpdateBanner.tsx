import { useRegisterSW } from 'virtual:pwa-register/preact';

/** Ny versjon tas i bruk når jeg trykker, aldri av seg selv. Vises ikke under en økt. */
export function UpdateBanner({ hidden }: { hidden: boolean }) {
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW();
  if (!ready || hidden) return null;
  return (
    <div class="card update" role="status">
      <span>En ny versjon er klar.</span><button onClick={() => updateServiceWorker(true)}>Oppdater</button>
    </div>
  );
}
