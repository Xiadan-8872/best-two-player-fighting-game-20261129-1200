// Ember Clash — the hand-in program (Node 22, standard library only). It copies game/ and
// screenshots/ from beside itself into $MAKEFUN_OUTPUT_DIR (default /output) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts. It refuses loudly —
// listing every problem it finds and writing nothing — when a screenshot is missing, over
// 256 KiB, or not PNG/JPEG, when game/index.html is missing, or when the dossier library
// refuses. Run it twice and diff the outputs: both runs must write the same bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { lstatSync, openSync, closeSync, readSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse an entry
// the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993
// files in game/ or 48 MiB of game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const MAX_SHOT_BYTES = 262144;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Every problem with the entry, one line each, found by reading the tree (not the dossier). */
function findProblems(root: string): string[] {
  const problems: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');

  // game/: plain files and directories only, within the caps, index.html present.
  const gameDir = join(root, 'game');
  if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) {
    problems.push('game/ is missing or not a directory (it holds the static game files, index.html at its root)');
  } else {
    let entries = 0;
    let totalBytes = 0;
    let indexBytes: number | null = null;
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const dir = rel === '' ? gameDir : join(gameDir, rel);
      let listing;
      try {
        listing = readdirSync(dir, { withFileTypes: true });
      } catch {
        problems.push(`game/${rel === '' ? '' : `${rel}/`} cannot be read`);
        continue;
      }
      for (const entry of listing) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        entries += 1;
        if (Buffer.byteLength(path) > 1000) {
          problems.push(`game/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max 1,000)`);
        }
        const full = join(gameDir, path);
        const stat = lstatSync(full);
        if (stat.isDirectory()) stack.push(path);
        else if (stat.isFile()) {
          totalBytes += stat.size;
          if (path === 'index.html') indexBytes = stat.size;
        } else {
          problems.push(`game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
      }
    }
    if (entries > 993) problems.push(`game/ has ${fmt(entries)} files and directories (max 993)`);
    if (totalBytes > 50331648) problems.push(`game/'s files come to ${fmt(totalBytes)} bytes (max 50,331,648)`);
    if (indexBytes === null) problems.push('game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (indexBytes > 1048576) problems.push(`game/index.html is ${fmt(indexBytes)} bytes (max 1,048,576)`);
  }

  // screenshots/: 3 or 4 images, each a PNG or JPEG under 256 KiB, with a legal name.
  const shotsDir = join(root, 'screenshots');
  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    problems.push('screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
    if (names.length > 4) problems.push(`screenshots/ has ${names.length} files (max 4): ${names.join(', ')}`);
    for (const name of names) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      const size = lstatSync(path).size;
      if (size > MAX_SHOT_BYTES) {
        problems.push(`screenshots/${name} is ${fmt(size)} bytes (max ${fmt(MAX_SHOT_BYTES)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(PNG_MAGIC);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        problems.push(`screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      }
    }
  }
  return problems;
}

const problems = findProblems(here);
if (problems.length > 0) {
  console.error(`main.ts: no dossier.json written: this entry is refused (${problems.length} ${problems.length === 1 ? 'reason' : 'reasons'}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

// Start clean so a stale file from an earlier run can never ride along.
// Never remove the output directory itself: in the grader it is a mounted
// volume, and removing a mount point fails (EBUSY). Only its contents go.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = findProblems(out);
  const lines = [
    `main.ts: no dossier.json written: buildDossier refuses this entry${found.length > 0 ? ` (${found.length} ${found.length === 1 ? 'reason' : 'reasons'})` : ''}:`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ];
  console.error(lines.join('\n'));
  process.exit(1);
}

console.log(`main.ts: wrote ${out}/dossier.json, game/ and screenshots/ — hand-in complete.`);
