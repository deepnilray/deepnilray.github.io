# co: is my object already known?

Static checker querying SIMBAD, VSX, Gaia DR3 and SkyBoT from the browser.
An archive that does not answer is never reported as "no match".
Tests: `node test.js`

## Numbering service
`worker.js` runs on Cloudflare Workers (free plan) with a D1 database `co-db` bound as `DB`, at
https://co-numbers.deepnilray2006.workers.dev. `worker.min.js` is the copy pasted into the dashboard editor
(`npx esbuild worker.js --minify-whitespace --format=esm --charset=ascii`).
A number is given only after SIMBAD, SsODNet, Gaia or VSX confirms the object, and is never reused.
Limits: 300 new numbers a day, 30 new-object requests per address per hour.
Positions with no match get a provisional `coU J...` name made from the coordinates.
