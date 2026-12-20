import type { SSHHost } from "@/types";
import type { TerminalHostConfig } from "@/core/transport/types";

export type Peer = {
  ID: string;
  Name: string;
  IP: string;
  Online: boolean;
  Own: boolean;
  Keys: string[];
  Username?: string;
};
export type Snapshot = {
  State: string;
  URL?: string;
  Login?: string;
  Owner?: string;
  Display?: string;
  Peers?: Peer[] | null;
  Port?: number;
  Password?: string;
};
type Route = {
  ip: string;
  username: string;
  keys: string[];
  port: number;
  password: string;
};
// Only process-local handles enter the host and tab models. Never persist
// loopback credentials, and never reuse a handle for a replacement node.
let next = -1000000;
let routes = new Map<number, Route>();
const handles = new Map<string, number>();
export function routeFor(host: TerminalHostConfig) {
  if (host.id > -1000000) return undefined;
  const route = routes.get(host.id);
  if (
    !route ||
    host.authType !== "tailscale" ||
    host.ip !== route.ip ||
    host.username !== route.username ||
    host.port !== 22
  )
    throw Error("Tailscale host is no longer available");
  return route;
}

export function userKey(snapshot: Snapshot, peer: Peer) {
  return JSON.stringify([snapshot.Owner || snapshot.Login, peer.ID]);
}
export type Usernames = Record<
  string,
  { override?: string; remembered?: string }
>;
export type Discovered = SSHHost & {
  userKey?: string;
  offline?: boolean;
  own?: boolean;
};
export function discover(
  snapshot: Snapshot,
  saved: SSHHost[],
  override: string,
  users: Usernames = {},
): Discovered[] {
  const fresh = new Map<number, Route>();
  const result: Discovered[] = [];
  if (snapshot.State === "Connected" && snapshot.Port && snapshot.Password) {
    for (const peer of snapshot.Peers ?? []) {
      if (!peer.Keys.length || !peer.IP || !peer.ID) continue;
      const known = saved.find(
        (host) =>
          host.ip === peer.IP &&
          host.authType === "tailscale" &&
          host.port === 22,
      );
      const key = userKey(snapshot, peer);
      const entry = users[key];
      const username =
        entry?.override ||
        known?.username ||
        (peer.Own && (peer.Username || entry?.remembered)) ||
        override ||
        snapshot.Login?.split("@")[0] ||
        "";
      const identity = JSON.stringify([
        key,
        peer.ID,
        peer.IP,
        username,
        [...peer.Keys].sort(),
      ]);
      const id = handles.get(identity) ?? next--;
      handles.set(identity, id);
      const online = peer.Online && !!username;
      if (online)
        fresh.set(id, {
          ip: peer.IP,
          username,
          keys: peer.Keys,
          port: snapshot.Port,
          password: snapshot.Password,
        });
      result.push({
        id,
        name: peer.Name || peer.IP,
        ip: peer.IP,
        port: 22,
        username,
        offline: !peer.Online,
        own: peer.Own,
        userKey: key,
        authType: "tailscale",
        connectFrom: "device",
        enableSsh: true,
        enableTerminal: true,
        folder: "",
        tags: [],
        pin: false,
        enableTunnel: false,
        enableFileManager: false,
        defaultPath: "",
        tunnelConnections: [],
        createdAt: "",
        updatedAt: "",
      });
    }
  }
  routes = fresh;
  return result.sort((a, b) => a.name.localeCompare(b.name));
}
