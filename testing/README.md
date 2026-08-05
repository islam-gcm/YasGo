# YasGo testing and presentation notes

This directory contains supporting notes for the active YasGo project. It is
not a runtime entry point and is not included in the Vercel or Render builds.

See [`YASGO_PROJECT_AND_PRESENTATION_GUIDE.md`](YASGO_PROJECT_AND_PRESENTATION_GUIDE.md)
for the project explanation, engineering overview, release checks, and live
presentation script.

The active test suites remain next to the code they protect:

- `frontEnd/src/**/*.test.ts(x)` - fast component and utility tests.
- `frontEnd/tests/e2e` - desktop and mobile workflow tests.
- `backend/tests` - API, matching, and routing tests.
