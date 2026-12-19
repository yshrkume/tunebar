// Accessibility driver for one TuneBar process, addressed by PID only.
// Compiled by `tunebar-verify` to src-tauri/target/verify-tunebar/ax; use it via `tunebar-verify ax`.
//
//   ax windows <pid>                          list AX windows (title, frame, focused)
//   ax dump <pid> [maxDepth]                  print the AX tree of the app's windows
//   ax find <pid> <name> [role]               print matching elements (exit 1 if none)
//   ax press <pid> <name> [role]              AXPress the first matching element
//   ax tray-frame <pid>                       print the tray icon frame and whether it is on-screen
//   ax tray-press <pid>                       left-click the tray icon (AXPress)
//   ax tray-menu <pid>                        open the tray context menu and print items
//   ax tray-menu-press <pid> <title>          open the tray context menu and press <title>
//   ax permissions                            print accessibility / screen recording grants
//
// <name> matches AXTitle, AXDescription, or AXValue exactly.
import ApplicationServices
import Foundation

func attr(_ el: AXUIElement, _ name: String) -> AnyObject? {
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(el, name as CFString, &value) == .success else { return nil }
    return value
}

func str(_ el: AXUIElement, _ name: String) -> String {
    guard let v = attr(el, name) else { return "" }
    if let s = v as? String { return s }
    if let n = v as? NSNumber { return n.stringValue }
    return ""
}

func children(_ el: AXUIElement) -> [AXUIElement] {
    (attr(el, kAXChildrenAttribute) as? [AXUIElement]) ?? []
}

func frame(_ el: AXUIElement) -> String {
    var p = CGPoint.zero, s = CGSize.zero
    if let pv = attr(el, kAXPositionAttribute) { AXValueGetValue(pv as! AXValue, .cgPoint, &p) }
    if let sv = attr(el, kAXSizeAttribute) { AXValueGetValue(sv as! AXValue, .cgSize, &s) }
    return "\(Int(p.x)),\(Int(p.y)) \(Int(s.width))x\(Int(s.height))"
}

func describe(_ el: AXUIElement) -> String {
    var parts = [str(el, kAXRoleAttribute)]
    for (key, label) in [(kAXTitleAttribute, "title"), (kAXDescriptionAttribute, "desc"), (kAXValueAttribute, "value")] {
        let v = str(el, key)
        if !v.isEmpty { parts.append("\(label)=\"\(v.prefix(120))\"") }
    }
    return parts.joined(separator: " ")
}

func walk(_ el: AXUIElement, depth: Int, maxDepth: Int, visit: (AXUIElement, Int) -> Bool) -> Bool {
    if visit(el, depth) { return true }
    if depth >= maxDepth { return false }
    for c in children(el) where walk(c, depth: depth + 1, maxDepth: maxDepth, visit: visit) { return true }
    return false
}

func matches(_ el: AXUIElement, _ name: String, _ role: String?) -> Bool {
    if let role, str(el, kAXRoleAttribute) != role { return false }
    return [kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute].contains { str(el, $0) == name }
}

func windows(_ app: AXUIElement) -> [AXUIElement] {
    (attr(app, kAXWindowsAttribute) as? [AXUIElement]) ?? []
}

func trayItem(_ app: AXUIElement) -> AXUIElement? {
    guard let bar = attr(app, "AXExtrasMenuBar") else { return nil }
    return children(bar as! AXUIElement).first
}

// The tray item only exposes AXPress (a left click, which toggles the player).
// The context menu needs a real right click at the icon's on-screen center.
func rightClick(_ el: AXUIElement) -> Bool {
    var p = CGPoint.zero, s = CGSize.zero
    guard let pv = attr(el, kAXPositionAttribute), let sv = attr(el, kAXSizeAttribute) else { return false }
    AXValueGetValue(pv as! AXValue, .cgPoint, &p)
    AXValueGetValue(sv as! AXValue, .cgSize, &s)
    guard s.width > 0, s.height > 0 else { return false }
    // macOS can keep a status item off-screen (hidden by Menu Bar settings or
    // overflow). Never post a click outside the top menu bar strip.
    guard p.x >= 0, p.y >= 0, p.y + s.height <= 50 else {
        die("tray icon is not visible in the menu bar (frame \(Int(p.x)),\(Int(p.y)) \(Int(s.width))x\(Int(s.height))); allow TuneBar Verify in System Settings > Menu Bar", 3)
    }
    let center = CGPoint(x: p.x + s.width / 2, y: p.y + s.height / 2)
    for type in [CGEventType.rightMouseDown, .rightMouseUp] {
        CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: center, mouseButton: .right)?.post(tap: .cghidEventTap)
        usleep(50_000)
    }
    return true
}

func findMenu(_ root: AXUIElement) -> AXUIElement? {
    var menu: AXUIElement?
    _ = walk(root, depth: 0, maxDepth: 3) { el, _ in
        if str(el, kAXRoleAttribute) == "AXMenu" { menu = el; return true }
        return false
    }
    return menu
}

func openTrayMenu(_ app: AXUIElement) -> AXUIElement? {
    guard let item = trayItem(app), rightClick(item) else { return nil }
    // Search only under the tray item: the app's main menu bar also has AXMenus.
    for _ in 0..<30 {
        if let menu = findMenu(item) { return menu }
        usleep(100_000)
    }
    return nil
}

func die(_ msg: String, _ code: Int32 = 2) -> Never {
    FileHandle.standardError.write((msg + "\n").data(using: .utf8)!)
    exit(code)
}

let args = CommandLine.arguments
if args.count == 2, args[1] == "permissions" {
    print("accessibility=\(AXIsProcessTrusted()) screen_recording=\(CGPreflightScreenCaptureAccess())")
    exit(0)
}
guard AXIsProcessTrusted() else { die("Accessibility permission is not granted to this terminal host.") }
guard args.count >= 3, let pid = pid_t(args[2]) else { die("usage: ax <windows|dump|find|press|tray-press|tray-menu|tray-menu-press> <pid> ...") }
let app = AXUIElementCreateApplication(pid)
AXUIElementSetMessagingTimeout(app, 5)

switch args[1] {
case "windows":
    for w in windows(app) {
        let focused = (attr(w, kAXFocusedAttribute) as? Bool) ?? false
        print("window title=\"\(str(w, kAXTitleAttribute))\" frame=\(frame(w)) focused=\(focused)")
    }
case "dump":
    let maxDepth = args.count > 3 ? Int(args[3]) ?? 40 : 40
    for w in windows(app) {
        _ = walk(w, depth: 0, maxDepth: maxDepth) { el, d in
            print(String(repeating: "  ", count: d) + describe(el)); return false
        }
    }
case "find", "press":
    guard args.count >= 4 else { die("usage: ax \(args[1]) <pid> <name> [role]") }
    let name = args[3], role = args.count > 4 ? args[4] : nil
    var found: [AXUIElement] = []
    for w in windows(app) {
        _ = walk(w, depth: 0, maxDepth: 60) { el, _ in
            if matches(el, name, role) { found.append(el); return args[1] == "press" }
            return false
        }
    }
    guard let first = found.first else { die("no element named \"\(name)\"\(role.map { " with role \($0)" } ?? "")", 1) }
    if args[1] == "find" {
        found.forEach { print(describe($0) + " frame=\(frame($0))") }
    } else {
        let label = describe(first)  // read before pressing: some buttons relabel themselves
        let r = AXUIElementPerformAction(first, kAXPressAction as CFString)
        guard r == .success else { die("AXPress failed: \(r.rawValue)", 1) }
        print("pressed " + label)
    }
case "tray-frame":
    guard let item = trayItem(app) else { die("no tray icon for pid \(pid)", 1) }
    var p = CGPoint.zero, sz = CGSize.zero
    if let pv = attr(item, kAXPositionAttribute) { AXValueGetValue(pv as! AXValue, .cgPoint, &p) }
    if let sv = attr(item, kAXSizeAttribute) { AXValueGetValue(sv as! AXValue, .cgSize, &sz) }
    let visible = p.x >= 0 && p.y >= 0 && p.y + sz.height <= 50
    print("frame=\(frame(item)) visible_in_menu_bar=\(visible)")
case "tray-press":
    guard let item = trayItem(app) else { die("no tray icon for pid \(pid)", 1) }
    let r = AXUIElementPerformAction(item, kAXPressAction as CFString)
    guard r == .success else { die("AXPress on tray icon failed: \(r.rawValue)", 1) }
    print("pressed tray icon")
case "tray-menu", "tray-menu-press":
    guard let menu = openTrayMenu(app) else { die("could not open tray menu for pid \(pid)", 1) }
    let items = children(menu)
    if args[1] == "tray-menu" {
        for i in items {
            let title = str(i, kAXTitleAttribute)
            if title.isEmpty { print("---"); continue }
            let mark = str(i, "AXMenuItemMarkChar")
            print("item title=\"\(title)\" checked=\(!mark.isEmpty) enabled=\((attr(i, kAXEnabledAttribute) as? Bool) ?? false)")
        }
        AXUIElementPerformAction(menu, kAXCancelAction as CFString)
    } else {
        guard args.count >= 4 else { die("usage: ax tray-menu-press <pid> <title>") }
        guard let item = items.first(where: { str($0, kAXTitleAttribute) == args[3] }) else {
            AXUIElementPerformAction(menu, kAXCancelAction as CFString)
            die("no tray menu item \"\(args[3])\"", 1)
        }
        let r = AXUIElementPerformAction(item, kAXPressAction as CFString)
        guard r == .success else { die("AXPress on menu item failed: \(r.rawValue)", 1) }
        print("pressed menu item \"\(args[3])\"")
    }
default:
    die("unknown command \(args[1])")
}
