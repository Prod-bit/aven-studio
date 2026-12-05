import Foundation
import AppKit
import ApplicationServices
import CoreGraphics

func output(_ value: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: value), let text = String(data: data, encoding: .utf8) else { exit(1) }
    print(text)
}
func attribute(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
    var result: CFTypeRef?
    return AXUIElementCopyAttributeValue(element, name as CFString, &result) == .success ? result : nil
}
func stringAttribute(_ element: AXUIElement, _ name: String) -> String {
    (attribute(element, name) as? String).map { String($0.prefix(300)) } ?? ""
}
func pointAttribute(_ element: AXUIElement, _ name: String) -> CGPoint? {
    guard let raw = attribute(element, name), CFGetTypeID(raw) == AXValueGetTypeID() else { return nil }
    var result = CGPoint.zero
    return AXValueGetValue(raw as! AXValue, .cgPoint, &result) ? result : nil
}
func sizeAttribute(_ element: AXUIElement, _ name: String) -> CGSize? {
    guard let raw = attribute(element, name), CFGetTypeID(raw) == AXValueGetTypeID() else { return nil }
    var result = CGSize.zero
    return AXValueGetValue(raw as! AXValue, .cgSize, &result) ? result : nil
}
func inspect() -> [String: Any] {
    guard let app = NSWorkspace.shared.frontmostApplication else { return ["ok": false, "error": "Aucune application au premier plan."] }
    let root = AXUIElementCreateApplication(app.processIdentifier)
    guard let window = attribute(root, kAXFocusedWindowAttribute as String), CFGetTypeID(window) == AXUIElementGetTypeID() else { return ["ok": false, "error": "Aucune fenêtre accessible au premier plan.", "application": app.localizedName ?? ""] }
    let start = window as! AXUIElement
    var nodes = [[String: Any]](), stack: [(AXUIElement, Int)] = [(start, 0)], visited = 0
    while !stack.isEmpty && nodes.count < 150 && visited < 1500 {
        visited += 1
        let (element, depth) = stack.removeLast()
        let role = stringAttribute(element, kAXRoleAttribute as String)
        let title = stringAttribute(element, kAXTitleAttribute as String)
        let label = stringAttribute(element, kAXDescriptionAttribute as String)
        var node: [String: Any] = ["role": role, "depth": depth]
        if !title.isEmpty { node["title"] = title }
        if !label.isEmpty { node["description"] = label }
        if let position = pointAttribute(element, kAXPositionAttribute as String), let size = sizeAttribute(element, kAXSizeAttribute as String) {
            node["frame"] = ["x":position.x,"y":position.y,"width":size.width,"height":size.height]
        }
        if !role.isEmpty || !title.isEmpty || !label.isEmpty { nodes.append(node) }
        if depth < 8, let children = attribute(element, kAXChildrenAttribute as String) as? [AXUIElement] {
            for child in children.prefix(100).reversed() { stack.append((child, depth + 1)) }
        }
    }
    return ["ok": true, "pid": app.processIdentifier, "application": app.localizedName ?? "", "elements": nodes, "truncated": !stack.isEmpty]
}
func run(_ args: [String: Any]) -> [String: Any] {
    let action = args["action"] as? String ?? ""
    if action == "probe" { return ["ok": true, "accessibility": AXIsProcessTrusted(), "screenRecording": CGPreflightScreenCaptureAccess()] }
    guard AXIsProcessTrusted() else { return ["ok": false, "error": "Autorisez Aven dans Accessibilité dans les réglages macOS."] }
    if action == "foreground" {
        guard let app = NSWorkspace.shared.frontmostApplication else { return ["ok":false,"error":"Application active introuvable."] }
        return ["ok":true,"pid":app.processIdentifier,"application":app.localizedName ?? ""]
    }
    if action == "activate" {
        guard let pid = args["pid"] as? Int32, let app = NSRunningApplication(processIdentifier: pid), app.activate(options: []) else { return ["ok":false,"error":"Impossible de réactiver l’application cible."] }
        return ["ok":true]
    }
    if action == "inspect" { return inspect() }
    guard let source = CGEventSource(stateID: .hidSystemState) else { return ["ok": false, "error": "Source d’événements indisponible."] }
    if action == "type" || action == "key" {
        let system = AXUIElementCreateSystemWide()
        guard let focused = attribute(system, kAXFocusedUIElementAttribute as String), CFGetTypeID(focused) == AXUIElementGetTypeID() else { return ["ok":false,"error":"Impossible de vérifier le champ actif."] }
        let element = focused as! AXUIElement
        var focusedPid: pid_t = 0
        guard let expectedPid = args["pid"] as? Int32, AXUIElementGetPid(element, &focusedPid) == .success, focusedPid == expectedPid else { return ["ok":false,"error":"L’application active a changé avant la saisie."] }
        let role = stringAttribute(element, kAXRoleAttribute as String), subrole = stringAttribute(element, kAXSubroleAttribute as String)
        if role == "AXSecureTextField" || subrole == "AXSecureTextField" { return ["ok":false,"error":"La saisie dans un champ protégé n’est pas autorisée."] }
    }
    if action == "click" {
        guard let x = args["x"] as? Double, let y = args["y"] as? Double, x.isFinite, y.isFinite else { return ["ok": false, "error": "Coordonnées invalides."] }
        let p = CGPoint(x:x,y:y)
        guard let down = CGEvent(mouseEventSource: source, mouseType: .leftMouseDown, mouseCursorPosition: p, mouseButton: .left), let up = CGEvent(mouseEventSource: source, mouseType: .leftMouseUp, mouseCursorPosition: p, mouseButton: .left) else { return ["ok": false, "error": "Clic indisponible."] }
        down.post(tap:.cghidEventTap); up.post(tap:.cghidEventTap)
        return ["ok":true]
    }
    if action == "scroll" {
        guard let x = args["x"] as? Double, let y = args["y"] as? Double,
              let amount = args["amount"] as? Int32, x.isFinite, y.isFinite, amount != 0, abs(amount) <= 1200 else { return ["ok":false,"error":"Défilement invalide."] }
        guard let event = CGEvent(scrollWheelEvent2Source:source, units:.pixel, wheelCount:1, wheel1:-amount, wheel2:0, wheel3:0) else { return ["ok":false,"error":"Défilement indisponible."] }
        event.location = CGPoint(x:x,y:y)
        event.post(tap:.cghidEventTap)
        return ["ok":true]
    }
    if action == "key" {
        let keys: [String: CGKeyCode] = ["enter":36,"tab":48,"escape":53,"backspace":51,"up":126,"down":125,"left":123,"right":124]
        guard let name = args["key"] as? String, let code = keys[name], let down = CGEvent(keyboardEventSource:source, virtualKey:code, keyDown:true), let up = CGEvent(keyboardEventSource:source, virtualKey:code, keyDown:false) else { return ["ok":false,"error":"Touche non autorisée."] }
        down.post(tap:.cghidEventTap); up.post(tap:.cghidEventTap)
        return ["ok":true]
    }
    if action == "type" {
        guard let text = args["text"] as? String, text.utf16.count <= 4000 else { return ["ok":false,"error":"Texte trop long ou invalide."] }
        let chars = Array(text.utf16)
        guard let down = CGEvent(keyboardEventSource:source, virtualKey:0, keyDown:true), let up = CGEvent(keyboardEventSource:source, virtualKey:0, keyDown:false) else { return ["ok":false,"error":"Clavier indisponible."] }
        chars.withUnsafeBufferPointer { buffer in down.keyboardSetUnicodeString(stringLength:buffer.count, unicodeString:buffer.baseAddress); up.keyboardSetUnicodeString(stringLength:buffer.count, unicodeString:buffer.baseAddress) }
        down.post(tap:.cghidEventTap); up.post(tap:.cghidEventTap)
        return ["ok":true, "characters":chars.count]
    }
    return ["ok":false,"error":"Action non reconnue."]
}
let input = FileHandle.standardInput.readDataToEndOfFile()
if let args = (try? JSONSerialization.jsonObject(with: input)) as? [String: Any] { output(run(args)) } else { output(["ok":false,"error":"Requête invalide."]) }
