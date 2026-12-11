import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import {
  canEditConfig,
  useAdminConfig,
  type ConfigKey,
} from "@/features/admin/api";
import {
  AccessState,
  adminContentStyle,
  useAdminAccess,
} from "@/features/admin/components/common";
import { AdminFrame } from "@/features/admin/components/frame";
import { GroupedList, ListRow, Screen, useTheme } from "@/ui";

/**
 * Quản trị – the admin hub inside the app (Settings → Quản trị, only for accounts with a role).
 * On a wide window it is the first page of the admin menu (AdminFrame).
 * Direct URL access without a role shows "no permission"; the server checks every call anyway.
 */
export default function AdminHubScreen() {
  const { t } = useTranslation(["admin", "common"]);
  const router = useRouter();
  const { colors } = useTheme();
  const access = useAdminAccess();
  const editor = access.state === "ok" && canEditConfig(access.role);
  const survey = useAdminConfig("survey", editor);
  const theme = useAdminConfig("theme", editor);

  const versionValue = (key: ConfigKey) => {
    const q = key === "survey" ? survey : theme;
    if (!q.data) return undefined;
    const live = q.data.live
      ? t("hub.version", { version: q.data.live.version })
      : t("hub.builtIn");
    return q.data.draft ? `${live} · ${t("hub.draft")}` : live;
  };

  let content: React.ReactNode;
  if (access.state !== "ok") {
    content = <AccessState access={access} title={t("title")} />;
  } else {
    content = (
      <Screen title={t("title")} contentStyle={adminContentStyle}>
        <GroupedList header={t("hub.account")} footer={t("hub.roleFooter")}>
          <ListRow
            icon="lock.shield.fill"
            iconColor={colors.icon.indigo}
            title={t("hub.role")}
            value={t(`roles.${access.role}`)}
          />
        </GroupedList>
        {editor ? (
          <GroupedList header={t("hub.content")}>
            <ListRow
              icon="list.bullet.rectangle"
              iconColor={colors.icon.blue}
              title={t("hub.survey")}
              subtitle={t("hub.surveySubtitle")}
              value={versionValue("survey")}
              onPress={() => router.push("/admin/survey")}
            />
            <ListRow
              icon="sparkles"
              iconColor={colors.icon.mint}
              title={t("hub.theme")}
              subtitle={t("hub.themeSubtitle")}
              value={versionValue("theme")}
              onPress={() => router.push("/admin/theme")}
            />
          </GroupedList>
        ) : null}
        <GroupedList header={t("hub.docs")} footer={t("hub.sourcesFooter")}>
          <ListRow
            icon="book"
            iconColor={colors.icon.orange}
            title={t("hub.sources")}
            subtitle={t("hub.sourcesSubtitle")}
            onPress={() => router.push("/admin/sources")}
          />
        </GroupedList>
      </Screen>
    );
  }

  return <AdminFrame>{content}</AdminFrame>;
}
