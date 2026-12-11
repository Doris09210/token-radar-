// Token Radar's entry point: one sealed snapshot in, one ranked board and one
// static dashboard out.
//
//   node main.ts --input input/snapshot.json --output out
//
// The grader runs it with no flags, so the defaults are the grader's paths:
// the snapshot at /input/snapshot.json and the outputs in /output. The local
// run passes both flags instead. The program is standard library only and
// needs no build step: Node 22 runs this TypeScript file as it is.
//
// What it writes into the output directory:
//   board.json     the ranked board: every watchlist protocol plus the early
//                  pre-token protocols the watchlist's screens would keep,
//                  ranked by implied value under the radar-2 model
//   data.js        the dashboard's whole dataset as one script, no fetch
//   dashboard/     a copy of the static page (index.html, app.css, app.js)
//   screenshots/   a copy of the three dashboard screenshots
//   dossier.json   buildDossier's dossier of the dashboard and screenshots,
//                  which the gate compares byte for byte
//
// The board is validated before anything is written: boardIssue refuses a
// board that misses a watchlist slug, breaks the rank order, or carries a
// farm step outside the gate's length band. The output directory is emptied
// first, so a re-run never leaves a stale file behind, and every write is
// deterministic: two runs of the same snapshot write the same bytes.

import { chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

/** The repository root: the directory this file lives in. */
const ROOT = dirname(fileURLToPath(import.meta.url));

/** Where the grader's snapshot lives when no --input is given. */
const DEFAULT_INPUT = join(process.env.MAKEFUN_INPUT_DIR ?? '/input', 'snapshot.json');

/** Where the grader's outputs go when no --output is given. */
const DEFAULT_OUTPUT = '/output';

/** The dossier's text cap, in UTF-8 bytes, from the competition's rules. */
const DOSSIER_TEXT_MAX_BYTES = 65_536;

const USAGE = `token-radar: rank the snapshot's pre-token protocols by implied value.

usage: node main.ts [--input <snapshot.json>] [--output <dir>] [--help]

  --input <path>   the sealed snapshot to read (default: ${DEFAULT_INPUT})
  --output <dir>   the directory to write into (default: ${DEFAULT_OUTPUT},
                   or $MAKEFUN_OUTPUT_DIR when set)
  --help, -h       print this text and stop

Writes board.json, data.js, dashboard/, screenshots/ and dossier.json into
the output directory, after emptying it.`;

/** The run's options out of the command line, with the grader's paths as defaults. */
interface Options {
  input: string;
  output: string;
  help: boolean;
}

function parseArgs(argv: string[]): Options {
  const opts: Options = {
    input: DEFAULT_INPUT,
    output: process.env.MAKEFUN_OUTPUT_DIR ?? DEFAULT_OUTPUT,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--input' || arg === '--output') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('-')) {
        throw new Error(`${arg} needs a value: ${USAGE}`);
      }
      if (arg === '--input') opts.input = value;
      else opts.output = value;
      i++;
    } else if (arg.startsWith('--input=')) {
      opts.input = arg.slice('--input='.length);
    } else if (arg.startsWith('--output=')) {
      opts.output = arg.slice('--output='.length);
    } else {
      throw new Error(`unknown argument ${arg}: ${USAGE}`);
    }
  }
  if (opts.input.length === 0) throw new Error(`--input needs a path: ${USAGE}`);
  if (opts.output.length === 0) throw new Error(`--output needs a directory: ${USAGE}`);
  return opts;
}

/** The entry point: parse, score, validate, then write the whole output directory. */
function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const inputPath = resolve(opts.input);
  const outputDir = resolve(opts.output);
  // Emptying the output directory is safe only when it is not the repository
  // itself, its parent, or the filesystem root: refuse those outright.
  if (outputDir === ROOT || outputDir === dirname(ROOT) || outputDir === '/') {
    throw new Error(`refusing to empty ${outputDir}: it is not an output directory`);
  }

  const snapshot = parseSnapshot(readFileSync(inputPath, 'utf8'));
  const { board, radar } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) {
    throw new Error(`board refused: ${issue}`);
  }

  // Empty the output directory's contents, never the directory itself: in
  // the grader /output is a mount point the program cannot remove, rename
  // or chmod (trying exits 1 with EACCES), and it starts empty anyway.
  mkdirSync(outputDir, { recursive: true });
  for (const entry of readdirSync(outputDir)) {
    rmSync(join(outputDir, entry), { recursive: true, force: true });
  }
  mkdirSync(join(outputDir, 'dashboard'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });

  writeFileSync(join(outputDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`, 'utf8');
  writeFileSync(join(outputDir, 'data.js'), dataScript(radar), 'utf8');
  cpSync(join(ROOT, 'dashboard'), join(outputDir, 'dashboard'), { recursive: true });
  cpSync(join(ROOT, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  // The grader reads /output as another user: copied files arrive with the
  // repository's read-only modes, so leave every directory 0755 and every
  // file 0644.
  const fixModes = (dir: string): void => {
    chmodSync(dir, 0o755);
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) fixModes(path);
      else chmodSync(path, 0o644);
    }
  };
  fixModes(join(outputDir, 'dashboard'));
  fixModes(join(outputDir, 'screenshots'));
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, { text_max_bytes: DOSSIER_TEXT_MAX_BYTES }));
  for (const name of ['board.json', 'data.js', 'dossier.json']) {
    chmodSync(join(outputDir, name), 0o644);
  }

  const top = board[0]!;
  const early = board.length - snapshot.watchlist.length;
  console.log(
    [
      `board: ${board.length} rows (${snapshot.watchlist.length} watchlist + ${early} early)`,
      `top: ${top.name} at $${top.implied_value_usd.toLocaleString('en-US')}`,
      `snapshot: ${snapshot.as_of}, ${snapshot.protocols.length} protocols`,
      `wrote: ${outputDir}`,
    ].join('\n'),
  );
}

main();
