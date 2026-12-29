import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { localToday } from '@/features/coach/lib/clock';
import { saveTargets } from '@/features/profile/saveTargets';
import { useAuth } from '@/lib/auth';

import { useDecideTdeeReview, useLatestTdeeReview, useTargetRowsAround } from './api';
import { acceptedTargets, openAnswer, restoredTargets } from './calorieAnswer';
import type { ReviewOffer } from './tdeeReview';

type Step = 'accept' | 'keep' | 'undo';

/**
 * Answering a calorie proposal (HLT-03), the same way on the Plan tab and in the weekly meeting.
 * `answered` survives a reload: it is read from the server and stays for the 24 hours an undo works.
 * Each action resolves to true once it is saved and the screen has the new numbers.
 */
export function useCalorieAnswer() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const today = localToday();
  const review = useLatestTdeeReview(true);
  const rows = useTargetRowsAround();
  const decide = useDecideTdeeReview();
  const [busy, setBusy] = useState<Step | null>(null);
  const [failed, setFailed] = useState<Step | null>(null);
  // Stops a second press that comes before the buttons are disabled.
  const locked = useRef(false);

  const answered = openAnswer(review.data ?? null, rows.data ?? [], new Date(), today);

  const run = async (step: Step, work: (userId: string) => Promise<unknown>): Promise<boolean> => {
    if (locked.current || !user) return false;
    locked.current = true;
    setBusy(step);
    setFailed(null);
    let ok = true;
    try {
      await work(user.id);
    } catch {
      ok = false;
      setFailed(step);
    }
    // Also after a failure: the first half may have been saved.
    await qc.invalidateQueries({ queryKey: ['nutrition'] });
    locked.current = false;
    setBusy(null);
    return ok;
  };

  return {
    answered,
    busy,
    failed,
    accept: (offer: ReviewOffer) =>
      run('accept', async (userId) => {
        await saveTargets(acceptedTargets(userId, offer, today));
        await decide.mutateAsync({ id: offer.proposal.id, decision: 'accepted' });
      }),
    keep: (offer: ReviewOffer) => run('keep', () => decide.mutateAsync({ id: offer.proposal.id, decision: 'declined' })),
    undo: () =>
      run('undo', async () => {
        if (!answered) return;
        const { from, previous } = answered;
        if (from && previous) await saveTargets(restoredTargets({ from, previous }, today));
        await decide.mutateAsync({ id: answered.id, decision: 'undo' });
      }),
  };
}
