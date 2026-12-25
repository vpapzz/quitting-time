# Quitting Time

It's 5 PM. Tap cubicles to release the workers and get each one onto their color's shuttle home. Wrong color? They wait on the break room couches, and there are only three.

Play it in any browser: open `index.html`, or visit the GitHub Pages link for this repo.

- Endless shifts that get steadily harder: carpools, fed-up teams on a countdown, locked meetings, hidden shuttles
- Rush Hour: 60 seconds, an office that never empties, and bronze, silver and gold to chase
- Performance Reviews every 10th shift, plus a Daily Shift with a streak
- A cutaway office tower to climb: every floor is a different room, each rank has its own color, and an elevator carries you up as you win
- Stuck on a shift? After 3 losses HR sends an extra couch until you clear it
- Undo, Coffee and +Couch boosters
- Hot Streak: clear new shifts in a row for free starting perks
- Payday: a 7-day login calendar with a big Day 7
- HQ Upgrades: build things outside the tower, each with a permanent perk
- Perks Shop with shuttle skins and worker looks

## Install it on a phone

Open the game's link, then use "Add to Home Screen" (iPhone) or "Install app" (Android, also in the game's Settings). It opens full screen and works with no signal. An iPhone keeps a separate save for the installed app, so use Settings, Move my save, to bring your progress over.

## For development

- `tools/tune.js` sets the difficulty. A bot plays every shift and picks the shuttle order whose win rate fits a smooth curve, and the results live in `TUNE` in `index.html`. Re-run it after changing anything in `genLevel`. `node tools/tune.js check 1-60` shows the current win rates.
- `tools/icons.js` redraws `icons/` from the game's own art.
- Both need Playwright.

## Branches

- `main` is the live version on GitHub Pages
- `dev` is for testing changes before they go live
