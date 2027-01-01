"""Writes what AI agents read into docs/web/public/: llms.txt, llms-full.txt and the skill.

    python3 docs/agents.py

Run it before `vein export`. The guides and skills/veinjs/SKILL.md are the source.
"""

import hashlib
import io
import json
import re
import shutil
import tarfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).parent.parent
PUBLIC = ROOT / "docs/web/public"
SITE = "https://veinjs.vercel.app"
GUIDES = re.findall(r'\("(\w+)", "([^"]+)", "([^"]+)"\)', (ROOT / "docs/web/guides.blood").read_text())


def lead(text: str) -> str:
    """A guide's first sentence: what it is about."""
    first = text.split("\n\n")[1].replace("\n", " ")
    first = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", first)
    return re.split(r"(?<=[.!?]) ", first)[0]


def pack(to: Path, files: list[Path], top: Path) -> None:
    """Writes `files` into an archive, with their paths below `top`."""
    with tarfile.open(to, "w:gz") as tar:
        for f in files:
            info = tarfile.TarInfo(str(f.relative_to(top)))
            data = f.read_bytes()
            info.size, info.mode = len(data), 0o644
            tar.addfile(info, io.BytesIO(data))


def main() -> None:
    texts = {slug: (PUBLIC / f"{slug}.md").read_text() for slug, _, _ in GUIDES}
    skill = (ROOT / "skills/veinjs/SKILL.md").read_text()
    traps = skill.split("## What goes wrong most often\n\n")[1].split("\n## ")[0].strip()

    out = [
        "# VeinJs",
        "",
        "> A full-stack web framework in the Blood language. Pages, server actions, a database, accounts and live updates are checked by a compiler and built into one native server. Pre-alpha.",
        "",
        f"- Agent skill, the best start for a coding agent: {SITE}/skills/veinjs/SKILL.md (install: {SITE}/agents.md)",
        f"- Every guide in one file: {SITE}/llms-full.txt",
        f"- Each guide as Markdown: add `.md` to its address, such as {SITE}/routing.md",
        "",
        "Create an app with `vein create NAME`, or `vein create NAME --full` for one with a database and accounts. Then, in `NAME/web`: `vein dev`, `vein check` after each change, `vein test`, `vein build`.",
        "",
        "## What goes wrong most often",
        "",
        traps,
    ]
    group = ""
    for slug, title, of in GUIDES:
        if of != group:
            group = of
            out += ["", f"## {group}", ""]
        out.append(f"- [{title}]({SITE}/{slug}.md): {lead(texts[slug])}")
    (PUBLIC / "llms.txt").write_text("\n".join(out) + "\n")

    whole = [f"# VeinJs: every guide\n\nFrom {SITE}. Links such as `/routing` are pages of that site, and sections of this file.\n"]
    whole += [f"<!-- {SITE}/{slug} -->\n\n{texts[slug].strip()}\n" for slug, _, _ in GUIDES]
    (PUBLIC / "llms-full.txt").write_text("\n---\n\n".join(whole))

    to = PUBLIC / "skills/veinjs"
    (to / "references").mkdir(parents=True, exist_ok=True)
    shutil.copy(ROOT / "skills/veinjs/SKILL.md", to / "SKILL.md")
    names = {slug for slug, _, _ in GUIDES}
    for slug, text in texts.items():
        # A link between guides is one between files here.
        text = re.sub(r"\]\(/(\w+)(#[^)]*)?\)", lambda m: f"]({m[1]}.md{m[2] or ''})" if m[1] in names else m[0], text)
        (to / "references" / f"{slug}.md").write_text(text)

    files = sorted(p for p in to.rglob("*.md"))
    pack(PUBLIC / "skills/veinjs.tar.gz", files, to.parent)
    with zipfile.ZipFile(PUBLIC / "skills/veinjs.skill", "w", zipfile.ZIP_DEFLATED) as z:
        for f in files:
            z.write(f, f.relative_to(to.parent))

    # `npx skills add https://veinjs.vercel.app` looks here: https://agentskills.io
    known = PUBLIC / ".well-known/agent-skills"
    known.mkdir(parents=True, exist_ok=True)
    pack(known / "veinjs.tar.gz", files, to)
    index = {
        "$schema": "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
        "skills": [{
            "name": "veinjs",
            "type": "archive",
            "description": re.search(r"^description: (.+)$", skill, re.M)[1],
            "url": "veinjs.tar.gz",
            "digest": "sha256:" + hashlib.sha256((known / "veinjs.tar.gz").read_bytes()).hexdigest(),
        }],
    }
    (known / "index.json").write_text(json.dumps(index, indent=2) + "\n")
    print(f"{len(GUIDES)} guides, llms-full.txt has {(PUBLIC / 'llms-full.txt').stat().st_size // 1024} kB")


main()
