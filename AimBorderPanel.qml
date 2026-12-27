import QtQuick
import qs.Ui
import qs.Commons
import qs.Commons as Commons

Panel {
    id: panel

    property Item anchorItem: null
    property var hostWidget: null

    moduleName: "io.github.07dcolem.lightgun"
    ipcTarget: "io.github.07dcolem.lightgun"
    manageIpc: false

    readonly property bool missing: hostWidget !== null && hostWidget.missingBinary
    readonly property bool relMissing: hostWidget !== null && hostWidget.relMissing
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
        var pos = item.mapToItem(scroller.contentItem, 0, 0)
        if (!pos || pos.y === undefined)
            return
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

    onOpenedChanged: {
        if (opened && hostWidget) {
            hostWidget.dismissHeldDriverError()
            hostWidget.refreshStatus()
            hostWidget.requestRelStatus("panel")
        }
        if (opened) {
            Qt.callLater(function() {
                if (panel.opened)
                    keyCatcher.forceActiveFocus()
            })
        }
    }

    KeyboardPanel {
        id: keyboard
        anchorItem: panel.anchorItem
        owner: panel.hostWidget || panel
        bar: panel.bar
        open: panel.opened
        focusTarget: keyCatcher
        contentWidth: keyboard.fittedContentWidth(Style.space(360))
        contentHeight: keyboard.fittedContentHeight(Math.min(panel.scrollBody, 640))

        PanelKeyCatcher {
            id: keyCatcher
            anchors.fill: parent
            onCloseRequested: panel.close()
            onTabRequested: function(direction) { panel.switchPanel(direction) }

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
                                label: panel.hostWidget !== null && panel.hostWidget.borderVisible ? "Turn off" : "Turn on"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.toggleBorder()
                                }
                            }
                            ActionButton {
                                label: "Cycle"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.cycleBorder()
                                }
                            }
                            ActionButton {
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
                                label: "Start"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.startDriver()
                                }
                            }
                            ActionButton {
                                label: "Stop"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.stopDriver()
                                }
                            }
                            ActionButton {
                                label: "Calibrate"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.calibrateDriver()
                                }
                            }
                            ActionButton {
                                label: "Auto-start driver with games"
                                selected: panel.hostWidget !== null && panel.hostWidget.driverAutostart
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setDriverAutostart(!(panel.hostWidget.driverAutostart === true))
                                }
                            }
                            ActionButton {
                                label: "Recoil"
                                visible: panel.hostWidget !== null && panel.hostWidget.driverRecoilSupported
                                selected: panel.hostWidget !== null && panel.hostWidget.driverRecoil
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setDriverRecoil(!(panel.hostWidget.driverRecoil === true))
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
                                label: "16:9"
                                selected: panel.hostWidget !== null && panel.hostWidget.aspectLabel === "16:9"
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setAspect("16:9")
                                }
                            }
                            ActionButton {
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
                                label: panel.hostWidget !== null && panel.hostWidget.autoEnabled ? "Auto off" : "Auto on"
                                selected: panel.hostWidget !== null && panel.hostWidget.autoEnabled
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setAuto(!(panel.hostWidget.autoEnabled === true))
                                }
                            }
                            ActionButton {
                                label: panel.hostWidget !== null && panel.hostWidget.outerEnabled ? "Outer off" : "Outer on"
                                selected: panel.hostWidget !== null && panel.hostWidget.outerEnabled
                                onActivated: {
                                    if (panel.hostWidget)
                                        panel.hostWidget.setOuter(!(panel.hostWidget.outerEnabled === true))
                                }
                            }
                        }

                        WidthRow {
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
                        text: "Relative mouse mode"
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
                            text: "Relative mouse mode needs lightgun-relmouse on PATH. Press Retry after installing it. AimBorder and driver controls stay available on their own."
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 13
                        }
                        ActionButton {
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

                        Text {
                            width: parent.width
                            text: panel.hostWidget ? panel.hostWidget.relLine : "Waiting for lightgun-relmouse status."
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
                        ActionButton {
                            label: panel.hostWidget !== null && panel.hostWidget.relEngaged ? "Turn relative mouse off" : "Turn relative mouse on"
                            onActivated: {
                                if (panel.hostWidget)
                                    panel.hostWidget.toggleRelMouse()
                            }
                        }
                        Text {
                            width: parent.width
                            text: "For Wine/Proton raw-input games; leave off for RetroArch/MAME."
                            textFormat: Text.PlainText
                            wrapMode: Text.WordWrap
                            color: Commons.Color.popups.text
                            font.pixelSize: 12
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

    component ActionButton: Rectangle {
        id: action
        property string label: ""
        property bool selected: false
        signal activated()

        implicitWidth: Math.max(32, actionLabel.implicitWidth + 16)
        implicitHeight: 28
        radius: 6
        color: Commons.Color.popups.background
        border.width: 1
        border.color: selected || actionArea.containsMouse ? Commons.Color.accent : Commons.Color.popups.border

        Text {
            id: actionLabel
            anchors.centerIn: parent
            text: action.label
            textFormat: Text.PlainText
            color: action.selected ? Commons.Color.accent : Commons.Color.popups.text
            font.pixelSize: 13
        }
        MouseArea {
            id: actionArea
            anchors.fill: parent
            hoverEnabled: true
            onClicked: action.activated()
        }
        Accessible.name: label
        Accessible.role: Accessible.Button
        activeFocusOnTab: true
        onActiveFocusChanged: {
            if (activeFocus)
                panel.revealControl(action)
        }
        Keys.onPressed: function(event) {
            if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter || event.key === Qt.Key_Space) {
                action.activated()
                event.accepted = true
            } else if (event.key === Qt.Key_Escape) {
                panel.requestClose()
                event.accepted = true
            }
        }
    }

    component WidthRow: Row {
        id: widthRow
        property string title: ""
        property string valueText: ""
        signal decrease()
        signal increase()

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
            width: 48
            text: widthRow.valueText
            textFormat: Text.PlainText
            color: Commons.Color.popups.text
            font.pixelSize: 13
            anchors.verticalCenter: parent.verticalCenter
        }
        ActionButton {
            label: "-"
            onActivated: widthRow.decrease()
        }
        ActionButton {
            label: "+"
            onActivated: widthRow.increase()
        }
    }
}
