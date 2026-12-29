import type { AppreciationInput } from './types';

/**
 * Ce qui part chez le fournisseur d'IA. Le nom de l'élève n'y est JAMAIS : le
 * type l'exclut et la copie est faite champ par champ, pour qu'un champ ajouté
 * plus tard à AppreciationInput ne parte pas sans qu'on l'ait décidé.
 */
export type AiPayload = Omit<AppreciationInput, 'studentName'>;

export function toAiPayload(i: AppreciationInput): AiPayload {
  return {
    generalAverage: i.generalAverage,
    classAverage: i.classAverage,
    rank: i.rank,
    classSize: i.classSize,
    passingScore: i.passingScore,
    absences: i.absences,
    lateness: i.lateness,
    subjects: i.subjects.map((s) => ({ name: s.name, average: s.average, classAverage: s.classAverage })),
  };
}

export const APPRECIATION_SYSTEM =
  "Tu es un professeur principal en Côte d'Ivoire. Rédige une appréciation de bulletin en français, " +
  'bienveillante, concise (2 à 4 phrases), factuelle, sans donnée non fournie. ' +
  "Ne mentionne que les éléments présents dans les données. Le nom de l'élève n'est pas fourni : " +
  "n'en invente pas et n'utilise ni prénom ni emplacement à compléter.";

export function appreciationPrompt(input: AppreciationInput): string {
  return `Résultats de l'élève :\n${JSON.stringify(toAiPayload(input), null, 2)}\n\nRédige l'appréciation.`;
}
