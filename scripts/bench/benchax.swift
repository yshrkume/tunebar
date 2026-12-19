// Latency probes for a TuneBar build, driven through the macOS Accessibility tree.
//
// benchax launch <app-bundle> [timeout_s]
//   Opens <app-bundle> through LaunchServices and polls every 25 ms until the player window shows the
//   rendered YouTube Music page (an AXWebArea named "YouTube Music" holding a
//   "Home" or "Sign in" link, the same predicate as tunebar-verify launch).
//   Prints: pid=<pid> window_ms=<first AX window> ready_ms=<page usable>
//   The app keeps running; the caller stops it.
//
// benchax show <pid> <binary> <n>
//   n times: hide the app (AXHidden, like Cmd-H), then run <binary> again with no
//   arguments (the single-instance "show player" path) and time until the AX
//   window list is non-empty. Prints one line per sample: show_ms=<ms>
//
// benchax hide <pid> <1|0>
//   Hide or unhide the app through Accessibility.
import ApplicationServices
import Foundation

func attr(_ el: AXUIElement, _ name: String) -> AnyObject? {
  var value: AnyObject?
  guard AXUIElementCopyAttributeValue(el, name as CFString, &value) == .success else { return nil }
  return value
}

func str(_ el: AXUIElement, _ name: String) -> String { (attr(el, name) as? String) ?? "" }
func children(_ el: AXUIElement) -> [AXUIElement] { (attr(el, kAXChildrenAttribute) as? [AXUIElement]) ?? [] }
func windows(_ app: AXUIElement) -> [AXUIElement] { (attr(app, kAXWindowsAttribute) as? [AXUIElement]) ?? [] }

func find(_ el: AXUIElement, depth: Int = 0, _ pred: (AXUIElement) -> Bool) -> AXUIElement? {
  if pred(el) { return el }
  if depth >= 60 { return nil }
  for c in children(el) { if let hit = find(c, depth: depth + 1, pred) { return hit } }
  return nil
}

func named(_ el: AXUIElement, _ role: String, _ names: Set<String>) -> Bool {
  str(el, kAXRoleAttribute) == role
    && [kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute].contains { names.contains(str(el, $0)) }
}

func pageReady(_ app: AXUIElement) -> Bool {
  for w in windows(app) {
    if let area = find(w, { named($0, "AXWebArea", ["YouTube Music"]) }),
       find(area, { named($0, "AXLink", ["Home", "Sign in"]) }) != nil {
      return true
    }
  }
  return false
}

func pidOf(_ path: String) -> pid_t {
  let capacity = Int(proc_listallpids(nil, 0)) + 64
  var pids = [pid_t](repeating: 0, count: capacity)
  let count = Int(proc_listallpids(&pids, Int32(capacity * MemoryLayout<pid_t>.size)))
  var buf = [CChar](repeating: 0, count: 4096)
  for pid in pids.prefix(count) where pid > 0 {
    if proc_pidpath(pid, &buf, UInt32(buf.count)) > 0, String(cString: buf) == path { return pid }
  }
  return 0
}

func now() -> UInt64 { DispatchTime.now().uptimeNanoseconds }
func ms(since start: UInt64) -> Double { Double(now() - start) / 1_000_000 }

func die(_ msg: String) -> Never {
  FileHandle.standardError.write((msg + "\n").data(using: .utf8)!)
  exit(1)
}

func waitUntil(timeout: Double, interval: useconds_t = 5_000, _ cond: () -> Bool) -> Bool {
  let start = now()
  while ms(since: start) < timeout * 1000 {
    if cond() { return true }
    usleep(interval)
  }
  return false
}

let args = CommandLine.arguments
guard AXIsProcessTrusted() else { die("Accessibility permission is not granted to this terminal host.") }

switch args.count > 1 ? args[1] : "" {
case "launch":
  guard args.count >= 3 else { die("usage: benchax launch <app-bundle> [timeout_s]") }
  let timeout = args.count > 3 ? Double(args[3]) ?? 60 : 60
  let bundle = URL(fileURLWithPath: args[2]).standardizedFileURL.path
  let binary = bundle + "/Contents/MacOS/tunebar"
  // Launch through LaunchServices like Finder, login items and Spotlight do.
  // A direct child of this tool would make the terminal "responsible" for the
  // app's WebKit helpers and hide their cost from procstat. -g: no activation.
  let open = Process()
  open.executableURL = URL(fileURLWithPath: "/usr/bin/open")
  open.arguments = ["-g", "-n", bundle]
  let start = now()
  try! open.run()
  var pid: pid_t = 0
  guard waitUntil(timeout: 10, interval: 2_000, {
    pid = pidOf(binary)
    return pid > 0
  }) else { die("app did not start") }
  let app = AXUIElementCreateApplication(pid)
  AXUIElementSetMessagingTimeout(app, 2)
  var windowMs = -1.0
  var reshown = 0
  var lastReshow = 0.0
  let ready = waitUntil(timeout: timeout, interval: 25_000) {
    guard kill(pid, 0) == 0 else { return false }
    let shown = !windows(app).isEmpty
    if windowMs < 0, shown { windowMs = ms(since: start) }
    // The player hides when focus returns to another app. AX cannot read a hidden
    // page, so show it again the way a second launch does and keep timing the load.
    if windowMs >= 0, !shown, ms(since: start) - lastReshow > 1000 {
      lastReshow = ms(since: start)
      reshown += 1
      let again = Process()
      again.executableURL = URL(fileURLWithPath: binary)
      again.standardOutput = FileHandle.nullDevice
      again.standardError = FileHandle.nullDevice
      try? again.run()
    }
    return windowMs >= 0 && shown && pageReady(app)
  }
  let readyMs = ms(since: start)
  var diag = ""
  if !ready {
    // Say what the page showed instead, so a timeout can be told apart from a slow load.
    var seen: [String] = []
    for w in windows(app) {
      _ = find(w) { el in
        let role = str(el, kAXRoleAttribute)
        let name = [kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute].map { str(el, $0) }.first { !$0.isEmpty } ?? ""
        if ["AXWebArea", "AXHeading", "AXLink", "AXButton", "AXStaticText"].contains(role), !name.isEmpty { seen.append("\(role):\(name.prefix(40))") }
        return seen.count >= 8
      }
    }
    diag = " windows=\(windows(app).count) alive=\(kill(pid, 0) == 0) seen=[\(seen.joined(separator: "|"))]"
  }
  print("pid=\(pid) window_ms=\(String(format: "%.0f", windowMs)) ready_ms=\(ready ? String(format: "%.0f", readyMs) : "timeout") reshown=\(reshown)\(diag)")
  exit(ready ? 0 : 1)

case "hide":
  guard args.count >= 4, let pid = pid_t(args[2]) else { die("usage: benchax hide <pid> <1|0>") }
  let app = AXUIElementCreateApplication(pid)
  let r = AXUIElementSetAttributeValue(app, kAXHiddenAttribute as CFString, (args[3] == "1") as CFBoolean)
  guard r == .success else { die("AXHidden failed: \(r.rawValue)") }

case "show":
  guard args.count >= 5, let pid = pid_t(args[2]), let n = Int(args[4]) else { die("usage: benchax show <pid> <binary> <n>") }
  let app = AXUIElementCreateApplication(pid)
  AXUIElementSetMessagingTimeout(app, 2)
  for _ in 0..<n {
    guard AXUIElementSetAttributeValue(app, kAXHiddenAttribute as CFString, kCFBooleanTrue) == .success,
          waitUntil(timeout: 5, { windows(app).isEmpty }) else { die("player did not hide") }
    usleep(700_000)
    let start = now()
    let second = Process()
    second.executableURL = URL(fileURLWithPath: args[3])
    second.standardOutput = FileHandle.nullDevice
    second.standardError = FileHandle.nullDevice
    try! second.run()
    guard waitUntil(timeout: 5, { !windows(app).isEmpty }) else { die("player did not show") }
    print(String(format: "show_ms=%.1f", ms(since: start)))
    second.waitUntilExit()
  }

default:
  die("usage: benchax <launch|show|hide> ...")
}
