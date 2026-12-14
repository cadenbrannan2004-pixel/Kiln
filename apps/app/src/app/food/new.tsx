import { useLocalSearchParams, useRouter } from 'expo-router';

import { useUserId } from '../../auth';
import { EMPTY_FOOD, FoodForm, FoodScreen } from '../../components/FoodForm';
import { saveFood } from '../../data/foods';
import { dbReady } from '../../db/client';

/** `/food/new?name=<search term>`: a custom food, saved per 100 g; back to search, where it now matches. */
export default function NewFoodScreen() {
  const userId = useUserId();
  const router = useRouter();
  const { name } = useLocalSearchParams<{ name?: string | string[] }>();
  const prefill = (Array.isArray(name) ? name[0] : name) ?? '';
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <FoodScreen onBack={done} subtitle="Your own food" title="New food">
      <FoodForm
        initial={{ ...EMPTY_FOOD, name: prefill.trim().slice(0, 200) }}
        onSubmit={async (values) => {
          await saveFood(await dbReady, userId, { ...values, source: 'custom', source_id: null });
          done();
        }}
        submitLabel="Save food"
      />
    </FoodScreen>
  );
}
