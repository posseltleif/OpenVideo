#!/usr/bin/env python3
"""Export browser cookies as a Netscape cookie file for ChromaTube.

Usage: python3 cookie_export.py <browser> [profile] <output-file>
browser: firefox | brave | chromium | chrome | vivaldi | edge | opera
Prints a JSON result line to stdout.
"""
import json
import os
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
VENDOR = os.path.join(os.path.dirname(HERE), "vendor", "py")
sys.path.insert(0, VENDOR)

try:
    import yt_dlp  # noqa: F401
except Exception as exc:  # pragma: no cover
    print(json.dumps({"ok": False, "error": "yt-dlp nicht gefunden: %s" % exc}))
    sys.exit(0)

from yt_dlp.cookies import extract_cookies_from_browser  # noqa: E402
from yt_dlp.utils import YoutubeDLCookieJar  # noqa: E402


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"ok": False, "error": "Benutzung: cookie_export.py <browser> [profile] <out>"}))
        return
    browser = sys.argv[1].lower()
    if len(sys.argv) >= 4:
        profile = sys.argv[2] or None
        out = sys.argv[3]
    else:
        profile = None
        out = sys.argv[2]

    try:
        jar = extract_cookies_from_browser(browser, profile)
        # only keep youtube/google relevant cookies
        keep = []
        count = 0
        for c in jar:
            domain = (c.domain or "").lower()
            if "youtube.com" in domain or "google.com" in domain or "youtu.be" in domain:
                keep.append(c)
                count += 1
        if count == 0:
            print(json.dumps({"ok": False, "error": "Keine YouTube-Cookies gefunden. Bitte im Browser bei YouTube angemeldet sein."}))
            return
        out_jar = YoutubeDLCookieJar()
        for c in keep:
            out_jar.set_cookie(c)
        out_jar.save(out, ignore_discard=True, ignore_expires=True)
        has_auth = any(c.name in ("SAPISID", "__Secure-3PAPISID", "SID", "__Secure-1PSID") and "youtube" in (c.domain or "") or c.name in ("SAPISID", "__Secure-3PAPISID") and "google" in (c.domain or "") for c in keep)
        print(json.dumps({"ok": True, "cookies": count, "authenticated": bool(has_auth), "file": out}))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc), "trace": traceback.format_exc()[-1200:]}))


if __name__ == "__main__":
    main()
