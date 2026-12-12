import { nutrition } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { ThemedSwitch } from '@/features/appearance/components';
import { ListRow, dialog, haptics } from '@/ui';

import { useActivityBonusSetting } from '../useActivityBonusSetting';

/** "Cộng calo ngày vận động nhiều" switch row (HLT-08 FR-7, BR-6), for a `<GroupedList>`. */
export function ActivityBonusSettingRow() {
  const { t } = useTranslation('health');
  const setting = useActivityBonusSetting();
  const title = t('energy.setting.title');
  const subtitle = setting.enabled
    ? t('energy.setting.on', {
        share: Math.round(nutrition.ACTIVITY_BONUS_SHARE * 100),
        max: nutrition.ACTIVITY_BONUS_MAX_KCAL,
      })
    : t('energy.setting.off');

  const onChange = (value: boolean) => {
    setting.setEnabled(value).catch(() => {
      haptics.error();
      void dialog.notify({ title: t('energy.setting.saveError') });
    });
  };

  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      trailing={
        <ThemedSwitch value={setting.enabled} disabled={setting.isLoading} accessibilityLabel={title} onValueChange={onChange} />
      }
    />
  );
}
