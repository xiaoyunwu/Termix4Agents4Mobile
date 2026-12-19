package main

import (
	"net/netip"
	"tailscale.com/ipn/ipnstate"
	"tailscale.com/tailcfg"
	"tailscale.com/types/key"
	"testing"
)

func TestInventory(t *testing.T) {
	// Public SSH test fixture (wire format).
	public := "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHZne3ydbXT0o9de7BoIluWg/CuLuz5v0n6S8eVJCyTt"
	st := &ipnstate.Status{BackendState: "Running", Self: &ipnstate.PeerStatus{ID: "me", Online: true, UserID: 7}, User: map[tailcfg.UserID]tailcfg.UserProfile{7: {LoginName: "sam@example.com", DisplayName: "Sam"}},
		Peer: map[key.NodePublic]*ipnstate.PeerStatus{}}
	for i, name := range []string{"laptop", "other", "offline", "no-ssh", "ipad"} {
		p := &ipnstate.PeerStatus{ID: tailcfg.StableNodeID(name), HostName: name, UserID: 7, Online: i != 2, OS: "linux",
			TailscaleIPs: []netip.Addr{netip.MustParseAddr("100.64.0.2")}, SSH_HostKeys: []string{public}}
		if i == 1 {
			p.OS = "macOS"
		}
		if i == 2 {
			p.UserID = 8
		}
		if i == 3 {
			p.SSH_HostKeys = nil
		}
		if i == 4 {
			p.OS = "iOS"
		}
		st.Peer[key.NewNode().Public()] = p
	}
	got := inventory(st)
	if got.Login != "sam@example.com" || got.State != "Connected" || len(got.Peers) != 3 {
		t.Fatal("expected 3 eligible peers")
	}
	online := 0
	for _, p := range got.Peers {
		if p.Own != p.Online {
			t.Fatal("incorrect peer ownership")
		}
		if p.Online {
			online++
		}
		if len(p.Keys) != 1 {
			t.Fatal("missing verified key")
		}
	}
	if online != 2 {
		t.Fatal("expected 2 online")
	}
	st.BackendState = "NeedsLogin"
	if len(inventory(st).Peers) != 0 {
		t.Fatal("stale peers before login")
	}
}
