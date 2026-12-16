import { type BodyweightRange, kgToLb, type UnitPref } from '@kiln/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatInt } from '../components/dates';
import { LegendMark, ON_CREAM, ON_TILE, Segmented, shortDate, TrendChart, VolumeBars, WeekBars } from '../components/ProgressCharts';
import { TabBar } from '../components/TabBar';
import { colors, layout, space, tabular, type } from '../components/theme';
import { Button, ErrorText, Tile } from '../components/ui';
import { buildUserExportCsvs, type ExportKind, exportCsvFile } from '../data/export';
import { loadProgress, type Progress } from '../data/progress';
import { localDate } from '../data/rows';
import { dbReady } from '../db/client';

const RANGE_OPTIONS: { value: Exclude<BodyweightRange, 'all'>; label: string }[] = [
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: '1y', label: '1Y' },
];
const EXPORTS: { kind: ExportKind; label: string }[] = [
  { kind: 'nutrition', label: 'Nutrition' },
  { kind: 'bodyweight', label: 'Bodyweight' },
  { kind: 'workouts', label: 'Workouts' },
];

/** Chart values in the display unit, so gridlines land on round numbers of that unit. */
const inUnit = (kg: number, unit: UnitPref) => (unit === 'lb' ? kgToLb(kg) : kg);
const axis = (v: number) => String(Math.round(v * 10) / 10);
/** kg → the profile's unit, one decimal, for display only. */
const weight = (kg: number, unit: UnitPref) => `${inUnit(kg, unit).toFixed(1)} ${unit}`;
/** The focus ring's board halo (`focusRing` in ui.tsx). */
const FOCUS_HALO = 6;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function ProgressScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        try {
          setData(await loadProgress(await dbReady, localDate(0)));
          setError(null);
        } catch {
          setError('Could not load your progress.');
        }
      })();
    }, []),
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + layout.tabBarSpace }]}
        style={styles.flex}
      >
        <Text accessibilityRole="header" style={[type.largeTitle, styles.ink, styles.title]}>
          Progress
        </Text>
        {error ? <ErrorText>{error}</ErrorText> : null}
        {data ? (
          <>
            <BodyweightTile data={data} />
            <Text aria-level={2} role="heading" style={[type.heading, styles.ink, styles.section]}>
              Nutrition
            </Text>
            <AdherenceTile data={data} />
            <Text aria-level={2} role="heading" style={[type.heading, styles.ink, styles.section]}>
              Training
            </Text>
            <VolumeTile data={data} />
            <StrengthTile data={data} />
            <ExportTile today={data.today} />
          </>
        ) : null}
      </ScrollView>

      <TabBar
        active="progress"
        tabs={[
          { key: 'food', label: 'Food', icon: 'food', onPress: () => router.dismissTo('/') },
          { key: 'train', label: 'Workouts', icon: 'lift' },
          { key: 'progress', label: 'Progress', icon: 'progress' },
          { key: 'me', label: 'You', icon: 'me' },
        ]}
      />
    </View>
  );
}

function BodyweightTile({ data }: { data: Progress }) {
  const [range, setRange] = useState<Exclude<BodyweightRange, 'all'>>('30d');
  const series = data.bodyweight[range];
  const { unit, latest } = data;
  return (
    <Tile cream style={styles.lead}>
      <View style={styles.leadHead}>
        <View style={styles.flex}>
          <Text style={[type.overline, styles.onCreamMuted]}>Bodyweight</Text>
          {latest ? (
            <>
              <Text style={[type.display, styles.onCream]}>{weight(latest.kg, unit)}</Text>
              <Text style={[type.small, tabular, styles.onCreamMuted]}>
                7-day average {weight(latest.avgKg, unit)} · {shortDate(latest.date)}
              </Text>
            </>
          ) : (
            <Text aria-level={2} role="heading" style={[type.title, styles.onCream]}>
              No weigh-ins yet
            </Text>
          )}
        </View>
      </View>
      {latest ? (
        <>
          <Segmented label="Bodyweight range" onChange={setRange} onCream options={RANGE_OPTIONS} value={range} />
          {series.points.length > 0 ? (
            <>
              <TrendChart
                dots={series.points.map((p) => ({ date: p.date, value: inUnit(p.kg, unit) }))}
                format={axis}
                ink={ON_CREAM}
                label={`Bodyweight, ${plural(series.points.length, 'weigh-in')} from ${shortDate(series.points[0]!.date)} to ${shortDate(latest.date)}; 7-day average now ${weight(latest.avgKg, unit)}`}
                line={series.average.map((p) => ({ date: p.date, value: inUnit(p.kg, unit) }))}
              />
              <View style={styles.legend}>
                <LegendMark color={ON_CREAM.dot} kind="dot" />
                <Text style={[type.caption, styles.onCreamMuted]}>Weigh-ins</Text>
                <LegendMark color={ON_CREAM.line} kind="line" />
                <Text style={[type.caption, styles.onCreamMuted]}>7-day average</Text>
              </View>
            </>
          ) : (
            <Text style={[type.small, styles.onCreamMuted]}>No weigh-ins in this range. Try a longer one.</Text>
          )}
        </>
      ) : (
        <Text style={[type.small, styles.onCreamMuted]}>Log your weight from Today and your trend shows here.</Text>
      )}
    </Tile>
  );
}

function AdherenceTile({ data }: { data: Progress }) {
  const weeks = data.adherence;
  const logged = weeks.filter((w) => w.daysLogged > 0);
  const recent = logged.at(-1);
  const withTarget = weeks.reduce((n, w) => n + w.daysWithTarget, 0);
  const onTarget = weeks.reduce((n, w) => n + w.daysOnTarget, 0);
  return (
    <Tile style={styles.tile}>
      <View>
        <Text style={[type.overline, styles.muted]}>Calories · last 8 weeks</Text>
        <Text aria-level={3} role="heading" style={[type.heading, styles.ink]}>
          {withTarget > 0 ? `${onTarget} of ${plural(withTarget, 'day')} on target` : logged.length > 0 ? 'No target set yet' : 'Nothing logged yet'}
        </Text>
        <Text style={[type.small, styles.muted]}>
          {logged.length > 0 ? 'Within 10% of your calorie target. Days you didn’t log don’t count.' : 'Log food for a few days to see weekly adherence.'}
        </Text>
      </View>
      {recent ? (
        <>
          <WeekBars
            label={weeks
              .map((w) => `Week of ${shortDate(w.weekStart)}: ${w.avg ? `${formatInt(w.avg.kcal)} kcal a day` : 'nothing logged'}${w.target ? `, target ${formatInt(w.target.kcal)}` : ''}`)
              .join('. ')}
            weeks={weeks.map((w) => ({ weekStart: w.weekStart, value: w.avg?.kcal ?? null, target: w.target?.kcal ?? null }))}
          />
          <View style={styles.legendDark}>
            <LegendMark color={colors.sand} kind="dot" />
            <Text style={[type.caption, styles.muted]}>Average kcal a day</Text>
            <LegendMark color={colors.ink} kind="line" />
            <Text style={[type.caption, styles.muted]}>Target</Text>
          </View>
          <View style={styles.statsHead}>
            <Text style={[type.overline, styles.muted]}>
              {recent === weeks.at(-1) ? 'This week' : `Week of ${shortDate(recent.weekStart)}`} · {plural(recent.daysLogged, 'day')} logged
            </Text>
          </View>
          <View style={styles.stats}>
            {(
              [
                ['Calories', recent.avg!.kcal, recent.target?.kcal, 'kcal'],
                ['Protein', recent.avg!.protein_g, recent.target?.protein_g, 'g'],
                ['Carbs', recent.avg!.carbs_g, recent.target?.carbs_g, 'g'],
                ['Fat', recent.avg!.fat_g, recent.target?.fat_g, 'g'],
              ] as const
            ).map(([name, value, target, unit]) => (
              <View key={name} style={styles.stat}>
                <Text style={[type.caption, styles.muted]}>{name}</Text>
                <Text style={[type.stat, styles.ink]}>{formatInt(value)}</Text>
                <Text style={[type.caption, tabular, styles.muted]}>{target !== undefined ? `of ${formatInt(target)} ${unit}` : unit}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </Tile>
  );
}

function VolumeTile({ data }: { data: Progress }) {
  const total = data.volume.reduce((n, v) => n + v.thisWeek.sets, 0);
  const tonnage = data.volume.reduce((n, v) => n + v.thisWeek.kg, 0);
  const moved = inUnit(tonnage, data.unit);
  return (
    <Tile style={styles.tile}>
      <View>
        <Text style={[type.overline, styles.muted]}>Working sets per muscle</Text>
        <Text aria-level={3} role="heading" style={[type.heading, styles.ink]}>
          {data.volume.length > 0 ? `${plural(total, 'set')} this week` : 'No workouts yet'}
        </Text>
        <Text style={[type.small, styles.muted]}>
          {data.volume.length > 0
            ? `${formatInt(moved)} ${data.unit} lifted. The tick is your weekly average over the 4 weeks before.`
            : 'Finish a workout and your sets per muscle show here.'}
        </Text>
      </View>
      {data.volume.length > 0 ? <VolumeBars rows={data.volume.map((v) => ({ muscle: v.muscle, sets: v.thisWeek.sets, average: v.average.sets }))} /> : null}
    </Tile>
  );
}

function StrengthTile({ data }: { data: Progress }) {
  const [picked, setPicked] = useState<string | null>(null);
  const lift = data.lifts.find((l) => l.exercise_id === picked) ?? data.lifts[0];
  const options = useMemo(() => data.lifts.slice(0, 8).map((l) => ({ value: l.exercise_id, label: l.name })), [data.lifts]);
  const prs = lift ? lift.points.filter((p) => p.pr).length : 0;
  const fmt = (kg: number) => weight(kg, data.unit);
  return (
    <Tile style={styles.tile}>
      <View>
        <Text style={[type.overline, styles.muted]}>Strength · estimated 1RM</Text>
        <Text aria-level={3} role="heading" numberOfLines={2} style={[type.heading, styles.ink]}>
          {lift ? lift.name : 'No lifts yet'}
        </Text>
        {!lift ? <Text style={[type.small, styles.muted]}>Log a few sessions to see your estimated one-rep max per lift.</Text> : null}
      </View>
      {lift ? (
        <>
          {options.length > 1 ? (
            <ScrollView contentContainerStyle={styles.liftPicker} horizontal showsHorizontalScrollIndicator={false} style={styles.liftScroll}>
              <Segmented label="Lift" onChange={setPicked} options={options} value={lift.exercise_id} />
            </ScrollView>
          ) : null}
          <TrendChart
            dots={lift.points.map((p) => ({ date: p.date, value: inUnit(p.e1rm, data.unit) }))}
            format={axis}
            ink={ON_TILE}
            label={`${lift.name} estimated 1RM over ${plural(lift.points.length, 'session')}, best ${fmt(lift.bestE1rm.value)}, ${plural(prs, 'PR')}`}
            line={lift.points.map((p) => ({ date: p.date, value: inUnit(p.e1rm, data.unit) }))}
            marked={lift.points.map((p) => p.pr)}
          />
          <View style={styles.legendDark}>
            <LegendMark color={colors.sand} kind="dot" />
            <Text style={[type.caption, styles.muted]}>Session best</Text>
            <LegendMark color={colors.cream} kind="pr" />
            <Text style={[type.caption, styles.muted]}>PR session · {prs}</Text>
          </View>
          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text style={[type.caption, styles.muted]}>Best e1RM</Text>
              <Text style={[type.stat, styles.ink]}>{fmt(lift.bestE1rm.value)}</Text>
              <Text style={[type.caption, styles.muted]}>{shortDate(lift.bestE1rm.date)}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={[type.caption, styles.muted]}>Heaviest</Text>
              <Text style={[type.stat, styles.ink]}>{fmt(lift.heaviest.kg)}</Text>
              <Text style={[type.caption, styles.muted]}>{shortDate(lift.heaviest.date)}</Text>
            </View>
          </View>
        </>
      ) : null}
    </Tile>
  );
}

function ExportTile({ today }: { today: string }) {
  const [busy, setBusy] = useState<ExportKind | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const run = async (kind: ExportKind, label: string) => {
    if (busy) return;
    setBusy(kind);
    setStatus(null);
    try {
      const file = (await buildUserExportCsvs(await dbReady, today))[kind];
      if (file.empty) setStatus({ text: `Nothing to export yet: log some ${label.toLowerCase()} first.` });
      else {
        await exportCsvFile(file.filename, file.csv);
        setStatus({ text: `${label} exported as ${file.filename}.` });
      }
    } catch {
      setStatus({ text: `Could not export ${label.toLowerCase()}.`, error: true });
    } finally {
      setBusy(null);
    }
  };
  return (
    <Tile style={styles.tile}>
      <View>
        <Text aria-level={2} role="heading" style={[type.heading, styles.ink]}>
          Export data
        </Text>
        <Text style={[type.small, styles.muted]}>Everything you’ve logged, as CSV for any spreadsheet. Your data is yours.</Text>
      </View>
      <View style={styles.exports}>
        {EXPORTS.map((e) => (
          <Button
            key={e.kind}
            accessibilityLabel={`Export ${e.label.toLowerCase()} CSV`}
            disabled={busy !== null}
            label={busy === e.kind ? 'Exporting…' : e.label}
            onPress={() => void run(e.kind, e.label)}
            variant="sand"
          />
        ))}
      </View>
      {status?.error ? <ErrorText>{status.text}</ErrorText> : null}
      {status && !status.error ? (
        <Text accessibilityLiveRegion="polite" role="status" style={[type.small, styles.soft]}>
          {status.text}
        </Text>
      ) : null}
    </Tile>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.board },
  flex: { flex: 1, minWidth: 0 },
  content: {
    paddingHorizontal: layout.gutter,
    width: '100%',
    maxWidth: layout.maxWidth + layout.gutter * 2,
    alignSelf: 'center',
    gap: space.md,
  },
  title: { marginBottom: space.sm },
  section: { marginTop: space.md },
  lead: { padding: space.xl - 2, gap: space.lg },
  leadHead: { flexDirection: 'row', alignItems: 'flex-start' },
  tile: { padding: space.lg + 2, gap: space.lg },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  legendDark: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap', marginTop: -space.sm },
  statsHead: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.md, marginBottom: -space.sm },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, minWidth: 0, gap: 2 },
  // The 6px padding leaves room for the focus ring's halo (a scroller clips overflow); the margin cancels it in the layout.
  liftPicker: { padding: FOCUS_HALO, paddingRight: space.sm + FOCUS_HALO },
  liftScroll: { margin: -FOCUS_HALO },
  exports: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  ink: { color: colors.ink },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  onCream: { color: colors.onCream },
  onCreamMuted: { color: colors.onCreamMuted },
});
