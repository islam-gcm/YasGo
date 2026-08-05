# YasGo testing archive

This directory contains material that is useful for comparison or historical
reference but is not part of the deployed application.

## `legacy-frontEnd2`

`legacy-frontEnd2` is the earlier JSX/Vite implementation that was used while
the current `frontEnd` application was being assembled. It is intentionally
kept intact so that earlier interaction ideas and test fixtures remain
recoverable. It is not included in the Vercel build and should not be used as
the production entry point. Generated dependencies, build output, and local
logs may still exist on a developer's machine for historical inspection, but
they are excluded from version control.

The active test suites remain next to the code they protect:

- `frontEnd/src/**/*.test.ts(x)` — fast component and utility tests.
- `frontEnd/tests/e2e` — desktop and mobile workflow tests.
- `backend/tests` — API, matching, and routing tests.
