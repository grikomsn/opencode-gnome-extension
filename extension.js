import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Extension, gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

const SERVICE = 'opencode-serve.service';

function runSystemctl(args, callback) {
    try {
        const process = Gio.Subprocess.new(
            ['systemctl', '--user', ...args],
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE
        );
        process.communicate_utf8_async(null, null, (source, result) => {
            try {
                const [, stdout] = source.communicate_utf8_finish(result);
                callback?.(source.get_successful(), stdout.trim());
            } catch (error) {
                console.error(`OpenCode Server: systemctl failed: ${error.message}`);
                callback?.(false, '');
            }
        });
    } catch (error) {
        console.error(`OpenCode Server: could not launch systemctl: ${error.message}`);
        callback?.(false, '');
    }
}

function runCommand(args, callback) {
    try {
        const process = Gio.Subprocess.new(
            args,
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
        );
        process.communicate_utf8_async(null, null, (source, result) => {
            try {
                const [, stdout, stderr] = source.communicate_utf8_finish(result);
                callback?.(source.get_successful(), stdout.trim(), stderr.trim());
            } catch (error) {
                console.error(`OpenCode Server: command failed: ${error.message}`);
                callback?.(false, '', error.message);
            }
        });
    } catch (error) {
        console.error(`OpenCode Server: could not launch command: ${error.message}`);
        callback?.(false, '', error.message);
    }
}

const ServerToggle = GObject.registerClass(
class ServerToggle extends QuickSettings.QuickMenuToggle {
    constructor(extensionObject) {
        super({
            title: _('OpenCode Server'),
            subtitle: _('Checking…'),
            iconName: 'utilities-terminal-symbolic',
            toggleMode: true,
        });

        this._extension = extensionObject;
        this._settings = extensionObject.getSettings();
        this._destroyed = false;
        this._updating = false;
        this.menu.setHeader(
            'utilities-terminal-symbolic',
            _('OpenCode Server'),
            _('Control the background opencode serve process')
        );

        this._endpointItem = new PopupMenu.PopupMenuItem('', {
            reactive: false,
            can_focus: false,
        });
        this.menu.addMenuItem(this._endpointItem);
        const openItem = this.menu.addAction(_('Open web interface'), () => {
            let hostname = this._settings.get_string('hostname');
            if (hostname === '0.0.0.0' || hostname === '::')
                hostname = 'localhost';
            const port = this._settings.get_uint('port');
            if (port > 0)
                Gio.AppInfo.launch_default_for_uri(`http://${hostname}:${port}`, null);
        });
        openItem.visible = Main.sessionMode.allowSettings;
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        const restartItem = this.menu.addAction(_('Restart server'), () => {
            runSystemctl(['restart', SERVICE], () => this.refresh());
        });
        restartItem.visible = Main.sessionMode.allowSettings;

        this._upgradeItem = this.menu.addAction(_('Update and restart server'), () => {
            this._upgradeItem.setSensitive(false);
            this.subtitle = _('Updating…');
            runCommand([
                '/usr/bin/python3',
                GLib.build_filenamev([extensionObject.path, 'opencode-upgrade-runner']),
            ], (ok, stdout, stderr) => {
                if (!ok)
                    console.error(`OpenCode Server: update failed: ${stderr || stdout}`);
                if (!this._destroyed)
                    this._upgradeItem.setSensitive(true);
                this.refresh();
            });
        });
        this._upgradeItem.visible = Main.sessionMode.allowSettings;

        const settingsItem = this.menu.addAction(_('Server Settings'), () => {
            extensionObject.openPreferences();
        });
        settingsItem.visible = Main.sessionMode.allowSettings;
        this.menu._settingsActions[extensionObject.uuid] = settingsItem;

        this._toggleId = this.connect('notify::checked', () => {
            if (this._updating)
                return;
            this.subtitle = this.checked ? _('Starting…') : _('Stopping…');
            runSystemctl([this.checked ? 'start' : 'stop', SERVICE],
                () => this.refresh());
        });

        this._settingsId = this._settings.connect('changed', () => this._updateEndpoint());
        this._updateEndpoint();
        this.refresh();
        this._timerId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 3, () => {
            this.refresh();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _updateEndpoint() {
        let hostname = this._settings.get_string('hostname');
        if (hostname === '0.0.0.0' || hostname === '::')
            hostname = 'localhost';
        const port = this._settings.get_uint('port');
        this._endpointItem.label.text = port > 0
            ? _('Endpoint: http://%s:%d').format(hostname, port)
            : _('Endpoint: assigned automatically');
    }

    refresh() {
        if (this._destroyed)
            return;
        runSystemctl(['show', SERVICE, '--property=ActiveState', '--value'], (ok, state) => {
            if (this._destroyed)
                return;
            const running = ok && state === 'active';
            this._updating = true;
            this.checked = running;
            this._updating = false;

            const labels = {
                active: _('Running'),
                activating: _('Starting…'),
                deactivating: _('Stopping…'),
                failed: _('Failed'),
                inactive: _('Stopped'),
            };
            this.subtitle = labels[state] ?? _('Unavailable');
            this._extension.setIndicatorVisible(running);
        });
    }

    destroy() {
        this._destroyed = true;
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = 0;
        }
        if (this._settingsId)
            this._settings.disconnect(this._settingsId);
        if (this._toggleId)
            this.disconnect(this._toggleId);
        this._settings = null;
        this._upgradeItem = null;
        this._extension = null;
        super.destroy();
    }
});

const ServerIndicator = GObject.registerClass(
class ServerIndicator extends QuickSettings.SystemIndicator {
    constructor(extensionObject) {
        super();
        this._indicator = this._addIndicator();
        this._indicator.icon_name = 'utilities-terminal-symbolic';
        this._indicator.visible = false;
        this.quickSettingsItems.push(new ServerToggle(extensionObject));
    }

    setVisible(visible) {
        this._indicator.visible = visible;
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});

export default class OpenCodeServerExtension extends Extension {
    enable() {
        this._installService();
        this._indicator = new ServerIndicator(this);
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
    }

    _installService() {
        try {
            const source = Gio.File.new_for_path(GLib.build_filenamev([
                this.path,
                'opencode-serve.service',
            ]));
            if (!source.query_exists(null))
                return;

            const serviceDir = Gio.File.new_for_path(GLib.build_filenamev([
                GLib.get_user_config_dir(),
                'systemd',
                'user',
            ]));
            try {
                serviceDir.make_directory_with_parents(null);
            } catch (error) {
                if (!error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS))
                    throw error;
            }
            source.copy(
                serviceDir.get_child(SERVICE),
                Gio.FileCopyFlags.OVERWRITE,
                null,
                null
            );
            runSystemctl(['daemon-reload']);
        } catch (error) {
            console.error(`OpenCode Server: could not install user service: ${error.message}`);
        }
    }

    setIndicatorVisible(visible) {
        this._indicator?.setVisible(visible);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
