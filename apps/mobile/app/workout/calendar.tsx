import { Redirect, type Href } from 'expo-router';

/**
 * Lịch tháng (WRK-23, screen 71) now lives under "Tháng" on Lịch tập (L1c, PO 19/12). The route stays
 * so links and notifications to `/workout/calendar` still land on the month view.
 */
export default function TrainingCalendarScreen() {
  return <Redirect href={'/workout/schedule?view=month' as Href} />;
}
