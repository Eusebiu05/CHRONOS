#!/usr/bin/env bash
# Generate a local certificate for the AR module.
# Recommended: brew install mkcert && mkcert -install, then run this script.
# The mkcert root CA can be installed on the iPhone for a warning-free HTTPS
# connection; see ar/README.md.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CERT_DIR="$ROOT/ar/certs"
mkdir -p "$CERT_DIR"

LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || true)"
if [[ -z "$LAN_IP" ]]; then
  LAN_IP="$(ipconfig getifaddr en1 2>/dev/null || true)"
fi
if [[ -z "$LAN_IP" ]]; then
  LAN_IP="127.0.0.1"
fi

if command -v mkcert >/dev/null 2>&1; then
  mkcert -install
  mkcert \
    -cert-file "$CERT_DIR/cert.pem" \
    -key-file "$CERT_DIR/key.pem" \
    chronos.local "$LAN_IP" 127.0.0.1 ::1
  cp "$(mkcert -CAROOT)/rootCA.pem" "$CERT_DIR/rootCA.pem"
  echo
  echo "Certificate created for chronos.local, $LAN_IP, 127.0.0.1."
  echo "iPhone: AirDrop $CERT_DIR/rootCA.pem, install the profile, then enable"
  echo "full trust in Settings > General > About > Certificate Trust Settings."
else
  cat > /tmp/chronos-ar-openssl.cnf <<EOF
[req]
distinguished_name = dn
x509_extensions = v3_req
prompt = no
[dn]
CN = CHRONOS AR
[v3_req]
subjectAltName = @alt_names
[alt_names]
DNS.1 = chronos.local
IP.1 = 127.0.0.1
IP.2 = $LAN_IP
EOF
  openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
    -keyout "$CERT_DIR/key.pem" \
    -out "$CERT_DIR/cert.pem" \
    -config /tmp/chronos-ar-openssl.cnf
  chmod 600 "$CERT_DIR/key.pem"
  echo
  echo "Self-signed certificate created for chronos.local and $LAN_IP."
  echo "Safari will show a certificate warning; for a warning-free demo install"
  echo "mkcert (brew install mkcert) and rerun this script."
fi

echo
echo "Start HTTPS with:"
echo "  python3 tools/serve_ar.py --https --port 8443"
