// Snapshot CPU time, memory and wakeups for an app and every process macOS
// attributes to it (WebKit WebContent, Networking and GPU helpers), the same
// attribution Activity Monitor uses for energy.
//
// usage: procstat <app-pid>
// prints one line per process:
//   pid name cpu_ns phys_footprint_bytes idle_wakeups interrupt_wakeups
import Darwin
import Foundation

typealias ResponsibleFn = @convention(c) (pid_t) -> pid_t

guard CommandLine.arguments.count == 2, let app = pid_t(CommandLine.arguments[1]) else {
  FileHandle.standardError.write("usage: procstat <app-pid>\n".data(using: .utf8)!)
  exit(2)
}
guard let sym = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "responsibility_get_pid_responsible_for_pid") else {
  FileHandle.standardError.write("responsibility_get_pid_responsible_for_pid unavailable\n".data(using: .utf8)!)
  exit(1)
}
let responsible = unsafeBitCast(sym, to: ResponsibleFn.self)

var timebase = mach_timebase_info_data_t()
mach_timebase_info(&timebase)
func nanos(_ ticks: UInt64) -> UInt64 { ticks * UInt64(timebase.numer) / UInt64(timebase.denom) }

let capacity = Int(proc_listallpids(nil, 0)) + 64
var pids = [pid_t](repeating: 0, count: capacity)
let count = Int(proc_listallpids(&pids, Int32(capacity * MemoryLayout<pid_t>.size)))

var found = false
for pid in pids.prefix(count) where pid > 0 && (pid == app || responsible(pid) == app) {
  var info = rusage_info_v4()
  let ok = withUnsafeMutablePointer(to: &info) {
    $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_V4, $0) }
  }
  guard ok == 0 else { continue }
  var name = [CChar](repeating: 0, count: 256)
  proc_name(pid, &name, UInt32(name.count))
  let label = String(cString: name).replacingOccurrences(of: " ", with: "_")
  let cpu = nanos(info.ri_user_time) + nanos(info.ri_system_time)
  print(pid, label.isEmpty ? "?" : label, cpu, info.ri_phys_footprint, info.ri_pkg_idle_wkups, info.ri_interrupt_wkups)
  if pid == app { found = true }
}
exit(found ? 0 : 1)
