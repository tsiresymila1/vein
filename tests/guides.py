"""Puts the files named in the guides on models, sign-in and APIs into the app at argv[1]."""

import re
import sys
from pathlib import Path

guides = Path(__file__).parent.parent / "docs/web/public"
app = Path(sys.argv[1])
written = set()
for name in ["database", "signin", "api"]:
    for file, body in re.findall(r"```\S+ web/(\S+)\n(.*?)```", (guides / f"{name}.md").read_text(), re.S):
        if file != "package.blood":
            # One of the pages that `vein add auth` wrote.
            (app / file).with_suffix(".bloodx" if file.endswith(".blood") else ".blood").unlink(missing_ok=True)
            if file in written:
                # Another way to write the same routes: the earlier one moves aside, and is checked there.
                old = (app / file).read_text().replace("namespace app.api.path", "namespace app.first.path").replace('"/api"', '"/first"')
                aside = app / file.replace("app/api/", "app/first/")
                aside.parent.mkdir(parents=True, exist_ok=True)
                aside.write_text(old)
            written.add(file)
            (app / file).parent.mkdir(parents=True, exist_ok=True)
            (app / file).write_text(body)

# The pieces without a file name belong into the routes.
pieces = re.findall(r"```blood\n(.*?)```", (guides / "api.md").read_text(), re.S)
group = next(p for p in pieces if p.startswith("c.group"))
cors = next(p for p in pieces if p.startswith("c.cors"))
ready = next(p for p in pieces if p.startswith("c.secure"))
more = "".join(p for p in pieces if p.startswith(("web.by_day", 'c.get("/posts.csv")', 'c.get("/export")')))
split, mount = next(p for p in pieces if p.startswith("fn posts")).split("// in the block\n")
mounted, room = next(p for p in pieces if p.startswith("c.socket")).split("\n\n", 1)
route = app / "app/api/[[...path]]/route.blood"
text = route.read_text().replace("mut c =>\n", "mut c =>\n" + ready + cors, 1).replace("needs { sql.Db }", "needs { sql.Db, std.sys.Clock }", 1)
end = text.rindex("    }?\n}")
v1 = app / "app/v1/[[...path]]/route.blood"
text1 = v1.read_text().replace("needs { auth.Services }", "needs { auth.Services, vein.Sockets, vein.Live }")
end1 = text1.rindex("    }?\n}")
v1.write_text(text1[:end1] + mounted + "\n" + text1[end1:] + "\n" + room)
route.write_text(text[:end] + more + group + mount.replace('"/posts"', '"/count"') + text[end:] + split)
