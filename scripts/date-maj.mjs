#!/usr/bin/env node
/**
 * date-maj.mjs — écrit src/data/date-maj.json avec les dates tirées de git (MASTERFACTORY IV.8.2).
 * Copie adaptée de _trame/_template/scripts/date-maj.mjs (2026-12-10) :
 *  - `date` : dernier commit qui touche src/, sauf les données mises à jour chaque jour par la tâche planifiée
 *    (prix REE, IPC, état) : le prix du jour est daté à part sur la page, il ne fait pas « mettre à jour » le site ;
 *  - `pages` : par fichier de src/content/ (id = nom du fichier), date du dernier commit et date de création.
 * Clone superficiel (CI) ou pas de git : on garde le fichier déjà enregistré, écrit au dernier build local.
 * Usage : node scripts/date-maj.mjs [--test]
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const FICHIER = 'src/data/date-maj.json';
const AUTO = ['pvpc-historico', 'resumen', 'estado', 'mercado-cuartos', 'ipc-electricidad'].map((f) => `':!src/data/${f}.json'`);
const sh = (c) => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };

export function datesGit() {
  if (sh('git rev-parse --is-shallow-repository') !== 'false') return null;
  const date = sh(`git log -1 --format=%cs -- src ':!${FICHIER}' ${AUTO.join(' ')}`);
  const pages = {};
  for (const dir of ['src/content', 'src/content/guides', 'src/content/outils']) {
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const p = `${dir}/${f}`;
      const maj = sh(`git log -1 --format=%cs -- ${p}`);
      const cree = sh(`git log --diff-filter=A --format=%cs -- ${p}`).split('\n').pop();
      if (maj) pages[f.replace(/\.ts$/, '')] = { maj, cree: cree || maj };
    }
  }
  return date ? { date, pages } : null;
}

const ok = (d) => /^\d{4}-\d\d-\d\d$/.test(d);
if (process.argv.includes('--test')) {
  const r = datesGit();
  console.assert(!r || (ok(r.date) && Object.values(r.pages).every((p) => ok(p.maj) && ok(p.cree) && p.cree <= p.maj)), 'date mal formée');
  console.log(`date-maj : ${r ? `${r.date}, ${Object.keys(r.pages).length} pages` : '(pas de git complet ici)'}`);
} else {
  const ancien = existsSync(FICHIER) ? readFileSync(FICHIER, 'utf8') : '';
  const r = datesGit();
  if (!r && !ancien) { console.error('date-maj : ni historique git ni date enregistrée'); process.exit(1); }
  const neuf = r ? JSON.stringify(r, null, 1) + '\n' : ancien;
  if (neuf !== ancien) writeFileSync(FICHIER, neuf);
  console.log(`date-maj : ${JSON.parse(neuf).date}${neuf === ancien ? ' (inchangée)' : ''}`);
}
