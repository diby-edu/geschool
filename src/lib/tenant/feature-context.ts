import 'server-only';

import { getTenantContext, type TenantContext } from './context';
import { AuthorizationError } from '@/lib/errors';
import { FEATURE_LABELS, featureEnabled, type FeatureCode } from '@/lib/modules/features';

/**
 * Le contexte de l'école pour une ACTION d'un module activable. Les pages d'un
 * module coupé répondent « introuvable » (requireFeature), mais une action
 * s'appelle sans passer par la page : elle doit vérifier elle aussi.
 */
export async function getFeatureContext(slug: string, code: FeatureCode): Promise<TenantContext> {
  const ctx = await getTenantContext(slug);
  if (!featureEnabled(ctx.disabledFeatures, code)) {
    throw new AuthorizationError(`Le module « ${FEATURE_LABELS[code]} » n'est pas activé pour cet établissement.`);
  }
  return ctx;
}
