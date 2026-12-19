import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";
import { readTailnet, addNetworkStateListener } from "./nativeTailnet";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SSHHost } from "@/types";
import { discover, type Discovered } from "./routes";

const loginKey = "agents.linuxUser";
export function useTailnet(saved: SSHHost[]) {
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const [hosts, setHosts] = useState<Discovered[]>([]);
  const [name, setName] = useState("");
  const [state, setState] = useState("Starting");
  const [revision, setRevision] = useState(0);
  const [username, setUsername] = useState<string | null>(null);
  const [connect, setConnect] = useState(0);
  const requested = useRef(false);
  const start = useCallback(() => {
    requested.current = true;
    setConnect((c) => c + 1);
  }, []);
  const save = useCallback(async (value: string) => {
    await AsyncStorage.setItem(loginKey, value);
    setUsername(value);
  }, []);
  useEffect(() => {
    void AsyncStorage.getItem(loginKey)
      .then((value) => setUsername(value ?? ""))
      .catch(() => setUsername(""));
  }, []);
  useEffect(() => {
    if (username === null) return;
    let cancelled = false,
      running = false,
      again = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (cancelled || AppState.currentState === "background") return;
      if (running) {
        again = true;
        return;
      }
      clearTimeout(timer);
      running = true;
      let delay = 30000;
      try {
        const result = await readTailnet(requested.current);
        if (cancelled) return;
        if (result.State === "Connected") {
          requested.current = false;
          setHosts(discover(result, savedRef.current, username ?? ""));
          setName(result.Display || result.Login || "");
          setRevision((n) => n + 1);
        } else {
          if (result.State === "NeedsLogin" || result.State === "Login") {
            setHosts(discover(result, [], ""));
            setName("");
          }
          if (requested.current && result.URL) {
            requested.current = false;
            if (
              !/^https:\/\/login\.tailscale\.com\/a\/[a-zA-Z0-9_-]+$/.test(
                result.URL,
              )
            )
              throw Error("Unexpected sign-in address");
            await Linking.openURL(result.URL);
          }
          if (result.State !== "Login" && result.State !== "Unavailable")
            delay = 2500;
        }
        if (!cancelled) setState(result.State);
      } catch {
        requested.current = false;
        if (!cancelled) setState("Unavailable");
      } finally {
        running = false;
        if (!cancelled) timer = setTimeout(refresh, again ? 0 : delay);
        again = false;
      }
    }
    void refresh();
    const app = AppState.addEventListener("change", (status) => {
      if (status === "active") void refresh();
      else clearTimeout(timer);
    });
    const network = addNetworkStateListener((status) => {
      if (status.isConnected) void refresh();
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      app.remove();
      network.remove();
    };
  }, [connect, username]);
  return {
    hosts,
    name,
    state,
    revision,
    start,
    username: username ?? "",
    save,
  };
}
