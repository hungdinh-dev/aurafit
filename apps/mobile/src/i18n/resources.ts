// All translations: Vietnamese (languages.ts, part of startup) + English (here).
// The app imports this module lazily (index.ts → loadLanguage), so on web English is a separate chunk
// fetched only when it is the active language. Import it statically only where both languages are
// really needed at once (tests, types); a static import puts English back into that code's chunk.
// To add a namespace: create vi/<ns>.json and en/<ns>.json, import vi/<ns>.json in languages.ts and
// en/<ns>.json below. The shape test keeps vi/en in sync.
import enAccount from "./en/account.json";
import enAdmin from "./en/admin.json";
import enAdminPeople from "./en/adminPeople.json";
import enAdminStats from "./en/adminStats.json";
import enHelp from "./en/help.json";
import enTools from "./en/tools.json";
import enPwa from "./en/pwa.json";
import enAuth from "./en/auth.json";
import enBody from "./en/body.json";
import enCalendar from "./en/calendar.json";
import enCheckin from "./en/checkin.json";
import enCoach from "./en/coach.json";
import enCommon from "./en/common.json";
import enFriends from "./en/friends.json";
import enHealth from "./en/health.json";
import enNutrition from "./en/nutrition.json";
import enOnboarding from "./en/onboarding.json";
import enPlan from "./en/plan.json";
import enProgress from "./en/progress.json";
import enSettings from "./en/settings.json";
import enTasks from "./en/tasks.json";
import enToday from "./en/today.json";
import enWeekly from "./en/weekly.json";
import enWorkout from "./en/workout.json";
import enHandbook from "./en/handbook.json";
import enNotes from "./en/notes.json";
import enNotifications from "./en/notifications.json";
import enMealplan from "./en/mealplan.json";
import { vi } from "./languages";

export {
  DEFAULT_LANGUAGE,
  DEFAULT_NAMESPACE,
  isLanguage,
  LANGUAGES,
  NAMESPACES,
  vi,
  type Language,
  type Namespace,
} from "./languages";

export const en = {
  common: enCommon,
  auth: enAuth,
  onboarding: enOnboarding,
  today: enToday,
  nutrition: enNutrition,
  health: enHealth,
  tasks: enTasks,
  coach: enCoach,
  workout: enWorkout,
  progress: enProgress,
  friends: enFriends,
  settings: enSettings,
  account: enAccount,
  help: enHelp,
  tools: enTools,
  pwa: enPwa,
  admin: enAdmin,
  adminPeople: enAdminPeople,
  adminStats: enAdminStats,
  plan: enPlan,
  handbook: enHandbook,
  notifications: enNotifications,
  mealplan: enMealplan,
  body: enBody,
  notes: enNotes,
  calendar: enCalendar,
  checkin: enCheckin,
  weekly: enWeekly,
} satisfies Record<keyof typeof vi, object>;

export const resources = { vi, en } as const;
