# -*- coding: utf-8 -*-
"""Ambil screenshot TaskFlow via Playwright (headless) untuk dokumentasi.

Usage: python tests/shoot.py [base_url]
Output: docs/screenshots/*.png (full page, viewport 1440x900)
"""
import sys, os, time, pathlib
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4000"
OUT = pathlib.Path(__file__).resolve().parent.parent / "docs" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)

# Gunakan Chromium yang sudah terpasang (hindari download ulang)
_local = os.environ.get("LOCALAPPDATA", "")
CHROME = os.path.join(_local, "ms-playwright", "chromium-1248", "chrome-win64", "chrome.exe")
if not os.path.exists(CHROME):
    CHROME = None

SHOTS = [
    ("1-login", False),
    ("2-dashboard", True),
    ("3-papan-tugas", True),
    ("4-tim", True),
    ("5-aktivitas", True),
    ("6-pengaturan", True),
]

def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME) if CHROME else p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        page.goto(BASE, wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / "1-login.jpeg"), type="jpeg", quality=88)
        print("ok 1-login")

        # login sebagai Acme
        page.fill("#login-email", "andini@acme.co.id")
        page.fill("#login-password", "demo123")
        page.click("#login-submit")
        page.wait_for_selector("#app-view:not([hidden])", timeout=10000)
        page.wait_for_timeout(900)
        page.screenshot(path=str(OUT / "2-dashboard.jpeg"), type="jpeg", quality=88)
        print("ok 2-dashboard")

        page.click('.nav-item[data-view="board"]')
        page.wait_for_timeout(900)
        page.screenshot(path=str(OUT / "3-papan-tugas.jpeg"), type="jpeg", quality=88)
        print("ok 3-papan-tugas")

        page.click('.nav-item[data-view="team"]')
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / "4-tim.jpeg"), type="jpeg", quality=88)
        print("ok 4-tim")

        page.click('.nav-item[data-view="activity"]')
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / "5-aktivitas.jpeg"), type="jpeg", quality=88)
        print("ok 5-aktivitas")

        page.click('.nav-item[data-view="settings"]')
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / "6-pengaturan.jpeg"), type="jpeg", quality=88)
        print("ok 6-pengaturan")

        browser.close()

if __name__ == "__main__":
    main()
