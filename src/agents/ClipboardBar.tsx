import { ClipboardPasteButton, isPasteButtonAvailable } from "expo-clipboard";
import { Pressable, Text, View } from "react-native";
import { useUiColors } from "@/contexts/ThemeContext";
import type { TerminalViewApi } from "@/features/terminal/TerminalView";

export function ClipboardBar({
  terminal,
}: {
  terminal: {
    current: Pick<TerminalViewApi, "copySelection" | "paste"> | null;
  };
}) {
  const ui = useUiColors();
  // Older devices keep the terminal's native long-press edit menu.
  if (!isPasteButtonAvailable) return null;
  return (
    <View className="flex-row items-center justify-end gap-2 border-t border-border bg-background px-3 py-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Copy selection"
        accessibilityHint="Long press terminal text to select it first"
        className="px-4 py-3 active:bg-accent"
        onPress={() => terminal.current?.copySelection()}
      >
        <Text className="font-medium text-foreground">Copy</Text>
      </Pressable>
      <ClipboardPasteButton
        accessibilityLabel="Paste"
        acceptedContentTypes={["plain-text"]}
        displayMode="iconAndLabel"
        cornerStyle="capsule"
        foregroundColor={ui.text}
        backgroundColor="transparent"
        style={{ width: 112, height: 44 }}
        onPress={(event) => {
          if (event.type === "text" && event.text)
            terminal.current?.paste(event.text);
        }}
      />
    </View>
  );
}
