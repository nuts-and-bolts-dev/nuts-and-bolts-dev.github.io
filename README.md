# nuts-and-bolts-dev.github.io

The website of Nuts and Bolts, https://nutsandbolts.dev. It is plain HTML in
`src/`, with its styles in `src/css/input.css`, built with Tailwind CSS.

```sh
npm ci
npm run dev    # http://localhost:8080, reloaded at every change
npm run build  # only the styles, as the deploy does
```

To open it from a phone on the same Wi-Fi, run `npm run serve -- --host`.

Every push to `main` deploys.
