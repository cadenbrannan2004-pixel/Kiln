import type { WorkoutSet } from './schemas';

export type PR = { set_id: string; exercise_id: string; kind: 'weight' | 'e1rm'; value: number; previous: number };

/** Epley estimated one-rep max. 1 rep is the weight itself; 0 reps (failed) is 0. */
export function e1rm(kg: number, reps: number): number {
  return reps <= 1 ? kg * reps : kg * (1 + reps / 30);
}

const counts = (s: WorkoutSet) => !s.is_warmup && s.deleted_at === null && s.reps > 0;

export type LiftBest = { weight: WorkoutSet; e1rm: WorkoutSet };

/** Best weight set and best e1RM set per exercise (working sets with reps > 0); the first set wins a tie. */
export function bestSets(sets: WorkoutSet[]): Map<string, LiftBest> {
  const best = new Map<string, LiftBest>();
  for (const s of sets.filter(counts)) {
    const b = best.get(s.exercise_id);
    if (!b) best.set(s.exercise_id, { weight: s, e1rm: s });
    else {
      if (s.kg > b.weight.kg) b.weight = s;
      if (e1rm(s.kg, s.reps) > e1rm(b.e1rm.kg, b.e1rm.reps)) b.e1rm = s;
    }
  }
  return best;
}

/** Session sets that strictly beat history, at most one per exercise per kind. No history = baseline, no PR. */
export function detectPRs(history: WorkoutSet[], sessionSets: WorkoutSet[]): PR[] {
  const before = bestSets(history);
  const prs: PR[] = [];
  for (const [exercise_id, now] of bestSets(sessionSets)) {
    const prev = before.get(exercise_id);
    if (!prev) continue;
    if (now.weight.kg > prev.weight.kg) {
      prs.push({ set_id: now.weight.id, exercise_id, kind: 'weight', value: now.weight.kg, previous: prev.weight.kg });
    }
    const value = e1rm(now.e1rm.kg, now.e1rm.reps);
    const previous = e1rm(prev.e1rm.kg, prev.e1rm.reps);
    if (value > previous) prs.push({ set_id: now.e1rm.id, exercise_id, kind: 'e1rm', value, previous });
  }
  return prs;
}

export function bestE1rmByExercise(sets: WorkoutSet[]): Map<string, number> {
  return new Map([...bestSets(sets)].map(([id, b]) => [id, e1rm(b.e1rm.kg, b.e1rm.reps)]));
}
