# AgriAI for Prairie (`AgrI-For-Prairie`)

**Farmer-first field intelligence, developed in Saskatchewan.**

This repository contains the public project overview website for **AgriAI for Prairie** (`https://chrisberg2.github.io/AgrI-For-Prairie/`). We are developing accessible tools to help farmers understand changing soil and field conditions, collaborate with their agronomists, and retain control over how their operational data is used.

## Project stage

- **Current status:** Prototype under development · Preparing for field validation · Seeking discovery and research collaborators.
- **Public boundary:** This repository publishes only the static public overview (`site/`) and automated release verification checks (`scripts/verify_public_release.py`). It contains no farm records, telemetry, or proprietary prototype source code.

## Repository layout

```text
AgrI-For-Prairie/
├── .github/workflows/deploy-pages.yml  # Pinned GitHub Pages deployment workflow
├── scripts/verify_public_release.py    # Public-safety, HTML integrity & WCAG 2.2 AA contrast gate
├── site/
│   ├── .nojekyll                       # Disables Jekyll processing on GitHub Pages
│   ├── index.html                      # Public project overview page
│   └── styles.css                      # Self-contained responsive stylesheet (light & dark mode)
└── README.md
```

## Local preview

Serve the static site locally using Python 3:

```bash
python -m http.server --directory site 8080
```

Then open `http://localhost:8080` in a browser.

## Release verification

Before committing or deploying changes, run the automated release verification script:

```bash
python scripts/verify_public_release.py
```

The verification script enforces:
1. Only allowlisted static files exist inside `site/` (`index.html`, `styles.css`, `.nojekyll`).
2. Zero internal module names, hardware SKUs, credentials, or confidential patterns appear in `site/`.
3. Zero external scripts, fonts, or form endpoints are referenced in `site/index.html`, and all internal `#anchor` links resolve cleanly.
4. All declared light-mode and dark-mode semantic color token pairs in `site/styles.css` meet WCAG 2.2 AA/AAA contrast requirements.

## Contact

- **Project lead:** Christian Muhirwa — Computer Engineering student, University of Saskatchewan (Saskatoon, SK)
- **Email:** [christian.muhirwa@usask.ca](mailto:christian.muhirwa@usask.ca)
- **GitHub:** [@cHrisbErg2](https://github.com/cHrisbErg2)

*Note: University affiliation identifies the founder’s academic program only and does not imply institutional endorsement.*
