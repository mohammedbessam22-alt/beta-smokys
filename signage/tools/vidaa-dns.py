#!/usr/bin/env python3
"""TEMPORARY DNS for installing the Smoky's app on Hisense VIDAA TVs (2026-12-13).

- Answers ONLY clients in ALLOWED_IPS (restaurant public IP); everything else is silently dropped
  (never an open resolver). ufw also only opens port 53 to those IPs.
- vidaahub.com / www.vidaahub.com  A    -> this server (169.58.187.166)
                                    AAAA/other -> NODATA with the question echoed (TVs ask AAAA first;
                                    NXDOMAIN/empty question made the TV give up - finding from the Mac work)
- every other name: forwarded unchanged to 1.1.1.1 (fallback 8.8.8.8).
Stdlib only. UDP only.
"""
import os, socket, struct, threading, time

LISTEN = (os.environ.get('DNS_BIND', '169.58.187.166'), int(os.environ.get('DNS_PORT', '53')))
ALLOWED = set(filter(None, os.environ.get('ALLOWED_IPS', '').split(',')))
TARGET_IP = os.environ.get('TARGET_IP', '169.58.187.166')
OVERRIDE = {'vidaahub.com', 'www.vidaahub.com'}
UPSTREAMS = [('1.1.1.1', 53), ('8.8.8.8', 53)]

def log(*a):
    print(time.strftime('%Y-%m-%d %H:%M:%S'), *a, flush=True)

def parse_question(pkt):
    """Return (qname lowercase, qtype, end offset of question) or None."""
    if len(pkt) < 12 or struct.unpack('>H', pkt[4:6])[0] != 1:
        return None
    i, labels = 12, []
    while True:
        if i >= len(pkt):
            return None
        n = pkt[i]
        if n == 0:
            i += 1
            break
        if n & 0xC0:           # compression not valid in a query question
            return None
        labels.append(pkt[i + 1:i + 1 + n].decode('ascii', 'replace'))
        i += 1 + n
    if i + 4 > len(pkt):
        return None
    qtype = struct.unpack('>H', pkt[i:i + 2])[0]
    return '.'.join(labels).lower().rstrip('.'), qtype, i + 4

def local_answer(pkt, qend, qtype):
    tid = pkt[0:2]
    rd = pkt[2] & 0x01
    flags = 0x8400 | (rd << 8) | 0x0080          # QR + AA (+RD) + RA, rcode 0
    question = pkt[12:qend]
    if qtype == 1:  # A
        ans = struct.pack('>HHHIH', 0xC00C, 1, 1, 60, 4) + socket.inet_aton(TARGET_IP)
        return tid + struct.pack('>HHHHH', flags, 1, 1, 0, 0) + question + ans
    return tid + struct.pack('>HHHHH', flags, 1, 0, 0, 0) + question   # NODATA

def forward(pkt):
    for up in UPSTREAMS:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(2.0)
        try:
            s.sendto(pkt, up)
            data, _ = s.recvfrom(4096)
            return data
        except OSError:
            continue
        finally:
            s.close()
    return None

def handle(sock, pkt, addr):
    try:
        q = parse_question(pkt)
        if q is None:
            return
        name, qtype, qend = q
        if name in OVERRIDE:
            log('LOCAL', addr[0], name, 'type', qtype)
            sock.sendto(local_answer(pkt, qend, qtype), addr)
            return
        resp = forward(pkt)
        if resp:
            sock.sendto(resp, addr)
    except Exception as e:  # never crash the server on one bad packet
        log('ERR', addr[0], repr(e))

def main():
    if not ALLOWED:
        raise SystemExit('ALLOWED_IPS is empty - refusing to start (would be an open resolver)')
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(LISTEN)
    log('listening', LISTEN, 'allowed', sorted(ALLOWED))
    while True:
        pkt, addr = sock.recvfrom(4096)
        if addr[0] not in ALLOWED:
            continue
        threading.Thread(target=handle, args=(sock, pkt, addr), daemon=True).start()

if __name__ == '__main__':
    main()
