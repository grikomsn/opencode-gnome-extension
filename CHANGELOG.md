# Changelog

All notable changes to this project will be documented in this file. The format
is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Changed the GNOME extension UUID from `opencode-server@griko.dev` to
  `opencode-server@nibras.co`.

### Added

- Added screenshots of the Quick Settings tile, server controls, and preferences.

## [1.0.0] - 2026-07-20

### Added

- GNOME Quick Settings tile with start, stop, restart, status, settings, and web
  interface actions.
- Native Adwaita preferences for all supported `opencode serve` options.
- systemd user service with optional login startup.
- Optional HTTP basic authentication backed by GNOME Keyring.
- Source installer and GNOME extension bundle targets.

[Unreleased]: https://github.com/grikomsn/opencode-gnome-extension/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/grikomsn/opencode-gnome-extension/releases/tag/v1.0.0
