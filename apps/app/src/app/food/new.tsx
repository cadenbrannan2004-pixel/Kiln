import { useLocalSearchParams, useRouter } from 'expo-router';

import { useUserId } from '../../auth';
import { EMPTY_FOOD, FoodForm, FoodScreen } from '../../components/FoodForm';
import { saveFood } from '../../data/foods';
import { dbReady } from '../../db/client';

const one = (p: string | string[] | undefined) => (Array.isArray(p) ? p[0] : p) ?? '';

/**
 * `/food/new?name=<search term>` or `?barcode=<code>`: a custom food, saved per 100 g. A barcode is kept
 * as its `source_id`, so scanning that code finds it next time, offline too. Then back to search or scan.
 */
export default function NewFoodScreen() {
  const userId = useUserId();
  const router = useRouter();
  const params = useLocalSearchParams<{ name?: string | string[]; barcode?: string | string[] }>();
  const barcode = /^\d{8,14}$/.test(one(params.barcode).trim()) ? one(params.barcode).trim() : null;
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <FoodScreen onBack={done} subtitle={barcode ? `Your own food · barcode ${barcode}` : 'Your own food'} title="New food">
      <FoodForm
        initial={{ ...EMPTY_FOOD, name: one(params.name).trim().slice(0, 200) }}
        onSubmit={async (values) => {
          await saveFood(await dbReady, userId, { ...values, source: 'custom', source_id: barcode });
          done();
        }}
        submitLabel="Save food"
      />
    </FoodScreen>
  );
}
