import type { SSHHost } from "@/types";
import { Usage } from "./Usage";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { ChevronLeft, Check, Minus, Plus } from "lucide-react-native";
import { useUiColors } from "@/contexts/ThemeContext";
import { useTerminalCustomization } from "@/contexts/TerminalCustomizationContext";
import {
  TERMINAL_FONTS,
  terminalFont,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
} from "@/features/terminal/settings";
import { MOBILE_DEFAULT_TERMINAL_CONFIG as defaults } from "@/constants/terminal-config";

export function UserSettings({
  back,
  username,
  hosts,
  save,
}: {
  back: () => void;
  username: string;
  hosts: SSHHost[];
  save: (name: string) => Promise<void>;
}) {
  const ui = useUiColors();
  const { config, updateConfig, updateFontSize, updateFontFamily } =
    useTerminalCustomization();
  const size = config.fontSize ?? 14;
  const family = terminalFont(config.fontFamily);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
      <Pressable
        accessibilityRole="button"
        onPress={back}
        className="flex-row items-center gap-1 py-3"
      >
        <ChevronLeft color={ui.text} size={20} />
        <Text className="text-foreground">Back to Hosts</Text>
      </Pressable>
      <Text
        accessibilityRole="header"
        className="mb-5 mt-3 text-3xl font-bold text-foreground"
      >
        User settings
      </Text>
      <Text className="mb-2 text-base text-foreground">SSH username</Text>
      <TextInput
        accessibilityLabel="SSH username"
        defaultValue={username}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Default from Tailscale login"
        placeholderTextColor={ui.textMuted}
        maxLength={64}
        className="mb-5 rounded-xl border border-border p-3 text-foreground"
        onEndEditing={(event) => void save(event.nativeEvent.text.trim())}
      />
      <Usage hosts={hosts} />
      <Text className="mb-3 text-lg font-semibold text-foreground">
        Terminal
      </Text>
      <View className="rounded-2xl border border-border bg-card p-4">
        <View className="flex-row items-center justify-between">
          <Text className="text-base text-foreground">Font size</Text>
          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease font size"
              className="p-3"
              disabled={size <= MIN_FONT_SIZE}
              onPress={() => void updateFontSize(size - 1)}
            >
              <Minus
                size={20}
                color={size <= MIN_FONT_SIZE ? ui.textMuted : ui.text}
              />
            </Pressable>
            <Text className="text-base text-foreground">{size} pt</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase font size"
              className="p-3"
              disabled={size >= MAX_FONT_SIZE}
              onPress={() => void updateFontSize(size + 1)}
            >
              <Plus
                size={20}
                color={size >= MAX_FONT_SIZE ? ui.textMuted : ui.text}
              />
            </Pressable>
          </View>
        </View>
        <Text className="mb-1 mt-3 text-base text-foreground">Font family</Text>
        {TERMINAL_FONTS.map(({ value, label }) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === family }}
            onPress={() => void updateFontFamily(value)}
            className="flex-row items-center justify-between border-t border-border py-4"
          >
            <Text
              style={{
                fontFamily: value === "monospace" ? "Menlo" : value,
                color: ui.text,
              }}
            >
              {label}
            </Text>
            {value === family && <Check size={18} color={ui.text} />}
          </Pressable>
        ))}
        <Text
          selectable
          style={{
            fontSize: size,
            fontFamily: family === "monospace" ? "Menlo" : family,
            backgroundColor: "#101215",
            color: "#f2f3f4",
            padding: 14,
            borderRadius: 9,
          }}
        >
          {'~ $ echo "Hello, world!"\nHello, world!\n~ $ ▍'}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        className="self-end py-4"
        onPress={() =>
          void updateConfig({
            fontSize: defaults.fontSize,
            fontFamily: defaults.fontFamily,
          })
        }
      >
        <Text className="text-foreground">Reset to defaults</Text>
      </Pressable>
    </ScrollView>
  );
}
