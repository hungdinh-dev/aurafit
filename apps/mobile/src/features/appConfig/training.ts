import { workout } from '@aurafit/core';

import { z } from '@/lib/zod';

/**
 * Body of the `training` config (ADM-22): the rules for a workout nobody ended. The limits and the
 * defaults live in `packages/core/src/workout/trainingRules.ts`, which the server reads too.
 */
export type TrainingRules = workout.TrainingRules;

export const trainingConfigSchema: z.ZodType<TrainingRules> = z
  .object({ remind: z.boolean(), remindAfterMin: z.number(), autoEndHours: z.number() })
  .refine(workout.isValidTrainingRules);
