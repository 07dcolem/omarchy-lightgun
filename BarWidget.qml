import QtQuick
import Quickshell
import Quickshell.Io
import qs.Ui
import qs.Commons
import qs.Commons as Commons
import "AimBorderCli.js" as AimCli
import "AimBorderMarker.js" as AimMarker
import "RelMouseCli.js" as RelCli

BarWidget {
    id: root

    readonly property int streamCap: 65536

    property bool unloaded: false
    property bool missingBinary: false
    property bool statusReady: false
    property bool borderVisible: false
    property bool daemonRunning: false
    property string aspectLabel: "16:9"
    property string presetName: ""
    property string profileName: ""
    property string monitorName: "focused"
    property bool autoEnabled: false
    property bool autoMatched: false
    property bool outerEnabled: true
    property real primaryWidth: 2
    property real outerWidth: 3
    property var presetNames: []
    property var profileNames: []
    property string statusError: ""
    // Kept across the status refresh that follows a failed driver command.
    property bool holdDriverError: false
    property bool callIsDriver: false
    property bool driverSupported: false
    property string driverLine: "Waiting for AimBorder status."
    property string driverMessage: ""
    property bool driverAutostart: false
    property bool driverRecoilSupported: false
    property bool driverRecoil: false
    property bool driverRecoilP2Supported: false
    property bool driverRecoilP2: false

    // lightgun-relmouse is optional and independent of aimborder.
    // relMissing stops further probes until Retry. There is no timer.
    property bool relMissing: false
    property bool relReady: false
    property bool relRunning: false
    property string relState: ""
    property bool relGrabbed: false
    property string relDeviceName: ""
    property string relMode: ""
    property string relGunLine1: ""
    property string relGunLine2: ""
    property string relLine: "Waiting for lightgun-relmouse status."
    property string relError: ""
    readonly property bool relEngaged: relRunning === true || relState === "active" || relState === "starting" || relState === "waiting"
    property var relQueue: []
    property bool relWantStatus: false
    property string relKind: ""
    property string relOutBuf: ""
    property string relErrBuf: ""
    property bool relCapped: false
    property bool relExitHandled: true
    property int relSerial: 0
    property int relSettled: 0

    // Icon position for the overlay hint. Kept off the status command queue
    // so a missing marker subcommand cannot mark aimborder as missing.
    readonly property var markerWindow: button.QsWindow ? button.QsWindow.window : null
    readonly property string markerGeometryKey: AimMarker.rectKey(currentMarkerRect())
    property int shellPid: 0
    property string markerOp: ""
    property string markerOpMonitor: ""
    property string markerOpKey: ""
    property int markerSerial: 0
    property int markerSettled: 0
    property var markerQueuedArgv: []
    property string markerQueuedOp: ""
    property string markerQueuedMonitor: ""
    property string markerQueuedKey: ""
    property string reportedMonitor: ""
    property string reportedKey: ""
    property string attemptedKey: ""
    property bool markerClearAfter: false

    onMarkerGeometryKeyChanged: scheduleMarker()

    property var commandQueue: []
    property bool wantStatus: false
    property string currentKind: ""
    property string outBuf: ""
    property string errBuf: ""
    property bool streamCapped: false
    property bool exitHandled: true
    property int callSerial: 0
    property int settledSerial: 0
    property string pendingPanel: ""

    readonly property bool opened: panelLoader.item !== null && panelLoader.item.opened
    readonly property bool popoutSwitchClosing: panelLoader.item !== null && panelLoader.item.popoutSwitchClosing

    // Nerd Font nf-md-crosshairs_gps. One private-use code point, so
    // WidgetButton draws it in the bar icon slot.
    readonly property string crosshairGlyph: "\u{F01A4}"
    readonly property string buttonLabel: crosshairGlyph

    readonly property bool showAttention: missingBinary || borderVisible || relMode === "relmouse" || relMode === "gamepad2p" || relState === "active"

    readonly property string tooltipMessage: {
        if (missingBinary && relMissing)
            return "Lightgun. aimborder and lightgun-relmouse are not on PATH. Left-click opens settings."
        if (missingBinary)
            return "AimBorder is not on PATH. Left-click opens settings."
        if (!statusReady && !relReady)
            return "Lightgun. Left-click opens settings."
        var borderBit = !statusReady ? "AimBorder status pending." : borderVisible ? ("Border on (" + aspectLabel + ").") : "Border off."
        var relBit = "Input mode status pending."
        if (relMissing)
            relBit = "Input mode tool is not on PATH."
        else if (relMode === "gamepad2p")
            relBit = "2P gamepads on."
        else if (relMode === "relmouse" || relState === "active")
            relBit = "1P mouse on."
        else if (relState === "waiting")
            relBit = "Input mode waiting for a device."
        else if (relState === "starting")
            relBit = "Input mode starting."
        else if (relState === "error")
            relBit = "Input mode error."
        else if (relReady)
            relBit = "Input mode off."
        return borderBit + " " + relBit + " Left-click settings, right-click toggles the border, middle-click cycles the border."
    }

    readonly property string summaryLine: {
        if (!statusReady)
            return "Waiting for AimBorder status."
        var presetBit = presetName === "" ? "Preset none" : ("Preset " + presetName)
        var profileBit = profileName === "" ? "Profile none" : ("Profile " + profileName)
        var autoBit = !autoEnabled ? "Auto off" : (autoMatched ? "Auto-matched yes" : "Auto-matched no")
        return "Aspect " + aspectLabel
                + " · " + presetBit
                + " · " + profileBit
                + " · Monitor " + monitorName
                + " · " + autoBit
    }

    // Host summon and Tab between panels call open(). That path highlights
    // the first control. The bar icon uses togglePanel() and waits for a key.
    function open() {
        showPanel("keyboard")
    }

    function close() {
        if (panelLoader.item)
            panelLoader.item.close()
    }

    function togglePanel() {
        showPanel("toggle")
    }

    function closeForPopoutSwitch() {
        if (panelLoader.item)
            panelLoader.item.closeForPopoutSwitch()
    }

    function showPanel(action) {
        if (panelLoader.item) {
            if (action === "keyboard")
                panelLoader.item.openFromKeyboard()
            else if (action === "toggle")
                panelLoader.item.toggle()
            return
        }
        pendingPanel = action
        panelLoader.active = true
    }

    function refreshStatus() {
        if (unloaded)
            return
        wantStatus = true
        pump()
    }

    function retryStatus() {
        if (unloaded)
            return
        missingBinary = false
        holdDriverError = false
        statusError = ""
        attemptedKey = ""
        refreshStatus()
        scheduleMarker()
    }

    function dismissHeldDriverError() {
        var next = AimCli.dismissHeldDriverError(holdDriverError, statusError)
        holdDriverError = next.holdDriverError
        statusError = next.statusError
    }

    function toggleBorder() {
        runCommand(AimCli.buildArgv("toggle"))
    }

    function cycleBorder() {
        runCommand(AimCli.buildArgv("cycle"))
    }

    function reloadConfig() {
        runCommand(AimCli.buildArgv("reload"))
    }

    function applyPreset(name) {
        runCommand(AimCli.buildArgv("preset", { name: name }))
    }

    function applyProfile(name) {
        runCommand(AimCli.buildArgv("profile", { name: name }))
    }

    function setAspect(value) {
        runCommand(AimCli.buildArgv("set", { key: "aspect", value: value }))
    }

    function setAuto(on) {
        runCommand(AimCli.buildArgv("set", { key: "auto", value: on === true }))
    }

    function setOuter(on) {
        runCommand(AimCli.buildArgv("set", { key: "outer-enabled", value: on === true }))
    }

    function startDriver() {
        runCommand(AimCli.buildArgv("driver", { op: "start" }))
    }

    function stopDriver() {
        runCommand(AimCli.buildArgv("driver", { op: "stop" }))
    }

    function calibrateDriver() {
        runCommand(AimCli.buildArgv("driver", { op: "calibrate" }))
    }

    function setDriverAutostart(on) {
        runCommand(AimCli.buildArgv("driver", {
            op: "autostart",
            state: on === true ? "on" : "off"
        }))
    }

    function setDriverRecoil(enabled) {
        runCommand(AimCli.driverRecoilArgv(["driver", "recoil", enabled ? "on" : "off"]))
    }

    function setDriverRecoilP2(enabled) {
        runCommand(AimCli.driverRecoilP2Argv(["driver", "recoil-p2", enabled ? "on" : "off"]))
    }

    function requestRelStatus(reason) {
        if (unloaded)
            return
        if (!RelCli.shouldProbe(relMissing, reason))
            return
        relWantStatus = true
        pumpRel()
    }

    function retryRelMouse() {
        if (unloaded || !RelCli.shouldProbe(true, "retry"))
            return
        relMissing = false
        relError = ""
        relWantStatus = true
        pumpRel()
    }

    function enqueueRel(action) {
        if (unloaded || relMissing)
            return
        var argv = RelCli.buildArgv(action)
        if (!RelCli.acceptedArgv(argv))
            return
        var next = relQueue.slice()
        next.push(argv)
        relQueue = next
        pumpRel()
    }

    function toggleRelMouse() {
        enqueueRel("toggle")
    }

    function startRelmouseMode() {
        enqueueRel("mode-relmouse")
    }

    function startGamepad2pMode() {
        enqueueRel("mode-gamepad2p")
    }

    function stopRelMode() {
        enqueueRel("stop")
    }

    function pumpRel() {
        if (unloaded || relProc.running || relKind !== "")
            return
        if (relQueue.length > 0) {
            if (relMissing) {
                relQueue = []
                return
            }
            var nextQueue = relQueue.slice()
            var argv = nextQueue.shift()
            relQueue = nextQueue
            beginRel("command", argv)
            return
        }
        if (relWantStatus) {
            relWantStatus = false
            if (relMissing)
                return
            beginRel("status", RelCli.buildArgv("status"))
        }
    }

    function beginRel(kind, argv) {
        if (!RelCli.acceptedArgv(argv))
            return
        relOutBuf = ""
        relErrBuf = ""
        relCapped = false
        relExitHandled = false
        relSerial += 1
        relKind = kind
        relProc.command = argv
        relProc.running = true
    }

    function captureRel(which, line) {
        if (relCapped || typeof line !== "string")
            return
        var current = which === "out" ? relOutBuf : relErrBuf
        var addition = current.length > 0 ? ("\n" + line) : line
        if (current.length + addition.length > streamCap) {
            relCapped = true
            if (which === "out")
                relOutBuf = (current + addition).slice(0, streamCap)
            if (relProc.running && typeof relProc.signal === "function")
                relProc.signal(15)
            return
        }
        if (which === "out")
            relOutBuf = current + addition
        else
            relErrBuf = current + addition
    }

    function finishRel(exitCode, exitStatus) {
        if (relExitHandled)
            return
        relExitHandled = true
        relSettled = relSerial
        var kind = relKind
        var text = relOutBuf
        var errText = relErrBuf
        var capped = relCapped
        relKind = ""
        relOutBuf = ""
        relErrBuf = ""
        relCapped = false
        if (unloaded)
            return

        if (exitCode === 126 || exitCode === 127) {
            markRelMissing()
            return
        }
        var parsedOk = false
        var parsedStatus = null
        if ((kind === "status" || kind === "command") && exitCode === 0 && !capped) {
            var parsed = RelCli.parseStatusJson(text)
            parsedOk = parsed.ok === true
            if (parsedOk)
                parsedStatus = parsed.status
        }
        var settled = RelCli.settleStatusError({
            kind: kind,
            exitCode: exitCode,
            exitStatus: exitStatus,
            capped: capped,
            parsedOk: parsedOk,
            errText: errText
        })
        relError = settled.statusError
        if (settled.applyStatus && parsedStatus)
            applyRelStatus(parsedStatus)
        if (kind === "command" && !relMissing && RelCli.shouldProbe(relMissing, "command-done"))
            relWantStatus = true
        pumpRel()
    }

    function markRelMissing() {
        relMissing = true
        relReady = false
        relRunning = false
        relState = ""
        relGrabbed = false
        relDeviceName = ""
        relMode = ""
        relGunLine1 = ""
        relGunLine2 = ""
        relLine = "lightgun-relmouse is not installed"
        relError = ""
        relQueue = []
        relWantStatus = false
    }

    function applyRelStatus(status) {
        relMissing = false
        relReady = true
        relRunning = status.running === true
        relState = typeof status.state === "string" ? status.state : ""
        relGrabbed = status.grabbed === true
        relDeviceName = typeof status.device_name === "string" ? status.device_name : ""
        var mode = status.mode === "relmouse" || status.mode === "gamepad2p" ? status.mode : ""
        if (mode === "" && RelCli.isEngaged(status))
            mode = "relmouse"
        relMode = mode
        var lines = RelCli.inputStatusLines(status)
        relGunLine1 = lines.length > 0 && typeof lines[0] === "string" ? lines[0] : ""
        relGunLine2 = lines.length > 1 && typeof lines[1] === "string" ? lines[1] : ""
        relLine = RelCli.statusLine(status)
    }

    function stopRelProc() {
        relQueue = []
        relWantStatus = false
        if (relProc.running) {
            if (typeof relProc.signal === "function")
                relProc.signal(15)
            relProc.running = false
        }
    }

    function stepWidth(which, delta) {
        var current = which === "primary" ? primaryWidth : which === "outer" ? outerWidth : NaN
        var next = AimCli.clampWidth(which, current + delta)
        if (next === null || next === current)
            return
        var key = which === "primary" ? "primary-width" : which === "outer" ? "outer-width" : ""
        runCommand(AimCli.buildArgv("set", { key: key, value: next }))
    }

    function cycleAspectMode() {
        if (missingBinary || unloaded)
            return
        if (!statusReady || !borderVisible) {
            runCommand(AimCli.buildArgv("set", { key: "aspect", value: "16:9" }))
            runCommand(AimCli.buildArgv("show"))
            return
        }
        if (aspectLabel === "16:9") {
            runCommand(AimCli.buildArgv("set", { key: "aspect", value: "4:3" }))
            return
        }
        runCommand(AimCli.buildArgv("hide"))
    }

    function argvSafe(argv) {
        if (!argv || argv.length < 6)
            return false
        var i
        for (i = 0; i < argv.length; i++) {
            if (typeof argv[i] !== "string")
                return false
            if (argv[i].length < 1 || argv[i].indexOf("\n") !== -1 || argv[i].indexOf("\r") !== -1)
                return false
            if (argv[i].indexOf("\0") !== -1 || argv[i].indexOf(" ") !== -1)
                return false
        }
        return argv[0] === "/usr/bin/timeout"
                && argv[1] === "-k"
                && argv[2] === "2"
                && argv[3] === "5"
                && argv[4] === "aimborder"
    }

    function runCommand(argv) {
        if (unloaded || missingBinary || !argvSafe(argv))
            return
        var next = commandQueue.slice()
        next.push(argv)
        commandQueue = next
        pump()
    }

    function pump() {
        if (unloaded || cliProc.running || currentKind !== "")
            return
        if (commandQueue.length > 0) {
            if (missingBinary) {
                commandQueue = []
                return
            }
            var nextQueue = commandQueue.slice()
            var argv = nextQueue.shift()
            commandQueue = nextQueue
            beginCall("command", argv)
            return
        }
        if (wantStatus) {
            wantStatus = false
            beginCall("status", AimCli.buildArgv("status"))
        }
    }

    function beginCall(kind, argv) {
        if (!argvSafe(argv))
            return
        outBuf = ""
        errBuf = ""
        streamCapped = false
        exitHandled = false
        callSerial += 1
        currentKind = kind
        callIsDriver = kind === "command" && argv.length > 5 && argv[5] === "driver"
        cliProc.command = argv
        cliProc.running = true
    }

    function capture(which, line) {
        if (streamCapped || typeof line !== "string")
            return
        var current = which === "out" ? outBuf : errBuf
        var addition = current.length > 0 ? ("\n" + line) : line
        if (current.length + addition.length > streamCap) {
            streamCapped = true
            if (which === "out")
                outBuf = (current + addition).slice(0, streamCap)
            if (cliProc.running && typeof cliProc.signal === "function")
                cliProc.signal(15)
            return
        }
        if (which === "out")
            outBuf = current + addition
        else
            errBuf = current + addition
    }

    function finishCall(exitCode, exitStatus) {
        if (exitHandled)
            return
        exitHandled = true
        settledSerial = callSerial
        var kind = currentKind
        var text = outBuf
        var errText = errBuf
        var capped = streamCapped
        var driverCommand = callIsDriver
        currentKind = ""
        outBuf = ""
        errBuf = ""
        streamCapped = false
        callIsDriver = false
        if (unloaded)
            return

        if (exitCode === 127) {
            markMissing()
            return
        }
        var parsedOk = false
        var parsedStatus = null
        if (kind === "status" && exitCode === 0 && !capped) {
            var parsed = AimCli.parseStatusJson(text)
            parsedOk = parsed.ok === true
            if (parsedOk)
                parsedStatus = parsed.status
        }
        var settled = AimCli.settleStatusError({
            kind: kind,
            exitCode: exitCode,
            exitStatus: exitStatus,
            capped: capped,
            parsedOk: parsedOk,
            errText: errText,
            driverCommand: driverCommand,
            holdDriverError: holdDriverError,
            statusError: statusError
        })
        holdDriverError = settled.holdDriverError
        statusError = settled.statusError
        if (settled.applyStatus && parsedStatus)
            applyStatus(parsedStatus)

        if (kind === "command" && !missingBinary)
            wantStatus = commandQueue.length === 0 || wantStatus
        pump()
    }

    function markMissing() {
        missingBinary = true
        statusReady = false
        borderVisible = false
        commandQueue = []
        wantStatus = false
        holdDriverError = false
        statusError = ""
        markerDelay.stop()
        markerQueuedArgv = []
        markerQueuedOp = ""
        markerQueuedMonitor = ""
        markerQueuedKey = ""
    }

    function applyStatus(status) {
        missingBinary = false
        statusReady = true
        daemonRunning = status.running === true
        borderVisible = status.visible === true
        aspectLabel = status.aspect === "4:3" ? "4:3" : "16:9"
        presetName = status.preset === null ? "" : status.preset
        profileName = status.profile === null ? "" : status.profile
        monitorName = status.monitor
        autoEnabled = status.auto_enabled === true
        autoMatched = status.auto_matched === true
        outerEnabled = status.outer_enabled === true
        primaryWidth = status.primary_width
        outerWidth = status.outer_width
        presetNames = status.presets
        profileNames = status.profiles
        var driver = AimCli.driverView(status)
        driverSupported = driver.supported === true
        driverLine = driver.line
        driverMessage = driver.message
        driverAutostart = driver.autostart === true
        driverRecoilSupported = driver.recoilSupported === true
        driverRecoil = driver.recoil === true
        driverRecoilP2Supported = driver.recoilP2Supported === true
        driverRecoilP2 = driver.recoilP2 === true
        scheduleMarker()
    }

    function stopCli() {
        unloaded = true
        commandQueue = []
        wantStatus = false
        pendingPanel = ""
        if (cliProc.running) {
            if (typeof cliProc.signal === "function")
                cliProc.signal(15)
            cliProc.running = false
        }
        stopRelProc()
        requestMarkerClear()
    }

    function currentMarkerRect() {
        var transform = markerWatcher.transform
        var win = markerWindow
        var edge = root.bar && root.bar.position ? String(root.bar.position) : ""
        var screen = win && win.screen ? win.screen : null
        var screenName = screen && screen.name !== undefined ? String(screen.name) : ""
        var screenX = screen ? screen.x : 0
        var screenY = screen ? screen.y : 0
        var screenW = screen ? screen.width : 0
        var screenH = screen ? screen.height : 0
        var winW = win ? win.width : 0
        var winH = win ? win.height : 0
        var iconW = button.width
        var iconH = button.height
        var point = win && win.contentItem ? button.mapToItem(win.contentItem, 0, 0) : null
        if (!screen || !point || transform === undefined)
            return null
        return AimMarker.globalRect({
            name: screenName,
            x: screenX,
            y: screenY,
            width: screenW,
            height: screenH
        }, {
            x: point.x,
            y: point.y
        }, {
            width: iconW,
            height: iconH
        }, edge, {
            width: winW,
            height: winH
        })
    }

    function scheduleMarker() {
        if (unloaded || markerGeometryKey === "" || !AimCli.shouldPublishMarker(missingBinary, statusReady))
            return
        markerDelay.restart()
    }

    function flushMarker() {
        if (unloaded || !AimCli.shouldPublishMarker(missingBinary, statusReady))
            return
        if (shellPid <= 1)
            shellPid = AimMarker.parsePid(selfStatus.text())
        if (shellPid <= 1)
            return
        var rect = currentMarkerRect()
        if (!rect)
            return
        var key = AimMarker.rectKey(rect)
        if (key === "" || key === attemptedKey)
            return
        var argv = AimMarker.markerArgv("set", rect, shellPid)
        if (!argvSafe(argv))
            return
        if (markerProc.running) {
            markerQueuedArgv = argv
            markerQueuedOp = "set"
            markerQueuedMonitor = rect.monitor
            markerQueuedKey = key
            return
        }
        if (reportedMonitor !== "" && reportedMonitor !== rect.monitor) {
            var clearArgv = AimMarker.markerArgv("clear", reportedMonitor, 0)
            if (!argvSafe(clearArgv))
                return
            markerQueuedArgv = argv
            markerQueuedOp = "set"
            markerQueuedMonitor = rect.monitor
            markerQueuedKey = key
            startMarker("clear", reportedMonitor, "", clearArgv)
            return
        }
        startMarker("set", rect.monitor, key, argv)
    }

    function startMarker(op, monitor, key, argv) {
        if ((unloaded && op !== "clear") || !argvSafe(argv))
            return
        if (markerProc.running) {
            markerQueuedArgv = argv
            markerQueuedOp = op
            markerQueuedMonitor = monitor
            markerQueuedKey = key
            return
        }
        markerOp = op
        markerOpMonitor = monitor
        markerOpKey = key
        markerSerial += 1
        if (op === "set")
            attemptedKey = key
        markerProc.command = argv.slice()
        markerProc.running = true
    }

    function finishMarker(exitCode, exitStatus) {
        if (markerOp === "" || markerSettled === markerSerial)
            return
        markerSettled = markerSerial
        var op = markerOp
        var monitor = markerOpMonitor
        var key = markerOpKey
        markerOp = ""
        markerOpMonitor = ""
        markerOpKey = ""
        if (exitCode === 0 && exitStatus === 0 && op === "set") {
            reportedMonitor = monitor
            reportedKey = key
        } else if (exitCode === 0 && exitStatus === 0 && op === "clear" && monitor === reportedMonitor) {
            reportedMonitor = ""
            reportedKey = ""
        }
        if (markerClearAfter || unloaded || missingBinary) {
            markerQueuedArgv = []
            markerQueuedOp = ""
            markerQueuedMonitor = ""
            markerQueuedKey = ""
            if (missingBinary) {
                markerClearAfter = false
                return
            }
            markerClearAfter = false
            if (op !== "clear" && reportedMonitor !== "") {
                var clearArgv = AimMarker.markerArgv("clear", reportedMonitor, 0)
                if (argvSafe(clearArgv))
                    startMarker("clear", reportedMonitor, "", clearArgv)
            }
            return
        }
        if (markerQueuedOp === "")
            return
        var queuedArgv = markerQueuedArgv
        var queuedOp = markerQueuedOp
        var queuedMonitor = markerQueuedMonitor
        var queuedKey = markerQueuedKey
        markerQueuedArgv = []
        markerQueuedOp = ""
        markerQueuedMonitor = ""
        markerQueuedKey = ""
        startMarker(queuedOp, queuedMonitor, queuedKey, queuedArgv)
    }

    function requestMarkerClear() {
        markerDelay.stop()
        markerQueuedArgv = []
        markerQueuedOp = ""
        markerQueuedMonitor = ""
        markerQueuedKey = ""
        if (missingBinary) {
            markerClearAfter = false
            return
        }
        if (markerProc.running) {
            markerClearAfter = true
            return
        }
        if (reportedMonitor === "")
            return
        var clearArgv = AimMarker.markerArgv("clear", reportedMonitor, 0)
        if (argvSafe(clearArgv))
            startMarker("clear", reportedMonitor, "", clearArgv)
    }

    implicitWidth: button.implicitWidth
    implicitHeight: button.implicitHeight

    WidgetButton {
        id: button
        bar: root.bar
        text: root.buttonLabel
        tooltipText: root.tooltipMessage
        onPressed: function(mouseButton) {
            if (mouseButton === Qt.LeftButton)
                root.togglePanel()
            else if (mouseButton === Qt.RightButton)
                root.toggleBorder()
            else if (mouseButton === Qt.MiddleButton)
                root.cycleAspectMode()
        }
    }

    Rectangle {
        anchors.left: button.left
        anchors.top: button.top
        anchors.bottom: button.bottom
        width: 3
        visible: !root.vertical && root.showAttention
        color: Commons.Color.accent
        z: 2
    }

    Rectangle {
        anchors.left: button.left
        anchors.right: button.right
        anchors.bottom: button.bottom
        height: 3
        visible: root.vertical && root.showAttention
        color: Commons.Color.accent
        z: 2
    }

    Loader {
        id: panelLoader
        active: false
        // The card is a KeyboardPanel window. The loader must not paint that
        // item into the bar strip.
        visible: false
        source: "AimBorderPanel.qml"
        onLoaded: {
            if (item === null)
                return
            if (root.pendingPanel === "keyboard")
                item.openFromKeyboard()
            else if (root.pendingPanel === "toggle")
                item.toggle()
            root.pendingPanel = ""
        }
    }

    Binding {
        target: panelLoader.item
        property: "bar"
        value: root.bar
        when: panelLoader.item !== null
    }
    Binding {
        target: panelLoader.item
        property: "settings"
        value: root.settings
        when: panelLoader.item !== null
    }
    Binding {
        target: panelLoader.item
        property: "anchorItem"
        value: button
        when: panelLoader.item !== null
    }
    Binding {
        target: panelLoader.item
        property: "hostWidget"
        value: root
        when: panelLoader.item !== null
    }

    TransformWatcher {
        id: markerWatcher
        a: root.markerWindow ? root.markerWindow.contentItem : null
        b: button
    }

    FileView {
        id: selfStatus
        path: "/proc/self/status"
        blockLoading: true
        blockAllReads: true
        printErrors: false
    }

    Timer {
        id: markerDelay
        interval: 300
        repeat: false
        onTriggered: root.flushMarker()
    }

    Process {
        id: markerProc
        stdout: SplitParser {}
        stderr: SplitParser {}
        onExited: function(exitCode, exitStatus) {
            root.finishMarker(exitCode, exitStatus)
        }
        onRunningChanged: {
            if (markerProc.running || root.markerOp === "")
                return
            var serial = root.markerSerial
            Qt.callLater(function() {
                if (root.markerSettled === serial || root.markerSerial !== serial)
                    return
                if (root.markerOp === "")
                    return
                root.finishMarker(1, 1)
            })
        }
    }

    Process {
        id: relProc
        stdout: SplitParser {
            onRead: function(data) {
                root.captureRel("out", data)
            }
        }
        stderr: SplitParser {
            onRead: function(data) {
                root.captureRel("err", data)
            }
        }
        onExited: function(exitCode, exitStatus) {
            root.finishRel(exitCode, exitStatus)
        }
        onRunningChanged: {
            if (relProc.running || root.relKind === "")
                return
            var serial = root.relSerial
            Qt.callLater(function() {
                if (root.relSettled === serial || root.relSerial !== serial)
                    return
                if (root.relExitHandled || root.relKind === "")
                    return
                root.finishRel(127, 1)
            })
        }
    }

    Process {
        id: cliProc
        stdout: SplitParser {
            onRead: function(data) {
                root.capture("out", data)
            }
        }
        stderr: SplitParser {
            onRead: function(data) {
                root.capture("err", data)
            }
        }
        onExited: function(exitCode, exitStatus) {
            root.finishCall(exitCode, exitStatus)
        }
        onRunningChanged: {
            if (cliProc.running || root.currentKind === "")
                return
            var serial = root.callSerial
            Qt.callLater(function() {
                if (root.settledSerial === serial || root.callSerial !== serial)
                    return
                if (root.exitHandled || root.currentKind === "")
                    return
                root.finishCall(127, 1)
            })
        }
    }

    Component.onCompleted: {
        refreshStatus()
        requestRelStatus("startup")
        scheduleMarker()
    }
    Component.onDestruction: stopCli()
}
