// GENERATED from supabase/migrations by supabase/scripts/pglite-check . Do not edit by hand.

/** Allowed values of `text` columns constrained by CHECK (col IN (...)) – the DB uses text + check instead of enums. */
export const DbValues = {
  account_deletions: {
    status: ['scheduled', 'cancelled', 'completed'],
  },
  admin_users: {
    role: ['owner', 'admin', 'content_editor', 'analyst', 'support'],
  },
  ai_requests: {
    kind: ['meal_image', 'meal_text', 'reanalyze'],
    status: ['ok', 'error', 'quota_exceeded'],
  },
  app_config_drafts: {
    key: ['survey', 'theme'],
  },
  app_config_versions: {
    key: ['survey', 'theme'],
  },
  badges: {
    rarity: ['common', 'rare', 'epic', 'legendary'],
  },
  barcode_products: {
    source: ['openfoodfacts', 'user'],
  },
  body_scans: {
    input_method: ['manual', 'photo', 'pdf'],
  },
  coach_settings: {
    free_day_mode: ['compensate', 'no_compensate'],
    strictness: ['gentle', 'standard', 'hardcore'],
    voice: ['bestie', 'coach', 'drama'],
  },
  coach_state: {
    aura_tier: ['gray', 'green', 'blue', 'purple', 'gold', 'red'],
    mood: ['radiant', 'sleepy', 'thirsty', 'hungry', 'fired_up', 'sad', 'neutral'],
  },
  consent_records: {
    purpose: ['health_data', 'ai_photo_analysis', 'ai_quality_research', 'analytics', 'story_sharing', 'marketing'],
    source: ['onboarding', 'settings', 'prompt'],
  },
  daily_scores: {
    result: ['excellent', 'pass', 'fail', 'incomplete'],
    strictness: ['gentle', 'standard', 'hardcore'],
  },
  duo_streaks: {
    status: ['active', 'ended'],
  },
  equipment_profiles: {
    kind: ['gym', 'home', 'bodyweight'],
  },
  exercise_media: {
    kind: ['gif', 'mp4', 'webp', 'image'],
    source: ['own', 'licensed', 'open_license'],
    variant: ['default', 'kai', 'mira'],
  },
  exercise_muscle_heads: {
    role: ['primary', 'secondary'],
  },
  exercises: {
    category: ['strength', 'warmup', 'mobility'],
    level: ['beginner', 'intermediate', 'advanced'],
    measure: ['reps', 'time', 'distance'],
    mechanic: ['compound', 'isolation'],
    movement_pattern: ['push_h', 'push_v', 'pull_h', 'pull_v', 'squat', 'hinge', 'lunge', 'core', 'carry'],
  },
  feedback: {
    kind: ['idea', 'bug', 'ai_wrong'],
    locale: ['vi', 'en'],
    platform: ['ios', 'android', 'web'],
  },
  food_catalog: {
    basis: ['per_serving', 'per_100g'],
    kind: ['dish', 'ingredient', 'builtin'],
  },
  free_days: {
    kind: ['quota', 'shield'],
  },
  friendships: {
    status: ['pending', 'accepted', 'blocked'],
  },
  goals: {
    goal_type: ['lose_fat', 'recomp', 'maintain', 'gain_muscle'],
    pace: ['slow', 'medium', 'fast', 'hard', 'auto'],
  },
  health_samples: {
    source: ['manual', 'apple_health', 'garmin', 'google_fit'],
    type: [
      'weight',
      'water',
      'sleep_session',
      'steps',
      'active_energy',
      'resting_hr',
      'cardio_session',
      'heart_rate',
      'blood_pressure',
      'waist',
      'lab_result',
      'mood',
      'feeling',
    ],
    unit: ['kg', 'ml', 'min', 'count', 'kcal', 'bpm', 'mmHg', 'cm', 'mmol/L', '%', 'umol/L', 'score'],
  },
  intake_day_marks: {
    mark: ['skip', 'complete'],
  },
  meal_entries: {
    meal_slot: ['breakfast', 'lunch', 'dinner', 'snack'],
    source: ['photo', 'text', 'library', 'recent', 'barcode'],
  },
  meal_plan_items: {
    dish_kind: ['food', 'recipe'],
    slot: ['breakfast', 'lunch', 'dinner', 'snack'],
  },
  meal_reactions: {
    reaction: ['fire', 'clap', 'heart', 'drool', 'strong'],
  },
  muscle_volume_targets: {
    source: ['default', 'auto', 'manual'],
  },
  muscles: {
    size: ['large', 'medium', 'small'],
    view: ['front', 'back', 'both'],
  },
  notification_preferences: {
    push_permission: ['default', 'granted', 'denied', 'unsupported'],
  },
  notifications: {
    kind: [
      'meal_reminder',
      'intake_check',
      'water_reminder',
      'weigh_reminder',
      'workout_reminder',
      'note_reminder',
      'streak_milestone',
      'streak_protected',
      'level_up',
      'badge_earned',
      'aura_tier_up',
      'perfect_week',
      'boss_spawned',
      'boss_defeated',
      'target_adjusted',
      'tdee_proposed',
      'weekly_meeting',
      'friend_request',
      'friend_accepted',
    ],
    push_state: ['pending', 'sent', 'skipped'],
  },
  nutrition_targets: {
    reason: ['initial', 'weekly_adjust', 'goal_change', 'manual'],
  },
  personal_records: {
    kind: ['max_load', 'est_1rm', 'max_reps', 'max_time', 'progression_level'],
  },
  profiles: {
    activity_level: ['sedentary', 'light', 'moderate', 'active', 'very_active'],
    character: ['kai', 'mira'],
    experience_level: ['beginner', 'intermediate', 'advanced'],
    locale: ['vi', 'en'],
    sex: ['male', 'female'],
  },
  program_templates: {
    equipment_kind: ['gym', 'home', 'bodyweight'],
    level: ['beginner', 'intermediate', 'advanced'],
    split: ['full_body', 'upper_lower', 'ppl'],
  },
  programs: {
    goal_type: ['lose_fat', 'recomp', 'maintain', 'gain_muscle'],
    schedule_mode: ['weekday', 'rotation'],
    split: ['full_body', 'upper_lower', 'ppl'],
    status: ['active', 'completed', 'archived'],
  },
  push_subscriptions: {
    platform: ['ios', 'android', 'desktop', 'other'],
  },
  quests: {
    stat: ['diet_discipline', 'protein', 'sleep', 'water', 'training', 'strength', 'body_progress', 'self_growth'],
  },
  recurring_activities: {
    action: ['replace', 'shift', 'lighter', 'keep'],
    intensity: ['light', 'moderate', 'hard'],
  },
  rest_periods: {
    reason: ['sick', 'travel', 'busy', 'period', 'other'],
  },
  saved_foods: {
    kind: ['item', 'combo'],
    usual_slot: ['breakfast', 'lunch', 'dinner', 'snack'],
  },
  scheduled_pushes: {
    kind: ['rest_done', 'focus_done', 'workout_idle'],
  },
  set_logs: {
    side: ['both', 'left', 'right'],
  },
  shield_ledger: {
    reason: ['excellent_day', 'monthly_gift', 'starter', 'protect_streak', 'free_day', 'boss_reward', 'refund'],
  },
  stat_snapshots: {
    stat: ['diet_discipline', 'protein', 'sleep', 'water', 'training', 'strength', 'body_progress', 'self_growth'],
  },
  supplement_logs: {
    status: ['taken', 'skipped'],
  },
  supplements: {
    dose_unit: ['capsule', 'tablet', 'sachet', 'ml', 'drop', 'scoop', 'other'],
    kind: ['supplement', 'medicine'],
  },
  survey_responses: {
    mode: ['onboarding', 'redo'],
  },
  task_definitions: {
    auto_source: ['steps', 'wake_before'],
    kind: ['check', 'count', 'timer', 'auto'],
  },
  task_logs: {
    source: ['manual', 'auto', 'timer'],
  },
  task_templates: {
    auto_source: ['steps', 'wake_before'],
    kind: ['check', 'count', 'timer', 'auto'],
  },
  tdee_reviews: {
    decision: ['accepted', 'declined'],
    status: ['proposed', 'no_change', 'held', 'not_enough_data'],
  },
  training_day_overrides: {
    action: ['replace', 'shift', 'lighter', 'keep', 'move', 'swap', 'instead'],
    kind: ['moved', 'skipped', 'sport', 'rest', 'swap'],
  },
  usage_events: {
    kind: ['screen', 'action', 'error'],
  },
  weekly_meetings: {
    choice: ['keep', 'add', 'lighter', 'thin'],
    finding: ['sleep_kcal', 'weekend_kcal', 'training_protein', 'training_sleep'],
    finding_answer: ['yes', 'no'],
  },
  weekly_plans: {
    source: ['edit', 'meeting'],
  },
  workout_sessions: {
    status: ['in_progress', 'completed', 'cancelled'],
  },
} as const;

export type DbValue<
  T extends keyof typeof DbValues,
  C extends keyof (typeof DbValues)[T],
> = (typeof DbValues)[T][C] extends readonly (infer V)[] ? V : never;
