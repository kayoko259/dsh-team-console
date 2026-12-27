"""Expose dsh-context's Fleet renderer to Team Console instead of registering a second tab.

This is an explicit local integration step for dsh-context 0.99.1. Updating or
reinstalling dsh-context replaces its client bundle and requires running this
script again. The change is not applied automatically by Team Console.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys


ORIGINAL = "e.effect(()=>I3(e,r,e=>(0,d.createElement)(o,e),t,u6),`dsh-context: fleet tab`)"
BRIDGE = (
    "e.effect(()=>{let b=globalThis;"
    "b.__DSH_FLEET_BRIDGE__={Component:o};"
    "b.dispatchEvent(new Event(`dsh-fleet-bridge-change`));"
    "return()=>{if(b.__DSH_FLEET_BRIDGE__?.Component===o)delete b.__DSH_FLEET_BRIDGE__;"
    "b.dispatchEvent(new Event(`dsh-fleet-bridge-change`))}},`dsh-context: fleet bridge`)"
)
DEFAULT_CLIENT = Path.home() / ".dsh/profiles/desktop/node_modules/dsh-context/lib/client.js"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--client", type=Path, default=DEFAULT_CLIENT, help="dsh-context client.js to update")
    args = parser.parse_args()
    client = args.client.expanduser()
    if not client.is_file():
        print(f"找不到 dsh-context 客户端：{client}", file=sys.stderr)
        return 1

    source = client.read_text(encoding="utf-8")
    if source.count(BRIDGE) == 1 and source.count(ORIGINAL) == 0:
        print(f"已应用：{client}")
        return 0
    if source.count(ORIGINAL) != 1:
        print("当前 dsh-context 版本与桥接补丁不匹配；请先核对版本及 Fleet 注册代码，未修改文件。", file=sys.stderr)
        return 1

    client.write_text(source.replace(ORIGINAL, BRIDGE, 1), encoding="utf-8", newline="\n")
    print(f"已应用：{client}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
