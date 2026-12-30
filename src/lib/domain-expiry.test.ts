import { describe, expect, it, vi } from 'vitest';
import { candidates, domainDaysLeft } from './domain-expiry';

describe('fin du nom de domaine', () => {
  it('cherche le domaine acheté, pas le sous-domaine, et ignore une adresse locale', () => {
    expect(candidates('ecole.exemple.site')).toEqual(['exemple.site', 'ecole.exemple.site']);
    expect(candidates('app.exemple.co.ci')).toEqual(['co.ci', 'exemple.co.ci']);
    expect(candidates('127.0.0.1')).toEqual([]);
  });

  it('compte les jours et ne relit le registre qu’une fois par demi-journée', async () => {
    const now = Date.parse('2026-12-29T00:00:00Z');
    const get = vi.fn(async () => new Response(JSON.stringify({ events: [{ eventAction: 'expiration', eventDate: '2027-01-08T00:00:00Z' }] })));
    expect(await domainDaysLeft('https://ecole.exemple.site', now, get as unknown as typeof fetch)).toBe(10);
    expect(await domainDaysLeft('https://ecole.exemple.site', now + 3_600_000, get as unknown as typeof fetch)).toBeCloseTo(9.96, 1);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('reste muet si le registre ne répond pas', async () => {
    const get = vi.fn(async () => { throw new Error('panne'); });
    expect(await domainDaysLeft('https://autre.exemple.site', Date.now(), get as unknown as typeof fetch)).toBeNull();
  });
});
