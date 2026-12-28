import QtQuick
import qs.Ui
import qs.Commons
import qs.Commons as Commons
import "PanelNav.js" as PanelNav

Panel {
    id: panel

    property Item anchorItem: null
    property var hostWidget: null

    moduleName: "io.github.07dcolem.lightgun"
    ipcTarget: "io.github.07dcolem.lightgun"
    manageIpc: false

    readonly property bool missing: hostWidget !== null && hostWidget.missingBinary
    readonly property bool relMissing: hostWidget !== null && hostWidget.relMissing
    readonly property bool driverControls: hostWidget !== null && hostWidget.driverSupported === true
    readonly property bool recoilControl: hostWidget !== null && hostWidget.driverRecoilSupported === true
    readonly property bool recoilP2Control: hostWidget !== null && hostWidget.driverRecoilP2Supported === true

    // Keyboard cursor. Mouse-open stays quiet until a navigation key.
    // Keyboard-open (BarWidget.open) sets pendingKeyboardCursor first.
    property bool cursorActive: false
    property bool cursorMoved: false
    property string focusedId: ""
    property var lastFocusRect: ({ x: 0, y: 0, width: 0, height: 0 })
    property bool pendingKeyboardCursor: false
    property bool navReconcileQueued: false
    property bool activateLocked: false

    // Thicker than the 1px selected border, drawn inside the control so the
    // row does not move. The fill is the theme focus token.
    readonly property int focusRingWidth: Math.max(2, Math.min(4, Style.focusBorderWidth))
    readonly property color focusFill: Style.focusFillFor(Commons.Color.popups.text, Commons.Color.accent)

    onMissingChanged: scheduleReconcile()
    onRelMissingChanged: scheduleReconcile()
    onDriverControlsChanged: scheduleReconcile()
    onRecoilControlChanged: scheduleReconcile()
    onRecoilP2ControlChanged: scheduleReconcile()
    onPresetModelChanged: scheduleReconcile()
    onProfileModelChanged: scheduleReconcile()
    onHostWidgetChanged: scheduleReconcile()
    readonly property var presetModel: hostWidget !== null ? hostWidget.presetNames : []
    readonly property var profileModel: {
        var names = ["default"]
        if (hostWidget === null)
            return names
        var extra = hostWidget.profileNames
        var i
        for (i = 0; i < extra.length; i++) {
            if (extra[i] !== "default" && names.indexOf(extra[i]) < 0)
                names.push(extra[i])
        }
        return names
    }

    // The bar identifies a slot by the widget mounted in it, not this nested
    // panel. Tab between popouts has to name that widget.
    function switchPanel(direction) {
        if (bar && typeof bar.switchPanelFrom === "function")
            return bar.switchPanelFrom(hostWidget || panel, direction)
        return false
    }

    function requestClose() {
        close()
    }

    // Summon and Tab between panels call BarWidget.open(), which lands here.
    // A bar-icon toggle calls open() with the flag clear, so no highlight yet.
    function openFromKeyboard() {
        pendingKeyboardCursor = true
        if (opened) {
            placeKeyboardCursor()
            pendingKeyboardCursor = false
            return
        }
        open()
    }

    function clearCursor() {
        cursorActive = false
        cursorMoved = false
        focusedId = ""
        lastFocusRect = { x: 0, y: 0, width: 0, height: 0 }
        activateLocked = false
    }

    function placeKeyboardCursor() {
        if (!opened)
            return
        cursorMoved = false
        // keyGate is an id in this document, not a property of panel.
        keyGate.forceActiveFocus()
        scroller.contentY = 0
        applyNav(PanelNav.beginCursor(collectControls()), true)
        Qt.callLater(function() {
            if (!panel.opened || panel.cursorMoved)
                return
            keyGate.forceActiveFocus()
            scroller.contentY = 0
            panel.applyNav(PanelNav.beginCursor(panel.collectControls()), true)
        })
    }

    function scheduleReconcile() {
        if (!opened || navReconcileQueued)
            return
        navReconcileQueued = true
        Qt.callLater(function() {
            panel.navReconcileQueued = false
            if (!panel.opened)
                return
            Qt.callLater(function() {
                if (!panel.opened)
                    return
                panel.reconcileFocus()
            })
        })
    }

    function reconcileFocus() {
        if (!opened || !cursorActive)
            return
        var controls = collectControls()
        var decision = cursorMoved
                ? PanelNav.retainCursor(controls, focusedId, lastFocusRect, true)
                : PanelNav.beginCursor(controls)
        applyNav(decision, decision.id !== focusedId)
    }

    function handleMove(dx, dy) {
        var controls = collectControls()
        if (!cursorActive) {
            cursorMoved = false
            applyNav(PanelNav.beginCursor(controls), true)
            return
        }
        var decision = PanelNav.moveCursor(controls, focusedId, dx, dy)
        if (decision.adjust === "decrease" || decision.adjust === "increase") {
            cursorMoved = true
            var stepper = findNavItem(decision.id)
            if (!stepper || stepper.navId !== decision.id || stepper.navKind !== "stepper")
                return
            if (decision.adjust === "decrease")
                stepper.decrease()
            else
                stepper.increase()
            rememberRect(stepper)
            revealControl(stepper)
            return
        }
        if (decision.id !== "" && decision.id !== focusedId)
            cursorMoved = true
        applyNav(decision, true)
    }

    function handleActivate(autoRepeat) {
        if (autoRepeat === true || activateLocked || !cursorActive)
            return
        var decision = PanelNav.activationDecision(collectControls(), focusedId, cursorActive, false)
        if (!decision.activate || decision.id !== focusedId)
            return
        var target = findNavItem(decision.id)
        if (!target || target.navId !== focusedId || target.navKind === "stepper")
            return
        activateLocked = true
        target.activated()
        Qt.callLater(function() { panel.activateLocked = false })
    }

    function applyNav(decision, reveal) {
        if (!decision)
            return
        cursorActive = decision.cursorActive === true
        var nextId = ""
        if (cursorActive && typeof decision.id === "string")
            nextId = decision.id
        focusedId = nextId
        if (!cursorActive || nextId === "")
            return
        var item = findNavItem(nextId)
        if (!item)
            return
        rememberRect(item)
        if (reveal !== false)
            revealControl(item)
    }

    function rememberRect(item) {
        var pos = item.mapToItem(column, 0, 0)
        if (!pos || !isFiniteNumber(pos.x) || !isFiniteNumber(pos.y))
            return
        lastFocusRect = { x: pos.x, y: pos.y, width: item.width, height: item.height }
    }

    function isFiniteNumber(value) {
        return typeof value === "number" && isFinite(value)
    }

    // Host chrome stays out of this walk. Only the column this panel draws.
    function withinColumn(item) {
        var cursor = item
        var guard = 0
        while (cursor && guard < 16) {
            if (cursor === column)
                return true
            cursor = cursor.parent
            guard += 1
        }
        return false
    }

    function navEligible(item) {
        if (!item || item.navStop !== true)
            return false
        if (typeof item.navId !== "string" || item.navId === "")
            return false
        if (item.width <= 0 || item.height <= 0)
            return false
        var cursor = item
        var guard = 0
        while (cursor && guard < 16) {
            if (cursor === column)
                return true
            if (cursor.visible === false || cursor.enabled === false)
                return false
            cursor = cursor.parent
            guard += 1
        }
        return false
    }

    function collectControls() {
        var found = []
        walkNav(column, found, 0)
        return found
    }

    function walkNav(item, found, depth) {
        if (!item || depth > 12 || found.length >= 128)
            return
        var kids = item.children
        if (!kids)
            return
        var i
        for (i = 0; i < kids.length; i++) {
            var child = kids[i]
            if (!child || child === scrollRail || !withinColumn(child))
                continue
            if (navEligible(child)) {
                var pos = child.mapToItem(column, 0, 0)
                if (pos && isFiniteNumber(pos.x) && isFiniteNumber(pos.y)) {
                    found.push({
                        id: child.navId,
                        x: pos.x,
                        y: pos.y,
                        width: child.width,
                        height: child.height,
                        visible: true,
                        enabled: true,
                        kind: child.navKind === "stepper" ? "stepper" : "button",
                        order: found.length
                    })
                }
            }
            walkNav(child, found, depth + 1)
        }
    }

    function findNavItem(navId) {
        if (typeof navId !== "string" || navId === "")
            return null
        return findNavIn(column, navId, 0)
    }

    function findNavIn(item, navId, depth) {
        if (!item || depth > 12)
            return null
        var kids = item.children
        if (!kids)
            return null
        var i
        for (i = 0; i < kids.length; i++) {
            var child = kids[i]
            if (!child || child === scrollRail || !withinColumn(child))
                continue
            if (navEligible(child) && child.navId === navId)
                return child
            var nested = findNavIn(child, navId, depth + 1)
            if (nested)
                return nested
        }
        return null
    }

    // KeyboardPanel rounds the card, then sizes the content area to that
    // total minus the insets. The flickable clips. A content height equal
    // to the column leaves the last control on the clip, and a shortfall
    // under one pixel never becomes scrollable. This gap is part of the
    // scroll height, so a fitting panel grows to include it and a capped
    // panel can scroll the last control clear of the edge.
    readonly property real bottomGap: Style.space(8)
    readonly property real scrollBody: column.implicitHeight + bottomGap

    function revealControl(item) {
        if (!item || !scroller.contentItem)
            return
        // The first highlight is the top control. Following that control's
        // own y clips the title. Arrows set cursorMoved, and only then does
        // the view follow the control.
        if (!cursorMoved) {
            scroller.contentY = 0
            return
        }
        var pos = item.mapToItem(scroller.contentItem, 0, 0)
        if (!pos || pos.y === undefined)
            return
        // The last control sits above a hint and the bottom gap. Showing the
        // content end keeps that hint and the gap on screen with the control.
        if (isLastNavControl(item)) {
            scroller.contentY = Math.max(0, scroller.contentHeight - scroller.height)
            return
        }
        var margin = 8
        var top = pos.y - margin
        var bottom = pos.y + item.height + margin
        var viewTop = scroller.contentY
        var viewBottom = viewTop + scroller.height
        if (top < viewTop)
            scroller.contentY = Math.max(0, top)
        else if (bottom > viewBottom) {
            var maxY = Math.max(0, scroller.contentHeight - scroller.height)
            scroller.contentY = Math.min(maxY, Math.max(0, bottom - scroller.height))
        }
    }

    function isLastNavControl(item) {
        if (!item || typeof item.navId !== "string" || item.navId === "")
            return false
        var ordered = PanelNav.readingOrder(collectControls())
        if (ordered.length < 1)
            return false
        return ordered[ordered.length - 1].id === item.navId
    }

    onOpenedChanged: {
        if (opened && hostWidget) {
            hostWidget.dismissHeldDriverError()
            hostWidget.refreshStatus()
            hostWidget.requestRelStatus("panel")
        }
        if (opened) {
            var fromKeyboard = pendingKeyboardCursor
            pendingKeyboardCursor = false
            if (!fromKeyboard)
                clearCursor()
            Qt.callLater(function() {
                if (!panel.opened)
                    return
                keyGate.forceActiveFocus()
                if (fromKeyboard)
                    panel.placeKeyboardCursor()
            })
        } else {
            clearCursor()
            pendingKeyboardCursor = false
        }
    }

    KeyboardPanel {
        id: keyboard
        anchorItem: panel.anchorItem
        owner: panel.hostWidget || panel
        bar: panel.bar
        open: panel.opened
        focusTarget: keyGate
        contentWidth: keyboard.fittedContentWidth(Style.space(360))
        contentHeight: keyboard.fittedContentHeight(Math.min(panel.scrollBody, 640))

        // The catcher stays the ancestor so unhandled keys still bubble to it.
        // Focus sits on keyGate, which sees the key first and can drop a
        // repeated Enter or Space before the catcher would activate again.
        PanelKeyCatcher {
            id: keyCatcher
            anchors.fill: parent
            focus: false
            onCloseRequested: panel.requestClose()
            onTabRequested: function(direction) { panel.switchPanel(direction) }
            onMoveRequested: function(dx, dy) {
                // The catcher reports reading-order forward as +1. A mirrored
                // card's forward runs toward smaller x.
                var visualDx = dx
                if (keyCatcher.LayoutMirroring.enabled)
                    visualDx = -dx
                panel.handleMove(visualDx, dy)
            }
            onActivateRequested: panel.handleActivate(false)

            // Focus only. No pointer handler, so clicks, hover, and the
            // wheel reach the flickable and the controls inside it.
            Item {
                id: keyGate
                anchors.fill: parent
                focus: true
                Keys.priority: Keys.BeforeItem
                Keys.onPressed: function(event) {
                    var activation = event.key === Qt.Key_Return
                            || event.key === Qt.Key_Enter
                            || event.key === Qt.Key_Space
                    if (!activation)
                        return
                    event.accepted = true
                    if (event.isAutoRepeat)
                        return
                    panel.handleActivate(false)
                }

            Flickable {
                id: scroller
                // More than a pixel of overflow, and only once the viewport
                // has a real height. The stock scroll bar fades while idle,
                // so the rail below is what shows that this moves.
                readonly property bool overflows: height > 0 && contentHeight > height + 1
                readonly property real railThickness: Style.space(4)
                readonly property real railReserve: railThickness + Style.space(6)

                anchors.fill: parent
                contentWidth: width
                contentHeight: panel.scrollBody
                clip: true
                boundsBehavior: Flickable.StopAtBounds
                flickableDirection: Flickable.VerticalFlick
                interactive: overflows

                Column {
                    id: column
                    width: scroller.width - (scroller.overflows ? scroller.railReserve : 0)
                    spacing: 8
                    onWidthChanged: panel.scheduleReconcile()
                    onImplicitHeightChanged: panel.scheduleReconcile()

                    Text {
                        width: parent.width
                        text: "Lightgun"
                        textFormat: Text.PlainText
                        color: Commons.Color.popups.text
                        font.pixelSize: 16
                        font.bold: true
                    }

                    Text {
                        width: parent.width
                        text: "AimBorder"
                        textFormat: Text.PlainText
                        color: Commons.Color.popups.text
                        font.pixelSize: 14
                        font.bold: true
                    }

                    Column {
                        width: parent.width
                        spacing: 8
                        visible: panel.missing

                        Text {
                            width: parent.width
                            text: "aimborder is not installed"
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Text {
                            width: parent.width
                            text: "Border and driver controls need aimborder on PATH, for example ~/.local/bin/aimborder. Press Retry after installing it. Relative mouse mode stays available on its own."
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        ActionButton {
                            navId: "retry-aim"
                            label: "Retry"
                            onActivated: {
                                if (panel.hostWidget)
                                    panel.hostWidget.retryStatus()
                            }
                        }
                    }

                    Column {
                        width: parent.width
                        spacing: 8
                        visible: !panel.missing

                        Text {
                            width: parent.width
                            text: panel.hostWidget ? panel.hostWidget.summaryLine : "Waiting for AimBorder status."
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Text {
                            width: parent.width
                            visible: panel.hostWidget !== null && panel.hostWidget.statusError !== ""
                            text: panel.hostWidget ? panel.hostWidget.statusError : ""
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.accent
                            font.pixelSize: 13
                        }

                        Flow {
                            width: parent.width
                            spacing: 6
                            ActionButton {
                                navId: "border-toggle"
                                label: panel.hostWidget !== null && panel.hostWidget.borderVisible ? "Turn off" : "Turn on"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.toggleBorder()
                                }
                            }
                            ActionButton {
                                navId: "cycle"
                                label: "Cycle"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.cycleBorder()
                                }
                            }
                            ActionButton {
                                navId: "reload"
                                label: "Reload config"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.reloadConfig()
                                }
                            }
                        }

                        Text {
                            width: parent.width
                            text: "Driver"
                            textFormat: Text.PlainText
                            color: Commons.Color.popups.text
                            font.pixelSize: 12
                        }
                        Text {
                            width: parent.width
                            text: panel.hostWidget ? panel.hostWidget.driverLine : "Waiting for AimBorder status."
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Text {
                            width: parent.width
                            visible: panel.hostWidget !== null && panel.hostWidget.driverMessage !== ""
                            text: panel.hostWidget ? panel.hostWidget.driverMessage : ""
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Flow {
                            width: parent.width
                            spacing: 6
                            visible: panel.hostWidget !== null && panel.hostWidget.driverSupported
                            ActionButton {
                                navId: "driver-start"
                                label: "Start"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.startDriver()
                                }
                            }
                            ActionButton {
                                navId: "driver-stop"
                                label: "Stop"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.stopDriver()
                                }
                            }
                            ActionButton {
                                navId: "driver-calibrate"
                                label: "Calibrate"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.calibrateDriver()
                                }
                            }
                            ActionButton {
                                navId: "driver-autostart"
                                label: "Auto-start driver with games"
                                selected: panel.hostWidget !== null && panel.hostWidget.driverAutostart
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setDriverAutostart(!(panel.hostWidget.driverAutostart === true))
                                }
                            }
                            ActionButton {
                                navId: "driver-recoil"
                                label: "Recoil"
                                visible: panel.hostWidget !== null && panel.hostWidget.driverRecoilSupported && panel.hostWidget.driverRecoilP2Supported !== true
                                selected: panel.hostWidget !== null && panel.hostWidget.driverRecoil
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setDriverRecoil(!(panel.hostWidget.driverRecoil === true))
                                }
                            }
                        }

                        Flow {
                            width: parent.width
                            spacing: 6
                            visible: panel.hostWidget !== null && panel.hostWidget.driverRecoilP2Supported
                            ActionButton {
                                navId: "driver-recoil-p1"
                                label: "P1 Recoil"
                                visible: panel.hostWidget !== null && panel.hostWidget.driverRecoilSupported
                                selected: panel.hostWidget !== null && panel.hostWidget.driverRecoil
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setDriverRecoil(!(panel.hostWidget.driverRecoil === true))
                                }
                            }
                            ActionButton {
                                navId: "driver-recoil-p2"
                                label: "P2 Recoil"
                                visible: panel.hostWidget !== null && panel.hostWidget.driverRecoilP2Supported
                                selected: panel.hostWidget !== null && panel.hostWidget.driverRecoilP2
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setDriverRecoilP2(!(panel.hostWidget.driverRecoilP2 === true))
                                }
                            }
                        }

                        Text {
                            width: parent.width
                            text: "Aspect"
                            textFormat: Text.PlainText
                            color: Commons.Color.popups.text
                            font.pixelSize: 12
                        }
                        Flow {
                            width: parent.width
                            spacing: 6
                            ActionButton {
                                navId: "aspect-16x9"
                                label: "16:9"
                                selected: panel.hostWidget !== null && panel.hostWidget.aspectLabel === "16:9"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setAspect("16:9")
                                }
                            }
                            ActionButton {
                                navId: "aspect-4x3"
                                label: "4:3"
                                selected: panel.hostWidget !== null && panel.hostWidget.aspectLabel === "4:3"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setAspect("4:3")
                                }
                            }
                        }

                        Text {
                            width: parent.width
                            text: "Presets"
                            textFormat: Text.PlainText
                            color: Commons.Color.popups.text
                            font.pixelSize: 12
                        }
                        Text {
                            width: parent.width
                            visible: panel.presetModel.length === 0
                            text: "No presets reported."
                            textFormat: Text.PlainText
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Flow {
                            width: parent.width
                            spacing: 6
                            visible: panel.presetModel.length > 0
                            Repeater {
                                model: panel.presetModel
                                delegate: ActionButton {
                                    required property var modelData
                                    navId: "preset:" + modelData
                                    label: modelData
                                    selected: panel.hostWidget !== null && panel.hostWidget.presetName === modelData
                                    onActivated: {
                                        if (panel.hostWidget)
                                            panel.hostWidget.applyPreset(modelData)
                                    }
                                }
                            }
                        }

                        Text {
                            width: parent.width
                            text: "Profiles"
                            textFormat: Text.PlainText
                            color: Commons.Color.popups.text
                            font.pixelSize: 12
                        }
                        Flow {
                            width: parent.width
                            spacing: 6
                            Repeater {
                                model: panel.profileModel
                                delegate: ActionButton {
                                    required property var modelData
                                    navId: "profile:" + modelData
                                    label: modelData
                                    selected: panel.hostWidget !== null && (modelData === "default" ? panel.hostWidget.profileName === "" || panel.hostWidget.profileName === "default" : panel.hostWidget.profileName === modelData)
                                    onActivated: {
                                        if (panel.hostWidget)
                                            panel.hostWidget.applyProfile(modelData)
                                    }
                                }
                            }
                        }

                        Flow {
                            width: parent.width
                            spacing: 6
                            ActionButton {
                                navId: "auto"
                                label: panel.hostWidget !== null && panel.hostWidget.autoEnabled ? "Auto off" : "Auto on"
                                selected: panel.hostWidget !== null && panel.hostWidget.autoEnabled
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setAuto(!(panel.hostWidget.autoEnabled === true))
                                }
                            }
                            ActionButton {
                                navId: "outer"
                                label: panel.hostWidget !== null && panel.hostWidget.outerEnabled ? "Outer off" : "Outer on"
                                selected: panel.hostWidget !== null && panel.hostWidget.outerEnabled
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setOuter(!(panel.hostWidget.outerEnabled === true))
                                }
                            }
                        }

                        WidthRow {
                            navId: "width-primary"
                            title: "Primary width"
                            valueText: panel.hostWidget ? panel.hostWidget.primaryWidth.toFixed(1) : "2.0"
                            onDecrease: {
                                if (panel.hostWidget)
                                    panel.hostWidget.stepWidth("primary", -0.5)
                            }
                            onIncrease: {
                                if (panel.hostWidget)
                                    panel.hostWidget.stepWidth("primary", 0.5)
                            }
                        }
                        WidthRow {
                            navId: "width-outer"
                            title: "Outer width"
                            valueText: panel.hostWidget ? panel.hostWidget.outerWidth.toFixed(1) : "3.0"
                            onDecrease: {
                                if (panel.hostWidget)
                                    panel.hostWidget.stepWidth("outer", -0.5)
                            }
                            onIncrease: {
                                if (panel.hostWidget)
                                    panel.hostWidget.stepWidth("outer", 0.5)
                            }
                        }
                    }

                    Text {
                        width: parent.width
                        text: "Input mode (Wine / Proton)"
                        textFormat: Text.PlainText
                        color: Commons.Color.popups.text
                        font.pixelSize: 14
                        font.bold: true
                    }

                    Column {
                        width: parent.width
                        spacing: 8
                        visible: panel.relMissing

                        Text {
                            width: parent.width
                            text: "lightgun-relmouse is not installed"
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Text {
                            width: parent.width
                            text: "1P mouse and 2P gamepads need lightgun-relmouse on PATH. Press Retry after installing it. AimBorder and driver controls stay available on their own."
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        ActionButton {
                            navId: "retry-rel"
                            label: "Retry"
                            onActivated: {
                                if (panel.hostWidget)
                                    panel.hostWidget.retryRelMouse()
                            }
                        }
                    }

                    Column {
                        width: parent.width
                        spacing: 8
                        visible: !panel.relMissing

                        Flow {
                            width: parent.width
                            spacing: 6
                            ActionButton {
                                navId: "mode-off"
                                label: "Off"
                                selected: panel.hostWidget === null || panel.hostWidget.relMode === ""
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.stopRelMode()
                                }
                            }
                            ActionButton {
                                navId: "mode-1p"
                                label: "1P Mouse"
                                selected: panel.hostWidget !== null && panel.hostWidget.relMode === "relmouse"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.startRelmouseMode()
                                }
                            }
                            ActionButton {
                                navId: "mode-2p"
                                label: "2P Gamepads"
                                selected: panel.hostWidget !== null && panel.hostWidget.relMode === "gamepad2p"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.startGamepad2pMode()
                                }
                            }
                        }
                        Text {
                            width: parent.width
                            visible: panel.hostWidget !== null && panel.hostWidget.relGunLine1 !== ""
                            text: panel.hostWidget ? panel.hostWidget.relGunLine1 : ""
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Text {
                            width: parent.width
                            visible: panel.hostWidget !== null && panel.hostWidget.relGunLine2 !== ""
                            text: panel.hostWidget ? panel.hostWidget.relGunLine2 : ""
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Text {
                            width: parent.width
                            visible: panel.hostWidget !== null && panel.hostWidget.relReady !== true && panel.hostWidget.relGunLine1 === "" && panel.hostWidget.relState !== "error"
                            text: "Waiting for lightgun-relmouse status."
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Text {
                            width: parent.width
                            visible: (panel.hostWidget === null || panel.hostWidget.relReady === true) && (panel.hostWidget === null || panel.hostWidget.relGunLine1 === "") && !(panel.hostWidget !== null && panel.hostWidget.relState === "error")
                            text: "Off — native emulators like RetroArch and MAME don't need this"
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 12
                        }
                        Text {
                            width: parent.width
                            visible: panel.hostWidget !== null && panel.hostWidget.relGunLine1 === "" && panel.hostWidget.relState === "error"
                            text: panel.hostWidget ? panel.hostWidget.relLine : ""
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        Text {
                            width: parent.width
                            visible: panel.hostWidget !== null && panel.hostWidget.relError !== ""
                            text: panel.hostWidget ? panel.hostWidget.relError : ""
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.accent
                            font.pixelSize: 13
                        }
                    }
                }
            }

            // Sits in the gutter reserved above. Disabled so clicks and the
            // wheel fall through to the flickable. Stays up while overflowing.
            Item {
                id: scrollRail
                enabled: false
                visible: scroller.overflows
                z: 1
                anchors.top: scroller.top
                anchors.bottom: scroller.bottom
                anchors.right: scroller.right
                width: scroller.railThickness

                readonly property real thumbHeight: !scroller.overflows || height <= 0 || scroller.contentHeight <= 0
                    ? 0
                    : Math.min(height, Math.max(Style.space(16), height * scroller.height / scroller.contentHeight))
                readonly property real thumbTravel: Math.max(0, height - thumbHeight)
                readonly property real thumbY: !scroller.overflows
                    ? 0
                    : thumbTravel * Math.max(0, Math.min(1, scroller.contentY / Math.max(1, scroller.contentHeight - scroller.height)))

                Rectangle {
                    anchors.fill: parent
                    radius: width / 2
                    color: Commons.Color.popups.border
                }
                Rectangle {
                    y: scrollRail.thumbY
                    width: parent.width
                    height: scrollRail.thumbHeight
                    radius: width / 2
                    color: Commons.Color.popups.text
                }
            }
            }
        }
    }

    component ActionButton: Rectangle {
        id: action
        property string label: ""
        property string navId: ""
        property string navKind: "button"
        property bool navStop: true
        property bool groupFocus: false
        property bool selected: false
        signal activated()

        readonly property bool keyFocus: !groupFocus && panel.cursorActive && navId !== "" && panel.focusedId === navId

        implicitWidth: Math.max(32, actionLabel.implicitWidth + 16)
        implicitHeight: 28
        radius: 6
        color: groupFocus ? "transparent" : Commons.Color.popups.background
        border.width: groupFocus ? (actionArea.containsMouse ? 1 : 0) : 1
        border.color: selected || actionArea.containsMouse ? Commons.Color.accent : Commons.Color.popups.border

        Rectangle {
            anchors.fill: parent
            radius: action.radius
            visible: action.keyFocus
            enabled: false
            z: 1
            color: panel.focusFill
            border.width: panel.focusRingWidth
            border.color: Commons.Color.accent
        }

        Text {
            id: actionLabel
            z: 2
            anchors.centerIn: parent
            text: action.label
            textFormat: Text.PlainText
            color: action.selected ? Commons.Color.accent : Commons.Color.popups.text
            font.pixelSize: 13
        }
        MouseArea {
            id: actionArea
            z: 3
            anchors.fill: parent
            hoverEnabled: true
            onClicked: action.activated()
        }
        Accessible.name: label
        Accessible.role: Accessible.Button
    }

    component WidthRow: Item {
        id: widthRow
        property string title: ""
        property string valueText: ""
        property string navId: ""
        property string navKind: "stepper"
        property bool navStop: true
        signal decrease()
        signal increase()

        readonly property bool keyFocus: panel.cursorActive && navId !== "" && panel.focusedId === navId

        width: parent.width
        implicitHeight: inner.implicitHeight
        height: inner.implicitHeight

        Row {
            id: inner
            width: parent.width
            spacing: 6

            Text {
                width: 150
                text: widthRow.title
                textFormat: Text.PlainText
                color: Commons.Color.popups.text
                font.pixelSize: 13
                anchors.verticalCenter: parent.verticalCenter
            }
            Text {
                id: valueItem
                width: 48
                text: widthRow.valueText
                textFormat: Text.PlainText
                color: Commons.Color.popups.text
                font.pixelSize: 13
                anchors.verticalCenter: parent.verticalCenter
            }
            ActionButton {
                id: minusButton
                label: "-"
                navStop: false
                groupFocus: widthRow.keyFocus
                onActivated: widthRow.decrease()
            }
            ActionButton {
                id: plusButton
                label: "+"
                navStop: false
                groupFocus: widthRow.keyFocus
                onActivated: widthRow.increase()
            }
        }

        // One box behind the value and both steps. The buttons turn
        // transparent while focused so this fill reads as a single stop.
        Rectangle {
            enabled: false
            visible: widthRow.keyFocus
            z: -1
            x: valueItem.x
            y: 0
            width: Math.max(0, plusButton.x + plusButton.width - valueItem.x)
            height: widthRow.height
            radius: 6
            color: panel.focusFill
            border.width: panel.focusRingWidth
            border.color: Commons.Color.accent
        }
    }
}
