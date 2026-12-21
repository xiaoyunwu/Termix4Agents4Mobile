import { fireEvent, render, act, waitFor } from "@testing-library/react-native";
import Agents from "@/agents/Agents";
import { attach, sessions } from "@/agents/tmux";

import { TerminalCustomizationProvider } from "@/contexts/TerminalCustomizationContext";
import { useWindowDimensions, Linking, Alert } from "react-native";

import { discover, routeFor, userKey } from "@/agents/routes";
import { toTerminalHostConfig } from "@/utils/hosts";

import { openChain } from "@/core/transport/local/chain";

import { setStringAsync } from "expo-clipboard";
import { systemLink } from "@/agents/systemLink";

const mockDisconnect = jest.fn();
const mockRun = jest.fn().mockResolvedValue({
  code: 0,
  stdout: "1000/42/101/$8 coding\n",
  stderr: "",
});
const mockTarget = { phase: "local", runner: { run: mockRun } };
jest.mock("@/core/accounts", () => ({
  useActiveAccount: () => ({ id: "local" }),
}));
jest.mock("@/core/accounts/session", () => ({
  SessionAccountProvider: ({ children }: any) => children,
}));
jest.mock("@/core/data/hooks", () => ({
  useRepositories: () => ({ hosts: {} }),
  useLiveList: () => ({
    data: [
      { id: 1, name: "Linux", username: "user", port: 22, ip: "100.64.0.1" },
    ],
  }),
}));
jest.mock("@/core/exec", () => ({
  useExecTarget: () => ({ target: mockTarget }),
}));
jest.mock("@/contexts/ThemeContext", () => ({
  useUiColors: () => ({ text: "white", textMuted: "gray" }),
}));
jest.mock("@/features/terminal/Terminal", () => ({
  Terminal: ({ attachTarget }: any) => {
    require("react").useEffect(
      () => () => mockDisconnect(attachTarget),
      [attachTarget],
    );
    return null;
  },
}));

test("Back keeps a single attachment and Close releases it", async () => {
  const page = await render(<Agents />);
  expect(page.getByText("Termix4Agents")).toBeTruthy();
  expect(page.queryByRole("button", { name: /delete/i })).toBeNull();
  expect(page.queryByText("This computer")).toBeNull();
  await fireEvent.press(page.getByText("Linux"));
  const session = await page.findByText("coding");
  expect(page.queryByRole("button", { name: /delete/i })).toBeNull();
  await fireEvent.press(session);
  expect(page.getByRole("header", { name: "coding" })).toBeTruthy();
  expect(page.queryByRole("button", { name: /delete/i })).toBeNull();
  await fireEvent.press(page.getByLabelText("Back to Hosts"));
  expect(mockDisconnect).not.toHaveBeenCalled();
  await fireEvent.press(await page.findByText("coding"));
  await fireEvent.press(page.getByLabelText("Close and detach"));
  expect(mockDisconnect).toHaveBeenCalledTimes(1);
  expect(mockDisconnect).toHaveBeenCalledWith("1000/42/101/$8");
  expect(page.getByText("Termix4Agents")).toBeTruthy();
  expect(page.queryByRole("button", { name: /delete/i })).toBeNull();
  for (const [cmd] of mockRun.mock.calls)
    expect(cmd).toContain("-N list-sessions");
});
test("attach uses only the checked identity", () => {
  const [row] = sessions("malformed\n1000/42/101/$8 space in name\n");
  expect(row.name).toBe("space in name");
  expect(attach(row.target)).toContain("attach-session");
  expect(attach(row.target)).toContain("status-format[0]");
  expect(attach(row.target)).not.toMatch(
    /new-session|kill-session|space in name/,
  );
  expect(() => attach("1000/42/101/$8;")).toThrow();
});

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
}));
test.each([0, 127])(
  "empty host stays visible without a placeholder (exit %i)",
  async (code) => {
    mockRun.mockResolvedValueOnce({
      code,
      stdout: "",
      stderr: code ? "tmux: not found" : "",
    });
    const page = await render(<Agents />);
    await fireEvent.press(page.getByText("Linux"));
    expect(page.getByText("Linux")).toBeTruthy();
    expect(
      page.queryByText(
        /No running sessions|Couldn’t list sessions|Loading sessions/,
      ),
    ).toBeNull();
  },
);
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 390, height: 844, scale: 2, fontScale: 1 })),
}));
test.each([390, 1024])(
  "user settings at %i pt keep Hosts accessible on wide screens",
  async (width) => {
    jest
      .mocked(useWindowDimensions)
      .mockReturnValue({ width, height: 844, scale: 2, fontScale: 1 });
    const page = await render(
      <TerminalCustomizationProvider>
        <Agents />
      </TerminalCustomizationProvider>,
    );
    await fireEvent.press(page.getByText("user"));
    expect(page.getByText("User settings")).toBeTruthy();
    expect(!!page.queryByText("Termix4Agents")).toBe(width >= 760);
    await fireEvent.press(page.getByText("Reset to defaults"));
    await fireEvent.press(page.getByLabelText("Increase font size"));
    expect(await page.findByText("15 pt")).toBeTruthy();
    const font = page.getAllByRole("radio")[1];
    await fireEvent.press(font);
    expect(page.getAllByRole("radio")[1].props.accessibilityState.checked).toBe(
      true,
    );
    if (width >= 760) {
      await fireEvent.press(page.getByRole("button", { name: "Linux" }));
      await fireEvent.press(await page.findByText("coding"));
      expect(page.getByText("coding")).toBeTruthy();
    } else {
      await fireEvent.press(page.getByText("Back to Hosts"));
      expect(page.getByText("Termix4Agents")).toBeTruthy();
    }
    expect(page.queryByText("User settings")).toBeNull();
  },
);

const mockStatus = jest.fn().mockResolvedValue({ State: "Login" });
let mockNetwork: (state: { isConnected: boolean }) => void;
jest.mock("@/agents/nativeTailnet", () => ({
  readTailnet: (start: boolean) => mockStatus(start),
  addNetworkStateListener: (callback: typeof mockNetwork) => {
    mockNetwork = callback;
    return { remove: jest.fn() };
  },
}));
const connected = {
  State: "Connected",
  Login: "sam@example.com",
  Display: "Sam Lee",
  Port: 12345,
  Password: "transient",
  Peers: ["alpha", "beta", "gamma", "shared"].map((Name, i) => ({
    Name,
    ID: Name,
    IP: "100.64.1." + (i + 1),
    Keys: ["abcd"],
    Online: i !== 2,
    Own: i !== 3,
  })),
};
test("explicit sign-in, automatic session discovery on network return and relaunch", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  const URL = "https://login.tailscale.com/a/test";
  mockStatus.mockResolvedValue({ State: "NeedsLogin", URL });
  mockRun.mockClear();
  const page = await render(<Agents />);
  await waitFor(() => expect(mockStatus).toHaveBeenCalledWith(false));
  expect(open).not.toHaveBeenCalled();
  await fireEvent.press(page.getByText("Connect to Tailscale"));
  await waitFor(() => expect(open).toHaveBeenCalledWith(URL));
  mockStatus.mockResolvedValue(connected);
  await act(async () => mockNetwork({ isConnected: true }));
  await waitFor(() => expect(page.getAllByText("coding")).toHaveLength(2));
  expect(
    page.getByLabelText("gamma, offline").props.accessibilityState.disabled,
  ).toBe(true);
  expect(mockRun).toHaveBeenCalledTimes(2);
  await page.unmount();
  const again = await render(<Agents />);
  await waitFor(() => expect(again.getAllByText("coding")).toHaveLength(2));
  expect(open).toHaveBeenCalledTimes(1);
  open.mockRestore();
});
test("routes are tied to the peer, Linux username and advertised host keys", () => {
  const [first] = discover(connected, [], "dev");
  expect(first.username).toBe("dev");
  expect(JSON.stringify(first)).not.toContain(connected.Password);
  const config = toTerminalHostConfig(first);
  expect(routeFor(config)?.keys).toEqual(["abcd"]);
  discover(
    { ...connected, Peers: [{ ...connected.Peers[0], Keys: ["1234"] }] },
    [],
    "dev",
  );
  expect(() => routeFor(config)).toThrow();
});
const mockConnect = jest.fn();
jest.mock("@/modules/termix-ssh", () => ({
  connect: (...args: unknown[]) => mockConnect(...args),
}));
test("SSH uses the embedded proxy and accepts only an advertised host key", async () => {
  const [peer] = discover(connected, [], "");
  await openChain(undefined, toTerminalHostConfig(peer), null, {
    askHostKey: null,
    askKbd: async () => null,
  });
  const [config, prompts] = mockConnect.mock.calls[0];
  expect(config.proxies).toEqual([
    {
      kind: "socks5",
      host: "127.0.0.1",
      port: connected.Port,
      username: "tsnet",
      password: connected.Password,
    },
  ]);
  expect(await prompts.verifyHostKey({ blobHex: "ABCD" })).toBe(true);
  expect(await prompts.verifyHostKey({ blobHex: "0000" })).toBe(false);
});
jest.mock("@/utils/toast", () => ({
  showToast: { warning: jest.fn(), error: jest.fn() },
}));
test("system link actions require a choice and preserve the destination", () => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  const url = "https://example.org/oauth?return=%2Ffoo&mode=1#ok";
  for (const invalid of [
    "file:///tmp/local",
    "https://user:password@host",
    "javascript:alert(1)",
    "http://bad host",
  ])
    systemLink(invalid, "direct");
  systemLink(url, "confirm");
  expect(alert).toHaveBeenCalledTimes(1);
  const [, message, buttons] = alert.mock.calls[0];
  expect(message).toBe(url);
  buttons![1].onPress?.();
  expect(setStringAsync).toHaveBeenCalledWith(url);
  expect(open).not.toHaveBeenCalled();
  buttons![2].onPress?.();
  expect(open).toHaveBeenCalledWith(url);
  open.mockRestore();
  alert.mockRestore();
});

test("same-account username discovery, memory and per-host override", () => {
  const peer = { ...connected.Peers[0], Username: "autouser" };
  const snapshot = { ...connected, Owner: "123", Peers: [peer] };
  const key = userKey(snapshot, peer);
  const remembered = { [key]: { remembered: "prioruser" } };
  expect(discover(snapshot, [], "fallback", remembered)[0].username).toBe(
    "autouser",
  );
  const offline = {
    ...snapshot,
    Peers: [{ ...peer, Username: "", Online: false }],
  };
  expect(discover(offline, [], "fallback", remembered)[0].username).toBe(
    "prioruser",
  );
  expect(
    discover({ ...offline, Owner: "456" }, [], "fallback", remembered)[0]
      .username,
  ).toBe("fallback");
  expect(
    discover(snapshot, [], "fallback", { [key]: { override: "manual" } })[0]
      .username,
  ).toBe("manual");
  expect(
    discover(
      { ...snapshot, Peers: [{ ...peer, Own: false }] },
      [],
      "fallback",
      remembered,
    )[0].username,
  ).toBe("fallback");
});

test("OpenAI usage checks a selected host and refreshes the account type", async () => {
  mockStatus.mockResolvedValue({ State: "Login" });
  const page = await render(
    <TerminalCustomizationProvider>
      <Agents />
    </TerminalCustomizationProvider>,
  );
  await fireEvent.press(page.getByText("user"));
  expect(page.getByText("Usage")).toBeTruthy();
  expect(page.getByText("OpenAI")).toBeTruthy();
  const button = page.getByLabelText("Check OpenAI usage on Linux");
  mockRun.mockResolvedValueOnce({
    code: 0,
    stdout: '{"kind":"member","percent":48}',
  });
  await fireEvent.press(button);
  expect(await page.findByText("Membership · 48% used this week")).toBeTruthy();
  mockRun.mockResolvedValueOnce({
    code: 0,
    stdout: '{"kind":"api","tokens":123}',
  });
  await fireEvent.press(button);
  expect(await page.findByText("API · 123 tokens on this host")).toBeTruthy();
});
