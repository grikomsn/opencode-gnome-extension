UUID := opencode-server@nibras.co
EXTENSION_DIR := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
SYSTEMD_DIR := $(HOME)/.config/systemd/user
SOURCES := metadata.json extension.js prefs.js schemas bin

.PHONY: all schemas check install uninstall pack clean

all: schemas

schemas:
	glib-compile-schemas schemas

check: schemas
	python3 -m py_compile bin/opencode-serve-runner bin/opencode-upgrade-runner
	python3 -m json.tool metadata.json >/dev/null
	install -d dist
	gnome-extensions pack --force --out-dir=dist \
		--extra-source=bin/opencode-serve-runner \
		--extra-source=bin/opencode-upgrade-runner \
		--extra-source=systemd/opencode-serve.service .

install: schemas
	install -d "$(EXTENSION_DIR)" "$(EXTENSION_DIR)/schemas" "$(SYSTEMD_DIR)"
	install -m 0644 metadata.json extension.js prefs.js "$(EXTENSION_DIR)/"
	install -m 0644 systemd/opencode-serve.service "$(EXTENSION_DIR)/"
	install -m 0644 schemas/org.gnome.shell.extensions.opencode-server.gschema.xml schemas/gschemas.compiled "$(EXTENSION_DIR)/schemas/"
	install -m 0755 bin/opencode-serve-runner "$(EXTENSION_DIR)/"
	install -m 0755 bin/opencode-upgrade-runner "$(EXTENSION_DIR)/"
	install -m 0644 systemd/opencode-serve.service "$(SYSTEMD_DIR)/"
	systemctl --user daemon-reload
	@echo "Installed $(UUID). Enable it with: gnome-extensions enable $(UUID)"

uninstall:
	systemctl --user disable --now opencode-serve.service || true
	gnome-extensions disable "$(UUID)" || true
	rm -rf "$(EXTENSION_DIR)"
	rm -f "$(SYSTEMD_DIR)/opencode-serve.service"
	systemctl --user daemon-reload

pack: schemas
	install -d dist
	gnome-extensions pack --force --out-dir=dist \
		--extra-source=bin/opencode-serve-runner \
		--extra-source=bin/opencode-upgrade-runner \
		--extra-source=systemd/opencode-serve.service .

clean:
	rm -rf dist bin/__pycache__ schemas/gschemas.compiled
