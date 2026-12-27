# AimBorder

AimBorder is a thin Omarchy 4 bar widget for the standalone `aimborder` program. The widget calls that program to show, hide, and adjust a screen-border overlay. It does not draw the border itself.

AimBorder is for lightgun games, including games played with Sinden lightguns. This plugin is not affiliated with Sinden Technology or its products.

Plugin id: `io.github.07dcolem.aimborder`. Version 0.2.0.

## What you need

The `aimborder` program has to be on `PATH` before the widget can change anything. A typical install puts it at `~/.local/bin/aimborder`. If the program is missing, the bar button and the panel say so and offer Retry. They do not keep polling.

This plugin does not install `aimborder` or the lightgun driver, and it does not change Hyprland or shell settings.

## Bar button

- Left-click opens or closes quick settings.
- Right-click toggles the border.
- Middle-click cycles the border: off, then 16:9, then 4:3, then off.

The button shows a crosshair icon. An accent stripe marks an active border and the warning when `aimborder` cannot be run. The icon stays plain while the border is hidden.

While the border is shown it covers this icon. Each bar instance writes its own rectangle to `aimborder marker`, one file per monitor, under `$XDG_RUNTIME_DIR/aimborder/markers/`. AimBorder 0.3.0 reads those files and, when the pointer is near the icon, opens a small hole in the border there. The plugin does not start the daemon to publish the position. An older `aimborder` that has no `marker` command still toggles the border; the position report fails once and stays quiet. Unloading the widget removes the file for that monitor.

## Quick settings

The panel can turn the border on or off, cycle styles, start or stop the lightgun driver, calibrate it, turn on auto-start with games, toggle driver recoil when that build reports it, pick 16:9 or 4:3, apply a preset, apply a profile (`default` restores the base config), toggle auto mode, toggle the outer border, step the primary and outer widths, and reload config. Escape closes the panel. The list scrolls, and keyboard focus keeps the focused control on screen.

## Lightgun driver

The Driver section shows whether the driver is stopped, running, calibrating, or unavailable. Start, Stop, Calibrate, Auto-start driver with games, and Recoil call `aimborder`. Recoil is shown only when status reports `driver.recoil` as true or false. The panel does not launch the driver itself, and it does not send a folder or a command. The driver folder is `[driver] path` in the AimBorder config file.

These controls work with the Sinden Lightgun Linux driver. Calibration hides AimBorder's border until it finishes, then restores the border that was showing, including its aspect. If the driver was already running, it is stopped for calibration and started again afterwards. If it was stopped, it stays stopped. Auto-start with games starts the driver when per-game auto-show turns the border on. Closing the game does not stop the driver.

An older `aimborder` that does not report driver status shows a short note and hides these buttons. A build that omits recoil, or reports it as null, hides the Recoil toggle and leaves the other driver buttons in place. If the driver folder cannot be found, or a command fails, the panel shows that message as plain text. A failed Start, Stop, Calibrate, Auto-start, or Recoil command stays on that line until the next command or until the panel is opened again. The following status read still updates the other lines.

## Develop

From this directory:

```bash
./tests/run
omarchy plugin validate "$PWD"
```

`./tests/run` checks the manifest, refuses symlinks, runs the CLI unit tests, and runs `omarchy plugin validate` when `omarchy` is installed.
