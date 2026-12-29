/**
 * Une archive .tar (format ustar) écrite fichier par fichier, sans bibliothèque ni
 * dossier temporaire. Lisible par `tar -xf` partout.
 */
export type TarEntry = { name: string; data: Buffer; mtime?: Date };

function header(name: string, size: number, mtime: Date): Buffer {
  let prefix = '';
  let base = name;
  if (Buffer.byteLength(base) > 100) {
    // ustar : 155 octets de dossier + 100 de nom, coupés sur un « / ».
    const cut = [...name.matchAll(/\//g)].map((m) => m.index).find((i) => Buffer.byteLength(name.slice(i + 1)) <= 100 && Buffer.byteLength(name.slice(0, i)) <= 155);
    if (cut === undefined) throw new Error(`Nom de fichier trop long pour l’archive : ${name}`);
    prefix = name.slice(0, cut);
    base = name.slice(cut + 1);
  }
  const h = Buffer.alloc(512);
  const octal = (n: number, at: number, len: number) => h.write(n.toString(8).padStart(len - 1, '0') + '\0', at, 'ascii');
  h.write(base, 0, 'utf8');
  octal(0o600, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(size, 124, 12);
  octal(Math.floor(mtime.getTime() / 1000), 136, 12);
  h.write('        ', 148, 'ascii');
  h.write('0', 156, 'ascii');
  h.write('ustar\0' + '00', 257, 'ascii');
  h.write(prefix, 345, 'utf8');
  const sum = h.reduce((a, b) => a + b, 0);
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'ascii');
  return h;
}

export async function* tarStream(entries: AsyncIterable<TarEntry> | Iterable<TarEntry>): AsyncGenerator<Buffer> {
  for await (const { name, data, mtime } of entries) {
    yield header(name, data.length, mtime ?? new Date());
    yield data;
    const rest = data.length % 512;
    if (rest) yield Buffer.alloc(512 - rest);
  }
  yield Buffer.alloc(1024);
}
