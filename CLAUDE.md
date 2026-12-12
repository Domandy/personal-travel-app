# Trip Log: notes for Claude

- Backlog is GitHub issues with `area: *` labels and milestones. Reference the issue in PRs; add new feature ideas as issues.
- Stack and commands are in README.md. Before pushing: `npm run typecheck && npm test && npm run build`.
- `@cloudflare/vite-plugin` is pinned to v1 on purpose: v2 drops `wrangler.jsonc` for `cloudflare.config.ts`. Migrate deliberately, not as a side effect.
- Access control lives in the Worker, never only in the UI. Use `requireRole(db, tripId, email, "participant" | "owner")`
  in every trip-scoped route. Followers are read-only. Unknown trip and no membership both return 404.
- Emails are identities; always lower-case them (`normaliseEmail`). Membership is keyed by email so people can be invited before first sign-in.
- Dates are `YYYY-MM-DD` strings in the trip's local time. Use helpers in `src/lib/dates.ts`, never `new Date("YYYY-MM-DD")` directly.
- Design: retro minimalist with soft warm 1px lines (`border-line`), not black borders (Dom asked to soften them). Ink only for active states and primary buttons. Use the tokens and component classes in `src/styles.css` (`card`, `btn`, `field`, `label`,
  `stamp`, `perforation`). Monospace for data (dates, times, codes), Fraunces for headings. Keep touch targets ≥ 44px and
  function ahead of decoration.
- Future trip wrap-ups/carousels: plan on `motion` and `embla-carousel-react`, photos in R2.
