// Preloaded (`--import`) in the Kilo server of the scenarios: its wall clock is frozen, so slots,
// offer validity and timestamps are the same on every run. Timers are untouched.
/* global process */
const FIXED = Date.parse(process.env.KILO_FIGMA_NOW ?? '2026-06-15T09:30:00+02:00');
const Real = globalThis.Date;

globalThis.Date = class FixedDate extends Real {
  constructor(...args) {
    if (args.length === 0) super(FIXED);
    else super(...args);
  }
  static now() {
    return FIXED;
  }
};
