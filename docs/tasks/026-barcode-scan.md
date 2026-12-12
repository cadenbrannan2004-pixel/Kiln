# 026 · Barcode scan (and the M2 exit check)
Owner: antigravity   Branch: task/026-barcode-scan   Depends: 021, 025 (both touch `search.tsx`)
Contract: `lookupBarcode(db, userId, code)` → `{ food, offline }` (021): local first, so a food scanned once logs offline; `food: null` with `offline: true` means never scanned and no connection, with `offline: false` it means not found. Camera via `expo-camera` `CameraView` barcode scanning (EAN-13, EAN-8, UPC-A, UPC-E); new dep, justify it. Web: use the camera where `CameraView` scanning works in the browser, else a manual barcode field (the field exists on every platform). `vercel.json` already allows `camera=(self)`. Not found → offer "create custom food" (025) with the barcode noted. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must), [§4 M2 exit](../PDR.md#4-milestones).
Files to touch: `apps/app/src/app/scan.tsx` (new), `apps/app/src/app/search.tsx` (enable the link), `apps/app/app.json` (expo-camera plugin + iOS camera usage text), `apps/app/package.json`, `pnpm-lock.yaml`, `apps/app/src/components/**`, `apps/app/src/app/_layout.tsx` (only to add `scan` as `<Stack.Screen>` inside `<Stack.Protected guard={!!session}>`: a route left out is reachable signed out, and its `useUserId()` throws)
Do not touch: `apps/app/src/data/**`, `apps/app/src/db/**`, `packages/core/**`, `vercel.json`
Acceptance:
- [ ] Camera permission asked once with a clear reason; denied → manual field and a settings hint
- [ ] A scan goes to the same amount step as search (024), meal target passed through from the route (`meal` or `date`+`at`, card 030); one scan per detection (no duplicate pushes)
- [ ] Unknown barcode → "not found" with "create custom food"; offline and never scanned → "needs a connection the first time"
- [ ] **M2 exit:** on the iOS sim with the network off, a food scanned before is logged from Today → scan/manual code → add in under 15 s (screen recording)
- [ ] Signed out, opening `/scan` by URL lands on `/sign-in`
- [ ] Clean `pnpm i --frozen-lockfile`; screenshots at 360px and 1280px (scanner or manual field, not-found state); `pnpm check` green
