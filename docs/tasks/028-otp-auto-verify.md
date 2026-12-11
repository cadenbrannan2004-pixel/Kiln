# 028 · Sign-in: verify as soon as the code is complete
Owner: antigravity   Branch: task/028-otp-auto-verify   Depends: 020
Contract: in the code step, when the field reaches 6 digits (typed, pasted, or iOS one-time-code autofill), run the same verify call once, with no extra tap. It fires only when the value changes to a new 6-digit value, never while a request is pending, and never again for the same value after a failure (the user edits the code to retry). The Verify button stays. No new dependency.
Files to touch: `apps/app/src/app/sign-in.tsx`, `docs/tasks/028-otp-auto-verify.md` (this card)
Do not touch: everything else
Acceptance:
- [ ] Typing the 6th digit verifies without pressing Verify; pasting "123 456" verifies exactly once
- [ ] A wrong code shows "That code didn't work." once (no retry loop); editing it to a different 6-digit value verifies again
- [ ] The Verify button still works; no second request while one is pending
- [ ] Screenshot or recording of the paste path at 360px; `pnpm check` green
