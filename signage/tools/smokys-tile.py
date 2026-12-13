#!/usr/bin/env python3
"""Add / list the Smoky's signage tile on a PAIRED VIDAA TV, using Sidee's own client code
(github.com/Empi9245/Sidee). Run it from inside the Sidee source folder with Sidee's venv:

    cd ~/Sidee && .runtime/venv/bin/python ~/smokys-tile.py list
    cd ~/Sidee && .runtime/venv/bin/python ~/smokys-tile.py add 1          # screen 1
    cd ~/Sidee && .runtime/venv/bin/python ~/smokys-tile.py add 1 90       # screen 1, rotate 90
    cd ~/Sidee && .runtime/venv/bin/python ~/smokys-tile.py launch 1       # open the Smoky's app now

Uses the pairing Sidee saved in ~/.sidee/session.json (pair in the Sidee dashboard first).
Only ever adds the one Smoky's tile (id smokys_signage); never removes or changes other apps.
"""
import os, sys

sys.path.insert(0, os.getcwd())
try:
    from core import client
except ImportError:
    sys.exit("Run this from inside the Sidee folder (cd ~/Sidee), with .runtime/venv/bin/python")

APP_ID = "smokys_signage"
NAME = "Smoky's"
ICON = "https://www.smokys.net/signage/app/icon.png"

def show(apps):
    print(f"\nTV reports {len(apps)} app(s):")
    for a in apps:
        if not isinstance(a, dict):
            continue
        ids = client.tile_ids(a)
        title = a.get("name") or a.get("Title") or a.get("appName") or ""
        mark = "  <== SMOKY'S" if any(i in (APP_ID, "smokysdebug") for i in ids) else ""
        print(f"  - {title!s:30} id={ids[0] if ids else '?'}{mark}")

def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ("list", "add", "launch"):
        sys.exit(__doc__)
    try:
        session = client.Session.load()
    except FileNotFoundError:
        sys.exit("No Sidee pairing found. Pair the TV in the Sidee dashboard first (Find TV -> Request code -> PIN).")
    print("Paired TV:", session.host)
    if sys.argv[1] == "list":
        show(client.list_tiles(session))
        return
    screen = sys.argv[2] if len(sys.argv) > 2 else "1"
    url = f"https://www.smokys.net/signage/player/?screen={screen}"
    if len(sys.argv) > 3 and sys.argv[3] in ("90", "270"):
        url += f"&rotate={sys.argv[3]}"
    if sys.argv[1] == "launch":
        # Opens ONLY the Smoky's tile (same id/url as installed). Sidee's launch_tile.
        print("Opening Smoky's on", session.host, "->", url)
        client.launch_tile(session, APP_ID, NAME, url)
        print("Launch command sent. Check the TV.")
        return
    print(f"\nWill add ONE tile to {session.host}:\n  name: {NAME}\n  id:   {APP_ID}\n  opens: {url}\n  icon: {ICON}")
    if input("Type YES to continue: ").strip() != "YES":
        sys.exit("Cancelled, nothing sent.")
    diag = {}
    apps = client.add_tile(session, APP_ID, NAME, url, ICON, diagnostics=diag)
    show(apps)
    ok = any(isinstance(a, dict) and client.tile_confirms_install(a, APP_ID, url) for a in apps)
    print("\nRESULT:", "TILE CONFIRMED by the TV app list" if ok else "NOT confirmed in the TV app list", "| details:", diag)

if __name__ == "__main__":
    main()
