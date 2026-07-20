import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Secret from 'gi://Secret?version=1';

import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const SERVICE = 'opencode-serve.service';
const SECRET_SCHEMA = new Secret.Schema(
    'co.nibras.opencode-server',
    Secret.SchemaFlags.NONE,
    {purpose: Secret.SchemaAttributeType.STRING}
);
const SECRET_ATTRIBUTES = {purpose: 'http-basic-auth'};

function runSystemctl(args, callback) {
    try {
        const process = Gio.Subprocess.new(
            ['systemctl', '--user', ...args],
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
        );
        process.communicate_utf8_async(null, null, (source, result) => {
            try {
                const [, stdout, stderr] = source.communicate_utf8_finish(result);
                callback(source.get_successful(), stdout.trim(), stderr.trim());
            } catch (error) {
                callback(false, '', error.message);
            }
        });
    } catch (error) {
        callback(false, '', error.message);
    }
}

function entryRow(title, text, onChanged) {
    const row = new Adw.EntryRow({title, text});
    row.connect('changed', () => onChanged(row.text));
    return row;
}

export default class OpenCodeServerPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(650, 720);

        const page = new Adw.PreferencesPage({
            title: _('OpenCode Server'),
            icon_name: 'utilities-terminal-symbolic',
        });
        window.add(page);

        const connection = new Adw.PreferencesGroup({
            title: _('Connection'),
            description: _('Changes take effect the next time the service starts.'),
        });
        page.add(connection);

        connection.add(entryRow(_('Hostname'), settings.get_string('hostname'),
            value => settings.set_string('hostname', value.trim())));

        const portRow = Adw.SpinRow.new_with_range(0, 65535, 1);
        portRow.title = _('Port');
        portRow.subtitle = _('Use 0 to let OpenCode choose an available port');
        portRow.value = settings.get_uint('port');
        portRow.connect('notify::value', () => settings.set_uint('port', portRow.value));
        connection.add(portRow);

        connection.add(entryRow(_('Allowed CORS origins'), settings.get_strv('cors').join(', '),
            value => settings.set_strv('cors', value.split(',').map(v => v.trim()).filter(Boolean))));

        const authentication = new Adw.PreferencesGroup({
            title: _('Authentication'),
            description: _('Recommended when listening beyond this computer. The password is stored in GNOME Keyring.'),
        });
        page.add(authentication);

        const authRow = new Adw.SwitchRow({
            title: _('Require a password'),
            subtitle: _('Protect the server with HTTP basic authentication'),
        });
        settings.bind('auth-enabled', authRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        authentication.add(authRow);

        authentication.add(entryRow(_('Username'), settings.get_string('username'),
            value => settings.set_string('username', value.trim())));

        let savedPassword = '';
        try {
            savedPassword = Secret.password_lookup_sync(SECRET_SCHEMA, SECRET_ATTRIBUTES, null) ?? '';
        } catch (error) {
            console.warn(`OpenCode Server: could not read password from GNOME Keyring: ${error.message}`);
        }
        const passwordRow = new Adw.PasswordEntryRow({
            title: _('Password'),
            text: savedPassword,
        });
        const savePasswordButton = new Gtk.Button({
            label: _('Save'),
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        savePasswordButton.connect('clicked', () => {
            try {
                if (passwordRow.text) {
                    Secret.password_store_sync(
                        SECRET_SCHEMA,
                        SECRET_ATTRIBUTES,
                        Secret.COLLECTION_DEFAULT,
                        _('OpenCode Server password'),
                        passwordRow.text,
                        null
                    );
                } else {
                    Secret.password_clear_sync(SECRET_SCHEMA, SECRET_ATTRIBUTES, null);
                }
                window.add_toast(new Adw.Toast({title: _('Password saved')}));
            } catch (error) {
                window.add_toast(new Adw.Toast({title: _('Could not save password: %s').format(error.message)}));
            }
        });
        passwordRow.add_suffix(savePasswordButton);
        authentication.add(passwordRow);

        const runtime = new Adw.PreferencesGroup({title: _('Runtime')});
        page.add(runtime);

        runtime.add(entryRow(
            _('OpenCode executable'),
            settings.get_string('binary'),
            value => settings.set_string('binary', value.trim())
        ));

        const pureRow = new Adw.SwitchRow({
            title: _('Pure mode'),
            subtitle: _('Run without external plugins'),
        });
        settings.bind('pure', pureRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        runtime.add(pureRow);

        const experimentalRow = new Adw.SwitchRow({
            title: _('Experimental features'),
            subtitle: _('Set OPENCODE_EXPERIMENTAL=1 for the server'),
        });
        settings.bind('experimental', experimentalRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        runtime.add(experimentalRow);

        const logs = ['DEBUG', 'INFO', 'WARN', 'ERROR'];
        const logModel = Gtk.StringList.new(logs);
        const logRow = new Adw.ComboRow({
            title: _('Log level'),
            model: logModel,
            selected: Math.max(0, logs.indexOf(settings.get_string('log-level'))),
        });
        logRow.connect('notify::selected', () => settings.set_string('log-level', logs[logRow.selected]));
        runtime.add(logRow);

        const discovery = new Adw.PreferencesGroup({title: _('Network discovery')});
        page.add(discovery);
        const mdnsRow = new Adw.SwitchRow({
            title: _('Advertise with mDNS'),
            subtitle: _('Makes the service discoverable on the local network'),
        });
        settings.bind('mdns', mdnsRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        discovery.add(mdnsRow);
        discovery.add(entryRow(_('mDNS domain'), settings.get_string('mdns-domain'),
            value => settings.set_string('mdns-domain', value.trim())));

        const service = new Adw.PreferencesGroup({title: _('Service')});
        page.add(service);

        const statusRow = new Adw.ActionRow({
            title: _('Status'),
            subtitle: _('Checking…'),
        });
        service.add(statusRow);

        const startRow = new Adw.ActionRow({
            title: _('Start or restart now'),
            subtitle: _('Apply settings and run the server'),
            activatable: true,
        });
        const restartButton = new Gtk.Button({
            label: _('Restart'),
            valign: Gtk.Align.CENTER,
            css_classes: ['suggested-action'],
        });
        restartButton.connect('clicked', () => {
            restartButton.sensitive = false;
            runSystemctl(['restart', SERVICE], (ok, stdout, stderr) => {
                restartButton.sensitive = true;
                statusRow.subtitle = ok ? _('Running') : _('Could not start: %s').format(stderr || stdout);
                refreshStatus();
            });
        });
        startRow.add_suffix(restartButton);
        service.add(startRow);

        const autostartRow = new Adw.SwitchRow({
            title: _('Start automatically at login'),
            subtitle: _('Enable the user service for future sessions'),
        });
        service.add(autostartRow);
        let updatingAutostart = false;
        autostartRow.connect('notify::active', () => {
            if (updatingAutostart)
                return;
            runSystemctl([autostartRow.active ? 'enable' : 'disable', SERVICE],
                (ok, stdout, stderr) => {
                    if (!ok)
                        statusRow.subtitle = _('Could not change login startup: %s').format(stderr || stdout);
                });
        });

        const refreshStatus = () => {
            runSystemctl(['show', SERVICE, '--property=ActiveState', '--value'], (ok, state) => {
                statusRow.subtitle = ok ? state : _('Service is not installed');
            });
            runSystemctl(['is-enabled', SERVICE], (ok, state) => {
                updatingAutostart = true;
                autostartRow.active = ok && state === 'enabled';
                updatingAutostart = false;
            });
        };
        refreshStatus();
    }
}
