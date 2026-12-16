# Nexbr 0.3.9 regression: default-real-browser must not swallow injection providers
import os,sys
ROOT=r"D:\Geek_AI\NexLite"
main=open(os.path.join(ROOT,r"electron\main.ts"),encoding="utf-8",errors="replace").read()
checks=[
 ("injection provider guard","isInjectionProvider" in main and "return !isInjectionProvider(accountId)" in main),
 ("gpt exempt (MCP+login)","account.providerId === 'gpt'" in main),
 ("manual real-chrome warning","WebAgent 注入不生效" in main),
 ("version 0.3.9",'"version": "0.3.9"' in open(os.path.join(ROOT,"package.json"),encoding="utf-8").read()),
]
for n,ok in checks: print(("PASS " if ok else "FAIL ")+n)
sys.exit(0 if all(o for _,o in checks) else 1)
