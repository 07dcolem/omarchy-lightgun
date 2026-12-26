# AimBorder

AimBorder is a thin Omarchy 4 bar widget for the standalone `aimborder` program. The widget calls that program to show, hide, and adjust a screen-border overlay. It does not draw the border itself.

AimBorder is for lightgun games, including games played with Sinden lightguns. This plugin is not affiliated with Sinden Technology or its products.

Plugin id: `io.github.07dcolem.aimborder`. Version 0.1.2.

## What you need

The `aimborder` program has to be on `PATH` before the widget can change anything. A typical install puts it at `~/.local/bin/aimborder`. If the program is missing, the bar button and the panel say so and offer Retry. They do not keep polling.

This plugin does not install `aimborder`, and it does not change Hyprland or shell settings.

## Bar button

- Left-click opens or closes quick settings.
- Right-click toggles the border.
- Middle-click cycles the border: off, then 16:9, then 4:3, then off.

The button shows a crosshair icon. An accent stripe marks an active border and the warning when `aimborder` cannot be run. The icon stays plain while the border is hidden.

## Quick settings

The panel can turn the border on or off, cycle styles, pick 16:9 or 4:3, apply a preset, apply a profile (`default` restores the base config), toggle auto mode, toggle the outer border, step the primary and outer widths, and reload config. Escape closes the panel.

## Develop

From this directory:

```bash
./tests/run
omarchy plugin validate "$PWD"
```

`./tests/run` checks the manifest, refuses symlinks, runs the CLI unit tests, and runs `omarchy plugin validate` when `omarchy` is installed.
