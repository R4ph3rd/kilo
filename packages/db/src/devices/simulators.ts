import type {
  CashDrawer,
  DrawerOpenReason,
  Grams,
  ScaleReader,
  ScaleReading,
  TicketDocument,
  TicketPrinter,
} from '@kilo/core';

/** Simulated scale. The reading delivered is exactly the one set (invariant 4). */
export class SimulatedScale implements ScaleReader {
  status: 'connected' | 'disconnected' = 'connected';
  private listeners = new Set<(r: ScaleReading) => void>();
  private current: Grams = 0 as Grams;
  private stable = false;

  constructor(private readonly now: () => string = () => new Date().toISOString()) {}

  subscribe(listener: (r: ScaleReading) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setWeight(grams: Grams): void {
    this.current = grams;
    this.emit();
  }

  settle(): void {
    this.stable = true;
    this.emit();
  }

  unsettle(): void {
    this.stable = false;
    this.emit();
  }

  setStatus(status: 'connected' | 'disconnected'): void {
    this.status = status;
  }

  private emit(): void {
    if (this.status !== 'connected') return;
    const reading: ScaleReading = { grams: this.current, stable: this.stable, at: this.now() };
    for (const l of [...this.listeners]) l(reading);
  }
}

export class SimulatedDrawer implements CashDrawer {
  available = true;
  readonly opens: DrawerOpenReason[] = [];

  async open(reason: DrawerOpenReason): Promise<'opened' | 'unavailable'> {
    if (!this.available) return 'unavailable';
    this.opens.push(reason);
    return 'opened';
  }
}

export class MemoryTicketPrinter implements TicketPrinter {
  available = true;
  readonly printed: TicketDocument[] = [];

  async print(doc: TicketDocument): Promise<'printed' | 'unavailable'> {
    if (!this.available) return 'unavailable';
    this.printed.push(doc);
    return 'printed';
  }
}
