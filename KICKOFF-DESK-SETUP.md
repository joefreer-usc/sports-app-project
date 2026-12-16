# Sports Hub: NFL Kickoff Desk and publishing

1. Extract the ZIP. Copy its contents into the root of your existing GitHub Desktop clone, where `index.html` already lives. Include the hidden `.github` folder and both workflow files. Keep your existing `data/` folder; the ZIP intentionally does not include sports snapshots. Commit and push to the default branch.
2. In **Settings → Pages → Build and deployment**, select **GitHub Actions**. Under **Settings → Secrets and variables → Actions → Variables**, create a repository variable named `PUBLISH_SPORTS_PAGES` with the value `true`. If you already use a custom Pages publisher, configure only one. The old built-in Pages run can still appear in Actions history.
3. In **Actions → Deploy Sports Hub**, choose the default branch and click **Run workflow**. This publishes the code without waiting for an ESPN refresh. Once green, open `build-revision.txt` under the live site's URL and compare it to the latest commit on the default branch. Then open the site's `#nfl` page and look for **The Kickoff Desk**.
4. **Update sports data** still refreshes the NFL standings, player leaders and team datasets and calls the same publisher after its update job succeeds. A failed ESPN fetch keeps the last available data. GitHub may delay scheduled runs.

With **Deploy from a branch** instead, pushes to the configured publishing branch can still publish the layout, but commits created by the sports-data workflow's GitHub token will not trigger that branch-based Pages publish.
