# Atlantic Crossing

An original voyage game set in 1620: fit out a ship, choose a company, route and season, and land as many passengers alive as you can on the far side of the Atlantic.

Plain HTML, CSS and JavaScript. No build step, and nothing is loaded from or sent to any other site.

- `index.html`, `css/game.css`: the page and its styles
- `js/data.js`: ports, ships, goods, passenger groups, weather tables
- `js/engine.js`: the rules (no DOM; also runs under Node)
- `js/events.js`: events and decisions
- `js/art.js`: the chart and illustrations, drawn in code as SVG
- `js/ui.js`: screens, input, saving, the fishing game
- `fonts/`: IM Fell English and Crimson Text, with their SIL Open Font Licence texts
- `tests/engine.test.js`: rule tests, run with `npm run test:unit`

The browser walk-through is `tests/atlantic-crossing.spec.js` at the top of the repository.

© 2026 Daniel Chesla. All rights reserved. The game's code, text and artwork are not covered by the MIT licence named in the repository's `package.json`. The fonts are under their own licence (see `fonts/`).
