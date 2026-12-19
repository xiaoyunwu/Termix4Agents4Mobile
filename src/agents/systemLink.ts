import { Alert, Linking } from "react-native";
import { setStringAsync } from "expo-clipboard";
import { isOpenableLink, linkPrompt } from "@/features/terminal/output";
import { showToast } from "@/utils/toast";
import { t } from "@/i18n";

export function systemLink(text: string, policy: "direct" | "confirm") {
  let url: URL;
  try {
    if (!isOpenableLink(text) || /[\s\x00-\x1f\x7f\\]/.test(text))
      throw Error();
    url = new URL(text);
    if (!url.hostname || url.username || url.password) throw Error();
  } catch {
    showToast.warning(t("terminal.terminalView.onlyWebLinksCanOpen"));
    return;
  }
  const open = () =>
    Linking.openURL(url.href).catch(() =>
      showToast.error(t("terminal.terminalView.couldNotOpenLink")),
    );
  if (policy === "direct") return void open();
  const prompt = linkPrompt(url.href);
  Alert.alert(prompt.title, url.href, [
    { text: "Cancel", style: "cancel" },
    {
      text: "Copy Link",
      onPress: () =>
        void setStringAsync(url.href).catch(() =>
          showToast.error("Could not copy link"),
        ),
    },
    { text: prompt.confirmLabel, onPress: open },
  ]);
}
