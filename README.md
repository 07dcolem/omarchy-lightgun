# <img src="assets/logo.svg" width="40" height="40" align="top" alt=""> Lightgun

[![Built for Omarchy: Plugin](https://raw.githubusercontent.com/tcballard/omarchy-badges/75975e5b5bf75e7ede3764bcd2950046f7abfe2c/badges/v1/omarchy-plugin.svg)](https://github.com/tcballard/omarchy-badges) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![Lightgun, an Omarchy bar panel for lightgun controls](assets/banner.png)

Lightgun is an [Omarchy](https://omarchy.org/) bar panel for Sinden-style camera lightguns on Linux. It is a general control panel for two standalone programs, [AimBorder](https://github.com/07dcolem/aimborder) and [lightgun-relmouse](https://github.com/07dcolem/lightgun-relmouse). It does not draw the border, grab the pointer, or ship a driver. AimBorder draws the lightgun border and starts the Linux driver from Sinden. lightgun-relmouse turns each gun into a relative virtual mouse or a virtual [uinput](https://docs.kernel.org/input/uinput.html) gamepad. Both of those programs work with no panel at all. When this widget is on the bar, it also publishes the icon rectangle so AimBorder can open a small hole in the border around that icon.

<img src="assets/screenshot.png" width="440" alt="Lightgun 0.4.0 panel with sample data: the driver, AimBorder controls, P1 and P2 recoil, and Off, 1P Mouse, and 2P Gamepads">

This image combines two captures of the scrolling 0.4.0 panel from a test VM with sample data.

A Sinden Lightgun reports where it is pointing as an absolute mouse. On Wayland, under Hyprland, that absolute pointer is enough for RetroArch and MAME. It is not enough for many games in Wine, Proton, or GE-Proton. Those games run through XWayland, often from Heroic or Steam, and read raw input. Unity lightgun games are a common case. `winex11` feeds Windows raw input from relative motion. An absolute evdev pointer moves the desktop cursor and leaves the in-game crosshair still. Wine gives the process one mouse position, so a second relative mouse does not become a second player. Two-player aim uses two virtual gamepads when the game accepts gamepad aim.

The camera needs a bright lightgun border for any fullscreen game. A border drawn by a normal window sits under that game. AimBorder draws one click-through border on the Wayland overlay layer. On Hyprland 0.57 that layer stays above fullscreen Wayland and XWayland windows.

The tested setup is described in the example setup near the end of this page.

Plugin id: `io.github.07dcolem.lightgun`. Version 0.4.2.

**Manual setup, before the panel is useful.** `omarchy plugin add` installs only this widget. It does not install AimBorder, lightgun-relmouse, Mono, the Linux driver from Sinden, a udev rule, or any game mod. Normal play needs those pieces installed by hand. The panel still loads if they are missing and says so, with a Retry button for each one.

Lightgun is not affiliated with, endorsed by, or sponsored by Sinden Technology Ltd. See [Trademarks](#trademarks).

## Contents

- [Features](#features)
- [How the projects fit together](#how-the-projects-fit-together)
- [How the panel works](#how-the-panel-works)
- [Requirements](#requirements)
- [Install](#install)
- [Update](#update)
- [Quick start](#quick-start)
- [Panel controls](#panel-controls)
- [Keyboard](#keyboard)
- [Commands](#commands)
- [Configuration](#configuration)
- [One player](#one-player)
- [Two players](#two-players)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)
- [Compatibility and limitations](#compatibility-and-limitations)
- [Uninstall](#uninstall)
- [Development](#development)
- [Example setup: THE HOUSE OF THE DEAD 2: Remake](#example-setup-the-house-of-the-dead-2-remake)
- [Related projects](#related-projects)
- [Trademarks](#trademarks)
- [Support](#support)
- [License](#license)

## Features

- One bar icon for the border, the Linux driver from Sinden, and input mode. Left-click opens the panel. Right-click toggles the border. Middle-click cycles the border through off, 16:9, and 4:3.
- AimBorder controls: show or hide, Cycle (changes the border through off, 16:9, 4:3, off), 16:9 or 4:3, presets, profiles (`default` restores the base config), auto-show, the outer border, and primary and outer widths. Reload config reads AimBorder's file again.
- Driver controls, when that AimBorder build reports them: Start, Stop, Calibrate, and auto-start with games. **P1 Recoil** and **P2 Recoil** appear side by side when the build reports player 2 recoil. A build that reports only player 1 keeps a single Recoil toggle.
- Input mode for Wine and Proton: **Off**, **1P Mouse**, and **2P Gamepads**. Off stops lightgun-relmouse. 1P Mouse is one relative virtual mouse. 2P Gamepads is two virtual uinput gamepads, one per gun. A running mode shows one plain-text status line per gun.
- An accent stripe on the bar icon while the border is on, while 1P mouse or 2P gamepads is on, or while `aimborder` cannot be run. The icon stays plain while the border is hidden and input mode is off, except when `aimborder` cannot be run.
- While the border is up, the widget tells AimBorder where the icon is, so the overlay can cut a hole there when the pointer is near it. That hint exists only while this widget is loaded.
- Keyboard navigation: arrows, h j k l, Enter, Space, Escape, and Tab. Opening the panel from the keyboard highlights the first control.
- Neither companion is required. The widget loads with neither, with either, or with both. It does not poll on a timer, does not write Hyprland or Wine config, and does not install a hotkey.

## How the projects fit together

AimBorder and lightgun-relmouse each run on their own. This panel is the general control panel for those two. A mod for one game is a separate project. The tested game is written up in the example setup near the end of this page.

| Project | What it does | Needs this panel? |
| --- | --- | --- |
| [AimBorder](https://github.com/07dcolem/aimborder) | Draws one click-through border on the Wayland overlay layer, above fullscreen Wayland and XWayland windows on Hyprland 0.57, and starts, stops, and calibrates the Linux driver from Sinden. One border serves both guns. | No |
| [lightgun-relmouse](https://github.com/07dcolem/lightgun-relmouse) | Grabs each gun's absolute evdev device. 1P Mouse publishes one relative uinput mouse. 2P Gamepads publishes two virtual gamepads. | No |
| [Lightgun](https://github.com/07dcolem/omarchy-lightgun) (this repository) | Omarchy bar panel. Buttons for the two programs above, plus the icon hint. | This is the panel |

Leave input mode off for emulators that already aim from the absolute cursor (RetroArch, MAME). While lightgun-relmouse is running it holds the gun exclusively, so those emulators cannot see it. Choose 1P Mouse for a Wine or Proton game that reads raw input from one gun. Choose 2P Gamepads when two guns should each show up as their own gamepad. Wine gives the process one mouse position, so a second relative mouse does not become a second player. The two-player path is two gamepads.

## How the panel works

The bar widget is `BarWidget.qml`. The card is `AimBorderPanel.qml`. Helpers in `AimBorderCli.js`, `RelMouseCli.js`, `AimBorderMarker.js`, and `PanelNav.js` build every command and parse every status document. Nothing in those helpers reads the environment or spawns a process. The widget spawns with Quickshell `Process`, and only with an argument array that the helper already allowlisted.

Every call starts with `/usr/bin/timeout -k 2 5`, then the program name `aimborder` or `lightgun-relmouse`. There is no shell string. The program name is looked up on the PATH of `omarchy-shell`, not as an absolute path. A typical install puts the binaries in `~/.local/bin`. Output is capped at 65536 UTF-16 code units per stream, counted on each read before that read is kept. Past the cap, the widget signals the process and refuses the document. Text shown in the panel is plain text: control characters are dropped, `<`, `>`, and `&` are dropped, and snippets are length-capped. Names from a status document are never turned into a command.

The widget does not poll. On load it asks each tool for status once. After `lightgun-relmouse` is missing, only its Retry button probes it again. Opening the panel does not probe a missing copy. `aimborder` status is also requested when the panel opens, so installing it and opening the panel picks it up. Marker reports stay off until that status call succeeds.

`aimborder` commands and `lightgun-relmouse` commands use separate processes. A missing marker subcommand cannot mark AimBorder as not installed. Closing or unloading the widget stops only the short command it is running. It does not stop the AimBorder daemon, the driver, or a lightgun-relmouse daemon that has already detached. Unload does ask `aimborder marker clear` for that monitor when `aimborder` can be run.

The panel has no settings of its own. `manifest.json` declares an empty schema. Border, driver, and input-mode state live in the other two programs.

### Icon hint

The bar icon is a crosshair. An accent stripe is shown when the border is on, when 1P mouse or 2P gamepads is on, or when `aimborder` cannot be run.

While the border is shown it can cover this icon. Each bar instance writes its own rectangle with `aimborder marker set` and removes it with `aimborder marker clear`, one file per monitor, under `$XDG_RUNTIME_DIR/aimborder/markers/`. The widget does not write those files itself. Coordinates are global logical pixels. The plugin does not multiply by the output scale; AimBorder applies the scale when it paints. It does not start the daemon just to publish the position. The report is delayed 300 ms so a moving bar does not spam the command, and the same rectangle is not sent twice.

AimBorder reads those files while the border is up. When the pointer comes within 64 logical pixels of a live marker, it cuts a hole in the border there. Without this widget, or without an AimBorder build that has `marker`, there is no hole. An older `aimborder` that has no `marker` command still toggles the border; the position report fails once for that rectangle and stays quiet until the icon moves. If `aimborder` is missing, no marker command is run, and unload leaves any existing marker files alone.

## Requirements

- Omarchy 4, with the shell that loads bar widgets. The manifest kind is `bar-widget` only. `allowMultiple` is false. The default bar section is the right side.
- For the border and the driver buttons: `aimborder` on the shell's PATH, a Wayland compositor with `wlr-layer-shell`, and, if you start the driver from the panel, `/usr/bin/mono` plus a copy of the Linux driver from Sinden that you installed yourself. AimBorder looks for `LightgunMono.exe`. It does not ship that program.
- For Off, 1P Mouse, and 2P Gamepads: `lightgun-relmouse` on the shell's PATH, read-write access to the gun's `/dev/input/event*` node, and `/dev/uinput`. That program's README is the place for access to those devices. This plugin does not install a udev rule.

Tested together: Hyprland 0.57, Omarchy 4.6, GE-Proton11-5, the Linux driver from Sinden V2.05, and firmware 2.1. The game from that run is named in the example setup near the end of this page. Other compositors, Proton builds, driver versions, guns, and games were not part of that run.

## Install

Review the code before you enable it. The widget runs unsandboxed inside `omarchy-shell`.

```bash
omarchy plugin add https://github.com/07dcolem/omarchy-lightgun.git --enable
```

Omarchy asks you to confirm the repository, then which side of the bar to use. The manifest default is the right side. The plugin directory is `~/.config/omarchy/plugins/io.github.07dcolem.lightgun/`.

Move it later with:

```bash
omarchy bar move io.github.07dcolem.lightgun --section right
```

Enable it later, if you added it without `--enable`, with:

```bash
omarchy plugin enable io.github.07dcolem.lightgun --section right
```

Install the two companion programs yourself, from their repositories, and put the binaries on the PATH that `omarchy-shell` sees. `~/.local/bin` is the usual place. If that directory is not on the shell's PATH, the panel reports the program as not installed even when the file exists. Then open the panel, or press Retry, so it looks again.

This plugin does not write `~/.config/hypr/bindings.lua` and does not install a shortcut. If you want a key for the border, add a bind yourself that runs `aimborder cycle`. AimBorder's repository documents that. The panel is the click and keyboard surface.

## Update

```bash
omarchy plugin update io.github.07dcolem.lightgun
```

That updates this plugin's installed git checkout. Omarchy reloads plugins when the checkout changes. It does not install or update AimBorder, lightgun-relmouse, Mono, the Linux driver from Sinden, or a game mod. Those still have to be installed by hand.

## Quick start

1. Install the Linux driver from Sinden yourself, from the vendor's site. Point AimBorder's `[driver] path` at the folder that contains `LightgunMono.exe`, or leave `path` unset and put that release under `~/Games` with a directory name that starts with `SindenLightgun`. Details are in the AimBorder README. This panel cannot type that path.
2. Show the border and start the driver. From the panel: Turn on, then Start. Or from a terminal: `aimborder show` and `aimborder driver start`.
3. Match the aspect to the picture. 16:9 is full screen. 4:3 is a centered rectangle. The camera has to see the white frame.
4. For a native emulator, leave input mode on Off.
5. For one Wine or Proton gun, choose 1P Mouse before you launch the game.
6. For two guns in a game that reads two gamepads, choose 2P Gamepads before you launch. Do not also leave 1P Mouse running.
7. Open the panel again to hide the border or stop the driver. Right-click the icon toggles the border without opening the panel.

## Panel controls

The card is titled Lightgun. It scrolls. A rail stays visible while more content sits outside the card, and it does not take clicks or the wheel. The last control has a gap under it so it stays fully on screen, and moving onto that last control brings the note under it into view.

**AimBorder.** The summary line is aspect, preset, profile, monitor, and whether auto-show is on and matched. Turn on / Turn off runs `aimborder toggle`. Cycle runs `aimborder cycle`, which walks off, then 16:9, then 4:3, then off. Reload config runs `aimborder reload`. 16:9 and 4:3 run `aimborder set --aspect`. Preset and profile buttons run `aimborder preset` and `aimborder profile`. The profile list always includes `default`, which restores the base config. Auto on / Auto off runs `aimborder set --auto`. Outer on / Outer off runs `aimborder set --outer-enabled`. Primary width and outer width step by 0.5. Primary width is clamped to 0.5 through 10. Outer width is clamped to 0 through 10. Those `set` commands do not pass `--save`, so they change the running daemon only. Reload config reads the file again and drops unsaved live changes.

**Driver.** Shown when AimBorder's status includes a `driver` object. The line is Driver stopped, Driver running, Driver calibrating, or Driver unavailable. A message from AimBorder, such as a missing driver folder, is shown under that line as plain text. Start, Stop, and Calibrate run `aimborder driver start`, `stop`, and `calibrate`. The panel does not launch Mono itself and does not send a folder or a command. Auto-start driver with games runs `aimborder driver autostart on` or `off`, which writes `[driver] autostart` in AimBorder's config. When that flag is on, per-game auto-show starts the driver if it is not already running. Closing the game does not stop the driver.

Calibration is AimBorder's sequence, not a separate program in this repo. AimBorder hides its border while calibration runs, because the calibration window draws its own border, then restores the border that was showing, including its aspect. If the driver was already running, it is stopped for calibration and started again afterwards. If it was stopped, it stays stopped. While calibration is running the panel says so, and AimBorder's message asks you to hold the lightgun's D-pad left, then move the cursor to the bottom right.

**P1 Recoil** calls `aimborder driver recoil on` or `off`. **P2 Recoil** calls `aimborder driver recoil-p2 on` or `off`. Those commands edit `EnableRecoil` and `EnableRecoilP2` in `LightgunMono.exe.config` and, when the normal driver is already running, AimBorder restarts it. A stopped driver stays stopped. The panel sends only `on` and `off`, not `toggle` or `status`. When the build reports player 2 recoil (`recoil_p2` is a boolean), the single Recoil button is hidden and the two buttons are shown. When the build reports only player 1, the single Recoil toggle stays. When recoil is missing or null, the recoil buttons are hidden and the other driver buttons stay. An older AimBorder that does not report driver status shows "This AimBorder build does not report the lightgun driver." and hides the driver buttons.

A failed Start, Stop, Calibrate, Auto-start, Recoil, or P2 Recoil line stays until the next command or until the panel is opened again. The status read that follows still updates the other lines.

**Input mode (Wine / Proton).** Three buttons. Off runs `lightgun-relmouse stop`. 1P Mouse runs `lightgun-relmouse mode relmouse`. 2P Gamepads runs `lightgun-relmouse mode gamepad2p`. Choosing the mode that is already running leaves that process up. Choosing the other mode stops the running one and starts the new one. The active choice is highlighted.

Under the buttons, a running mode shows one status line per gun, for example `P1: active (16c0:0f38 -> Lightgun Gamepad P1)` and `P2: waiting (no second gun)`. The id is the gun's USB vendor and product from the status document, then the virtual device name. Stopped, with no gun lines, the panel shows one line: Off — native emulators like RetroArch and MAME don't need this. The panel does not show the pid, the device path, the target rectangle, the config path, or whether a flat acceleration profile was applied. Those fields are only checked so a bad status document cannot be treated as a command.

If `aimborder` is missing, that section shows `aimborder is not installed` and a Retry button. Relative mouse mode still works. If `lightgun-relmouse` is missing, that section shows `lightgun-relmouse is not installed` and a Retry button, and it does not keep probing. AimBorder and the driver controls still work.

## Keyboard

![Lightgun panel keyboard navigation with arrow keys, Enter, Space, Escape and Tab](assets/keyboard-navigation.png)

Opening the panel from the keyboard highlights the first control. That is the path used when the shell summons the widget and when Tab moves here from a neighboring panel. Opening it from the bar icon waits until the first arrow key, so a click does not leave a highlight behind.

| Key | Action |
| --- | --- |
| Up, Down, k, j | Move between rows. The highlight follows the control closest in line. |
| Left, Right, h, l | Move within a row. On a width stepper, Left and Right change that width instead of leaving the row. |
| Enter, Space | Activate the highlighted control. Holding the key does not activate again. A width stepper does not activate. |
| Escape | Close the panel. |
| Tab, Shift+Tab | Switch to the neighboring bar panel. |

In a mirrored, right-to-left card, Left and Right follow the visual row. The first highlight keeps the card scrolled to the top. Later moves reveal the highlighted control. The list holds at most 128 stops. Hidden and disabled controls are skipped.

## Commands

These are the argument arrays the panel actually runs. Each one is prefixed with `/usr/bin/timeout -k 2 5`. A name that is empty, starts with `-`, or is not a short token of letters, digits, `.`, `_`, and `-` is refused before it is spawned. Arguments may not contain a space.

AimBorder:

```text
aimborder status --json
aimborder toggle
aimborder cycle
aimborder show
aimborder hide
aimborder reload
aimborder preset NAME
aimborder profile NAME
aimborder set --aspect 16:9
aimborder set --aspect 4:3
aimborder set --auto true|false
aimborder set --outer-enabled true|false
aimborder set --primary-width N.N
aimborder set --outer-width N.N
aimborder driver start
aimborder driver stop
aimborder driver calibrate
aimborder driver autostart on|off
aimborder driver recoil on|off
aimborder driver recoil-p2 on|off
aimborder marker set --monitor NAME --x X --y Y --width W --height H --pid PID
aimborder marker clear --monitor NAME
```

`show` is used when middle-click turns a hidden border on at 16:9. `hide` is used when middle-click turns a visible 4:3 border off. Middle-click does not call `cycle`. The Cycle button does. `show`, `toggle`, `cycle`, `preset`, `profile`, and `set` start the AimBorder daemon in a new process group when one is not already running. `status` does not start the daemon or the driver. `hide` does not start it either.

lightgun-relmouse:

```text
lightgun-relmouse status --json
lightgun-relmouse stop
lightgun-relmouse mode relmouse
lightgun-relmouse mode gamepad2p
```

`mode` starts that mode as a detached converter, or switches a running converter over to it. The panel does not pass a device path, a device name, or `--no-flat-accel`. Discovery and the Hyprland acceleration setting stay in lightgun-relmouse's own config. The helper still knows `toggle --json`, and the widget keeps that action allowlisted, but no button calls it. The three buttons above are the input-mode UI.

You can run the same programs from a terminal without the panel. Their READMEs are the full command reference. This panel never calls `aimborder quit`, `aimborder config`, `aimborder driver recoil status`, or `lightgun-relmouse config`.

## Configuration

This plugin writes no config file. There is nothing to set under the widget id in `shell.json` beyond placing it on the bar.

What the buttons change lives in the other programs.

| Where | What the panel does with it |
| --- | --- |
| `$XDG_CONFIG_HOME/aimborder/config.toml`, or `~/.config/aimborder/config.toml` | Not edited by aspect, width, auto, outer, preset, or profile buttons. Those are live daemon changes. Reload config reads this file again. Auto-start driver with games writes `[driver] autostart` through `aimborder driver autostart`. `[driver] path` is the driver folder. The panel cannot set it. |
| `LightgunMono.exe.config` next to the driver | P1 Recoil and P2 Recoil change only `EnableRecoil` and `EnableRecoilP2`, through AimBorder. No other key in that file is written. `OffscreenReload` and `OffscreenReloadP2` are the driver's own keys. This panel does not edit them. |
| `$XDG_CONFIG_HOME/lightgun-relmouse/config.toml`, or `~/.config/lightgun-relmouse/config.toml` | Not written by the panel. 1P Mouse and 2P Gamepads pass the mode on the command line. Device match, USB ids, and an optional event-node pin stay in this file. |
| `$XDG_RUNTIME_DIR/aimborder/markers/<monitor>.json` | Created and removed by `aimborder marker`, from the rectangle this widget computes. Mode 0600, owned by AimBorder's command. |
| `$XDG_STATE_HOME/aimborder/driver.log`, or `~/.local/state/aimborder/driver.log` | Driver output. The panel does not open it. A failed driver command shows AimBorder's own error line instead. |

AimBorder's file is the place for monitor (`focused`, `all`, or an output name), colors, a custom PNG, auto-show rules, and the driver folder. lightgun-relmouse's file is the place for `device_match` (default substring `SindenLightgun Mouse`), optional `device_path`, `flat_accel`, and the `[player1]` and `[player2]` tables used by 2P Gamepads. Leave `device_path` unset unless you mean to pin one node. See [Device numbers change after a reboot](#device-numbers-change-after-a-reboot).

Width buttons format one decimal place, for example `2.0` and `3.0`, which matches AimBorder's usual defaults when status has not arrived yet. AimBorder's own config clamps percentages more widely than these steppers. The steppers are the range this panel will send.

## One player

Use this when one gun should show up as one relative mouse, for a Wine or Proton game that reads raw input. RetroArch and MAME stay on Off, and so does anything else that already aims from the absolute cursor. Names below are samples. Use the prefix on your machine. Nothing here is written by the panel. The tested setup is described in the example setup near the end of this page.

1. Install the Linux driver from Sinden yourself. Point AimBorder's `[driver] path` at that folder. In this panel, Start the driver and turn the border on. Pick 16:9 or 4:3 to match the picture. Confirm the camera can see the white frame all the way around. One border is enough for one gun.
2. Run the Windows build through XWayland, from Heroic or Steam. Leave Proton's native Wayland driver off so the game stays on XWayland. If the crosshair still does not follow the relative mouse, the game needs its own mod or its own input option. Install that from its author. This repository does not ship mods.
3. In the Wine prefix, set the X11 driver values `GrabPointer` and `GrabFullscreen` to `N` under `HKCU\Software\Wine\X11 Driver`. Sample prefix `~/Games/Heroic/Prefixes/MyGame`:

   ```bash
   WINEPREFIX=~/Games/Heroic/Prefixes/MyGame \
     wine reg add 'HKCU\Software\Wine\X11 Driver' /v GrabPointer /t REG_SZ /d N /f
   WINEPREFIX=~/Games/Heroic/Prefixes/MyGame \
     wine reg add 'HKCU\Software\Wine\X11 Driver' /v GrabFullscreen /t REG_SZ /d N /f
   ```

   `GrabPointer=N` stops Wine from confining the pointer. `GrabFullscreen=N` stops the fullscreen grab that pins the cursor in a corner. The panel does not write the prefix.
4. In this panel, choose 1P Mouse, and wait until the gun line says active, before you launch. Leave the mode on Off for RetroArch and MAME.
5. In the driver's `LightgunMono.exe.config`, `OffscreenReload` is the driver's setting for a trigger pull when the camera cannot see the frame. See the troubleshooting section below. The panel does not edit that key. P1 Recoil is the separate `EnableRecoil` switch.

## Two players

Use this when two guns should each show up as their own virtual gamepad. Wine and Proton still have one mouse position, so the second gun is a virtual gamepad, not a second mouse. The game has to accept gamepad aim. This panel does not add that support. The tested setup is described in the example setup near the end of this page.

1. Do the border, driver, and Wine steps from [One player](#one-player). One AimBorder frame is shared. Both cameras read it. Turn on P1 Recoil and P2 Recoil if you want each solenoid. Those are `EnableRecoil` and `EnableRecoilP2`.
2. In `LightgunMono.exe.config`, set `OffscreenReload=1` and `OffscreenReloadP2=1` when an off-screen trigger pull should be a right click instead of a shot. lightgun-relmouse maps that right click to the gamepad's east button (B). Whether the game treats B as reload depends on the game. The panel does not write those keys.
3. In this panel, choose 2P Gamepads. Do not also run 1P Mouse. The lines should settle on two guns, for example `P1: active (16c0:0f38 -> Lightgun Gamepad P1)` and `P2: active (16c0:0f39 -> Lightgun Gamepad P2)`. `waiting` means that slot has not grabbed a gun yet. The virtual pads are named `Lightgun Gamepad P1` and `Lightgun Gamepad P2`. Under Proton those names are often replaced by `Xbox Controller`. The game, or a mod for that game, has to bind the two pads. This panel does not assign them.
4. Launch the game after both gun lines say active. Player 2 never takes the mouse. If only player 1 should use the cursor, choose 1P Mouse instead of 2P Gamepads.

## Troubleshooting

### The gun cannot see the border, so the trigger reloads and there is no recoil

The camera tracks a white frame. If the border is off, hidden under a fullscreen game, the wrong aspect, or too thin to see, the Linux driver from Sinden treats the aim as off-screen.

With `OffscreenReload` (and `OffscreenReloadP2` for the second gun) enabled in `LightgunMono.exe.config`, an off-screen trigger pull is reported as a right click, the reload button, instead of a left click. lightgun-relmouse maps the gun's right button to the virtual gamepad's east button (B). Whether a game treats that button as reload is up to the game. One title that does is recorded in the example setup near the end of this page. The solenoid is `EnableRecoil` or `EnableRecoilP2`, which this panel toggles as P1 Recoil and P2 Recoil. Those keys arm an on-screen shot. An off-screen reload click is not that shot, so the gun does not kick even when the Recoil button looks on.

Turn the border on from this panel and keep it above the game. Match 16:9 or 4:3 to the picture. AimBorder draws on the overlay layer (`Layer::Overlay` in that program), with an empty input region, so the frame can sit above the game and the trigger still reaches it. On Hyprland 0.57 that layer stays above fullscreen Wayland and XWayland windows. A border in an ordinary window does not. The panel's recoil buttons do not fix a camera that cannot see the frame, and they do not edit `OffscreenReload`.

### Device numbers change after a reboot

`/dev/input/eventN` and `/dev/ttyACM*` are assigned in the order the kernel enumerates devices. They move after a reboot, a replug, or another USB device appearing. This panel does not store either number, and it does not pass one on the command line. The next Start, 1P Mouse, or 2P Gamepads asks the other program to look again.

**The gun's evdev node** is lightgun-relmouse's job. Each time it needs a gun it enumerates input devices. The default match is the case-insensitive name substring `SindenLightgun Mouse`, and the device must expose absolute `ABS_X` and `ABS_Y`. A keyboard named like `Unknown SindenLightgun Keyboard` does not match. For 1P Mouse, several matches prefer USB product `0f38`, then the older `0f01`, then the physical path and the event path in lexicographic order. For 2P Gamepads, player 1 prefers vendor `16c0` and product `0f38`, then `0f01`. Player 2 prefers `16c0` and `0f39`, then `0f02`. Player 1 is claimed before player 2, so a lone player-2 gun stays on player 2. Two guns with the same product id are split by physical path, then by event path. The physical path follows the USB port, so it stays put when the event number changes, as long as each gun stays in the same port.

If the gun disappears, that program drops the grab and waits, then grabs again when a matching device returns. Unplug and replug does not require a new button press. The panel line goes to `waiting` and back to `active`. A node another program already grabbed stays in error (`device is busy`) and is retried about once a second.

If `device_path` in lightgun-relmouse's config is set to a specific `/dev/input/eventN`, that pin replaces the name match. After a reboot the same path can be a different device, or gone, and the gun will not be found by name. Leave `device_path` unset so the scan above runs again. The panel cannot clear that pin. Edit the config, then choose the mode again.

**The serial port** is AimBorder's job, and only as the driver's controlling terminal. On `aimborder driver start` it reads `/sys/class/tty`, keeps names that look like `ttyACM` plus a short number, and keeps those whose USB vendor is `16c0` and whose product is `0f38`, `0f39`, `0f01`, or `0f02` (`idVendor` / `idProduct`, or the `PRODUCT=` line in `uevent`). It sorts by the ACM index and claims only the lowest one, with `TIOCSCTTY`, so a later Wine open of that port does not hang the driver session up. It does not remember the previous name. The next Start scans again. If none match, the driver still starts, and AimBorder logs that it did not claim a terminal. If several match, it logs that and claims the lowest index only. A running driver is not re-bound if the tty number changes underneath it. After a reboot the driver is not running, so the next Start from this panel sees the new numbers. Those scan warnings are log lines from the AimBorder process, at warn level on its stderr. They are not written to `driver.log`, and this panel does not show them as a device field.

The `16c0:0f38` text in a gun line is the id lightgun-relmouse reported for the device it grabbed. It is not a path, and it is not the virtual gamepad's own id.

### "lightgun moves the cursor but the crosshair doesn't move in Proton game."

The desktop pointer is the absolute device from the gun. The game is aiming from raw input, and `winex11`'s raw-motion path uses relative deltas. Choose 1P Mouse so lightgun-relmouse is active and has grabbed the gun. With two guns, choose 2P Gamepads and read the per-gun lines: active means that gun is grabbed, waiting means that slot is still looking. A game that still does not aim from that relative mouse, or from a gamepad, needs its own mod or its own input option. Use the feed that game needs. The example setup near the end of this page records one title that does this.

### "Sinden mouse stops when game launches."

Two separate causes show up as a frozen gun. The border can be covered, so the camera loses the frame and the driver stops updating the pointer. Turn the AimBorder border on and keep it above the game. Or the driver was started with no controlling terminal, and Wine's open of the serial port hangs that session. Start it from this panel, or with `aimborder driver start`, which puts it in its own session and claims the matching `ttyACM` port when one is present. Confirm the driver line still says running after the game is open. If it does not, read `~/.local/state/aimborder/driver.log`.

### "border hidden behind fullscreen game."

A border drawn in an ordinary window sits under a fullscreen client. AimBorder uses the overlay layer. On Hyprland 0.57 that layer stays above both Wayland and XWayland fullscreen windows. Toggle it from this widget. If the icon itself is covered, the marker file is what tells AimBorder to cut a hole. That hint needs an `aimborder` build with `marker set`, and it needs this widget loaded. Hiding the border removes the surfaces on purpose. The summary and the Turn on button follow `visible` from status.

### "pointer stuck at screen corners in Wine."

Relative motion integrated by the game, or a grabbed pointer, walks into the edge and stays there. Confirm 1P Mouse is the mode that game wants. Leave input mode off when the game already uses the absolute cursor. Set `GrabPointer` and `GrabFullscreen` to `N`, as in the one-player example. lightgun-relmouse can also report a target rectangle and whether it applied a flat acceleration profile. This panel does not edit that config and does not display those fields. If the input section shows an error, that line is the one to read.

### "raw input ignores absolute mouse."

`winex11` turns XInput2 relative motion into Windows raw input. An absolute lightgun does not produce those relative deltas, so raw input has nothing to follow even while the cursor moves. [Wine merge request 7429](https://gitlab.winehq.org/wine/wine/-/merge_requests/7429) proposed teaching `winex11` to deliver absolute raw-input events. It was closed without being merged, so current Wine and Proton still need a relative device. [Proton issue 10189](https://github.com/ValveSoftware/Proton/issues/10189) is the related XWayland failure in the same path: raw motion is classified from the master pointer, and when that master follows the absolute slave the relative deltas are submitted as absolute coordinates. The practical result is the same on a lightgun: raw-input aim does not track the gun. 1P Mouse is the workaround this widget can turn on. 2P Gamepads is the same idea for two guns, published as gamepads rather than as a second mouse. Neither is a patch to Wine.

### The panel says a program is not installed

The widget treats exit code 127 from `aimborder` as missing, and exit 126 or 127 from `lightgun-relmouse` as missing. That is "not on PATH" or "not executable", not a later status error. Put the binary in a directory `omarchy-shell` searches, then press that section's Retry. Opening the panel looks for `aimborder` again. It does not look again for a missing `lightgun-relmouse` until Retry.

### A driver button failed

The accent line under the driver controls is the command's own error, kept as plain text, until the next driver command or until you open the panel again. A missing `LightgunMono.exe`, a missing `/usr/bin/mono`, or an ambiguous set of driver folders shows up there or in the driver message. The panel will not guess a folder.

## FAQ

**Do I need this panel?** No. AimBorder and lightgun-relmouse are standalone. The panel is the bar remote, and it is what publishes the icon hint. Without the widget, the border has no hole for this icon unless something else writes a marker file.

**Do I need both programs?** No. Install `aimborder` for the border and driver buttons. Install `lightgun-relmouse` for 1P Mouse or 2P Gamepads. The panel shows a note for whichever one is absent.

**Does this install the driver or a game mod?** No. The Linux driver comes from Sinden. You install it yourself. Mods stay on their authors' pages. This repository does not vendor those files, and it does not redistribute Sinden software, firmware, drivers, logos, or artwork, or any game files.

**Does the widget edit Hyprland, Wine, or the shell config?** No. The registry values and `WINEDLLOVERRIDES` in the examples are things you set yourself. The plugin does not write a hotkey into the compositor.

**Why does Retry not run on its own?** A missing program would fail on every timer tick. There is no timer. Each section probes once, then waits. lightgun-relmouse waits for its own Retry button. AimBorder is also probed when the panel opens.

**Which click does what?** Left-click opens or closes the panel. Right-click toggles the border. Middle-click cycles off, 16:9, 4:3, off. Those clicks still call `aimborder`. If that program is missing, the panel note is the result, and input mode is unchanged.

**Where do marker files go?** `$XDG_RUNTIME_DIR/aimborder/markers/`, written by `aimborder marker`, not by this plugin directly.

**Does closing the panel stop the border or the guns?** No. Closing the card only closes the card. The daemon, the driver, and the virtual mouse or gamepads keep running. Unloading the widget clears this monitor's marker when `aimborder` is on PATH. It does not stop the other programs.

**Does closing the game stop the driver?** No. Auto-start starts the driver when per-game auto-show turns the border on. Hiding the border, or the game closing, leaves the driver running. Stop it from the panel.

**Why are two players gamepads?** The process has one mouse. 2P Gamepads grabs each absolute gun and publishes `Lightgun Gamepad P1` and `Lightgun Gamepad P2`, aim on the right stick, left stick held at rest. The game, or a mod for that game, has to read those sticks. 1P Mouse is the wrong mode once two guns should be independent.

**Why did my event number stop working?** A pinned `/dev/input/eventN` or a remembered `/dev/ttyACM*` is stale after a reboot. This panel never pins them. See [Device numbers change after a reboot](#device-numbers-change-after-a-reboot).

## Compatibility and limitations

The tested setup is described in the example setup near the end of this page. The table records the versions from that run. Other games were not part of that run.

| Piece | This setup | Elsewhere |
| --- | --- | --- |
| Hyprland | 0.57, tested | Untested. The border itself needs `wlr-layer-shell`. The icon hole asks Hyprland for the pointer with `j/cursorpos` on its command socket, inside AimBorder. |
| Omarchy | 4.6, tested | Untested. The widget targets the Omarchy 4 shell. |
| GE-Proton | GE-Proton11-5, tested | Untested. |
| Linux driver from Sinden | V2.05, tested | Untested. AimBorder looks for `LightgunMono.exe`. |
| Lightgun firmware | 2.1, tested | Untested. Nothing here writes firmware. |

Other limits, from this widget's code:

- One widget. `allowMultiple` is false.
- No config file, no hotkey, no edit of Hyprland, Wine, or the driver folder path.
- Border appearance buttons do not pass `--save`. Reload config replaces live appearance with the file.
- Recoil edits only `EnableRecoil` and `EnableRecoilP2`, and only by calling AimBorder. `OffscreenReload` is untouched.
- The panel shows at most one P1 line and one P2 line. It does not draw a device picker.
- Commands time out after 5 seconds (`timeout -k 2 5`). Output over 65536 UTF-16 code units on a stream is rejected.
- Preset, profile, and monitor names that fail the short token check are dropped, not shown as buttons. At most 32 preset names and 32 profile names from status are kept. `default` is always offered.
- The icon hole is AimBorder's, and only while this widget has successfully published a marker and the pointer is near it.
- GNOME and a bare X11 session cannot show AimBorder's overlay. That limit is AimBorder's, and this panel cannot paper over it.

## Uninstall

```bash
omarchy plugin remove io.github.07dcolem.lightgun
```

Removal deletes this plugin's files under `~/.config/omarchy/plugins/io.github.07dcolem.lightgun/` and drops it from the shell. It does not delete `aimborder`, `lightgun-relmouse`, their config, the Linux driver, Wine prefixes, BepInEx, or a game mod. This plugin writes no state file of its own. Marker files belong to AimBorder. Unload asks `aimborder marker clear` for that monitor when `aimborder` is on PATH. If you remove the widget while `aimborder` is not on PATH, those marker files are left in place. Delete them yourself if you no longer want them, or run `aimborder marker clear --monitor NAME` later.

Stop the driver and input mode before you remove the companions, if you still want them stopped: Driver Stop, and Off, in this panel, or `aimborder driver stop` and `lightgun-relmouse stop` from a terminal. Removing the widget does not do that.

## Development

From a checkout of this repository, for example `/home/you/src/omarchy-lightgun`:

```bash
omarchy plugin validate /home/you/src/omarchy-lightgun
./tests/run
```

`omarchy plugin validate` checks the manifest and the entry point. `./tests/run` checks the manifest, refuses symlinks, refuses unexpected executables, runs the unit tests, and runs `omarchy plugin validate` when `omarchy` is installed. The tests do not start the driver, the daemon, or a game.

Version 0.4.2 is the widget version in `manifest.json`.

## Example setup: THE HOUSE OF THE DEAD 2: Remake

This is the one game in the tested run: the Windows build of THE HOUSE OF THE DEAD 2: Remake, with Hyprland 0.57, Omarchy 4.6, GE-Proton11-5, the Linux driver from Sinden V2.05, and firmware 2.1. Other games were not part of that run.

[HOTD2 2P Lightgun](https://github.com/07dcolem/hotd2-remake-2p-lightgun) is the authoritative source for this game's setup, including menus, the cursor, and the assignment screen. Follow that repository. The mod does not start AimBorder, lightgun-relmouse, or this panel. This panel does not read the mod's config. This repository does not contain the game, BepInEx, or the mod DLL.

House of the Dead Remake is a different game. Its arcade-style notes are on the [Sinden wiki page for that title](https://www.sindenwiki.org/wiki/The_House_of_the_Dead_Remake). Do not mix that title's files, or files from [DemulShooter](https://github.com/argonlefou/DemulShooter), into the House of the Dead 2 Remake folder.

Use [One player](#one-player) or [Two players](#two-players) for the border, the driver, XWayland, `GrabPointer`, and `GrabFullscreen`. Run this game on XWayland with GE-Proton11-5, from Heroic or Steam, and leave Proton's native Wayland driver off.

**One player.** Install BepInEx 5, the Unity Mono Windows x64 build, into the game directory the way BepInEx describes. Install HOTD2 2P Lightgun and leave `Mode` at `Auto` or set `OnePlayerMouse`. With one gun and 1P Mouse, Player 1 reads the cursor. [Disc0-LightgunMad's HOTD2 Remake Lightgun Fix](https://github.com/Disc0-LightgunMad/HOTD2-Remake-Lightgun-Fix) is a different author's plugin that aims from the pointer instead. Use one of those mods, not both, and follow that author's own page. This repository does not copy their files. So Unity loads BepInEx's `winhttp` proxy, set `WINEDLLOVERRIDES=winhttp=n,b` (native, then builtin). On Steam the same setting is a launch option: `WINEDLLOVERRIDES="winhttp=n,b" %command%`. BepInEx documents it in [Running under Proton/Wine](https://docs.bepinex.dev/articles/advanced/proton_wine.html). The panel does not set it.

**Two players.** In `LightgunMono.exe.config`, set `OffscreenReload=1` and `OffscreenReloadP2=1`. An off-screen pull is reported as a right click. lightgun-relmouse maps that right click to the gamepad's east button (B), which this game uses as reload. Choose 2P Gamepads. Do not also run 1P Mouse. Under Proton the virtual pad names are often replaced by `Xbox Controller`. The mod still pairs slot 0 and slot 1. Leave `Mode` at `Auto` or set `TwoPlayerGamepad`. Leave `MenuGuard` and `AutoAssignGamepads` at their defaults unless you have a reason to change them. Launch after both gun lines say active. Player 2 never takes the mouse. If a gamepad is present and you still want Player 1 on the cursor only, that is the mod's `OnePlayerMouse` mode, and you would use 1P Mouse here instead of 2P Gamepads.

## Related projects

- [AimBorder](https://github.com/07dcolem/aimborder) draws the border, writes the marker files, and controls the Linux driver from Sinden. This widget calls it. It does not embed it.
- [lightgun-relmouse](https://github.com/07dcolem/lightgun-relmouse) is the input-mode helper. This widget runs `status --json`, `mode relmouse`, `mode gamepad2p`, and `stop`.
- [HOTD2 2P Lightgun](https://github.com/07dcolem/hotd2-remake-2p-lightgun) is the BepInEx 5 mod for two-player aiming in THE HOUSE OF THE DEAD 2: Remake. It is not part of this repository and does not talk to this panel. Its README is the authoritative setup for that game. See [Example setup: THE HOUSE OF THE DEAD 2: Remake](#example-setup-the-house-of-the-dead-2-remake).
- [DemulShooter](https://github.com/argonlefou/DemulShooter) by argonlefou is a separate project for arcade emulators that need several guns. Follow that author. Do not mix those files into a game folder.

## Trademarks

This plugin is for use with the Sinden Lightgun and with the Linux driver you install from Sinden. It is not affiliated with, endorsed by, or sponsored by Sinden Technology Ltd. Sinden and Sinden Lightgun are trademarks of their owner.

THE HOUSE OF THE DEAD 2: Remake and House of the Dead Remake are mentioned so you can find a setup that matches those games. This project is not affiliated with, endorsed by, or sponsored by SEGA or MegaPixel Studio. Those names are trademarks of their owners.

All other trademarks belong to their respective owners. That includes Valve, Proton, GE-Proton, Wine, Hyprland, Omarchy, GOG, Heroic, and BepInEx.

Driver downloads and the vendor's own setup notes stay on the vendor's sites: [sindenlightgun.com](https://sindenlightgun.com/), the [driver page](https://sindenlightgun.com/drivers/), and the [Sinden wiki](https://www.sindenwiki.org/wiki/Main_Page). This repository does not bundle Sinden software, firmware, drivers, logos, artwork, or copied documentation, and it does not bundle game files.

Mod authors are credited by link only. [Disc0-LightgunMad](https://github.com/Disc0-LightgunMad/HOTD2-Remake-Lightgun-Fix), [argonlefou](https://github.com/argonlefou/DemulShooter), [BepInEx](https://github.com/BepInEx/BepInEx), and [HOTD2 2P Lightgun](https://github.com/07dcolem/hotd2-remake-2p-lightgun) publish their own work.

## Support

Report bugs at <https://github.com/07dcolem/omarchy-lightgun/issues>.

## License

[MIT](LICENSE). Copyright (c) 2026 Dylan Coleman.
