// Environment variables whose invalid value stops the server at startup (K-PLT-153). Each parser
// throws a one-line French message that names its variable; `main.ts` prints it without a stack.
import { parseRetentionMonths } from './erasure.js';
import { parseHostedMode } from './hosted.js';
import { parseStorybookSwitch } from './static-storybook.js';
import { parseOrderTokenSecret } from './status-token.js';

export interface StartupEnv {
  storybook: boolean;
  hosted: boolean;
  retentionMonths: number;
  orderTokenSecret: string | undefined;
}

/** Pure. Throws on the first invalid value. */
export function readStartupEnv(env: NodeJS.ProcessEnv): StartupEnv {
  return {
    storybook: parseStorybookSwitch(env.KILO_STORYBOOK),
    hosted: parseHostedMode(env.KILO_HOSTED),
    retentionMonths: parseRetentionMonths(env.KILO_PII_RETENTION_MONTHS),
    orderTokenSecret: parseOrderTokenSecret(env.KILO_ORDER_TOKEN_SECRET),
  };
}
