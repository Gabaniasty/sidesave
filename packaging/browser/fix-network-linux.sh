#!/bin/sh
# Lets the PS5 reach GTA 6 Unlocks on this Linux computer (PS5 Data Transfer: TCP 1004-1005 and UDP 1006).
#   ./fix-network-linux.sh          shows what it will change, asks, then changes it (asks for your password)
#   ./fix-network-linux.sh --undo   takes those changes back
# The same changes the desktop app's "Fix it" button makes. Nothing else on the system is touched.
CONF=/etc/sysctl.d/99-gta6unlocks.conf
COMMENT="GTA 6 Unlocks PS5"

say() { printf '%s\n' "$*"; }
if [ "$(id -u)" -eq 0 ]; then SUDO=""; elif command -v sudo >/dev/null 2>&1; then SUDO="sudo"; else
  say "This needs administrator rights: run it as root (su -c 'sh $0 $*')."; exit 1
fi

# The local IPv4 networks this computer is on (the PS5 must be on one of them), for firewall rules that only let the
# home network in.
subnets() {
  command -v ip >/dev/null 2>&1 || return 0
  ip -4 -o route show scope link 2>/dev/null | awk '$1 ~ /\// && $1 !~ /^169\.254\./ && $1 !~ /^127\./ {print $1}' | sort -u
}
UFW=""; FWD=""
if command -v ufw >/dev/null 2>&1 && [ -n "$SUDO" ]; then
  say "Reading ufw's status (sudo may ask for your password; nothing changes yet)."
fi
if command -v ufw >/dev/null 2>&1 && $SUDO ufw status 2>/dev/null | grep -q "Status: active"; then UFW=1; fi
if [ -z "$UFW" ] && command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then FWD=1; fi

if [ "$1" = "--undo" ]; then
  say "Taking back GTA 6 Unlocks' network changes:"
  say "- ports below 1024 for root only again (net.ipv4.ip_unprivileged_port_start=1024), and $CONF removed"
  [ -n "$UFW" ] && say "- ufw: the rules marked \"$COMMENT\" removed"
  [ -n "$FWD" ] && say "- firewalld: TCP 1004-1005 and UDP 1006 closed again"
  printf 'Go ahead? [y/N] '; read -r a; case "$a" in y|Y|yes|YES) ;; *) say "Nothing changed."; exit 0 ;; esac
  $SUDO rm -f "$CONF"
  $SUDO sysctl -w net.ipv4.ip_unprivileged_port_start=1024 >/dev/null && say "Ports: back to root only."
  if [ -n "$UFW" ]; then
    # Delete from the highest number down, so the numbers of the rest don't move.
    for n in $($SUDO ufw status numbered | grep "$COMMENT" | sed -n 's/^\[ *\([0-9]*\)\].*/\1/p' | sort -rn); do
      $SUDO ufw --force delete "$n" >/dev/null
    done
    say "ufw: rules removed."
  fi
  if [ -n "$FWD" ]; then
    $SUDO firewall-cmd --remove-port=1004-1005/tcp --remove-port=1006/udp >/dev/null 2>&1
    $SUDO firewall-cmd --permanent --remove-port=1004-1005/tcp --remove-port=1006/udp >/dev/null 2>&1
    say "firewalld: ports closed."
  fi
  exit 0
fi

NETS="$(subnets)"
say "To let the PS5 reach GTA 6 Unlocks, this will:"
say "- let apps use ports 1004 and up (sysctl net.ipv4.ip_unprivileged_port_start=1004), now and after a restart"
say "  ($CONF)"
if [ -n "$UFW" ]; then
  if [ -n "$NETS" ]; then
    for s in $NETS; do say "- ufw: allow TCP 1004-1005 and UDP 1006 from your home network $s"; done
  else
    say "- ufw: allow TCP 1004-1005 and UDP 1006 (no home network found to limit it to)"
  fi
  say "- ufw: the same from link-local IPv6 (fe80::/10; some PS5s send the save over it)"
fi
[ -n "$FWD" ] && say "- firewalld: open TCP 1004-1005 and UDP 1006 in the default zone, now and after a restart"
[ -z "$UFW$FWD" ] && say "(No ufw or firewalld firewall is on, so no firewall rules are needed.)"
say "Undo it any time with: $0 --undo"
printf 'Go ahead? [y/N] '; read -r a; case "$a" in y|Y|yes|YES) ;; *) say "Nothing changed."; exit 0 ;; esac

if $SUDO sysctl -w net.ipv4.ip_unprivileged_port_start=1004 >/dev/null; then
  printf '%s\n' "# GTA 6 Unlocks: lets the app receive the PS5 Data Transfer on ports 1004-1006. Delete this file to undo." \
    "net.ipv4.ip_unprivileged_port_start=1004" | $SUDO tee "$CONF" >/dev/null && say "Ports 1004-1006: allowed (kept after a restart)."
else
  say "Ports 1004-1006: could not change them."
fi
if [ -n "$UFW" ]; then
  if [ -n "$NETS" ]; then
    for s in $NETS; do
      $SUDO ufw allow proto tcp from "$s" to any port 1004:1005 comment "$COMMENT" >/dev/null &&
        $SUDO ufw allow proto udp from "$s" to any port 1006 comment "$COMMENT" >/dev/null && say "ufw: PS5 allowed from $s."
    done
  else
    $SUDO ufw allow 1004:1005/tcp comment "$COMMENT" >/dev/null && $SUDO ufw allow 1006/udp comment "$COMMENT" >/dev/null && say "ufw: ports opened."
  fi
  $SUDO ufw allow proto tcp from fe80::/10 to any port 1004:1005 comment "$COMMENT" >/dev/null 2>&1 &&
    $SUDO ufw allow proto udp from fe80::/10 to any port 1006 comment "$COMMENT" >/dev/null 2>&1 && say "ufw: PS5 allowed over link-local IPv6."
fi
if [ -n "$FWD" ]; then
  $SUDO firewall-cmd --add-port=1004-1005/tcp --add-port=1006/udp >/dev/null &&
    $SUDO firewall-cmd --permanent --add-port=1004-1005/tcp --add-port=1006/udp >/dev/null && say "firewalld: ports opened."
fi
say "Done. Restart GTA 6 Unlocks if it's running."
