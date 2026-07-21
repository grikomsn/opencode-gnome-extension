# OpenCode Server for GNOME

A GNOME Shell Quick Settings tile for running `opencode serve` as a reliable
systemd user service. Start or stop the server from the system menu and configure
its network and runtime options in a native Adwaita preferences window.

## Features

- One-click start and stop from GNOME Quick Settings
- One-click OpenCode update followed by a server restart
- One-click access to OpenCode's web interface
- Visible status and configured endpoint
- Persists independently of GNOME Shell through a systemd user service
- Optional automatic startup at login
- Configurable hostname, port, OpenCode binary, CORS origins, log level, pure
  mode, experimental features, and mDNS discovery
- Logs available through the user journal

## Screenshots

### Quick Settings tile

![OpenCode Server tile in GNOME Quick Settings](assets/screenshots/quick-settings-tile.png)

### Server controls

![Expanded OpenCode Server controls](assets/screenshots/quick-settings-menu.png)

### Server settings

![OpenCode Server preferences window](assets/screenshots/preferences.png)

## Requirements

- GNOME Shell 48, 49, or 50
- systemd user services
- OpenCode installed for the current user
- Python 3 with PyGObject and libsecret (standard on GNOME distributions)

## Install from source

```sh
git clone https://github.com/grikomsn/opencode-gnome-extension.git
cd opencode-gnome-extension
make install
gnome-extensions enable opencode-server@nibras.co
```

Log out and back in if GNOME Shell does not discover a newly installed extension
in the current Wayland session. Open the system menu, then use the **OpenCode
Server** tile. Its submenu opens the server settings.

The default endpoint is `http://127.0.0.1:4096`. The runner automatically looks
for OpenCode in `~/.opencode/bin`, `~/.local/bin`, and the service's `PATH`.

## Commands

```sh
# Service control without the GNOME menu
systemctl --user start opencode-serve.service
systemctl --user stop opencode-serve.service
systemctl --user status opencode-serve.service

# Follow server logs
journalctl --user --unit opencode-serve.service --follow

# Build a distributable extension archive
make pack

# Remove both the extension and service
make uninstall
```

## Development

Run `make check` to compile the settings schema, validate metadata and Python,
and ask GNOME's extension tool to build an installable archive.

## Security

The server binds to `127.0.0.1` by default. Binding to `0.0.0.0`, enabling mDNS,
or adding permissive CORS origins can expose OpenCode to other devices. Enable
HTTP basic authentication in Server Settings before exposing the listener. The
password is stored in GNOME Keyring and is never written into this extension's
settings.

## Contributing

Bug reports and pull requests are welcome. Please run `make check` before opening
a pull request. By participating, you agree to follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE)
