#!/bin/bash
# scripts/deploy.sh — Deploy paint-mixer to GitHub Pages
# Usage: bash scripts/deploy.sh "commit message"
#
# Steps:
# 1. Stamp DEPLOY_TIME in paint-mixer.html
# 2. Commit all changes to main
# 3. Push main
# 4. Copy files to gh-pages branch
# 5. Push gh-pages
# 6. Switch back to main

set -e

cd "$(git rev-parse --show-toplevel)"

MSG="${1:-Deploy paint-mixer}"
NOW=$(date -u +%Y%m%d.%H%M)

# Step 1: Stamp DEPLOY_TIME
sed -i "s/const DEPLOY_TIME = '[0-9.]*/const DEPLOY_TIME = '$NOW/" paint-mixer.html
echo "Stamped DEPLOY_TIME = $NOW"

# Step 2: Commit to main
git add -A
git commit -m "$MSG" || echo "Nothing to commit on main"

# Step 3: Push main
git push origin main

# Step 4: Deploy to gh-pages
git checkout gh-pages
git checkout main -- paint-mixer.html recipe-engine.js recipe-ui.js glaze-engine.js glaze-ui.js 2>/dev/null || true
git add -A
git commit -m "Deploy gh-pages: $MSG" || echo "Nothing to commit on gh-pages"
git push origin gh-pages

# Step 5: Back to main
git checkout main

echo ""
echo "✓ Deployed. DEPLOY_TIME = $NOW"
echo "  Live: https://pakelly.github.io/paint-mixer/"
