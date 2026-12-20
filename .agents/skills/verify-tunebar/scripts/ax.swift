// Accessibility driver for one TuneBar process, addressed by PID only.
// Compiled by `tunebar-verify` to src-tauri/target/verify-tunebar/ax; use it via `tunebar-verify ax`.
//
//   ax windows <pid>                          list AX windows (title, frame, focused)
//   ax dump <pid> [maxDepth]                  print the AX tree of the app's windows
//   ax find <pid> <name> [role]               print matching elements (exit 1 if none)
//   ax press <pid> <name> [role]              AXPress the first matching element
//   ax press-child <pid> <name> <role> <childRole>  AXPress the first <childRole> under it
//   ax set <pid> <name> <role> <value>        focus the element and set its AXValue
//   ax key <pid> <[cmd+][shift+]key>          post a key event to <pid> only
//   ax url <pid>                              AXURL of each web area (location.href)
//   ax resize <pid> <w> <h>                   resize the first window
//   ax overlaps <pid> <name> [role]           controls/text on top whose frame intersects it (exit 1 if any)
//   ax window-id <pid>                        CGWindowID of the on-screen TuneBar window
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

func rect(_ el: AXUIElement) -> CGRect {
    var p = CGPoint.zero, s = CGSize.zero
    if let pv = attr(el, kAXPositionAttribute) { AXValueGetValue(pv as! AXValue, .cgPoint, &p) }
    if let sv = attr(el, kAXSizeAttribute) { AXValueGetValue(sv as! AXValue, .cgSize, &s) }
    return CGRect(origin: p, size: s)
}

func frame(_ el: AXUIElement) -> String {
    let r = rect(el)
    return "\(Int(r.minX)),\(Int(r.minY)) \(Int(r.width))x\(Int(r.height))"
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

// The tray item only exposes AXPress, which toggles the player without moving the
// mouse. A real click at the icon's on-screen center also takes focus from the
// player the way a user's click does, and the context menu needs a right click.
func click(_ el: AXUIElement, _ button: CGMouseButton, holdMs: UInt32 = 50) -> Bool {
    var p = CGPoint.zero, s = CGSize.zero, owner: pid_t = 0
    guard let pv = attr(el, kAXPositionAttribute), let sv = attr(el, kAXSizeAttribute),
          AXUIElementGetPid(el, &owner) == .success else { return false }
    AXValueGetValue(pv as! AXValue, .cgPoint, &p)
    AXValueGetValue(sv as! AXValue, .cgSize, &s)
    guard s.width > 0, s.height > 0 else { return false }
    // macOS can keep a status item off-screen (hidden by Menu Bar settings or
    // overflow). Never post a click outside the top menu bar strip.
    guard p.x >= 0, p.y >= 0, p.y + s.height <= 50 else {
        die("tray icon is not visible in the menu bar (frame \(Int(p.x)),\(Int(p.y)) \(Int(s.width))x\(Int(s.height))); allow TuneBar Verify in System Settings > Menu Bar", 3)
    }
    let center = CGPoint(x: p.x + s.width / 2, y: p.y + s.height / 2)
    let types: [CGEventType] = button == .right ? [.rightMouseDown, .rightMouseUp] : [.leftMouseDown, .leftMouseUp]
    guard let move = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: center, mouseButton: .left),
          let down = CGEvent(mouseEventSource: nil, mouseType: types[0], mouseCursorPosition: center, mouseButton: button),
          let up = CGEvent(mouseEventSource: nil, mouseType: types[1], mouseCursorPosition: center, mouseButton: button)
    else { return false }
    // Move there first: a status item ignores a press that arrives without the
    // pointer having entered it.
    move.post(tap: .cghidEventTap)
    usleep(150_000)
    // A menu bar manager or the frontmost app's menus can cover the icon. Press
    // only if the element under the pointer belongs to this app.
    var hit: AXUIElement?, hitOwner: pid_t = 0
    guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(center.x), Float(center.y), &hit) == .success,
          let hit, AXUIElementGetPid(hit, &hitOwner) == .success, hitOwner == owner
    else { die("tray icon at \(Int(center.x)),\(Int(center.y)) is covered by another app (pid \(hitOwner)); not clicking", 3) }
    down.post(tap: .cghidEventTap)
    usleep(holdMs * 1000)
    up.post(tap: .cghidEventTap)
    usleep(50_000)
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
    guard let item = trayItem(app), click(item, .right) else { return nil }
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
guard args.count >= 3, let pid = pid_t(args[2]) else { die("usage: ax <windows|dump|find|press|tray-press|tray-click|tray-menu|tray-menu-press> <pid> ...") }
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
case "tray-click":
    // Bounded so the hold can never overflow and leave the button pressed.
    let hold = args.count > 3 ? UInt32(args[3]) ?? UInt32.max : 50
    guard hold <= 5_000 else { die("usage: ax tray-click <pid> [hold_ms 0-5000]") }
    guard let item = trayItem(app), click(item, .left, holdMs: hold) else { die("no tray icon for pid \(pid)", 1) }
    print("clicked tray icon")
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
case "press-child":
    // Press the first <childRole> under the element named <name>: for unlabeled buttons.
    guard args.count >= 6 else { die("usage: ax press-child <pid> <name> <role> <childRole>") }
    var parent: AXUIElement?
    for w in windows(app) {
        _ = walk(w, depth: 0, maxDepth: 60) { el, _ in
            if matches(el, args[3], args[4]) { parent = el; return true }
            return false
        }
    }
    guard let p = parent else { die("no element named \"\(args[3])\" with role \(args[4])", 1) }
    var child: AXUIElement?
    _ = walk(p, depth: 0, maxDepth: 10) { el, d in
        if d > 0, str(el, kAXRoleAttribute) == args[5] { child = el; return true }
        return false
    }
    guard let c = child else { die("no \(args[5]) under \(describe(p))", 1) }
    let r = AXUIElementPerformAction(c, kAXPressAction as CFString)
    guard r == .success else { die("AXPress failed: \(r.rawValue)", 1) }
    print("pressed \(describe(c)) under \(describe(p))")
case "resize":
    guard args.count >= 5, let w = Double(args[3]), let h = Double(args[4]), let win = windows(app).first else { die("usage: ax resize <pid> <w> <h> (window must be shown)") }
    var size = CGSize(width: w, height: h)
    let v = AXValueCreate(.cgSize, &size)!
    let r = AXUIElementSetAttributeValue(win, kAXSizeAttribute as CFString, v)
    guard r == .success else { die("resize failed: \(r.rawValue)", 1) }
    print("window \(frame(win))")
case "window-id":
    // CGWindowID of this pid's on-screen TuneBar window, for `screencapture -l` (captures
    // only that window, so dialogs or windows above it never end up in the evidence).
    let infos = (CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]]) ?? []
    guard let info = infos.first(where: { ($0[kCGWindowOwnerPID as String] as? pid_t) == pid && ($0[kCGWindowName as String] as? String) == "TuneBar" }),
          let id = info[kCGWindowNumber as String] as? Int else { die("no on-screen TuneBar window for pid \(pid)", 1) }
    print(id)
case "url":
    // AXURL of each web area: the top document's location.href, then any frames.
    // Off the Music page (Google sign-in) only origin + path: its query can carry
    // session or auth values that must not land in evidence files.
    for w in windows(app) {
        _ = walk(w, depth: 0, maxDepth: 60) { el, _ in
            if str(el, kAXRoleAttribute) == "AXWebArea", let u = attr(el, "AXURL") as? URL {
                if u.host == "music.youtube.com" {
                    print(u.absoluteString)
                } else {
                    print("\(u.scheme ?? "")://\(u.host ?? "")\(u.path)")
                }
            }
            return false
        }
    }
case "set":
    guard args.count >= 6 else { die("usage: ax set <pid> <name> <role> <value>") }
    var target: AXUIElement?
    for w in windows(app) {
        _ = walk(w, depth: 0, maxDepth: 60) { el, _ in
            if matches(el, args[3], args[4]) { target = el; return true }
            return false
        }
    }
    guard let el = target else { die("no element named \"\(args[3])\" with role \(args[4])", 1) }
    AXUIElementSetAttributeValue(el, kAXFocusedAttribute as CFString, kCFBooleanTrue)
    let r = AXUIElementSetAttributeValue(el, kAXValueAttribute as CFString, args[5] as CFString)
    guard r == .success else { die("set AXValue failed: \(r.rawValue)", 1) }
    print("set \(describe(el)) to \"\(args[5])\"")
case "key":
    // Keyboard event posted to this pid only (never the session event tap).
    guard args.count >= 4 else { die("usage: ax key <pid> <[cmd+][shift+][alt+]key>") }
    let codes: [String: CGKeyCode] = ["[": 33, "]": 30, "return": 36, "escape": 53, "left": 123,
        "right": 124, "space": 49, "pagedown": 121, "end": 119, "h": 4, "l": 37, "y": 16, "r": 15, "delete": 51]
    var flags: CGEventFlags = []
    var key = ""
    for part in args[3].lowercased().split(separator: "+").map(String.init) {
        switch part {
        case "cmd": flags.insert(.maskCommand)
        case "shift": flags.insert(.maskShift)
        case "alt": flags.insert(.maskAlternate)
        case "ctrl": flags.insert(.maskControl)
        default: key = part
        }
    }
    guard let code = codes[key] else { die("unknown key \(key)") }
    for down in [true, false] {
        guard let e = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down) else { die("CGEvent failed") }
        e.flags = flags
        e.postToPid(pid)
        usleep(30_000)
    }
    print("key \(args[3]) -> pid \(pid)")
case "overlaps":
    // Controls and visible content (text, images) whose frame intersects the named
    // element's frame. One counts only when a hit test inside its frame lands on it, so
    // links the player page covers (the home page beneath it) are listed as unseen. Hit
    // tests run at points 2px apart, so a strip of the element narrower than that left
    // uncovered beside the target can go unseen: unseen is not proof it is covered.
    guard args.count >= 4 else { die("usage: ax overlaps <pid> <name> [role]") }
    let role = args.count > 4 ? args[4] : nil
    var target: AXUIElement?
    var shown: [AXUIElement] = []
    let shownRoles: Set = ["AXButton", "AXLink", "AXRadioButton", "AXCheckBox", "AXSlider",
        "AXTextField", "AXComboBox", "AXPopUpButton", "AXMenuButton", "AXTab", "AXToolbar",
        "AXStaticText", "AXImage", "AXHeading"]
    for w in windows(app) {
        _ = walk(w, depth: 0, maxDepth: 60) { el, _ in
            if target == nil, matches(el, args[3], role) { target = el }
            else if shownRoles.contains(str(el, kAXRoleAttribute)) { shown.append(el) }
            return false
        }
    }
    guard let target else { die("no element named \"\(args[3])\"\(role.map { " with role \($0)" } ?? "")", 1) }
    func isWithin(_ el: AXUIElement, _ ancestor: AXUIElement) -> Bool {
        var cur: AXUIElement? = el
        while let c = cur {
            if CFEqual(c, ancestor) { return true }
            cur = attr(c, kAXParentAttribute).map { $0 as! AXUIElement }
        }
        return false
    }
    let t = rect(target)
    print("target \(describe(target)) frame=\(frame(target))")
    var hits = 0
    for el in shown where !isWithin(el, target) && !isWithin(target, el) {
        let r = rect(el), i = r.intersection(t)
        guard !i.isNull, i.width > 0, i.height > 0 else { continue }
        // Ask which element is on top at points 2px apart: densely within 8px of the target,
        // where an uncovered strip beside it would be, then across the whole element (at most
        // 48 points per axis, so wider spacing on large elements away from the target).
        func seen(in area: CGRect, cap: Int) -> Bool {
            let nx = min(cap, max(1, Int((area.width / 2).rounded(.up)))), ny = min(cap, max(1, Int((area.height / 2).rounded(.up))))
            for gx in 0..<nx { for gy in 0..<ny {
                let x = area.minX + area.width * (CGFloat(gx) + 0.5) / CGFloat(nx), y = area.minY + area.height * (CGFloat(gy) + 0.5) / CGFloat(ny)
                var hit: AXUIElement?
                if AXUIElementCopyElementAtPosition(app, Float(x), Float(y), &hit) == .success, let hit, isWithin(hit, el) { return true }
            } }
            return false
        }
        let visible = seen(in: t.insetBy(dx: -8, dy: -8).intersection(r), cap: .max) || seen(in: r, cap: 48)
        let line = "\(describe(el)) frame=\(frame(el)) intersection=\(Int(i.width))x\(Int(i.height))"
        if visible { hits += 1; print("OVERLAP " + line) } else { print("unseen  " + line) }
    }
    print(hits == 0 ? "no overlaps" : "\(hits) overlap(s)")
    exit(hits == 0 ? 0 : 1)
default:
    die("unknown command \(args[1])")
}
