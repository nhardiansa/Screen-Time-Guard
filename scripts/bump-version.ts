/**
 * Bump version, commit, tag, and push to trigger the GitHub Release workflow.
 *
 * Usage:
 *   bun run release:bump 0.2.0
 */
import { readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';

const RAW_VER = process.argv[2]?.trim();

if (!RAW_VER) {
  console.error('Usage: bun run release:bump <semver>');
  console.error('Example: bun run release:bump 0.2.0');
  process.exit(1);
}

const version = RAW_VER.replace(/^v/i, '');
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`Invalid semver: "${RAW_VER}". Expected format like 0.2.0`);
  process.exit(1);
}

const tag = `v${version}`;
const cwd = process.cwd();
const pkgPath = `${cwd}/package.json`;
const wxtPath = `${cwd}/wxt.config.ts`;

function run(cmd: string): void {
  console.log(`> ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
}

function getCurrentVersion(): string {
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
  return pkg.version ?? '';
}

(async () => {
  const current = getCurrentVersion();
  if (version === current) {
    console.error(`Version "${version}" sama dengan versi saat ini. Pilih versi baru.`);
    process.exit(1);
  }
  console.log(`Bumping version: ${current} -> ${version}`);

  // 1. Update package.json (JSON-safe)
  const pkg = JSON.parse(await readFile(pkgPath, 'utf8')) as Record<string, unknown>;
  pkg.version = version;
  await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  // 2. Update wxt.config.ts (text replace)
  let wxt = await readFile(wxtPath, 'utf8');
  if (!/version:\s*'\d+\.\d+\.\d+'/.test(wxt)) {
    console.error('Tidak menemukan `version: \'x.y.z\'` di wxt.config.ts. Abort.');
    process.exit(1);
  }
  wxt = wxt.replace(/version:\s*'\d+\.\d+\.\d+'/, `version: '${version}'`);
  await writeFile(wxtPath, wxt);

  // 3. Commit
  run('git add package.json wxt.config.ts');
  run(`git commit -m "chore: bump version to ${version}"`);

  // 4. Tag (skip jika sudah ada)
  try {
    execSync(`git rev-parse --verify "${tag}" 2>/dev/null`, { stdio: 'ignore' });
    console.error(`Tag "${tag}" sudah ada di repo. Abort tanpa push.`);
    process.exit(1);
  } catch {
    // tag belum ada — lanjut
  }
  run(`git tag "${tag}"`);

  // 5. Push branch + tags (trigger GitHub Actions)
  run('git push origin HEAD');
  run(`git push origin "${tag}"`);

  console.log(`\nRelease "${tag}" dipush. Cek progress di GitHub Actions:`);
  console.log('  https://github.com/nhardiansa/Screen-Time-Guard/actions');
})();
