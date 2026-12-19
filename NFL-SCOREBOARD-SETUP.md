# NFL & NBA Scoreboards and Leaders

Copy the extracted files into the root of the GitHub Desktop clone, where `index.html` already lives. Keep the existing `data/` directory. Commit and push to the default branch.

- `#nfl` opens the date-grouped scoreboard, with standings alongside it on desktop and below it on small screens.
- `#nfl/leaders` opens the separate Leaders page. Players show season totals; team offense and defense show per-game measures where available. Points allowed uses completed regular-season schedules. The app doesn't estimate missing stats, ATS, or prop hit rates.
- `#nba` uses the same date-grouped layout with conference standings, and `#nba/leaders` has separate player, team offense and team defense boards. The existing data workflow populates player leaders after a successful feed refresh; the site code publishes independently on push.

Keep **Settings → Pages → Source** set to **GitHub Actions**. If it was never set to GitHub Actions, set it once; subsequent updates only need a push. No repository variable or manual deployment is required. Copy both files in the hidden `.github/workflows/` folder so the old manual publisher is replaced.

A push to the default branch publishes the app immediately through the workflow without waiting on the ESPN feed. The same workflow refreshes sports data separately on its usual schedule. Existing data remains in place. A missing feed field stays hidden or shows as unavailable.
