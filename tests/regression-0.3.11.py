import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
s = (root / "electron" / "main.ts").read_text(encoding="utf-8")
w = (root / "electron" / "webagent.ts").read_text(encoding="utf-8")
checks = [
    ("detach+rescan helper", "function detachRealChrome" in s and "function rescanSlot" in s),
    ("activate forces built-in", "chromeModeOverride.delete(account.id)" in s),
    ("attach race guard", "Race guard" in s),
    ("deepseek input excludes drawer", "__nexbrDeepseekInput" in w),
]
for name, ok in checks:
    print(("PASS " if ok else "FAIL ") + name)
raise SystemExit(0 if all(ok for _, ok in checks) else 1)
