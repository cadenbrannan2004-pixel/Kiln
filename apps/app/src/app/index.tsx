import { eq } from 'drizzle-orm';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { dbReady } from '../db/client';
import { bodyweight } from '../db/schema';

export default function Today() {
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    // ponytail: spike check for card 001; replace with the real Today screen.
    (async () => {
      const db = await dbReady;
      const id = `${Date.now()}-${Math.random()}`; // spike id; real uuids arrive with the sync card
      const now = new Date().toISOString();
      await db.insert(bodyweight).values({ id, user_id: 'local', date: now.slice(0, 10), kg: 80, updated_at: now });
      const [row] = await db.select().from(bodyweight).where(eq(bodyweight.id, id));
      const rows = await db.select().from(bodyweight);
      setStatus(`rows: ${rows.length} · read back kg: ${row?.kg}`);
    })().catch((e) => setStatus(`error: ${String(e)}`));
  }, []);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text>Kiln</Text>
      <Text>{status}</Text>
    </View>
  );
}
