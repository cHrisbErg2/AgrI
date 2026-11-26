# AgrI

**Farmer-first field intelligence for Prairie producers, starting in Saskatchewan.**

This repository contains the public project overview website for **AgrI** (`https://chrisberg2.github.io/AgrI/`). We are co-designing accessible tools to help Prairie producers—starting with initial field discovery in Saskatchewan—understand changing soil and field conditions, collaborate with trusted agronomists, and retain full control over how operational farm data is stored and shared.

## Project stage

- **Current status:** Early-stage co-design · Prototype under development · Preparing for Prairie field validation · Seeking discovery and research collaborators.
- **Public boundary:** This repository publishes only the static public overview (`site/`) and automated release verification checks (`scripts/verify_public_release.py`). It contains no farm records, telemetry, hardware SKUs, or proprietary prototype source code.

## Repository layout

```text
.
├── .github/workflows/deploy-pages.yml  # Pinned GitHub Pages deployment workflow
├── scripts/verify_public_release.py    # Public-safety, HTML/JS integrity & WCAG 2.2 AA/AAA contrast gate
├── site/
│   ├── .nojekyll                       # Disables Jekyll processing on GitHub Pages
│   ├── index.html                      # Public project overview page
│   ├── styles.css                      # Self-contained Saskatchewan green/gold/white stylesheet (light & dark mode)
│   ├── app.js                          # Progressive enhancement: Stakeholder tabs, Prairie field audio & bench controls
│   └── assets/                         # Curated local documentary images, cinemagraph loops & zero-voice field audio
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
1. Only allowlisted static files and curated non-empty media assets exist inside `site/`.
2. Zero internal module names, hardware SKUs, credentials, or legacy/confidential patterns appear in `site/`.
3. Zero external scripts, fonts, media, or form endpoints are referenced in `site/index.html` or `site/app.js`, and all internal `#anchor` links and local `./assets/` paths resolve cleanly.
4. All declared light-mode and dark-mode semantic color token pairs—including `.agri-crest` contrasts—meet WCAG 2.2 AA/AAA contrast thresholds.

## Contact

- **Project lead:** Christian Muhirwa — Computer Engineering student, University of Saskatchewan (Saskatoon, SK)
- **Email:** [christian.muhirwa@usask.ca](mailto:christian.muhirwa@usask.ca)
- **GitHub:** [@cHrisbErg2](https://github.com/cHrisbErg2)

*Note: University affiliation identifies the founder’s academic program only and does not imply institutional endorsement.*
