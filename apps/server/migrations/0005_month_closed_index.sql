-- K-PLT-054 (R2-F2): find month closures without scanning every event of the store. Additive
-- only: a partial index, no data change, the append-only rules of `events` are untouched.
CREATE INDEX events_month_closed_idx
  ON events (store_id, server_seq)
  WHERE (event ->> 'type') = 'month.closed';
