"""Rebuild the publication list in index.html from the local Zotero library (read-only).

Run from ~/_repo:  uv run python ~/personal-site/update_publications.py
"""
import html
import re
import sys
from itertools import groupby
from pathlib import Path

sys.path.insert(0, str(Path.home() / "_repo"))
from _common.zotero_helper import ZoteroBridge  # noqa: E402

ME, MAX_AUTHORS = "Koldobskiy", 6


# Left out: proceedings journals (not in the WoS Core journal indexes), errata and corrigenda.
SKIP_JOURNALS = {
    "EPJ Web of Conferences",
    "Nuclear Instruments and Methods in Physics Research Section A: Accelerators, Spectrometers, "
    "Detectors and Associated Equipment",  # two conference-issue papers, left out on request
}
SHORT_NAMES = {
    "Advances in Space Research": "Adv. Space Res.",
    "Astronomy & Astrophysics": "Astron. Astrophys.",
    "Astroparticle Physics": "Astropart. Phys.",
    "Astrophysics and Space Science": "Astrophys. Space Sci.",
    "Cosmic Research": "Cosm. Res.",
    "Instruments and Experimental Techniques": "Instrum. Exp. Tech.",
    "JETP Letters": "JETP Lett.",
    "Journal of Experimental and Theoretical Physics": "J. Exp. Theor. Phys.",
    "Journal of Geophysical Research: Space Physics": "J. Geophys. Res. Space Phys.",
    "Philosophical Transactions of the Royal Society A: Mathematical, Physical and Engineering Sciences":
        "Philos. Trans. R. Soc. A",
    "Physical Review D": "Phys. Rev. D",
    "Physical Review Letters": "Phys. Rev. Lett.",
    "Physics of Atomic Nuclei": "Phys. At. Nucl.",
    "Physics Reports": "Phys. Rep.",
    "Radiocarbon": "Radiocarbon",
    "Riv. del Nuovo Cim.": "Riv. Nuovo Cim.",
    "Solar Physics": "Sol. Phys.",
    "Space Science Reviews": "Space Sci. Rev.",
    "Space Weather": "Space Weather",
    "The Astrophysical Journal": "Astrophys. J.",
    "The Astrophysical Journal Letters": "Astrophys. J. Lett.",
}
SKIP_DOIS = {"10.1017/rdc.2026.10294"}  # corrigendum with the same title as the paper
KEEP_CASE = ("PAMELA", "Earth", "July", "December")


def clean_title(raw):
    """Drop markup, restore isotope superscripts and undo all-caps titles."""
    title = re.sub(r"<[^>]+>", "", raw)
    sup = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")
    title = re.sub(r"([a-z,])?(10|14|36) ?(Be|Cl|C)\b",
                   lambda m: (m[1] + " " if m[1] else "") + m[2].translate(sup) + m[3], title)
    letters = [c for c in title if c.isalpha()]
    if sum(c.isupper() for c in letters) > 0.8 * len(letters):
        title = title.capitalize()
        for word in KEEP_CASE:
            title = re.sub(rf"\b{word}\b", word, title, flags=re.I)
    return title


def authors_html(names):
    """Return the author line: my name in bold, long lists shortened but always including me."""
    out = [f"<b>{html.escape(n)}</b>" if ME in n else html.escape(n) for n in names]
    if len(out) <= MAX_AUTHORS:
        return ", ".join(out)
    me = next(i for i, n in enumerate(names) if ME in n)
    return ", ".join(out[:3]) + (", et al." if me < 3 else f", … {out[me]}, et al.")


def reference_html(it):
    """Return '<b>Journal</b>, volume, pages'; papers without a volume are marked in press."""
    if it["journal"] not in SHORT_NAMES:
        raise ValueError(f"Add a short name for {it['journal']!r} to SHORT_NAMES")
    journal = SHORT_NAMES[it["journal"]]
    pages = str(it["pages"] or "").replace("-", "–")
    parts = [str(it["volume"]), pages] if it["volume"] else ["in press"]
    return f"<b>{html.escape(journal)}</b>, " + ", ".join(html.escape(x) for x in parts if x)


def main():
    """Collect, de-duplicate and write the list between the PUBS markers."""
    seen, pubs = set(), []
    for it in ZoteroBridge().search("Koldobsk", limit=1000):
        # Some journals print Koldobskii or Koldobsky; use one spelling.
        names = [f"{(a['firstName'] or '')[:1]}. {re.sub(r'^Koldobsk(ii|y)$', ME, a['lastName'])}".lstrip(". ")
                 for a in it["authors"] if a["type"] == "author"]
        title = clean_title(it["title"])
        if (it["journal"] in SKIP_JOURNALS or (it["doi"] or "").lower() in SKIP_DOIS
                or title.lower().startswith(("erratum", "corrigendum"))):
            continue
        keys = {re.sub(r"\W", "", title.lower())} | ({it["doi"].lower()} if it["doi"] else set())
        if not any(ME in n for n in names) or keys & seen:
            continue
        seen |= keys
        pubs.append((str(it["year"]), title, names, it))
    pubs.sort(key=lambda p: (-int(p[0]), p[1]))
    rows = []
    for year, group in groupby(pubs, key=lambda p: p[0]):
        rows.append(f"<h3>{year}</h3>\n<ul>")
        for _, title, names, it in group:
            text = html.escape(title)
            if it["doi"]:
                text = f'<a href="https://doi.org/{html.escape(it["doi"])}">{text}</a>'
            rows.append(f'<li>{text}<span class="meta">{authors_html(names)}</span>'
                        f'<span class="meta">{reference_html(it)}</span></li>')
        rows.append("</ul>")
    page = Path(__file__).with_name("index.html")
    head, rest = page.read_text().split("<!-- PUBS:START -->")
    tail = rest.split("<!-- PUBS:END -->")[1]
    page.write_text(f"{head}<!-- PUBS:START -->\n" + "\n".join(rows) + f"\n<!-- PUBS:END -->{tail}")
    print(len(pubs), "publications;", sum(not p[3]["doi"] for p in pubs), "without DOI")
    for p in pubs:
        print(p[0], p[1][:90], "|", p[3]["journal"], "|", len(p[2]))


if __name__ == "__main__":
    main()
