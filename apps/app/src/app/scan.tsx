import type { Food } from '@kiln/core';
import { type BarcodeScanningResult, type BarcodeType, CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { useUserId } from '../auth';
import { AddFoodSheet } from '../components/AddFoodSheet';
import { FoodScreen } from '../components/FoodForm';
import { colors, radius, space, type } from '../components/theme';
import { Button, ErrorText, Field, Tile } from '../components/ui';
import { useMealTarget } from '../components/useMealTarget';
import { lookupBarcode } from '../data/foodSearch';
import { logFood } from '../data/log';
import { dbReady } from '../db/client';

const TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];
// The same rule `food/new` applies to its `barcode` param; other camera reads (a QR code, a misread) are ignored.
const BARCODE = /^\d{8,14}$/;

/** The last code looked up and what came of it (a found food opens the amount step instead). */
type Status = { code: string; kind: 'looking' | 'missing' | 'offline' | 'failed' };

/**
 * Web scans only with the browser's own BarcodeDetector: the fallback expo-camera loads fetches a wasm file
 * from a CDN, which the site's CSP blocks. Everywhere else (and always) the number can be typed in.
 */
async function webCanScan(): Promise<boolean> {
  const Detector = (globalThis as { BarcodeDetector?: { getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (!Detector) return false;
  try {
    return (await Detector.getSupportedFormats()).includes('ean_13');
  } catch {
    return false;
  }
}

/** `/scan` with the same target params as `/search`: camera or typed barcode → the same amount step. */
export default function ScanScreen() {
  const userId = useUserId();
  const router = useRouter();
  const { target, label, linkError } = useMealTarget(userId);
  const [permission, requestPermission] = useCameraPermissions();
  const [canScan, setCanScan] = useState(Platform.OS !== 'web');
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [picked, setPicked] = useState<Food | null>(null);
  // One lookup per detection: the camera fires many events for one code before a render can pause it.
  const busy = useRef(false);
  // Bumped by every lookup, "Scan another" and unmount, so a slower, older answer is dropped.
  const req = useRef(0);
  // The code sent to "Create food"; coming back looks it up once, so the new food opens at once.
  const creating = useRef<string | null>(null);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(
    () => () => {
      req.current += 1;
    },
    [],
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let live = true;
    void webCanScan().then((ok) => {
      if (live) setCanScan(ok);
    });
    return () => {
      live = false;
    };
  }, []);

  const lookup = useCallback(
    async (code: string) => {
      const id = ++req.current;
      busy.current = true;
      setStatus({ code, kind: 'looking' });
      let next: Status | null = null;
      let food: Food | null = null;
      try {
        const r = await lookupBarcode(await dbReady, userId, code);
        if (r.food) food = r.food;
        else next = { code, kind: r.offline ? 'offline' : 'missing' };
      } catch {
        next = { code, kind: 'failed' };
      }
      if (id !== req.current) return;
      setPicked(food);
      setStatus(next);
    },
    [userId],
  );

  useFocusEffect(
    useCallback(() => {
      const code = creating.current;
      creating.current = null;
      if (code) void lookup(code);
    }, [lookup]),
  );

  const onScanned = ({ data }: BarcodeScanningResult) => {
    const code = data.trim();
    if (busy.current || !BARCODE.test(code)) return;
    void lookup(code);
  };

  const submitTyped = () => {
    if (status?.kind === 'looking') return;
    const code = typed.trim();
    if (!BARCODE.test(code)) {
      setTypedError('A barcode is 8 to 14 digits.');
      return;
    }
    void lookup(code);
  };

  const scanAgain = () => {
    req.current += 1;
    setStatus(null);
    busy.current = false;
  };

  const handleAdd = async (grams: number) => {
    if (!target || !picked) return;
    await logFood(await dbReady, userId, target, { food_id: picked.id, grams });
    setPicked(null);
    router.dismissTo('/');
  };

  const scanning = !picked && !status;

  return (
    <FoodScreen onBack={goBack} subtitle={label ?? undefined} title="Scan barcode">
      {linkError ? (
        <Tile style={styles.section}>
          <ErrorText>{linkError}</ErrorText>
          <Button label="Back to Today" onPress={() => router.replace('/')} style={styles.start} variant="sand" />
        </Tile>
      ) : (
        <>
          <Tile style={styles.section}>
            {!canScan ? (
              <Text style={[type.small, styles.muted]}>This browser can&apos;t read barcodes with the camera. Type the number from the pack below.</Text>
            ) : !permission ? null : permission.granted ? (
              <View style={styles.camera}>
                <CameraView
                  barcodeScannerSettings={{ barcodeTypes: TYPES }}
                  facing="back"
                  onBarcodeScanned={scanning ? onScanned : undefined}
                  style={StyleSheet.absoluteFill}
                />
              </View>
            ) : permission.canAskAgain && !(Platform.OS === 'web' && permission.status === 'denied') ? (
              // expo-camera on web always says canAskAgain, but a browser that blocked the camera never asks again.
              <>
                <Text style={[type.body, styles.ink]}>Kiln uses the camera only to read barcodes. Nothing is recorded or saved.</Text>
                <Button label="Allow camera" onPress={() => void requestPermission()} style={styles.start} variant="sand" />
              </>
            ) : (
              <>
                <Text style={[type.body, styles.ink]}>
                  {Platform.OS === 'web'
                    ? 'Camera access is blocked for this site. Allow it in the browser’s site settings to scan, or type the number below.'
                    : 'Camera access is off for Kiln. Turn it on in Settings to scan, or type the number below.'}
                </Text>
                {Platform.OS !== 'web' ? (
                  <Button label="Open Settings" onPress={() => void Linking.openSettings()} style={styles.start} variant="sand" />
                ) : null}
              </>
            )}
          </Tile>

          <View style={styles.typedRow}>
            <View style={styles.flex}>
              <Field
                error={typedError ?? undefined}
                keyboardType="number-pad"
                label="Barcode number"
                maxLength={14}
                onChangeText={(v) => {
                  setTyped(v);
                  setTypedError(null);
                }}
                onSubmitEditing={submitTyped}
                placeholder="5012345678900"
                returnKeyType="search"
                value={typed}
              />
            </View>
            <Button
              disabled={typed.trim() === '' || status?.kind === 'looking'}
              label="Look up"
              onPress={submitTyped}
              style={styles.lookUp}
              variant="cream"
            />
          </View>

          {status?.kind === 'looking' ? (
            <View accessibilityLiveRegion="polite" style={styles.row}>
              <ActivityIndicator color={colors.inkMuted} />
              <Text style={[type.small, styles.muted]}>Looking up {status.code}…</Text>
            </View>
          ) : status ? (
            <Tile style={styles.section}>
              <Text accessibilityLiveRegion="polite" style={[type.body, styles.ink]}>
                {status.kind === 'missing'
                  ? `No food has barcode ${status.code} yet. Create it once and scanning finds it from then on.`
                  : status.kind === 'offline'
                    ? `Can't look up ${status.code}: a new barcode needs a connection the first time. Foods you've scanned before work offline.`
                    : `Could not look up ${status.code}.`}
              </Text>
              <View style={styles.row}>
                {status.kind === 'missing' ? (
                  <Button
                    label="Create food"
                    onPress={() => {
                      creating.current = status.code;
                      router.push({ pathname: '/food/new', params: { barcode: status.code } });
                    }}
                    variant="sand"
                  />
                ) : (
                  <Button label="Try again" onPress={() => void lookup(status.code)} variant="sand" />
                )}
                <Button label="Scan another" onPress={scanAgain} />
              </View>
            </Tile>
          ) : null}
        </>
      )}

      {picked && label ? (
        <AddFoodSheet
          food={picked}
          mealLabel={label}
          onAdd={handleAdd}
          onClose={() => {
            setPicked(null);
            busy.current = false;
          }}
          onEdit={() => {
            setPicked(null);
            busy.current = false;
            router.push(`/food/${picked.id}`);
          }}
        />
      ) : null}
    </FoodScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  section: { gap: space.lg, padding: space.xl - 2 },
  camera: { height: 280, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.board },
  typedRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  lookUp: { minHeight: 48 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  start: { alignSelf: 'flex-start' },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
});
