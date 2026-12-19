package main

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"net"
	"strconv"
	"sync"
	"time"

	"golang.org/x/crypto/ssh"
	"tailscale.com/ipn/ipnstate"
	"tailscale.com/tsnet"
)

type peer struct {
	ID     string
	Name   string
	IP     string
	Online bool
	Own    bool
	Keys   []string
}
type snapshot struct {
	State    string
	URL      string
	Login    string
	Display  string
	Peers    []peer
	Port     int
	Password string
}

func inventory(st *ipnstate.Status) snapshot {
	if st.BackendState != "Running" || st.Self == nil || !st.Self.Online {
		return snapshot{State: st.BackendState, URL: st.AuthURL}
	}
	user := st.User[st.Self.UserID]
	result := snapshot{State: "Connected", Login: user.LoginName, Display: user.DisplayName}
	for _, p := range st.Peer {
		if p == nil || (p.OS != "linux" && p.OS != "macOS" && p.OS != "darwin") || p.ID == "" || p.ID == st.Self.ID {
			continue
		}
		item := peer{ID: string(p.ID), Name: p.HostName, Online: p.Online, Own: p.UserID != 0 && p.UserID == st.Self.UserID}
		for _, ip := range p.TailscaleIPs {
			if ip.Is4() {
				item.IP = ip.String()
				break
			}
			if ip.Is6() && item.IP == "" {
				item.IP = ip.String()
			}
		}
		for _, line := range p.SSH_HostKeys {
			key, _, _, _, err := ssh.ParseAuthorizedKey([]byte(line))
			if err == nil {
				item.Keys = append(item.Keys, hex.EncodeToString(key.Marshal()))
			}
		}
		if item.IP != "" && len(item.Keys) > 0 {
			result.Peers = append(result.Peers, item)
		}
	}
	return result
}

var mu sync.Mutex
var node *tsnet.Server

func status(dir string) snapshot {
	mu.Lock()
	defer mu.Unlock()
	unavailable := snapshot{State: "Unavailable"}
	if node == nil {
		discard := func(string, ...any) {}
		node = &tsnet.Server{Dir: dir, Hostname: "termix4agents-ios", UserLogf: discard, Logf: discard}
	}
	lc, err := node.LocalClient()
	if err != nil {
		return unavailable
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	st, err := lc.Status(ctx)
	if err != nil {
		return unavailable
	}
	result := inventory(st)
	if result.State == "Connected" {
		address, pass, _, err := node.Loopback()
		if err != nil {
			return unavailable
		}
		host, port, err := net.SplitHostPort(address)
		if err != nil || !net.ParseIP(host).IsLoopback() {
			return unavailable
		}
		result.Port, err = strconv.Atoi(port)
		if err != nil {
			return unavailable
		}
		result.Password = pass
	}
	return result
}

func statusJSON(dir string) string {
	data, _ := json.Marshal(status(dir))
	return string(data)
}
func main() {}
