import { describe, expect, it } from 'vitest';
import { safeInternalPath } from './safe-path';

describe('safeInternalPath', () => {
  it('garde un chemin interne', () => {
    expect(safeInternalPath('/e/ecole/students?q=a')).toBe('/e/ecole/students?q=a');
  });
  it.each(['//mal.test', '/\\mal.test', '/\t/mal.test', 'https://mal.test', '', null, 3])('refuse %j', (v) => {
    expect(safeInternalPath(v, '/x')).toBe('/x');
  });
});
