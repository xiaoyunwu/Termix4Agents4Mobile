import { useState, useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { useExecTarget } from "@/core/exec";
import type { SSHHost } from "@/types";
import { usageCommand } from "./openaiUsage";

function summary(raw: string) {
  const data = JSON.parse(raw);
  if (data?.kind === "signedOut") return "Sign in to Codex on this host.";
  if (data?.kind === "member") {
    if (data.percent === null) return "Membership · Weekly usage unavailable";
    if (
      typeof data.percent === "number" &&
      data.percent >= 0 &&
      data.percent <= 100
    ) {
      const reset = Number.isSafeInteger(data.reset)
        ? "\nResets " +
          new Date(data.reset * 1000).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })
        : "";
      return "Membership · " + data.percent + "% used this week" + reset;
    }
  }
  if (data?.kind === "api")
    return Number.isSafeInteger(data.tokens) && data.tokens >= 0
      ? "API · " + data.tokens.toLocaleString() + " tokens on this host"
      : "API · Token count unavailable";
  throw Error("Unavailable");
}

function Report({ host }: { host: SSHHost }) {
  const { target } = useExecTarget(host, "terminal", true, "device");
  const [text, setText] = useState("Checking Codex usage…");
  useEffect(() => {
    if (target.phase === "connecting") return;
    if (target.phase !== "local") {
      setText("Host unavailable");
      return;
    }
    const controller = new AbortController();
    void target.runner
      .run(usageCommand, {
        mode: "plain",
        signal: controller.signal,
        maxBytes: 4096,
      })
      .then((result) => {
        if (!controller.signal.aborted) setText(summary(result.stdout));
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setText("Usage unavailable. Check Codex and Python 3 on this host.");
      });
    return () => controller.abort();
  }, [target]);
  return (
    <Text accessibilityLiveRegion="polite" className="mt-2 text-foreground">
      {text}
    </Text>
  );
}

export function Usage({ hosts }: { hosts: SSHHost[] }) {
  const [selected, setSelected] = useState<{ id: number; revision: number }>();
  return (
    <>
      <Text
        accessibilityRole="header"
        className="mb-3 text-lg font-semibold text-foreground"
      >
        Usage
      </Text>
      <View className="mb-5 rounded-2xl border border-border bg-card p-4">
        <Text className="text-base font-semibold text-foreground">OpenAI</Text>
        <Text className="my-2 text-muted-foreground">
          {hosts.length
            ? "Choose a host to check Codex usage."
            : "No online SSH hosts"}
        </Text>
        {hosts.map((host) => (
          <View key={host.id} className="border-t border-border py-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"Check OpenAI usage on " + host.name}
              onPress={() =>
                setSelected((prev) => ({
                  id: host.id,
                  revision: (prev?.revision ?? 0) + 1,
                }))
              }
              className="flex-row items-center justify-between gap-3 py-1"
            >
              <Text className="flex-1 text-foreground">
                {host.name || host.ip}
              </Text>
              <Text className="text-primary">
                {selected?.id === host.id ? "Refresh" : "Check"}
              </Text>
            </Pressable>
            {selected?.id === host.id && (
              <Report
                key={JSON.stringify([
                  host.ip,
                  host.port,
                  host.username,
                  selected.revision,
                ])}
                host={host}
              />
            )}
          </View>
        ))}
      </View>
    </>
  );
}
