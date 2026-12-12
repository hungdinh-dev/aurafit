import { useTranslation } from 'react-i18next';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { ActivityKcalHow } from '@/features/energy/components/ActivityKcalHow';
import { Screen } from '@/ui';

/** "Calo vận động được tính thế nào" (HLT-08 FR-6): linked from the cardio log, the session list and Settings. */
export default function ActivityKcalScreen() {
  const { t } = useTranslation('health');
  return (
    <>
      <BackHeader />
      <Screen title={t('energy.page.title')}>
        <ActivityKcalHow />
      </Screen>
    </>
  );
}
