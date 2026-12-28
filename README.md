# Lightgun

A Sinden Lightgun on Linux reports where it is pointing as an absolute mouse. On Wayland, under Hyprland on Omarchy, that absolute pointer is enough for RetroArch and MAME. It is not enough for many games in Wine, Proton, or GE-Proton. Those games run through XWayland, often from Heroic or Steam, and read raw input. Unity games are a common case, including House of the Dead Remake and House of the Dead 2 Remake. winex11 feeds Windows raw input from relative motion. An absolute evdev pointer moves the desktop cursor and leaves the in-game crosshair still. A virtual relative device, the sort of pointer Linux creates with uinput, is what that raw-input path will follow. The gun camera also needs a bright border on the panel. Fullscreen games hide a border drawn by a normal window.

Lightgun is the Omarchy 4 bar widget for that setup. It does not draw the border, grab the pointer, or ship a driver. It calls two optional programs: `aimborder` for the border and the lightgun driver, and `lightgun-relmouse` for relative mouse mode.

This plugin was formerly `omarchy-aimborder` (`io.github.07dcolem.aimborder`). It was renamed to `omarchy-lightgun` (`io.github.07dcolem.lightgun`) in 0.3.0 so one bar icon can control both AimBorder and `lightgun-relmouse`.

Plugin id: `io.github.07dcolem.lightgun`. Version 0.4.0.

## What the panel controls

Left-click opens or closes the panel. Right-click toggles the AimBorder border. Middle-click cycles the border: off, then 16:9, then 4:3, then off. Escape closes the panel. Up and Down, or k and j, move between rows. Left and Right, or h and l, move within a row. On a width stepper, Left and Right change that width. Enter or Space activates the highlighted control. Tab still switches to the neighboring bar panel. Opening the panel from the keyboard highlights the first control. Opening it from the bar icon waits until the first arrow key. The list scrolls. While more content sits outside the panel, a marker stays on the side, and it hides when everything fits. The last control has a small gap under it, so it stays fully on screen at the bottom. Moving onto that last control also brings the hint under it, and the gap, into view.

The bar icon is a crosshair. An accent stripe is shown when the border is on, when 1P mouse or 2P gamepads is on, or when `aimborder` cannot be run. The icon stays plain while the border is hidden and input mode is off.

**AimBorder.** Turn the border on or off, cycle styles, pick 16:9 or 4:3, apply a preset, apply a profile (`default` restores the base config), toggle auto mode, toggle the outer border, step the primary and outer widths, and reload config. The border itself is drawn by the `aimborder` program.

**Driver.** Start, stop, or calibrate the lightgun driver, turn on auto-start with games, and toggle driver recoil when that build reports it. When AimBorder reports player 2 recoil (`recoil_p2`), the panel shows **P1 Recoil** and **P2 Recoil** side by side. P1 calls `aimborder driver recoil on|off`. P2 calls `aimborder driver recoil-p2 on|off`. When that build reports only player 1 recoil, the panel keeps the single Recoil toggle. The panel does not launch the driver itself and does not send a folder or a command. The driver folder is `[driver] path` in the AimBorder config file.

**Panel icon cutout.** While the border is shown it covers this icon. Each bar instance writes its own rectangle with `aimborder marker set` and removes it with `aimborder marker clear`, one file per monitor, under `$XDG_RUNTIME_DIR/aimborder/markers/`. The AimBorder overlay reads those files and, when the pointer is near the icon, opens a small hole in the border there. Coordinates are global logical pixels. The plugin does not multiply by the output scale, and it does not start the daemon to publish the position. An older `aimborder` that has no `marker` command still toggles the border; the position report fails once and stays quiet. Unloading the widget clears the file for that monitor when `aimborder` can be run.

**Input mode (Wine / Proton).** Three buttons: **Off**, **1P Mouse**, and **2P Gamepads**. Off runs `lightgun-relmouse stop`. 1P Mouse runs `lightgun-relmouse mode relmouse` (one relative mouse for a single gun). 2P Gamepads runs `lightgun-relmouse mode gamepad2p` (two virtual gamepads, one per gun). The active choice is highlighted. Under the buttons, a running mode shows one status line per gun, for example `P1: active (16c0:0f38 -> Lightgun Gamepad P1)` and `P2: waiting (no second gun)`. Stopped, the panel shows one line: Off, because native emulators such as RetroArch and MAME do not need this. The panel does not show the pid, the device path, the target rectangle, the config path, or whether a flat acceleration profile was applied. Those fields are only checked so a bad status document cannot be treated as a command. Names in the status lines are plain text with a length cap.

Every call is an argument array that starts with `/usr/bin/timeout -k 2 5`. There is no shell string. Status and command output is capped at 65536 bytes and shown as plain text.

## Optional dependencies

`aimborder` and `lightgun-relmouse` are both optional. The widget loads with neither, with either, or with both.

- If `aimborder` is missing, the AimBorder and Driver sections show `aimborder is not installed` and a Retry button. Relative mouse mode still works. Marker reports are not sent, so a missing `aimborder` does not print a marker error every time the bar moves.
- If `lightgun-relmouse` is missing, that section shows `lightgun-relmouse is not installed` and a Retry button, and it does not keep polling. Opening the panel does not probe it again. AimBorder and the driver controls still work.
- If both are missing, both notes are shown, each with its own Retry button.

Neither tool is polled on a timer. After `lightgun-relmouse` is missing, only its Retry button probes it again. `aimborder` status is also requested when the panel opens, so installing it and opening the panel picks it up. Marker reports stay off until that status call succeeds. If it is still missing, the note stays and no marker command is run. This plugin does not install either program, the lightgun driver, or any game mod, and it does not change Hyprland, Wine, or shell settings.

A typical install puts the programs at `~/.local/bin/aimborder` and `~/.local/bin/lightgun-relmouse`.

## Install and develop

From a checkout of this repository:

```bash
omarchy plugin add ~/Projects/omarchy-lightgun
omarchy plugin validate ~/Projects/omarchy-lightgun
./tests/run
```

`omarchy plugin validate` checks the manifest and the entry point. `./tests/run` checks the manifest, refuses symlinks, runs the CLI unit tests, and runs `omarchy plugin validate` when `omarchy` is installed.

Remove the widget with:

```bash
omarchy plugin remove io.github.07dcolem.lightgun
```

Removal deletes this plugin's files. It does not delete `aimborder`, `lightgun-relmouse`, their config, the lightgun driver, or Wine prefixes. This plugin writes no state file of its own. Marker files under `$XDG_RUNTIME_DIR/aimborder/markers/` belong to AimBorder. Unload asks `aimborder marker clear` to remove the file for that monitor when `aimborder` is on `PATH`. If `aimborder` is missing, the widget leaves those files alone.

## How the three tools fit together

Three different programs, one job each.

| Tool | Role |
| --- | --- |
| Lightgun driver for the Sinden Lightgun | Tracks the camera against the border and moves a mouse. Install it from the vendor. This plugin can start, stop, and calibrate it only through `aimborder driver`. |
| `aimborder` | Draws the border on the Wayland overlay layer so it stays above fullscreen Wayland and XWayland windows, and talks to that driver. |
| `lightgun-relmouse` | Grabs each lightgun's absolute device. 1P Mouse exposes relative motion for one gun. 2P Gamepads exposes two virtual gamepads. |
| `omarchy-lightgun` | This bar widget. Buttons for the two CLIs above. |

Leave input mode off for emulators that already aim from the absolute cursor (RetroArch, MAME). Choose 1P Mouse for a Wine or Proton game that reads raw input from one gun. Choose 2P Gamepads when two guns should each show up as their own gamepad.

The Driver section shows whether the driver is stopped, running, calibrating, or unavailable. Calibration hides AimBorder's border until it finishes, then restores the border that was showing, including its aspect. If the driver was already running, it is stopped for calibration and started again afterwards. If it was stopped, it stays stopped. Auto-start with games starts the driver when per-game auto-show turns the border on. Closing the game does not stop the driver.

An older `aimborder` that does not report driver status shows a short note and hides the driver buttons. A build that omits recoil, or reports it as null, hides the Recoil toggle and leaves the other driver buttons in place. A build that omits `recoil_p2`, or reports it as null, keeps the single Recoil toggle and hides P2 Recoil. If the driver folder cannot be found, or a command fails, the panel shows that message as plain text. A failed Start, Stop, Calibrate, Auto-start, Recoil, or P2 Recoil command stays on that line until the next command or until the panel is opened again. The following status read still updates the other lines.

### House of the Dead 2: Remake

This is the setup used with Heroic and GE-Proton11-5. Names below are the tools and the game title. Paths are the usual per-user ones, not a specific machine. No account name, serial number, or save data belongs in this example.

1. Install the Linux driver from the vendor's driver page and point AimBorder's `[driver] path` at that folder. Use the panel's Driver buttons, or `aimborder driver`, to start it and calibrate. Turn the border on (16:9 or 4:3 to match the game).
2. Install the game in Heroic and run it with GE-Proton11-5.
3. The game's gameplay crosshair follows relative movement. [Disc0-LightgunMad's HOTD2 Remake Lightgun Fix](https://github.com/Disc0-LightgunMad/HOTD2-Remake-Lightgun-Fix) is a BepInEx plugin that aims from the pointer position instead. Install BepInEx and that mod the way their own pages describe. This repository does not copy their files or their install steps. The usual Wine setting so Unity loads BepInEx's `winhttp` proxy is `WINEDLLOVERRIDES=winhttp=n,b` (native, then builtin). That override does not change the game's license checks.
4. In the Wine prefix, set the X11 driver values `GrabPointer` and `GrabFullscreen` to `N` under `HKCU\Software\Wine\X11 Driver`. That stops the fullscreen game from grabbing the pointer. This plugin does not write the prefix.
5. In this panel, choose 1P Mouse before launching. For two guns, choose 2P Gamepads instead. Leave the mode Off for RetroArch and MAME.
6. Open the panel again if you need to hide the border or stop the driver. Right-click the bar icon toggles the border without opening the panel.

House of the Dead Remake is a different game. Its arcade-style plugin is argonlefou's, described on the [Sinden wiki page for that title](https://www.sindenwiki.org/wiki/The_House_of_the_Dead_Remake). argonlefou's [DemulShooter](https://github.com/argonlefou/DemulShooter) is a separate project. Follow those authors' pages. Do not mix their files into the House of the Dead 2 Remake folder.

## Symptoms and troubleshooting

**"lightgun moves the cursor but the crosshair doesn't move in Proton game."** The desktop pointer is the absolute device from the gun. The game is aiming from raw input, and winex11's raw-motion path uses relative deltas. Choose 1P Mouse so `lightgun-relmouse` is active and has grabbed the gun. With two guns, choose 2P Gamepads and read the per-gun lines: active means that gun is grabbed, waiting means the panel is still looking for it. A game-specific mod that reads the absolute cursor, such as the House of the Dead 2 Remake fix linked above, is the other approach. Use the one that game needs.

**"Sinden mouse stops when game launches."** Two separate causes show up as a frozen gun. The border can be covered, so the camera loses the frame and the driver stops updating the pointer. Turn the AimBorder border on and keep it above the game. Or Wine grabs the pointer when the game goes fullscreen, so later absolute updates never land. Set `GrabPointer` and `GrabFullscreen` to `N` in that prefix, as in the example above.

**"border hidden behind fullscreen game."** A border drawn in an ordinary window sits under a fullscreen client. `aimborder` uses the overlay layer. On Hyprland 0.57 that layer stays above both Wayland and XWayland fullscreen windows. Toggle it from this widget. If the icon itself is covered, the marker file is what tells AimBorder to cut a hole. That hint needs an `aimborder` build with `marker set`.

**"pointer stuck at screen corners in Wine."** Relative motion integrated by the game, or a grabbed pointer, walks into the edge and stays there. Confirm 1P Mouse is the mode that game wants. Leave input mode off when the game already uses the absolute cursor. The `GrabPointer=N` value above is the grab case. `lightgun-relmouse` can also report a target rectangle and whether it applied a flat acceleration profile. This panel does not edit that config. If status shows an error, the `last_error` line is the one to read.

**"raw input ignores absolute mouse."** winex11 turns XInput2 relative motion into Windows raw input. An absolute lightgun does not produce those relative deltas, so raw input has nothing to follow even while the cursor moves. [Wine merge request 7429](https://gitlab.winehq.org/wine/wine/-/merge_requests/7429) proposed teaching winex11 to deliver absolute raw-input events. It was closed without being merged, so current Wine and Proton still need a relative device. [Proton issue 10189](https://github.com/ValveSoftware/Proton/issues/10189) is the related XWayland failure in the same path: raw motion is classified from the master pointer, and when that master follows the absolute slave the relative deltas are submitted as absolute coordinates. The practical result is the same on a lightgun: raw-input aim does not track the gun. 1P Mouse is the workaround this widget can turn on. 2P Gamepads is the same idea for two guns. Neither is a patch to Wine.

## FAQ

**Do I need both programs?** No. Install `aimborder` if you want the border and driver buttons. Install `lightgun-relmouse` if you want 1P Mouse or 2P Gamepads. The panel shows a note for whichever one is absent.

**Does this install the driver or a game mod?** No. Driver software comes from the vendor page linked below. Mods stay on their authors' pages. This repository does not vendor those files.

**Does the widget edit Hyprland, Wine, or the shell config?** No. The registry values and `WINEDLLOVERRIDES` in the example are things you set in the Wine prefix yourself.

**Why does Retry not run on its own?** A missing program would fail on every timer tick. Each section probes once, then waits for its own Retry button.

**Which click does what?** Left-click is the panel. Right-click toggles the border. Middle-click cycles off, 16:9, 4:3, off. Those clicks still call `aimborder`. If that program is missing, the panel note is the result, and relative mouse mode is unchanged.

**Where do marker files go?** `$XDG_RUNTIME_DIR/aimborder/markers/`, written by `aimborder marker`, not by this plugin directly.

## Compatibility

Tested together: Hyprland 0.57, Omarchy 4.6, GE-Proton11-5, Sinden Lightgun Linux driver V2.05, and firmware 2.1.

| Piece | This setup | Elsewhere |
| --- | --- | --- |
| Hyprland | 0.57, tested | Untested |
| Omarchy | 4.6, tested | Untested |
| GE-Proton | GE-Proton11-5, tested | Untested |
| Sinden Lightgun Linux driver | V2.05, tested | Untested |
| Lightgun firmware | 2.1, tested | Untested |

Other compositors, Proton builds, driver versions, and guns were not part of that run. Treat them as untested.

## Related projects

- `aimborder` draws the border, writes the marker files, and controls the driver. This widget calls it. It does not embed it.
- `lightgun-relmouse` is the input-mode helper. This widget runs `status --json`, `mode relmouse`, `mode gamepad2p`, and `stop`.
- `omarchy-lightgun` is this plugin (`io.github.07dcolem.lightgun`), formerly `omarchy-aimborder` (`io.github.07dcolem.aimborder`).

## Legal and trademarks

Nominative use only: this plugin is for the Sinden Lightgun and works with the Linux driver you install from the vendor. It is not affiliated with, endorsed by, or sponsored by Sinden Technology Ltd. Sinden and Sinden Lightgun are trademarks of their owner.

All other trademarks belong to their respective owners. That includes SEGA, MegaPixel Studio, Valve, Proton, GOG, and Heroic.

Official driver downloads and setup notes stay on the vendor's sites: [sindenlightgun.com](https://sindenlightgun.com/), the [driver page](https://sindenlightgun.com/drivers/), and the [Sinden wiki](https://www.sindenwiki.org/wiki/Main_Page). This repository does not bundle Sinden software, artwork, or copied documentation.

Mod authors are credited by link only. [Disc0-LightgunMad](https://github.com/Disc0-LightgunMad/HOTD2-Remake-Lightgun-Fix), [argonlefou](https://github.com/argonlefou/DemulShooter), and [BepInEx](https://github.com/BepInEx/BepInEx) publish their own work. Nothing in this plugin bypasses DRM or a game's license checks. Examples use sample names such as "Sample Gun" and ordinary home-directory paths.
