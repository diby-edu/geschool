/**
 * Adresse IP de l'appelant. Notre nginx écrit X-Real-IP lui-même ; il AJOUTE en
 * revanche la vraie adresse à la fin de X-Forwarded-For, dont le début vient du
 * visiteur et peut donc être inventé pour contourner une limite.
 */
export function clientIp(h: { get(name: string): string | null }): string | null {
  return h.get('x-real-ip')?.trim() || h.get('x-forwarded-for')?.split(',').at(-1)?.trim() || null;
}
