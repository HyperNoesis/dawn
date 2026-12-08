"""Remove rules for retired selectors from legacy CSS (rule-aware: nested @media/@supports, selector lists, strings, comments).
usage: python3 strip_css.py file.css [file2.css ...]   (rewrites in place, prints what was removed)"""
import re, sys
SHELL = re.compile(r"\.app-shell\b|#nav-root|\.sidebar\b|\.sidebar-[\w-]+|\.nav-link\b|\.nav-group-label|\.nav-text\b|\.brand-(?:mark|text|name|sub|mini)\b|\.rail-toggle|\.mobile-topbar|\.bottom-tabbar|\.tab-(?:create|more)\b|\.tc-(?:orb|label)\b|\.more-sheet|\.ms-[\w-]+|\.cmdk-[\w-]+|\.g-topbar[\w-]*|\.g-topbtn|\.g-pmenu[\w-]*|\.g-profile|\.g-avatar-btn|\.g-iconbtn-sm|\.create-(?:mark|text)\b|\.has-g-shell|\.app-shell\.rail|\.sidebar-cmdk")

def split_top(s, ch):
    out, depth, cur, q = [], 0, [], None
    for c in s:
        if q:
            cur.append(c); q = None if c == q else q; continue
        if c in "\"'": q = c; cur.append(c); continue
        if c in "([": depth += 1
        elif c in ")]": depth -= 1
        if c == ch and depth == 0: out.append("".join(cur)); cur = []
        else: cur.append(c)
    out.append("".join(cur)); return out

def blocks(css):
    """yield (prelude, body, raw) for each top-level construct; raw includes comments before it"""
    i, n, res = 0, len(css), []
    while i < n:
        start = i
        # leading whitespace/comments
        while i < n:
            if css[i].isspace(): i += 1
            elif css.startswith("/*", i):
                j = css.find("*/", i + 2); i = n if j < 0 else j + 2
            else: break
        if i >= n: res.append(("", None, css[start:])); break
        pstart = i; depth = 0; q = None
        while i < n:
            c = css[i]
            if q:
                if c == q: q = None
            elif c in "\"'": q = c
            elif css.startswith("/*", i):
                j = css.find("*/", i + 2); i = n if j < 0 else j + 1
            elif c == "{" or c == ";" : break
            i += 1
        if i >= n: res.append(("", None, css[start:])); break
        if css[i] == ";": res.append((css[pstart:i], None, css[start:i + 1])); i += 1; continue
        prelude = css[pstart:i]; depth = 0; bstart = i + 1; q = None
        while i < n:
            c = css[i]
            if q:
                if c == q: q = None
            elif c in "\"'": q = c
            elif css.startswith("/*", i):
                j = css.find("*/", i + 2); i = n if j < 0 else j + 1
            elif c == "{": depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0: break
            i += 1
        body = css[bstart:i]; i += 1
        res.append((prelude, body, css[start:i]))
    return res

stats = {"rules": 0, "selectors": 0}
def clean(css):
    out = []
    for prelude, body, raw in blocks(css):
        if body is None: out.append(raw); continue
        p = prelude.strip()
        lead = raw[: raw.index(prelude)] if prelude in raw else ""
        if p.startswith("@"):
            if re.match(r"@(media|supports|layer|container)\b", p):
                inner = clean(body)
                if inner.strip() == "": stats["rules"] += 1; continue
                out.append(lead + prelude + "{" + inner + "}")
            else: out.append(raw)
            continue
        sels = split_top(prelude, ",")
        keep = [s for s in sels if not SHELL.search(s)]
        if len(keep) == len(sels): out.append(raw); continue
        stats["selectors"] += len(sels) - len(keep)
        if not keep: stats["rules"] += 1; continue
        out.append(lead.rstrip(" ") + ",".join(k.strip() if i else k for i, k in enumerate(keep)).lstrip() + "{" + body + "}" if False else lead + ",".join(keep) + "{" + body + "}")
    return "".join(out)

for f in sys.argv[1:]:
    src = open(f, encoding="utf-8").read(); stats["rules"] = stats["selectors"] = 0
    new = clean(src)
    # tidy blank runs
    new = re.sub(r"\n{3,}", "\n\n", new)
    open(f, "w", encoding="utf-8").write(new)
    print(f"{f}: removed {stats['rules']} rules, {stats['selectors']} selectors; {len(src)} -> {len(new)} bytes")
