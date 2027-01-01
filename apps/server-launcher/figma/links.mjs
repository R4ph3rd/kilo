// How the launcher screens connect, on top of the `next` of scenarios.mjs: the other ways into and
// out of a screen, the Back and Close actions, and which screens are states of another one. One layer
// of a frame takes one click. A transition without `click` covers the whole frame: the server answers,
// or the window is closed.

const button = (name) => `role=button[name="${name}"s]`;
const dialog = (name) => `role=dialog >> ${button(name)}`;
const testid = (id) => `[data-testid="${id}"]`;

/** `[from, to, click]`, by step id without the `launcher.` prefix. */
const GO = [
  ['starting', 'setup'],
  ['setup', 'addressCopied', testid('address-primary-copy')],
  ['tokenCopied', 'running'],
  ['running', 'closeConfirm'],
];

/** `[from, to, click]` for Back and Close. */
const BACK = [
  ['addressCopied', 'setup'],
  ['running', 'stopped', testid('stop-button')],
  ['reinstallConfirm', 'errorDbMissing', dialog('Annuler')],
];

/** Error and variant screens: `[step, the screen it is a state of]`. */
const STATES = [
  ['invalidPort', 'stopped'],
  ['copyFailed', 'addressCopied'],
  ['runningSeveralAddresses', 'running'],
  ['runningLocalOnly', 'running'],
  ['reinstallConfirm', 'errorDbMissing'],
  ['runningWithMessages', 'running'],
  ['errorExited', 'running'],
  ['errorPort', 'starting'],
  ['errorPostgres', 'starting'],
  ['errorDetails', 'errorPostgres'],
  ['errorDbMissing', 'starting'],
  ['errorPgLogin', 'starting'],
  ['errorStart', 'starting'],
  ['errorGeneric', 'starting'],
];

const full = (id) => `launcher.${id}`;

const transition = ([, to, click], back) => ({
  stepId: full(to),
  ...(click ? { click } : {}),
  ...(back ? { back: true } : {}),
});

/** The flows with their links: `next` is a list, `variantOf` is set. */
export function link(flows) {
  const ids = new Set(flows.flatMap((f) => f.steps).map((s) => s.id));
  for (const [from, to] of [...GO, ...BACK, ...STATES])
    for (const id of [from, to])
      if (!ids.has(full(id))) throw new Error(`links.mjs : « ${id} » inconnu`);
  const states = new Map(STATES.map(([id, of]) => [full(id), full(of)]));
  return flows.map((flow) => ({
    ...flow,
    steps: flow.steps.map((step) => {
      const next = [
        ...[step.next].flat().filter(Boolean),
        ...GO.filter((t) => full(t[0]) === step.id).map((t) => transition(t)),
        ...BACK.filter((t) => full(t[0]) === step.id).map((t) => transition(t, true)),
      ];
      const rest = { ...step };
      delete rest.next;
      return {
        ...rest,
        ...(states.has(step.id) ? { variantOf: states.get(step.id) } : {}),
        ...(next.length ? { next } : {}),
      };
    }),
  }));
}
