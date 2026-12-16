import { buildBodyweightCsv, buildNutritionCsv, buildWorkoutsCsv } from '@kiln/core';
import { Platform, Share } from 'react-native';

import { loadDatedSessions, loadExercisesById, loadLogsSince } from './progress';
import { type Db } from './rows';
import { listBodyweight } from './targets';

export type ExportKind = 'nutrition' | 'bodyweight' | 'workouts';
export type ExportFile = { filename: string; csv: string; empty: boolean };

/** Only the header line: nothing logged yet. */
const headerOnly = (csv: string) => csv.indexOf('\r\n') === csv.length - 2;

/** The three CSVs of everything the user logged (soft-deleted rows left out; deleted foods still name their entries). */
export async function buildUserExportCsvs(db: Db, today: string): Promise<Record<ExportKind, ExportFile>> {
  const [nutrition, weights, sessions, exercises] = await Promise.all([
    loadLogsSince(db, ''),
    listBodyweight(db),
    loadDatedSessions(db),
    loadExercisesById(db),
  ]);
  const file = (kind: ExportKind, csv: string): ExportFile => ({ filename: `kiln-${kind}-${today}.csv`, csv, empty: headerOnly(csv) });
  return {
    nutrition: file('nutrition', buildNutritionCsv(nutrition)),
    bodyweight: file('bodyweight', buildBodyweightCsv(weights)),
    workouts: file('workouts', buildWorkoutsCsv(sessions, exercises)),
  };
}

/** Web: downloads the file (with a UTF-8 BOM so Excel reads accents). Native: the share sheet with the CSV text. */
export async function exportCsvFile(filename: string, csv: string): Promise<void> {
  if (Platform.OS !== 'web') {
    // ponytail: shares the text, not a file; add expo-file-system and share a file URI if a .csv attachment is wanted.
    await Share.share({ title: filename, message: csv });
    return;
  }
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // Safari starts the download after click returns
}
