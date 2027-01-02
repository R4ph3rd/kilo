#!/usr/bin/env node
/* global process, console, setTimeout, queueMicrotask */
// The fidelity report without Figma: the real plugin builds the file on the emulator (the fake
// API with lib/autolayout.mjs), then runs its own « Vérifier » on it.
//   node figma/lib/fidelity.mjs [--data <kilo-ds.json>] [--components] [--json <out>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createFakeFigma } from '../test/fakeFigma.mjs';
import { textMeasure } from './autolayout.mjs';
import { bundle, pluginSource } from './bundle.mjs';

const here = import.meta.dirname;

/** @returns the report of the plugin, plus `refused`: the overrides Figma would not take */
export async function measure(data) {
  const figma = createFakeFigma({ measure: textMeasure([data, ...data.screens.chunks]) });
  const code = bundle(data, pluginSource(resolve(here, '../plugin')));
  new Function('figma', '__html__', 'setTimeout', '__uiFiles__', code)(figma, '', setTimeout);
  const post = figma.ui.postMessage;
  let report = null;
  figma.ui.postMessage = (m) => {
    post(m);
    if (m.type === 'report') report = JSON.parse(m.json);
    if (m.type === 'confirm')
      queueMicrotask(() => figma.ui.onmessage({ type: 'confirm', ok: true }));
  };
  await figma.ui.onmessage({ type: 'build', domain: '' });
  const logs = figma.messages.filter((m) => m.type === 'log').map((m) => m.text);
  if (!report) throw new Error(`pas de rapport :\n${logs.join('\n')}`);
  report.refused = logs.filter((l) => /refus|^Erreur/.test(l));
  return report;
}

const row = ([name, g]) =>
  `${name.padEnd(28)} ${String(g.off).padStart(6)}/${String(g.nodes).padEnd(6)}` +
  ` chev ${g.overlaps} déb ${g.overflow} ligne ${g.wrap} abs ${g.missing}`;

const bad = (g) => g.off + g.overlaps + g.overflow + g.wrap + g.missing;

export function summary(report, { worst = 20 } = {}) {
  const lines = [];
  for (const part of ['components', 'screens']) {
    const groups = Object.entries(report[part]);
    if (!groups.length) continue;
    const t = report.totals[part];
    lines.push(`== ${part} : ${t.off}/${t.nodes} à plus de 1 px`, row(['total', t]));
    if (part === 'screens') {
      const apps = {};
      for (const [key, g] of groups) {
        const app = (apps[key.split('/')[0]] = apps[key.split('/')[0]] || {});
        for (const k of Object.keys(g)) app[k] = (app[k] || 0) + g[k];
      }
      lines.push(...Object.entries(apps).map(row));
      lines.push('-- flux :');
    }
    lines.push(
      ...groups
        .filter(([, g]) => bad(g))
        .sort((a, b) => bad(b[1]) - bad(a[1]))
        .map(row),
    );
  }
  const p = report.perScreen;
  if (p.total)
    lines.push(
      `== écrans : ${p.off}/${p.total} avec une boîte à plus de 1 px, ${p.far} à plus de 64 px`,
    );
  lines.push(`== ${worst} pires`);
  for (const w of report.worst.slice(0, worst))
    lines.push(
      `${w.offset} ${w.kind} ${w.where} attendu ${JSON.stringify(w.expected)} obtenu ${JSON.stringify(w.got)}`,
    );
  lines.push(...report.refused);
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const data = JSON.parse(
    readFileSync(option('--data') || resolve(here, '../kilo-ds.json'), 'utf8'),
  );
  if (args.includes('--components')) data.screens = { index: [], chunks: [], ecarts: [] };
  const report = await measure(data);
  console.log(summary(report, { worst: Number(option('--worst')) || 20 }));
  if (option('--json')) writeFileSync(option('--json'), JSON.stringify(report, null, 2));
}
