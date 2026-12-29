'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Le mouchard du test complet, côté écran (0174). Présent seulement quand il
 * est allumé (racine de l'application) :
 *  - erreurs JavaScript et promesses rejetées ;
 *  - pages « Erreur » / « introuvable » (événement « mouchard » qu'elles émettent) ;
 *  - pages lentes : chargement ou changement de page de plus de 3 s ;
 *  - bouton « Signaler » : le testeur écrit ce qu'il voit.
 * Tout part vers /api/mouchard, sans jamais gêner la page.
 */

type Kind = 'client_error' | 'page_error' | 'slow' | 'report';
const SLOW_MS = 3000;

function send(kind: Kind, message: string, detail: Record<string, unknown> = {}) {
  try {
    const body = JSON.stringify({
      kind,
      message: message.slice(0, 2000),
      path: location.pathname + location.search,
      detail: { ...detail, viewport: `${innerWidth}x${innerHeight}`, installed: matchMedia('(display-mode: standalone)').matches },
    });
    if (navigator.sendBeacon && kind !== 'report') navigator.sendBeacon('/api/mouchard', new Blob([body], { type: 'application/json' }));
    else void fetch('/api/mouchard', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true });
  } catch {
    // Rien : le mouchard ne doit jamais casser la page.
  }
}

export function Mouchard() {
  const pathname = usePathname();
  const clickAt = useRef<number | null>(null);
  const seen = useRef(new Set<string>());
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);

  // Erreurs à l'écran, une seule fois chacune par page.
  useEffect(() => {
    const once = (key: string, fn: () => void) => {
      if (seen.current.has(key)) return;
      seen.current.add(key);
      fn();
    };
    const onError = (e: ErrorEvent) =>
      once(`e:${e.message}`, () => send('client_error', e.message || 'Erreur à l’écran', { source: e.filename, line: e.lineno, stack: String(e.error?.stack ?? '').slice(0, 1500) }));
    const onReject = (e: PromiseRejectionEvent) => {
      const r = e.reason as { message?: string; stack?: string } | string | undefined;
      const msg = typeof r === 'string' ? r : (r?.message ?? 'Promesse rejetée');
      once(`r:${msg}`, () => send('client_error', msg, { stack: typeof r === 'object' ? String(r?.stack ?? '').slice(0, 1500) : null }));
    };
    const onPage = (e: Event) => {
      const d = (e as CustomEvent<{ kind: 'page_error'; message: string }>).detail;
      if (d?.message) once(`p:${location.pathname}:${d.message}`, () => send('page_error', d.message));
    };
    // Un clic sur un lien interne marque le début d'un changement de page.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="/"]');
      if (a) clickAt.current = performance.now();
    };
    addEventListener('error', onError);
    addEventListener('unhandledrejection', onReject);
    addEventListener('mouchard', onPage);
    addEventListener('click', onClick, true);
    // Premier chargement de la page.
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.duration > SLOW_MS) send('slow', `Chargement en ${(nav.duration / 1000).toFixed(1)} s`, { ms: Math.round(nav.duration), type: 'chargement' });
    return () => {
      removeEventListener('error', onError);
      removeEventListener('unhandledrejection', onReject);
      removeEventListener('mouchard', onPage);
      removeEventListener('click', onClick, true);
    };
  }, []);

  // Changement de page : du clic à l'affichage de la nouvelle page.
  useEffect(() => {
    const t0 = clickAt.current;
    clickAt.current = null;
    if (t0 === null) return;
    const ms = performance.now() - t0;
    if (ms > SLOW_MS) send('slow', `Page ouverte en ${(ms / 1000).toFixed(1)} s`, { ms: Math.round(ms), type: 'navigation' });
  }, [pathname]);

  async function report() {
    if (!text.trim()) return;
    send('report', text.trim());
    setSent(true);
    setText('');
    setTimeout(() => {
      setSent(false);
      setOpen(false);
    }, 1800);
  }

  return (
    <div
      style={{
        position: 'fixed',
        left: 'calc(10px + env(safe-area-inset-left, 0px))',
        bottom: 'calc(78px + env(safe-area-inset-bottom, 0px))',
        zIndex: 60,
        fontFamily: 'inherit',
      }}
    >
      {open ? (
        <div
          role="dialog"
          aria-label="Signaler un problème"
          style={{ width: 'min(320px, calc(100vw - 20px))', background: 'var(--surface, #fff)', color: 'var(--foreground, #111)', border: '2px solid #e8661a', borderRadius: 14, padding: 12, boxShadow: '0 10px 30px rgba(0,0,0,.2)' }}
        >
          <p style={{ margin: '0 0 6px', fontWeight: 800, fontSize: 14 }}>Signaler un problème</p>
          {sent ? (
            <p style={{ margin: 0, fontSize: 13, color: '#0b7a52', fontWeight: 700 }}>Envoyé à Claude, avec cette page et l’heure.</p>
          ) : (
            <>
              <textarea
                id="mouchard-texte"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Ce qui ne va pas sur cette page…"
                rows={4}
                style={{ width: '100%', fontSize: 14, padding: 8, borderRadius: 10, border: '1px solid #ccc', background: 'transparent', color: 'inherit', resize: 'vertical' }}
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 8, justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setOpen(false)} style={{ fontSize: 13, padding: '6px 12px', borderRadius: 10, border: '1px solid #ccc', background: 'transparent', color: 'inherit' }}>
                  Fermer
                </button>
                <button type="button" onClick={report} disabled={!text.trim()} style={{ fontSize: 13, fontWeight: 800, padding: '6px 12px', borderRadius: 10, border: 0, background: '#e8661a', color: '#fff', opacity: text.trim() ? 1 : 0.5 }}>
                  Envoyer
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Signaler un problème"
          style={{ fontSize: 12, fontWeight: 800, padding: '7px 12px', borderRadius: 99, border: 0, background: '#e8661a', color: '#fff', boxShadow: '0 4px 14px rgba(0,0,0,.2)' }}
        >
          🐞 Signaler
        </button>
      )}
    </div>
  );
}
