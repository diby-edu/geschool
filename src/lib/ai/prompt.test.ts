import { describe, expect, it } from 'vitest';
import { appreciationPrompt } from './prompt';
import { takeAiCall } from './quota';
import type { AppreciationInput } from './types';

const input: AppreciationInput = {
  studentName: 'KOUASSI Prudence',
  generalAverage: 12,
  classAverage: 11,
  rank: 4,
  classSize: 40,
  passingScore: 10,
  absences: 1,
  lateness: 0,
  subjects: [{ name: 'SVT', average: 12, classAverage: 11 }],
};

describe('données envoyées à l’IA', () => {
  it('ne contiennent jamais le nom, ni un champ ajouté sans décision', () => {
    const text = appreciationPrompt({ ...input, matricule: 'MAT-77' } as AppreciationInput);
    for (const secret of ['KOUASSI', 'Prudence', 'studentName', 'MAT-77']) expect(text).not.toContain(secret);
    expect(text).toContain('SVT');
  });
});

describe('limite quotidienne par école', () => {
  it('bloque une école sans gêner les autres, et repart le lendemain', () => {
    const d1 = new Date('2026-12-29T10:00:00Z');
    expect([takeAiCall('a', d1, 2), takeAiCall('a', d1, 2), takeAiCall('a', d1, 2)]).toEqual([true, true, false]);
    expect(takeAiCall('b', d1, 2)).toBe(true);
    expect(takeAiCall('a', new Date('2026-12-30T00:00:01Z'), 2)).toBe(true);
  });
});
