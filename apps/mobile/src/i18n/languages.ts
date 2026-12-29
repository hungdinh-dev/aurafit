// Language list + the Vietnamese (default, source) resources: everything startup needs.
// English lives in resources.ts, which index.ts loads only when English is the active language
// (on web a separate chunk, so a Vietnamese start does not download it).
// One JSON file per module namespace and language. To add a namespace: create vi/<ns>.json and
// en/<ns>.json, import vi/<ns>.json here and en/<ns>.json in resources.ts. The shape test keeps vi/en in sync.
import viAccount from "./vi/account.json";
import viAdmin from "./vi/admin.json";
import viAdminPeople from "./vi/adminPeople.json";
import viAdminStats from "./vi/adminStats.json";
import viHelp from "./vi/help.json";
import viTools from "./vi/tools.json";
import viPwa from "./vi/pwa.json";
import viAuth from "./vi/auth.json";
import viBody from "./vi/body.json";
import viCalendar from "./vi/calendar.json";
import viCheckin from "./vi/checkin.json";
import viCoach from "./vi/coach.json";
import viCommon from "./vi/common.json";
import viFriends from "./vi/friends.json";
import viHealth from "./vi/health.json";
import viNutrition from "./vi/nutrition.json";
import viOnboarding from "./vi/onboarding.json";
import viPlan from "./vi/plan.json";
import viProgress from "./vi/progress.json";
import viSettings from "./vi/settings.json";
import viTasks from "./vi/tasks.json";
import viToday from "./vi/today.json";
import viWeekly from "./vi/weekly.json";
import viWorkout from "./vi/workout.json";
import viHandbook from "./vi/handbook.json";
import viNotes from "./vi/notes.json";
import viNotifications from "./vi/notifications.json";
import viMealplan from "./vi/mealplan.json";

export const LANGUAGES = ["vi", "en"] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = "vi";

export const vi = {
  common: viCommon,
  auth: viAuth,
  onboarding: viOnboarding,
  today: viToday,
  nutrition: viNutrition,
  health: viHealth,
  tasks: viTasks,
  coach: viCoach,
  workout: viWorkout,
  progress: viProgress,
  friends: viFriends,
  settings: viSettings,
  account: viAccount,
  help: viHelp,
  tools: viTools,
  pwa: viPwa,
  admin: viAdmin,
  adminPeople: viAdminPeople,
  adminStats: viAdminStats,
  plan: viPlan,
  handbook: viHandbook,
  notifications: viNotifications,
  mealplan: viMealplan,
  body: viBody,
  notes: viNotes,
  calendar: viCalendar,
  checkin: viCheckin,
  weekly: viWeekly,
} as const;

export type Namespace = keyof typeof vi;
export const NAMESPACES = Object.keys(vi) as Namespace[];
export const DEFAULT_NAMESPACE = "common" satisfies Namespace;

export function isLanguage(value: unknown): value is Language {
  return (
    typeof value === "string" &&
    (LANGUAGES as readonly string[]).includes(value)
  );
}
