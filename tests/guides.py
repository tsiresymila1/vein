"""Puts the files named in the guides on models, sign-in and APIs into the app at argv[1]."""

import re
import sys
from pathlib import Path

guides = Path(__file__).parent.parent / "docs/web/public"
app = Path(sys.argv[1])
for name in ["database", "signin", "api"]:
    for file, body in re.findall(r"```\S+ web/(\S+)\n(.*?)```", (guides / f"{name}.md").read_text(), re.S):
        if file != "package.blood":
            # One of the pages that `vein add auth` wrote.
            (app / file).with_suffix(".bloodx" if file.endswith(".blood") else ".blood").unlink(missing_ok=True)
            (app / file).parent.mkdir(parents=True, exist_ok=True)
            (app / file).write_text(body)

# The pieces without a file name belong into the routes.
pieces = re.findall(r"```blood\n(.*?)```", (guides / "api.md").read_text(), re.S)
group = next(p for p in pieces if p.startswith("c.group"))
cors = next(p for p in pieces if p.startswith("c.cors"))
ready = next(p for p in pieces if p.startswith("c.secure"))
more = "".join(p for p in pieces if p.startswith(("web.by_day", 'c.get("/posts.csv")')))
split, mount = next(p for p in pieces if p.startswith("fn posts")).split("// in the block\n")
route = app / "app/api/[[...path]]/route.blood"
text = route.read_text().replace("mut c =>\n", "mut c =>\n" + ready + cors, 1).replace("needs { sql.Db }", "needs { sql.Db, std.sys.Clock }", 1)
end = text.rindex("    }?\n}")
route.write_text(text[:end] + more + group + mount.replace('"/posts"', '"/count"') + text[end:] + split)
