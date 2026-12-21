import { useEffect, useRef, useState } from "react";
import {
  useWindowDimensions,
  Keyboard,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Settings,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  SquareTerminal,
} from "lucide-react-native";
import { useActiveAccount } from "@/core/accounts";
import { SessionAccountProvider } from "@/core/accounts/session";
import { useLiveList, useRepositories } from "@/core/data/hooks";
import { useExecTarget } from "@/core/exec";
import { useUiColors } from "@/contexts/ThemeContext";
import { Terminal } from "@/features/terminal/Terminal";
import type { SSHHost } from "@/types";
import { isSshHost, toTerminalHostConfig } from "@/utils/hosts";
import { useTailnet } from "./useTailnet";
import type { Discovered } from "./routes";
import { UserSettings } from "./UserSettings";
import { listSessions, sessions } from "./tmux";

type Row = ReturnType<typeof sessions>[number];
type Page = Row & { host: SSHHost; key: string };

function SessionRows({
  host,
  revision,
  open,
}: {
  host: SSHHost;
  revision: number;
  open: (row: Row) => void;
}) {
  const { target, retry } = useExecTarget(host, "terminal", true, "device");
  const previous = useRef(revision);
  useEffect(() => {
    if (previous.current !== revision && target.phase === "failed")
      void retry();
    previous.current = revision;
  }, [revision, target.phase, retry]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const ui = useUiColors();
  useEffect(() => {
    setFailed(false);
    if (target.phase !== "local") return;
    const controller = new AbortController();
    target.runner
      .run(listSessions, {
        mode: "plain",
        signal: controller.signal,
        allowFail: true,
      })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.code === 127) {
          setRows([]);
        } else if (
          result.code !== 0 &&
          !/no server running|No such file or directory|no sessions/.test(
            result.stderr,
          )
        ) {
          setFailed(true);
        } else setRows(sessions(result.stdout));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [target, revision]);
  if (failed || target.phase === "failed" || target.phase === "relay")
    return (
      <Pressable
        accessibilityRole="button"
        className="py-4 pl-10"
        onPress={() => void retry()}
      >
        <Text className="text-foreground">
          Couldn’t list sessions. Tap to refresh.
        </Text>
      </Pressable>
    );
  if (!rows)
    return (
      <Text className="py-4 pl-10 text-muted-foreground">
        Loading sessions…
      </Text>
    );
  return rows.map((row) => (
    <Pressable
      key={row.target}
      accessibilityRole="button"
      onPress={() => open(row)}
      className="flex-row items-center gap-3 py-4 pl-10 pr-3 active:bg-accent"
    >
      <SquareTerminal size={18} color={ui.textMuted} />
      <Text numberOfLines={1} className="flex-1 text-base text-foreground">
        {row.name}
      </Text>
      <ChevronRight size={18} color={ui.textMuted} />
    </Pressable>
  ));
}

function Workspace() {
  const repos = useRepositories();
  const hosts = useLiveList(repos.hosts, () => repos.hosts.list(), [repos]);
  const saved = hosts.data.filter(isSshHost);
  const tailnet = useTailnet(saved);
  const remote: Discovered[] = [
    ...tailnet.hosts,
    ...saved.filter(
      (h) =>
        !tailnet.hosts.some(
          (peer) =>
            peer.ip === h.ip && h.port === 22 && h.authType === "tailscale",
        ),
    ),
  ];
  const account = useActiveAccount();
  const logins = new Set(remote.map((host) => host.username).filter(Boolean));
  const name =
    tailnet.name ||
    (account.kind === "server" && account.username) ||
    (logins.size === 1 && [...logins][0]) ||
    "User settings";
  const [settings, setSettings] = useState(false);
  const wide = useWindowDimensions().width >= 760;
  const ui = useUiColors();
  const [expansion, setExpansion] = useState<Record<number, boolean>>({});
  const [pages, setPages] = useState<Page[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const current = pages.find((p) => p.key === active);
  function open(host: SSHHost, row: Row) {
    const key = JSON.stringify([
      host.id,
      host.ip,
      host.port,
      host.username,
      row.target,
    ]);
    setPages((all) =>
      all.some((p) => p.key === key) ? all : [...all, { ...row, host, key }],
    );
    setSettings(false);
    setActive(key);
  }
  function close(key: string) {
    setPages((all) => all.filter((p) => p.key !== key));
    setActive((old) => (old === key ? null : old));
  }
  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {!current ? (
          <View style={{ flex: 1, flexDirection: "row" }}>
            {(!settings || wide) && (
              <View
                style={settings ? { width: 288 } : { flex: 1 }}
                className={settings ? "border-r border-border" : ""}
              >
                <Text
                  accessibilityRole="header"
                  className="border-b border-border px-5 py-3 text-lg font-semibold text-foreground"
                >
                  Termix4Agents
                </Text>
                <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
                  {tailnet.state !== "Connected" && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={tailnet.start}
                      className="mb-4 items-center rounded-xl bg-primary p-4"
                    >
                      <Text className="font-medium text-primary-foreground">
                        Connect to Tailscale
                      </Text>
                    </Pressable>
                  )}
                  {tailnet.state === "NeedsMachineAuth" && (
                    <Text className="mb-3 text-muted-foreground">
                      Waiting for device approval.
                    </Text>
                  )}
                  {tailnet.state === "Unavailable" && (
                    <Text className="mb-3 text-muted-foreground">
                      Tailscale is unavailable.
                    </Text>
                  )}
                  {!remote.length && tailnet.state === "Connected" && (
                    <Text className="text-muted-foreground">
                      No SSH hosts available
                    </Text>
                  )}
                  {remote.map((host) => {
                    const selected =
                      !host.offline &&
                      (expansion[host.id] ??
                        host.own ??
                        host.authType === "tailscale");
                    const Arrow = selected ? ChevronDown : ChevronRight;
                    return (
                      <View key={host.id} className="overflow-hidden">
                        <View className="flex-row items-center">
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{
                              expanded: selected,
                              disabled: !!host.offline,
                            }}
                            accessibilityLabel={
                              host.offline
                                ? (host.name || host.ip) + ", offline"
                                : undefined
                            }
                            disabled={host.offline}
                            onPress={() =>
                              setExpansion((old) => ({
                                ...old,
                                [host.id]: !selected,
                              }))
                            }
                            className="flex-1 flex-row items-center gap-3 p-4 active:bg-accent"
                          >
                            <Arrow size={18} color={ui.textMuted} />
                            <Text
                              numberOfLines={1}
                              className="flex-1 text-base font-semibold"
                              style={{
                                color: host.offline ? ui.textMuted : ui.text,
                              }}
                            >
                              {host.name || host.ip}
                            </Text>
                          </Pressable>
                          {host.userKey && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={
                                "SSH username for " + host.name
                              }
                              className="max-w-[40%] px-4 py-3"
                              onPress={() =>
                                Alert.prompt(
                                  "SSH username",
                                  "Leave blank for automatic discovery.",
                                  [
                                    { text: "Cancel", style: "cancel" },
                                    {
                                      text: "Save",
                                      onPress: (value?: string) =>
                                        void tailnet
                                          .saveHost(
                                            host.userKey!,
                                            value?.trim() || "",
                                          )
                                          .catch(() =>
                                            Alert.alert(
                                              "Could not save SSH username",
                                            ),
                                          ),
                                    },
                                  ],
                                  "plain-text",
                                  host.username,
                                )
                              }
                            >
                              <Text className="text-muted-foreground">
                                {host.username || "Automatic"}
                              </Text>
                            </Pressable>
                          )}
                        </View>
                        {selected && (
                          <SessionRows
                            host={host}
                            revision={tailnet.revision}
                            open={(row) => open(host, row)}
                          />
                        )}
                      </View>
                    );
                  })}
                </ScrollView>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  accessibilityHint="Open user settings"
                  className="flex-row items-center justify-between border-t border-border p-5 active:bg-accent"
                  onPress={() => setSettings(true)}
                >
                  <Text
                    numberOfLines={1}
                    className="flex-1 text-base font-medium text-foreground"
                  >
                    {name}
                  </Text>
                  <Settings size={19} color={ui.textMuted} />
                </Pressable>
              </View>
            )}
            {settings && (
              <UserSettings
                hosts={remote.filter((host) => !host.offline)}
                username={tailnet.username}
                save={tailnet.save}
                back={() => setSettings(false)}
              />
            )}
          </View>
        ) : (
          <View className="flex-row items-center border-b border-border">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Hosts"
              className="p-3"
              onPress={() => {
                Keyboard.dismiss();
                setActive(null);
              }}
            >
              <ChevronLeft size={24} color={ui.text} />
            </Pressable>
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              ellipsizeMode="middle"
              className="flex-1 text-left text-base font-semibold text-foreground"
            >
              {current.name}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close and detach"
              className="p-3"
              onPress={() => {
                Keyboard.dismiss();
                close(current.key);
              }}
            >
              <X size={24} color={ui.text} />
            </Pressable>
          </View>
        )}
        {pages.map((p) => {
          const visible = p.key === active;
          return (
            <View
              key={p.key}
              collapsable={false}
              pointerEvents={visible ? "auto" : "none"}
              accessibilityElementsHidden={!visible}
              style={
                visible
                  ? { flex: 1 }
                  : { position: "absolute", inset: 0, opacity: 0 }
              }
            >
              <Terminal
                host={p.host}
                hostConfig={toTerminalHostConfig(p.host)}
                type="terminal"
                origin="device"
                attachTarget={p.target}
                isVisible={visible}
                onClose={() => close(p.key)}
              />
            </View>
          );
        })}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function Agents() {
  const account = useActiveAccount();
  return (
    <SessionAccountProvider key={account.id} accountId={account.id}>
      <Workspace />
    </SessionAccountProvider>
  );
}
