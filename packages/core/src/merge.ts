export type SyncRow = { id: string; updated_at: string; deleted_at: string | null };

const instant = (r: SyncRow) => Date.parse(r.updated_at);

/** Last write wins per row. Compares instants, since the server sends `+00:00` and the app writes `Z`. A tie goes to remote. */
export function mergeRow<T extends SyncRow>(local: T, remote: T): T {
  return instant(local) > instant(remote) ? local : remote;
}

// Postgres returns `timestamptz` as `+00:00` while the app writes `Z`, so timestamps compare as instants.
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/;
const sameValue = (a: unknown, b: unknown) =>
  a === b || (typeof a === 'string' && typeof b === 'string' && ISO_TIMESTAMP.test(a) && ISO_TIMESTAMP.test(b) && Date.parse(a) === Date.parse(b));

/** Every field equal, timestamps as instants (rows are flat, so a shallow compare is enough). */
function identical<T extends SyncRow>(a: T, b: T): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => sameValue(a[k as keyof T], b[k as keyof T]));
}

/** Decides where each row goes after a pull: winners land on the side that lost; identical rows go nowhere. */
export function mergeRows<T extends SyncRow>(local: T[], remote: T[]): { writeLocal: T[]; push: T[] } {
  const localById = new Map(local.map((r) => [r.id, r]));
  const remoteIds = new Set(remote.map((r) => r.id));
  const writeLocal: T[] = [];
  const push = local.filter((r) => !remoteIds.has(r.id));
  for (const r of remote) {
    const l = localById.get(r.id);
    if (!l) writeLocal.push(r);
    else if (!identical(l, r)) {
      const winner = mergeRow(l, r);
      (winner === l ? push : writeLocal).push(winner);
    }
  }
  return { writeLocal, push };
}
