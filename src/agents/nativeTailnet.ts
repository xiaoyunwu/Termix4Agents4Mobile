import { requireOptionalNativeModule } from "expo-modules-core";
import type { Snapshot } from "./routes";
export { addNetworkStateListener } from "expo-network";

const bridge = requireOptionalNativeModule<{
  agentsTailnet?(start: boolean): Promise<string>;
}>("TermixNet");
export async function readTailnet(start: boolean): Promise<Snapshot> {
  return bridge?.agentsTailnet
    ? JSON.parse(await bridge.agentsTailnet(start))
    : { State: "Unavailable" };
}
