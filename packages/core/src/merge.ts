export type SyncRow = { id: string; updated_at: string; deleted_at: string | null };

const instant = (r: SyncRow) => Date.parse(r.updated_at);

/** Last write wins per row. Compares instants, since the server sends `+00:00` and the app writes `Z`. A tie goes to remote. */
export function mergeRow<T extends SyncRow>(local: T, remote: T): T {
  return instant(local) > instant(remote) ? local : remote;
}

/** Same `updated_at` instant and every other field equal (rows are flat, so a shallow compare is enough). */
function identical<T extends SyncRow>(a: T, b: T): boolean {
  if (instant(a) !== instant(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.delete('updated_at');
  return [...keys].every((k) => a[k as keyof T] === b[k as keyof T]);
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
