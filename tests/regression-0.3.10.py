# Nexbr 0.3.10: no edit-mode after send; toggle rescans existing blocks
import os,sys
ROOT=r"D:\Geek_AI\NexLite"
def rd(p): return open(os.path.join(ROOT,p),encoding="utf-8",errors="replace").read()
main,prov,wa=rd(r"electron\main.ts"),rd(r"electron\providers.ts"),rd(r"electron\webagent.ts")
checks=[
 ("sent +1 not +2","> fragCountBefore;" in main and "fragCountBefore + 1" not in main),
 ("detached editor = sent","!document.contains(el)" in main),
 ("composer-scoped findSend","scope.querySelectorAll(sel)" in main and "document.querySelector(sel)" not in main.split("const findSend")[1].split("for (let attempt")[0]),
 ("deepseek send selector specific","ds-button--primary" in prov and 'div[role="button"][aria-disabled="false"]' not in prov),
 ("reset scan patch","__nexbrResetScan" in wa and "__nexbrResetScan" in main),
 ("version 0.3.10",'"version": "0.3.10"' in rd("package.json")),
]
for n,ok in checks: print(("PASS " if ok else "FAIL ")+n)
sys.exit(0 if all(o for _,o in checks) else 1)
