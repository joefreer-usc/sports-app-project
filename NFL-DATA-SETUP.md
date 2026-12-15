# NFL data refresh

This update does not replace your existing data folder or change the NFL league layout.

1. Merge the ZIP into the repository root, including the hidden .github folder. Commit and push the matching files on your default branch.
2. In GitHub, open Actions → Update sports data → Run workflow. The log should report nfl_standings and nfl_leaders as saved or unchanged. A FAILED line means the upstream update was not usable and the previous file was kept. Team offense and defense are computed from nfl_teams.json. Those inputs refresh about every three hours when GitHub Actions runs successfully.
3. If your GitHub Pages source is a branch, workflow-token commits will not republish your site automatically. To let this workflow deploy data changes, select Settings → Pages → Build and deployment → Source → GitHub Actions. In Settings → Secrets and variables → Actions → Variables, add PUBLISH_SPORTS_PAGES with the value true. Then run Update sports data again and check the publish job. No personal access token is required. If you already have a separate Pages deployment workflow, use only one deployment path.

The schedule targets every 15 minutes; GitHub can delay runs. Player leaders come from the ESPN league-wide regular-season leaderboard. The site shows when standings and player data last changed, and when team data was checked. Missing opponent yardage is not treated as zero. The three UI concepts are previews and are not included as live layouts.
