#!/usr/bin/env python3
"""Automated public-release verification for the AgrI GitHub Pages site.

Checks:
1. Only allowlisted files and curated non-empty media assets exist inside `site/`.
2. Zero confidential, proprietary, secret, or legacy-brand patterns appear anywhere
   in text files inside `site/`.
3. `site/index.html` loads zero external scripts/stylesheets/media/fonts, uses no
   inline `<script>` blocks, has no external form actions, resolves all internal
   `#anchor` links and local `./` asset paths, and contains all required landmarks.
4. All declared light-mode and dark-mode semantic text/background token pairs—plus
   `.agri-crest` wordmark contrasts—pass WCAG 2.2 AA/AAA contrast thresholds.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT_DIR / "site"

ALLOWED_TOP_LEVEL_FILES = {"index.html", "styles.css", "app.js", ".nojekyll"}
ALLOWED_MEDIA_EXTENSIONS = {
    "images": {".webp", ".jpg", ".jpeg", ".png"},
    "video": {".mp4", ".webm"},
    "audio": {".mp3", ".ogg", ".wav"},
}
TEXT_SCAN_EXTENSIONS = {".html", ".css", ".js", ".svg", ".txt", ".json", ".vtt"}

# Case-sensitive and regex deny-list patterns for proprietary / secret / internal details
DENY_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("Secret key prefix (sk_)", re.compile(r"\bsk_[A-Za-z0-9]{8,}")),
    ("GitHub token prefix (gho_)", re.compile(r"\bgho_[A-Za-z0-9]{8,}")),
    ("PEM private key header", re.compile(r"-----BEGIN")),
    ("Canola dataset token (WMMWSUWW)", re.compile(r"WMMWSUWW", re.IGNORECASE)),
    ("Internal model (SoilClimateFusionNet)", re.compile(r"SoilClimateFusionNet", re.IGNORECASE)),
    ("Internal model (WaterBalanceBaseline)", re.compile(r"WaterBalanceBaseline", re.IGNORECASE)),
    ("Internal gate (Negative-Transfer)", re.compile(r"Negative-Transfer", re.IGNORECASE)),
    ("Internal config (RetentionPolicyConfig)", re.compile(r"RetentionPolicyConfig", re.IGNORECASE)),
    ("Internal module (lorawan_mqtt)", re.compile(r"lorawan_mqtt", re.IGNORECASE)),
    ("Internal module (earth2_priors)", re.compile(r"earth2_priors", re.IGNORECASE)),
    ("Internal module (ml_models)", re.compile(r"ml_models", re.IGNORECASE)),
    ("Internal file (main.py)", re.compile(r"\bmain\.py\b", re.IGNORECASE)),
    ("Hardware SKU (Dragino)", re.compile(r"\bDragino\b", re.IGNORECASE)),
    ("Hardware SKU (LSE01)", re.compile(r"\bLSE01\b", re.IGNORECASE)),
    ("Hardware SKU (RAK4631)", re.compile(r"\bRAK4631\b", re.IGNORECASE)),
    ("Hardware SKU (RAK7268)", re.compile(r"\bRAK7268", re.IGNORECASE)),
    ("Hardware SKU (ESP32)", re.compile(r"\bESP32\b", re.IGNORECASE)),
    ("Hardware SKU (Raspberry Pi)", re.compile(r"Raspberry\s+Pi", re.IGNORECASE)),
    ("Hardware SKU (Jetson)", re.compile(r"\bJetson\b", re.IGNORECASE)),
    ("Internal BOM price ($195/$465)", re.compile(r"\$(?:195|465)\b")),
    ("Internal API route (/api/v1/)", re.compile(r"/api/v1/", re.IGNORECASE)),
    ("Internal MQTT topic (agriai/v1/)", re.compile(r"agriai/v1/", re.IGNORECASE)),
    ("Internal protocol (LoRaWAN)", re.compile(r"\bLoRaWAN\b", re.IGNORECASE)),
    ("Internal protocol (MQTT)", re.compile(r"\bMQTT\b", re.IGNORECASE)),
    ("Proprietary moat acronym (ACRE)", re.compile(r"\bACRE\b")),
    ("Internal maturity claim (TRL 6)", re.compile(r"\bTRL\s*6\b", re.IGNORECASE)),
    ("Internal tool (cuOpt)", re.compile(r"\bcuOpt\b", re.IGNORECASE)),
    ("Internal vector DB (Qdrant)", re.compile(r"\bQdrant\b", re.IGNORECASE)),
    ("Internal FL framework (NVFLARE)", re.compile(r"\bNVFLARE\b", re.IGNORECASE)),
    ("Internal FL algorithm (FedAvg)", re.compile(r"\bFedAvg\b", re.IGNORECASE)),
    ("Local filesystem path (C:/Users/)", re.compile(r"C:[/\\]Users[/\\]", re.IGNORECASE)),
    ("Loopback IP (127.0.0.1)", re.compile(r"\b127\.0\.0\.1\b")),
    ("Loopback host (localhost)", re.compile(r"\blocalhost\b", re.IGNORECASE)),
    ("Legacy brand name (AgriAI)", re.compile(r"AgriAI", re.IGNORECASE)),
    ("Legacy repo slug (AgrI-For-Prairie)", re.compile(r"AgrI-For-Prairie", re.IGNORECASE)),
]


def srgb_channel_to_linear(channel_8bit: int) -> float:
    c = channel_8bit / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_luminance(hex_color: str) -> float:
    h = hex_color.strip().lstrip("#")
    if len(h) != 6:
        raise ValueError(f"Expected 6-digit hex color, got {hex_color!r}")
    r = int(h[0:2], 16)
    g = int(h[2:4], 16)
    b = int(h[4:6], 16)
    return (
        0.2126 * srgb_channel_to_linear(r)
        + 0.7152 * srgb_channel_to_linear(g)
        + 0.0722 * srgb_channel_to_linear(b)
    )


def contrast_ratio(hex_a: str, hex_b: str) -> float:
    lum_a = hex_to_luminance(hex_a)
    lum_b = hex_to_luminance(hex_b)
    lighter = max(lum_a, lum_b)
    darker = min(lum_a, lum_b)
    return (lighter + 0.05) / (darker + 0.05)


def check_site_file_allowlist() -> list[str]:
    errors: list[str] = []
    if not SITE_DIR.is_dir():
        return [f"Missing site directory: {SITE_DIR}"]

    actual_files = {
        p.relative_to(SITE_DIR).as_posix(): p
        for p in SITE_DIR.rglob("*")
        if p.is_file()
    }

    for missing in sorted(ALLOWED_TOP_LEVEL_FILES - set(actual_files)):
        errors.append(f"Missing required file in site/: {missing}")

    for rel, path in sorted(actual_files.items()):
        if rel in ALLOWED_TOP_LEVEL_FILES:
            if rel != ".nojekyll" and path.stat().st_size == 0:
                errors.append(f"Empty required file in site/: {rel}")
            continue

        parts = rel.split("/")
        if len(parts) == 3 and parts[0] == "assets" and parts[1] in ALLOWED_MEDIA_EXTENSIONS:
            ext = path.suffix.lower()
            if ext not in ALLOWED_MEDIA_EXTENSIONS[parts[1]]:
                errors.append(f"Disallowed media extension in site/: {rel}")
            elif path.stat().st_size == 0:
                errors.append(f"Zero-byte media file in site/: {rel}")
        else:
            errors.append(f"Unexpected file in site/: {rel}")

    return errors


def check_deny_patterns() -> list[str]:
    errors: list[str] = []
    for path in sorted(SITE_DIR.rglob("*")):
        if not path.is_file():
            continue
        if path.suffix.lower() not in TEXT_SCAN_EXTENSIONS and path.name != ".nojekyll":
            continue
        text = path.read_text(encoding="utf-8")
        rel = path.relative_to(ROOT_DIR).as_posix()
        for label, pattern in DENY_PATTERNS:
            match = pattern.search(text)
            if match:
                errors.append(f"{rel}: matched forbidden pattern {label!r} ({match.group(0)!r})")
    return errors


def check_html_integrity() -> list[str]:
    errors: list[str] = []
    html_path = SITE_DIR / "index.html"
    html = html_path.read_text(encoding="utf-8")

    # Script check: only local ./app.js external file allowed; zero inline scripts or external CDNs.
    for script_match in re.finditer(r"<script\b([^>]*)>(.*?)</script>", html, re.IGNORECASE | re.DOTALL):
        attrs, body = script_match.group(1), script_match.group(2)
        src_match = re.search(r'\bsrc\s*=\s*["\']([^"\']+)["\']', attrs, re.IGNORECASE)
        if not src_match:
            errors.append("site/index.html contains an inline <script> block without src.")
            continue
        src = src_match.group(1)
        if re.match(r"https?://", src, re.IGNORECASE):
            errors.append(f"site/index.html contains external <script src>: {src}")
        elif src != "./app.js":
            errors.append(f"site/index.html contains non-allowlisted <script src>: {src}")
        if body.strip():
            errors.append("site/index.html <script src='./app.js'> must not contain inline code.")

    for link_match in re.finditer(r"<link\b[^>]*>", html, re.IGNORECASE):
        tag = link_match.group(0)
        if re.search(r'href\s*=\s*["\']https?://', tag, re.IGNORECASE):
            errors.append(f"site/index.html contains external <link> resource: {tag}")

    for media_match in re.finditer(
        r"<(img|video|audio|source)\b([^>]*)>",
        html,
        re.IGNORECASE | re.DOTALL,
    ):
        tag_name, attrs = media_match.group(1).lower(), media_match.group(2)
        for attr_match in re.finditer(
            r'\b(src|srcset|poster)\s*=\s*["\']([^"\']+)["\']',
            attrs,
            re.IGNORECASE,
        ):
            attr_name, raw_val = attr_match.group(1).lower(), attr_match.group(2)
            candidates = (
                [c.strip().split()[0] for c in raw_val.split(",") if c.strip()]
                if attr_name == "srcset"
                else [raw_val.strip()]
            )
            for src in candidates:
                if re.match(r"https?://", src, re.IGNORECASE):
                    errors.append(f"site/index.html contains external <{tag_name} {attr_name}>: {src}")
                elif src.startswith("./"):
                    target = (SITE_DIR / src[2:]).resolve()
                    if not target.is_file() or target.stat().st_size == 0:
                        errors.append(f"site/index.html references missing/empty local asset: {src}")

    if re.search(r"<form\b[^>]*action\s*=\s*[\"']https?://", html, re.IGNORECASE):
        errors.append("site/index.html contains external <form action>.")

    ids = set(re.findall(r'\bid\s*=\s*["\']([^"\']+)["\']', html))
    anchors = re.findall(r'\bhref\s*=\s*["\']#([^"\']+)["\']', html)
    for anchor in anchors:
        if anchor not in ids:
            errors.append(f"site/index.html broken internal anchor href='#{anchor}' (no matching id).")

    required_ids = {
        "main-content",
        "hero-heading",
        "imagine-the-shift",
        "why-this-project",
        "investigating",
        "principles",
        "how-it-works",
        "validation",
        "collaborate",
        "evidence",
        "about-contact",
    }
    missing_ids = sorted(required_ids - ids)
    if missing_ids:
        errors.append(f"site/index.html missing required landmark/section IDs: {missing_ids}")

    # Verify any local ./assets/... strings referenced in app.js also exist
    app_js_path = SITE_DIR / "app.js"
    if app_js_path.is_file():
        app_js = app_js_path.read_text(encoding="utf-8")
        for asset_ref in re.findall(r'["\'](\./assets/[^"\']+)["\']', app_js):
            target = (SITE_DIR / asset_ref[2:]).resolve()
            if not target.is_file() or target.stat().st_size == 0:
                errors.append(f"site/app.js references missing/empty local asset: {asset_ref}")

    return errors


def parse_css_tokens(css_text: str) -> tuple[dict[str, str], dict[str, str], dict[str, str]]:
    """Extract primitive hex tokens, light semantic tokens, and dark semantic tokens."""
    dark_split = re.split(r"@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)", css_text, maxsplit=1)
    light_block = dark_split[0]
    dark_block = dark_split[1] if len(dark_split) > 1 else ""

    primitives: dict[str, str] = {}
    for name, hex_val in re.findall(r"(--[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})\s*;", light_block):
        primitives[name] = hex_val.upper()

    light_semantics: dict[str, str] = {}
    for name, ref in re.findall(r"(--color-[a-z0-9-]+)\s*:\s*var\((--[a-z0-9-]+)\)\s*;", light_block):
        if ref in primitives:
            light_semantics[name] = primitives[ref]

    dark_semantics = dict(light_semantics)
    for name, ref in re.findall(r"(--color-[a-z0-9-]+)\s*:\s*var\((--[a-z0-9-]+)\)\s*;", dark_block):
        if ref in primitives:
            dark_semantics[name] = primitives[ref]

    return primitives, light_semantics, dark_semantics


def check_wcag_contrast() -> tuple[list[str], list[str]]:
    errors: list[str] = []
    report_lines: list[str] = []
    css_path = SITE_DIR / "styles.css"
    css_text = css_path.read_text(encoding="utf-8")
    _, light_tokens, dark_tokens = parse_css_tokens(css_text)

    required_pairs: list[tuple[str, str, str, float]] = [
        ("Primary text on page bg", "--color-text-primary", "--color-bg-page", 7.0),
        ("Primary text on surface bg", "--color-text-primary", "--color-bg-surface", 7.0),
        ("Primary text on subtle bg", "--color-text-primary", "--color-bg-subtle", 7.0),
        ("Secondary text on page bg", "--color-text-secondary", "--color-bg-page", 4.5),
        ("Secondary text on surface bg", "--color-text-secondary", "--color-bg-surface", 4.5),
        ("Secondary text on subtle bg", "--color-text-secondary", "--color-bg-subtle", 4.5),
        ("Accent link/overline on page bg", "--color-accent-solid", "--color-bg-page", 4.5),
        ("Accent link/overline on surface bg", "--color-accent-solid", "--color-bg-surface", 4.5),
        ("Accent link/overline on subtle bg", "--color-accent-solid", "--color-bg-subtle", 4.5),
        ("Primary button text on accent solid", "--color-text-on-accent", "--color-accent-solid", 4.5),
        ("Primary button text on accent hover", "--color-text-on-accent", "--color-accent-hover", 4.5),
        ("Status badge: Implemented", "--color-status-implemented-text", "--color-status-implemented-bg", 4.5),
        ("Status badge: Validated", "--color-status-validated-text", "--color-status-validated-bg", 4.5),
        ("Status badge: Objective", "--color-status-objective-text", "--color-status-objective-bg", 4.5),
        ("Focus ring on page bg (2.4.13/1.4.11)", "--color-focus-ring", "--color-bg-page", 3.0),
        ("Strong border on surface bg (1.4.11)", "--color-border-strong", "--color-bg-surface", 3.0),
        ("Crest Gold A/I on Forest Green", "--color-crest-gold", "--color-crest-bg", 7.0),
        ("Crest White gr on Forest Green", "--color-crest-white", "--color-crest-bg", 7.0),
        ("Gold highlight badge", "--color-gold-text", "--color-gold-bg", 4.5),
    ]

    for mode_name, tokens in [("Light", light_tokens), ("Dark", dark_tokens)]:
        report_lines.append(f"  [{mode_name} Theme Contrast Ratios]")
        for label, fg_token, bg_token, min_ratio in required_pairs:
            fg_hex = tokens.get(fg_token)
            bg_hex = tokens.get(bg_token)
            if not fg_hex or not bg_hex:
                errors.append(f"{mode_name}: missing token {fg_token} or {bg_token}")
                continue
            ratio = contrast_ratio(fg_hex, bg_hex)
            status = "PASS" if ratio >= min_ratio else "FAIL"
            report_lines.append(
                f"    {status} | {label:<38} | {fg_hex} on {bg_hex} -> {ratio:5.2f}:1 (min {min_ratio:.1f}:1)"
            )
            if ratio < min_ratio:
                errors.append(
                    f"{mode_name} contrast failure for {label} ({fg_token}={fg_hex} on {bg_token}={bg_hex}): "
                    f"{ratio:.2f}:1 < {min_ratio:.1f}:1"
                )

    return errors, report_lines


def main() -> int:
    print("=" * 78)
    print("AgrI — Public Release Verification")
    print("=" * 78)

    all_errors: list[str] = []

    allowlist_errors = check_site_file_allowlist()
    all_errors.extend(allowlist_errors)
    print(f"[1/4] Site file allowlist check: {'PASS' if not allowlist_errors else 'FAIL'}")

    deny_errors = check_deny_patterns()
    all_errors.extend(deny_errors)
    print(f"[2/4] Proprietary, secret & brand pattern scan: {'PASS' if not deny_errors else 'FAIL'}")

    html_errors = check_html_integrity()
    all_errors.extend(html_errors)
    print(f"[3/4] HTML/JS integrity, assets, anchors & zero CDN check: {'PASS' if not html_errors else 'FAIL'}")

    contrast_errors, contrast_report = check_wcag_contrast()
    all_errors.extend(contrast_errors)
    print(f"[4/4] WCAG 2.2 AA/AAA token contrast verification: {'PASS' if not contrast_errors else 'FAIL'}")
    for line in contrast_report:
        print(line)

    print("-" * 78)
    if all_errors:
        print("VERIFICATION FAILED:")
        for err in all_errors:
            print(f"  - {err}")
        return 1

    print("ALL PUBLIC RELEASE CHECKS PASSED (0 errors).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
