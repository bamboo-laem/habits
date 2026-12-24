# 0001. Ship as an installable web app

Status: accepted

The app has to run on an iPhone without a Mac, the App Store or a yearly fee.

## Decision
Build a static web app that installs from Safari, hosted on GitHub Pages. Routes live after the `#`,
because GitHub Pages has no fallback for other addresses.

## Consequences
No Home Screen widgets and no direct access to Apple Health. Reminders would need a small server.

## Considered options
- **React Native or Swift**: rejected because free signing expires after 7 days and paid signing costs $99 a year.
