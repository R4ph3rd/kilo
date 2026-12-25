import type { CustomerProfile } from '@kilo/core';

export type Account =
  { state: 'loading' } | { state: 'anonymous' } | { state: 'signedIn'; profile: CustomerProfile };
