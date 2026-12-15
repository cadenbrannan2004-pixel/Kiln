import type { Food } from '@kiln/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { FoodForm, FoodScreen } from '../../components/FoodForm';
import { textFromFood } from '../../components/foodValues';
import { space } from '../../components/theme';
import { Button, ErrorText, Tile } from '../../components/ui';
import { deleteFood, getFood, updateFood } from '../../data/foods';
import { dbReady } from '../../db/client';

const SOURCE = { custom: 'Your own food', usda: 'From USDA', off: 'From Open Food Facts' } as const;

/** `/food/<id>`: edit or delete a saved food. A deleted, unknown or shared everyday food (no `user_id`) is "not found" (`getFood` keeps deleted rows for old logs). */
export default function EditFoodScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  // The load for `id`: the food, null when missing or deleted, or failed.
  const [found, setFound] = useState<{ id: string; food: Food | null; failed?: boolean } | null>(null);
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const f = await getFood(await dbReady, id);
        if (live) setFound({ id, food: f && !f.deleted_at && f.user_id !== null ? f : null });
      } catch {
        if (live) setFound({ id, food: null, failed: true });
      }
    })();
    return () => {
      live = false;
    };
  }, [id]);

  const current = found?.id === id ? found : undefined; // undefined while loading
  const food = current?.food;

  if (current && !food) {
    return (
      <FoodScreen onBack={done} title="Edit food">
        <Tile style={styles.section}>
          <ErrorText>{current.failed ? 'Could not load this food.' : 'This food was not found. It may have been deleted.'}</ErrorText>
          <Button label="Go back" onPress={done} style={styles.start} variant="sand" />
        </Tile>
      </FoodScreen>
    );
  }

  return (
    <FoodScreen onBack={done} subtitle={food ? SOURCE[food.source] : undefined} title="Edit food">
      {food ? (
        <FoodForm
          key={food.id}
          initial={textFromFood(food)}
          note="Changes also apply to entries you already logged with this food."
          onDelete={async () => {
            await deleteFood(await dbReady, food.id);
            done();
          }}
          onSubmit={async (values) => {
            await updateFood(await dbReady, food.id, values);
            done();
          }}
          submitLabel="Save changes"
        />
      ) : null}
    </FoodScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.lg, padding: space.xl - 2 },
  start: { alignSelf: 'flex-start' },
});
