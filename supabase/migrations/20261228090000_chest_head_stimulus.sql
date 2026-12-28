-- =============================================================================
-- 06-workout (data only): upper / mid / lower chest share of the chest exercises
-- that loaded the three parts equally. Same rule as packages/core/src/workout/chest.ts
-- (bench angle; our own rule). No schema change; the `exercise_muscles` view keeps its values.
-- =============================================================================
with share (angle, head_code, stimulus) as (values
  ('incline', 'chest_upper', 1.00),
  ('incline', 'chest_middle', 0.60),
  ('incline', 'chest_lower', 0.20),
  ('flat', 'chest_upper', 0.50),
  ('flat', 'chest_middle', 1.00),
  ('flat', 'chest_lower', 0.50),
  ('decline', 'chest_upper', 0.20),
  ('decline', 'chest_middle', 0.60),
  ('decline', 'chest_lower', 1.00)
), angles (angle, slugs) as (values
  ('incline', array[
    'decline_push_up', 'hammer_grip_incline_db_bench_press', 'incline_cable_chest_press', 'incline_cable_fly',
    'incline_dumbbell_bench_with_palms_facing_in', 'incline_dumbbell_flyes',
    'incline_dumbbell_flyes_with_a_twist', 'leverage_incline_chest_press', 'low_cable_crossover',
    'push_ups_with_feet_elevated', 'push_ups_with_feet_on_an_exercise_ball',
    'smith_machine_incline_bench_press'
  ]),
  ('flat', array[
    'alternating_floor_press', 'around_the_worlds', 'band_chest_press', 'barbell_guillotine_bench_press',
    'behind_head_chest_stretch', 'bench_press_with_bands', 'bent_arm_dumbbell_pullover', 'bodyweight_flyes',
    'butterfly', 'cable_chest_press', 'cable_iron_cross', 'chain_press',
    'chest_and_front_of_shoulder_stretch', 'chest_push_from_3_point_stance', 'chest_push_multiple_response',
    'chest_push_single_response', 'chest_push_with_run_release', 'chest_stretch_on_stability_ball',
    'clock_push_up', 'cross_over_with_bands', 'drop_push', 'dumbbell_bench_press_with_neutral_grip',
    'dumbbell_flyes', 'dynamic_chest_stretch', 'elbows_back', 'extended_range_one_arm_kettlebell_floor_press',
    'flat_bench_cable_flyes', 'forward_drag_with_press', 'front_raise_and_pullover', 'heavy_bag_thrust',
    'incline_push_up', 'incline_push_up_depth_jump', 'incline_push_up_medium', 'incline_push_up_reverse_grip',
    'incline_push_up_wide', 'isometric_chest_squeezes', 'isometric_wipers', 'kettlebell_floor_press',
    'leg_over_floor_press', 'leverage_chest_press', 'medicine_ball_chest_pass', 'neck_press',
    'one_arm_dumbbell_bench_press', 'one_arm_flat_bench_dumbbell_flye', 'one_arm_kettlebell_floor_press',
    'plyo_kettlebell_pushups', 'plyo_push_up', 'push_up_to_side_plank', 'push_up_wide', 'pushups',
    'pushups_close_and_wide_hand_positions', 'single_arm_cable_crossover', 'single_arm_push_up',
    'smith_machine_bench_press', 'standing_cable_chest_press', 'straight_arm_dumbbell_pullover',
    'suspended_push_up', 'svend_press', 'wide_grip_barbell_bench_press'
  ]),
  ('decline', array[
    'decline_barbell_bench_press', 'decline_dumbbell_bench_press', 'decline_dumbbell_flyes',
    'decline_smith_press', 'leverage_decline_chest_press', 'smith_machine_decline_press',
    'wide_grip_decline_barbell_bench_press', 'wide_grip_decline_barbell_pullover'
  ])
)
update public.exercise_muscle_heads emh
set stimulus = s.stimulus
from angles a
join share s on s.angle = a.angle
join public.exercises e on e.slug = any (a.slugs)
where emh.exercise_id = e.id and emh.head_code = s.head_code and emh.stimulus <> s.stimulus;
