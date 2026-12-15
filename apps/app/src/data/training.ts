import {
  addDays,
  detectPRs,
  type Exercise,
  type ExerciseSessionHistory,
  exerciseSchema,
  type PR,
  type WorkoutSession,
  workoutSessionSchema,
  type WorkoutSet,
  workoutSetSchema,
  type WorkoutTemplate,
  type WorkoutTemplateItem,
  workoutTemplateItemSchema,
  workoutTemplateSchema,
} from '@kiln/core';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, sql } from 'drizzle-orm';

import { exercise, workout_session, workout_set, workout_template, workout_template_item } from '../db/schema';
import { EXERCISE_SEED } from './exerciseSeed';
import { type Db, localDate, newSyncFields, now, toLocalDate } from './rows';

// Same rules as meals.ts: every row is zod-parsed before the first write; no db.transaction() (the expo
// driver's is sync-only).

/** Fixed so re-seeding on any device writes identical rows (last-write-wins never sees a change). */
const SEED_UPDATED_AT = '2026-12-14T00:00:00.000Z';

// ─── Exercises ────────────────────────────────────────────────────────────────

/** Inserts the shared library; rows already there (by id) are left alone. */
export async function seedExercises(db: Db): Promise<void> {
  const rows = EXERCISE_SEED.map((e) => exerciseSchema.parse({ ...e, user_id: null, updated_at: SEED_UPDATED_AT, deleted_at: null }));
  await db.insert(exercise).values(rows).onConflictDoNothing();
}

/** Non-deleted exercises by name; `query` matches the name (ASCII case-insensitive). */
export async function listExercises(db: Db, filter: { muscle?: string; query?: string } = {}): Promise<Exercise[]> {
  const q = filter.query?.trim();
  const pattern = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;
  return db
    .select()
    .from(exercise)
    .where(
      and(
        isNull(exercise.deleted_at),
        filter.muscle ? eq(exercise.primary_muscle, filter.muscle) : undefined,
        pattern ? sql`${exercise.name} like ${pattern} escape '\\'` : undefined,
      ),
    )
    .orderBy(asc(exercise.name));
}

export async function createCustomExercise(
  db: Db,
  userId: string,
  input: { name: string; primary_muscle: string; equipment: string | null },
): Promise<Exercise> {
  const name = input.name.trim();
  if (!name) throw new Error('an exercise needs a name');
  const row = exerciseSchema.parse({ ...newSyncFields(userId), ...input, name });
  await db.insert(exercise).values(row);
  return row;
}

/** Soft-deletes one of the user's own exercises. Seed rows and other users' rows throw. */
export async function deleteExercise(db: Db, userId: string, id: string): Promise<void> {
  const [row] = await db.select().from(exercise).where(and(eq(exercise.id, id), isNull(exercise.deleted_at))).limit(1);
  if (!row || row.user_id !== userId) throw new Error(`exercise ${id} is not a custom exercise of this user`);
  const t = now();
  await db.update(exercise).set({ deleted_at: t, updated_at: t }).where(eq(exercise.id, id));
}

// ─── Templates ────────────────────────────────────────────────────────────────

export type WorkoutTemplateView = { template: WorkoutTemplate; items: { item: WorkoutTemplateItem; exercise: Exercise }[] };
/** `target_kg`: the starting weight, in kg; omitted = none. */
export type TemplateItemInput = { exercise_id: string; target_sets: number | null; target_reps: number | null; target_kg?: number | null };

async function templateViews(db: Db, templates: WorkoutTemplate[]): Promise<WorkoutTemplateView[]> {
  if (templates.length === 0) return [];
  const rows = await db
    .select({ item: workout_template_item, exercise })
    .from(workout_template_item)
    .leftJoin(exercise, eq(exercise.id, workout_template_item.exercise_id)) // deleted exercises included, like the log
    .where(
      and(
        inArray(
          workout_template_item.template_id,
          templates.map((t) => t.id),
        ),
        isNull(workout_template_item.deleted_at),
      ),
    )
    .orderBy(asc(workout_template_item.position));
  return templates.map((template) => ({
    template,
    items: rows
      .filter((r) => r.item.template_id === template.id)
      .map((r) => {
        if (!r.exercise) throw new Error(`workout_template_item ${r.item.id} references missing exercise ${r.item.exercise_id}`);
        return { item: r.item, exercise: r.exercise };
      }),
  }));
}

/** Non-deleted templates by name, each with its items in order. */
export async function listWorkoutTemplates(db: Db): Promise<WorkoutTemplateView[]> {
  const templates = await db.select().from(workout_template).where(isNull(workout_template.deleted_at)).orderBy(asc(workout_template.name));
  return templateViews(db, templates);
}

export async function getWorkoutTemplate(db: Db, id: string): Promise<WorkoutTemplateView | undefined> {
  const [t] = await db
    .select()
    .from(workout_template)
    .where(and(eq(workout_template.id, id), isNull(workout_template.deleted_at)))
    .limit(1);
  return t ? (await templateViews(db, [t]))[0] : undefined;
}

async function softDeleteItems(db: Db, templateId: string, t: string) {
  await db
    .update(workout_template_item)
    .set({ deleted_at: t, updated_at: t })
    .where(and(eq(workout_template_item.template_id, templateId), isNull(workout_template_item.deleted_at)));
}

/**
 * Creates a template, or (with `id`) replaces its name and items. Items are stored in the order given, so
 * reordering is a save. Replaced items are soft-deleted and new rows written, keeping sync per-row simple.
 */
export async function saveWorkoutTemplate(
  db: Db,
  userId: string,
  input: { id?: string; name: string; items: TemplateItemInput[] },
): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error('a workout template needs a name');
  const existing = input.id ? await getWorkoutTemplate(db, input.id) : undefined;
  if (input.id && (!existing || existing.template.user_id !== userId)) throw new Error(`workout_template ${input.id} not found`);
  const template = workoutTemplateSchema.parse(
    existing ? { ...existing.template, name, updated_at: now() } : { ...newSyncFields(userId), name },
  );
  const items = input.items.map((i, position) =>
    workoutTemplateItemSchema.parse({ ...newSyncFields(userId), template_id: template.id, position, ...i, target_kg: i.target_kg ?? null }),
  );
  if (existing) {
    await db.update(workout_template).set(template).where(eq(workout_template.id, template.id));
    await softDeleteItems(db, template.id, template.updated_at);
  } else {
    await db.insert(workout_template).values(template);
  }
  if (items.length) await db.insert(workout_template_item).values(items);
  return template.id;
}

/** Soft-deletes the template and its items. Past sessions keep their `template_id`. */
export async function deleteWorkoutTemplate(db: Db, userId: string, id: string): Promise<void> {
  const existing = await getWorkoutTemplate(db, id);
  if (!existing || existing.template.user_id !== userId) throw new Error(`workout_template ${id} not found`);
  const t = now();
  await db.update(workout_template).set({ deleted_at: t, updated_at: t }).where(eq(workout_template.id, id));
  await softDeleteItems(db, id, t);
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

const liveSession = isNull(workout_session.deleted_at);

/** The unfinished, non-deleted session, if any (newest wins if there were ever two). */
export async function getActiveSession(db: Db): Promise<WorkoutSession | undefined> {
  const [s] = await db
    .select()
    .from(workout_session)
    .where(and(liveSession, isNull(workout_session.ended_at)))
    .orderBy(desc(workout_session.started_at))
    .limit(1);
  return s;
}

/** Starts a session, empty or from a template. One session at a time: throws while another is active. */
export async function startSession(db: Db, userId: string, templateId?: string): Promise<WorkoutSession> {
  if (await getActiveSession(db)) throw new Error('a workout session is already active');
  if (templateId && !(await getWorkoutTemplate(db, templateId))) throw new Error(`workout_template ${templateId} not found`);
  const row = workoutSessionSchema.parse({
    ...newSyncFields(userId),
    started_at: now(),
    ended_at: null,
    template_id: templateId ?? null,
    notes: null,
  });
  await db.insert(workout_session).values(row);
  return row;
}

async function getSession(db: Db, id: string): Promise<WorkoutSession> {
  const [s] = await db.select().from(workout_session).where(and(eq(workout_session.id, id), liveSession)).limit(1);
  if (!s) throw new Error(`workout_session ${id} not found`);
  return s;
}

const liveSets = (sessionId: string) =>
  and(eq(workout_set.session_id, sessionId), isNull(workout_set.deleted_at));

export type SessionBlock = {
  exercise: Exercise;
  target_sets: number | null;
  target_reps: number | null;
  target_kg: number | null;
  sets: WorkoutSet[];
};
export type SessionDetail = { session: WorkoutSession; template: WorkoutTemplateView | undefined; blocks: SessionBlock[] };

/**
 * The session with one block per exercise: the template's exercises first, in template order (with their
 * targets, even before a set is logged), then any other exercise in the order its first set was logged.
 */
export async function getSessionDetail(db: Db, sessionId: string): Promise<SessionDetail> {
  const session = await getSession(db, sessionId);
  const template = session.template_id ? await getWorkoutTemplate(db, session.template_id) : undefined;
  const rows = await db
    .select({ set: workout_set, exercise })
    .from(workout_set)
    .leftJoin(exercise, eq(exercise.id, workout_set.exercise_id))
    .where(liveSets(sessionId))
    .orderBy(asc(workout_set.position));

  const blocks = new Map<string, SessionBlock>();
  for (const { item, exercise: e } of template?.items ?? []) {
    if (!blocks.has(e.id)) {
      blocks.set(e.id, { exercise: e, target_sets: item.target_sets, target_reps: item.target_reps, target_kg: item.target_kg, sets: [] });
    }
  }
  for (const { set, exercise: e } of rows) {
    if (!e) throw new Error(`workout_set ${set.id} references missing exercise ${set.exercise_id}`);
    const b = blocks.get(e.id) ?? { exercise: e, target_sets: null, target_reps: null, target_kg: null, sets: [] };
    b.sets.push(set);
    blocks.set(e.id, b);
  }
  return { session, template, blocks: [...blocks.values()] };
}

export type SessionSummary = { session: WorkoutSession; sets: number; exercises: number };

/** Finished sessions, newest first, with their set (warm-ups included) and exercise counts. */
export async function listRecentSessions(db: Db, limit = 20): Promise<SessionSummary[]> {
  const rows = await db
    .select({
      session: workout_session,
      sets: sql<number>`count(${workout_set.id})`,
      exercises: sql<number>`count(distinct ${workout_set.exercise_id})`,
    })
    .from(workout_session)
    .leftJoin(workout_set, and(eq(workout_set.session_id, workout_session.id), isNull(workout_set.deleted_at)))
    .where(and(liveSession, isNotNull(workout_session.ended_at)))
    .groupBy(workout_session.id)
    .orderBy(desc(workout_session.started_at))
    .limit(limit);
  return rows.map((r) => ({ session: r.session, sets: Number(r.sets), exercises: Number(r.exercises) }));
}

/**
 * Working (non-warm-up) sets in finished sessions, per local date the session started, for dates in
 * [from, to] (inclusive); dates without one are absent.
 */
export async function workoutActivityByDay(db: Db, from: string, to: string): Promise<Record<string, number>> {
  // started_at is a UTC instant: widen the range a day each side to cover any offset, then bucket by local date.
  const rows = await db
    .select({ started_at: workout_session.started_at, sets: sql<number>`count(${workout_set.id})` })
    .from(workout_session)
    .innerJoin(
      workout_set,
      and(eq(workout_set.session_id, workout_session.id), isNull(workout_set.deleted_at), eq(workout_set.is_warmup, false)),
    )
    .where(
      and(
        liveSession,
        isNotNull(workout_session.ended_at),
        gte(workout_session.started_at, addDays(from, -1)),
        lt(workout_session.started_at, addDays(to, 2)),
      ),
    )
    .groupBy(workout_session.id);
  const out: Record<string, number> = {};
  for (const r of rows) {
    const date = toLocalDate(new Date(r.started_at));
    if (date >= from && date <= to) out[date] = (out[date] ?? 0) + Number(r.sets);
  }
  return out;
}

export async function finishSession(db: Db, userId: string, sessionId: string, notes?: string): Promise<WorkoutSession> {
  const s = await getSession(db, sessionId);
  if (s.user_id !== userId) throw new Error(`workout_session ${sessionId} not found`);
  const t = now();
  const trimmed = notes?.trim();
  const row = workoutSessionSchema.parse({ ...s, ended_at: t, updated_at: t, notes: trimmed ? trimmed : s.notes });
  await db.update(workout_session).set(row).where(eq(workout_session.id, sessionId));
  return row;
}

/** Soft-deletes the session and its sets. */
export async function discardSession(db: Db, userId: string, sessionId: string): Promise<void> {
  const s = await getSession(db, sessionId);
  if (s.user_id !== userId) throw new Error(`workout_session ${sessionId} not found`);
  const t = now();
  await db.update(workout_session).set({ deleted_at: t, updated_at: t }).where(eq(workout_session.id, sessionId));
  await db.update(workout_set).set({ deleted_at: t, updated_at: t }).where(liveSets(sessionId));
}

// ─── Sets ─────────────────────────────────────────────────────────────────────

export type SetInput = { session_id: string; exercise_id: string; reps: number; kg: number; rpe?: number | null; is_warmup?: boolean };

/** Appends a set after the session's last one. */
export async function logSet(db: Db, userId: string, input: SetInput): Promise<WorkoutSet> {
  await getSession(db, input.session_id);
  const [last] = await db
    .select({ position: sql<number | null>`max(${workout_set.position})` })
    .from(workout_set)
    .where(liveSets(input.session_id));
  const row = workoutSetSchema.parse({
    ...newSyncFields(userId),
    ...input,
    rpe: input.rpe ?? null,
    is_warmup: input.is_warmup ?? false,
    position: (last?.position ?? -1) + 1,
  });
  await db.insert(workout_set).values(row);
  return row;
}

async function getSet(db: Db, userId: string, id: string): Promise<WorkoutSet> {
  const [s] = await db.select().from(workout_set).where(and(eq(workout_set.id, id), isNull(workout_set.deleted_at))).limit(1);
  if (!s || s.user_id !== userId) throw new Error(`workout_set ${id} not found`);
  return s;
}

export async function updateSet(
  db: Db,
  userId: string,
  id: string,
  patch: Partial<Pick<WorkoutSet, 'reps' | 'kg' | 'rpe' | 'is_warmup'>>,
): Promise<WorkoutSet> {
  const row = workoutSetSchema.parse({ ...(await getSet(db, userId, id)), ...patch, updated_at: now() });
  await db.update(workout_set).set(row).where(eq(workout_set.id, id));
  return row;
}

export async function deleteSet(db: Db, userId: string, id: string): Promise<void> {
  await getSet(db, userId, id);
  const t = now();
  await db.update(workout_set).set({ deleted_at: t, updated_at: t }).where(eq(workout_set.id, id));
}

// ─── History ──────────────────────────────────────────────────────────────────

/** The sets (in order) of the most recent other finished session that has this exercise; null with no history. */
export async function previousPerformanceForExercise(
  db: Db,
  exerciseId: string,
  excludeSessionId?: string,
): Promise<{ session: WorkoutSession; sets: WorkoutSet[] } | null> {
  const [last] = await db
    .select({ session: workout_session })
    .from(workout_session)
    .innerJoin(workout_set, eq(workout_set.session_id, workout_session.id))
    .where(
      and(
        liveSession,
        isNotNull(workout_session.ended_at),
        excludeSessionId ? ne(workout_session.id, excludeSessionId) : undefined,
        eq(workout_set.exercise_id, exerciseId),
        isNull(workout_set.deleted_at),
      ),
    )
    .orderBy(desc(workout_session.started_at))
    .limit(1);
  if (!last) return null;
  const sets = await db
    .select()
    .from(workout_set)
    .where(and(liveSets(last.session.id), eq(workout_set.exercise_id, exerciseId)))
    .orderBy(asc(workout_set.position));
  return { session: last.session, sets };
}

/**
 * One exercise's finished, non-deleted sessions that started on a local date in the last `days` days (today
 * included), oldest first, each with its non-deleted sets (warm-ups included) in order. Feeds core
 * `weeklyRepChange` and `monthlyOverloadSuggestion`.
 */
export async function exerciseProgressHistory(db: Db, exerciseId: string, days = 35): Promise<ExerciseSessionHistory[]> {
  const from = localDate(days);
  const rows = await db
    .select({ set: workout_set, started_at: workout_session.started_at })
    .from(workout_set)
    .innerJoin(workout_session, eq(workout_session.id, workout_set.session_id))
    .where(
      and(
        liveSession,
        isNotNull(workout_session.ended_at),
        gte(workout_session.started_at, addDays(from, -1)), // a UTC instant: widen a day, then bucket locally
        eq(workout_set.exercise_id, exerciseId),
        isNull(workout_set.deleted_at),
      ),
    )
    .orderBy(asc(workout_session.started_at), asc(workout_set.position));
  const out: { session: string; date: string; sets: WorkoutSet[] }[] = [];
  for (const { set, started_at } of rows) {
    const date = toLocalDate(new Date(started_at));
    if (date < from) continue;
    const last = out.at(-1);
    if (last?.session === set.session_id) last.sets.push(set);
    else out.push({ session: set.session_id, date, sets: [set] });
  }
  return out.map(({ date, sets }) => ({ date, sets }));
}

/** PRs this session set against every earlier non-deleted session (core `detectPRs`; no history = baseline). */
export async function sessionPrs(db: Db, sessionId: string): Promise<PR[]> {
  const session = await getSession(db, sessionId);
  // Ordered: detectPRs gives a tie to the first set.
  const sessionSets = await db.select().from(workout_set).where(liveSets(sessionId)).orderBy(asc(workout_set.position));
  if (sessionSets.length === 0) return [];
  const history = await db
    .select({ set: workout_set })
    .from(workout_set)
    .innerJoin(workout_session, eq(workout_session.id, workout_set.session_id))
    .where(
      and(
        liveSession,
        isNull(workout_set.deleted_at),
        lt(workout_session.started_at, session.started_at),
        inArray(workout_set.exercise_id, [...new Set(sessionSets.map((s) => s.exercise_id))]),
      ),
    );
  return detectPRs(
    history.map((h) => h.set),
    sessionSets,
  );
}
