"""End-to-end controls for #232. Requires Python Playwright and Chromium.

Start the built preview first. Pass its origin as the first argument.
"""
import json
from pathlib import Path
from shutil import which
import sys

from playwright.sync_api import sync_playwright


def export(page):
    with page.expect_download() as record:
        page.click("#save")
    return json.loads(Path(record.value.path()).read_text(encoding="utf8"))


def load(page, record):
    page.set_input_files("#file", {
        "name": "trial.json",
        "mimeType": "application/json",
        "buffer": json.dumps(record).encode("utf8"),
    })


def visible(page, phrase, selector="#lab"):
    assert phrase in page.inner_text(selector), phrase
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def check(browser, origin, width, height):
    phone = width < 800
    ctx = browser.new_context(viewport=dict(width=width, height=height),
                              has_touch=phone, is_mobile=phone)
    errors = []
    ctx.on("weberror", lambda event: errors.append(event.error))
    page = ctx.new_page()
    page.goto(origin + "/pair.html?case=scope")
    visible(page, "Three layouts ruled out", "#empty")
    original = export(page)
    assert original["selected"] is None
    click = page.tap if phone else page.click
    click("#empty [data-pattern=both]")
    visible(page, "Four 45° elbows")
    four = export(page)
    assert len(four["ends"]) == 19 and four["selected"]["status"] == "fit"
    for name in ("site", "pins"):
        assert four["settings"][name] == original["settings"][name]
    click("#lab [data-pattern=roomier]")
    assert export(page) == original
    page.once("dialog", lambda dialog: dialog.accept())
    load(page, four)
    page.wait_for_selector("#lab [data-pattern=roomier]")
    assert export(page) == four

    click("#guideBtn")
    with ctx.expect_page() as other:
        click('.guide a[href="?case=glued"]')
    tab = other.value
    tab.wait_for_selector(".fixedDrop")
    choose = tab.tap if phone else tab.click
    initial = export(tab)
    pins = initial["settings"]["pins"]
    assert [p["id"] for p in pins] == ["bridge", "B.drop"]
    for offset, status, message in (
        (1/32, "reserve", "Allowance short"),
        (3/32, None, "Held drop B hits wood"),
        (1/64, "fit", "Allowance met"),
    ):
        choose(f'[data-bore="{offset}"]')
        visible(tab, message)
        trial = export(tab)
        assert trial["settings"]["pins"] == pins
        assert trial["settings"]["site"]["B"]["x"] == 26.375 + offset
        assert (trial["selected"] or {}).get("status") == status
        if status:
            for pin in pins:
                key = pin["id"]
                assert trial["ends"][key] == initial["ends"][key]
        else:
            visible(tab, "Deck underside", "#empty")
            visible(tab, "Remeasure", "#empty")
            choose('.fixedDrop [data-error="0"]')
            visible(tab, "Exact center assumed", "#empty")
            assert export(tab)["selected"] is None
            choose('.fixedDrop [data-error="0.03125"]')
            assert export(tab) == trial
    assert export(tab) == initial
    tab.close()
    assert export(page) == four
    assert not errors, errors
    ctx.close()
    print(width, "passed", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=which("chromium"),
                                       args=["--enable-unsafe-swiftshader"])
        for dims in [(1440, 920), (390, 844)]:
            check(chromium, sys.argv[1].rstrip("/"), *dims)
        chromium.close()
