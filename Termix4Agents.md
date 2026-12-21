# Termix4Agents for iPhone and iPad

This iOS source build uses [Termix Mobile](https://github.com/Termix-SSH/Mobile/tree/c6f6c1e0a4230b2d8b27b18c9b93c775b5629491) with a dedicated Expo Router entry in `agents-app`. It registers only the SSH terminal and Tailscale features. The desktop plugins run separately on Linux and macOS.

## Build

Clone the mobile fork or start in an existing checkout of the `orca` branch.

```sh
git clone --branch orca https://github.com/xiaoyunwu/Termix4Agents4Mobile.git
cd Termix4Agents4Mobile
```

Use Node 22.12 or newer, Go 1.27.4 or newer, Xcode and the upstream iOS build prerequisites. Build the Go library before CocoaPods runs. The script builds for arm64 devices and the current Mac's simulator architecture.

```sh
npm ci
npx tsc --noEmit
npx jest --runInBand --testTimeout=30000 tests/Agents.test.tsx
(cd tailnet && go test ./...)
./tailnet/build-ios
npm run ios
```

A physical device requires your own signing team and bundle identifier. The JavaScript export alone cannot test the native connection. This source package targets iOS only.

## Connection and device checks

1. On a clean install, The host list should open directly under the Termix4Agents heading. Tap **Connect to Tailscale** to authorize the embedded [tsnet](https://tailscale.com/docs/features/tsnet) client as a separate device. The system VPN app's login does not transfer. Termix keeps its device identity in Application Support, excluded from backups. Revoke the device in Tailscale to remove its access.
2. After sign-in, check that online Linux and macOS devices belonging to your account and advertising SSH host keys expand automatically. Shared devices require a tap. Offline devices appear in gray without SSH attempts. Hosts with no sessions or no tmux stay empty. Tailscale policy must permit SSH to the remote account. An SSH check policy may require additional approval.
3. The app uses a matching saved Tailscale SSH username first, then the **SSH username** under User settings, then the part of the Tailscale login before @. The override applies across discovered hosts. Saved direct SSH profiles remain available.
4. Return from the browser, switch networks and relaunch with a valid identity. Check for new and ended sessions without touching a host. The foreground view refreshes every 30 seconds. No terminal attaches until a session is selected.
5. Select a disposable remote session. Tap a web link and choose Open or Copy Link in the native prompt. Verify the left-aligned session name, the blank tmux status row, native long-press copy and paste, and external keyboard input. The blank row applies to all clients attached to that tmux session. **Back** preserves the connection. **×** detaches and leaves the remote process alive. iOS offers no local tmux server or session creation and deletion controls. Replacing a session with another of the same name must invalidate the old selection.
6. Tap your name to change the terminal font and size. Hosts remains visible on screens at least 760 points wide. Check persistence across relaunch.

From the desktop repository, `node --import tsx orca/mobile/test-tmux.mts` checks attachment and stale identities on an isolated tmux server.

## TestFlight

The fork defaults to `com.xiaoyunwu.termix4agents`. Confirm the registered bundle ID before creating an App Store Connect app. If necessary, set `IOS_BUNDLE_ID` before prebuilding. Set `APPLE_TEAM_ID` to your team and `IOS_BUILD_NUMBER` to a new build number for each upload. Keep signing keys and profiles outside the repository.

On a Mac with the build prerequisites above, run `./tailnet/build-ios`, then `npx expo prebuild --platform ios`. Open `ios/Termix4Agents.xcworkspace` in Xcode. Check Signing & Capabilities, select your team and a generic iOS device, then use Product → Archive and distribute through App Store Connect. Complete the export compliance questions and assign a TestFlight group after processing. The unsigned CI check only compiles the device app.

### OpenAI usage

In **User settings → Usage → OpenAI**, tap **Check** beside an online SSH host. The selected host needs Python 3 and a signed-in Codex CLI. The check runs as the SSH user and returns a usage summary. Membership shows the seven-day percentage used and the reset time when available. API mode counts recorded OpenAI tokens on that host across keys, excluding membership and older unattributed sessions. Tap **Refresh** for an updated reading.
