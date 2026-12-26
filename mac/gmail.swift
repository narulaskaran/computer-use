// In Brave, Gmail exposes each message row twice (row and column).
// Use only AXRows, and only press a checkbox belonging to an exact match.
// Nothing from the page is returned to the caller except a verified count.
import AppKit
import ApplicationServices

typealias Element = AXUIElement
func read(_ element: Element, _ key: String) -> CFTypeRef? {
    var value: CFTypeRef?
    guard AXUIElementCopyAttributeValue(element, key as CFString, &value) == .success else { return nil }
    return value
}
func child(_ element: Element, _ key: String) -> Element? {
    guard let value = read(element, key), CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return (value as! Element)
}
func children(_ element: Element, _ key: String = "AXChildren") -> [Element] {
    read(element, key) as? [Element] ?? []
}
func role(_ element: Element) -> String { read(element, "AXRole") as? String ?? "" }
func has(_ element: Element, _ name: String) -> Bool {
    (read(element, "AXDOMClassList") as? [String])?.contains(name) == true
}
func find(_ root: Element, _ wanted: String, _ matches: (Element) -> Bool) -> Element? {
    var queue = [root], index = 0
    while index < min(queue.count, 500) {
        let node = queue[index]
        index += 1
        let kind = role(node)
        if kind == wanted && matches(node) { return node }
        if ["AXTable", "AXWebArea", "AXStaticText", "AXColumn"].contains(kind) && index > 1 { continue }
        queue.append(contentsOf: children(node))
    }
    return nil
}
func finish(_ message: String) -> Never { print(message); exit(0) }
func pauseSelection() -> Never { finish("paused") }

guard CommandLine.arguments.count == 3, let pid = Int32(CommandLine.arguments[1]),
      AXIsProcessTrusted() else { finish("skip") }
let slug = CommandLine.arguments[2].lowercased()
let parts = slug.split(separator: "/")
guard parts.count == 2 else { finish("skip") }
let query = "list:\(parts[1]).\(parts[0]).github.com"
let app = AXUIElementCreateApplication(pid)
AXUIElementSetMessagingTimeout(app, 0.2)
guard let window = child(app, "AXFocusedWindow"),
      let web = find(window, "AXWebArea", { _ in true }),
      let original = read(web, "AXURL") as? URL,
      original.scheme == "https", original.host == "mail.google.com",
      original.path.hasPrefix("/mail/") else { finish("skip") }

func inputs() -> [UInt32] {
    [CGEventType.leftMouseDown, .rightMouseDown, .otherMouseDown, .keyDown, .scrollWheel].map {
        CGEventSource.counterForEventType(.combinedSessionState, eventType: $0)
    }
}
var baseline = inputs()
func check() {
    guard inputs() == baseline, NSWorkspace.shared.frontmostApplication?.processIdentifier == pid,
          let current = child(app, "AXFocusedWindow"), CFEqual(current, window),
          let url = read(web, "AXURL") as? URL, url.host == original.host,
          url.scheme == original.scheme, url.path == original.path else { pauseSelection() }
}
func results() -> Bool {
    guard let url = read(web, "AXURL") as? URL else { return false }
    return url.fragment?.removingPercentEncoding?.lowercased() == "search/" + query
}
if !results() {
    guard original.fragment == "inbox",
          let search = find(web, "AXTextField", { has($0, "searchboxInputFontClass") }),
          (read(search, "AXValue") as? String) == "" else { finish("skip") }
    check()
    guard AXUIElementSetAttributeValue(search, "AXFocused" as CFString, kCFBooleanTrue) == .success,
          AXUIElementSetAttributeValue(search, "AXValue" as CFString, query as CFString) == .success else { pauseSelection() }
    usleep(50000)
    check()
    guard (read(search, "AXValue") as? String) == query,
          let focus = child(app, "AXFocusedUIElement"), CFEqual(focus, search),
          let down = CGEvent(keyboardEventSource: nil, virtualKey: 36, keyDown: true),
          let up = CGEvent(keyboardEventSource: nil, virtualKey: 36, keyDown: false) else { pauseSelection() }
    down.flags = []; up.flags = []
    down.postToPid(pid); up.postToPid(pid)
    usleep(120000)
    let after = inputs()
    guard after == baseline || (after[3] == baseline[3] &+ 1 && after.enumerated().allSatisfy({ $0.offset == 3 || $0.element == baseline[$0.offset] })) else { pauseSelection() }
    baseline = after
    for _ in 0..<25 {
        check()
        if results() { break }
        usleep(60000)
    }
}
check()
guard results() else { pauseSelection() }
usleep(160000)
guard let table = find(web, "AXTable", { has($0, "zt") }) else { finish("skip") }
let rows = children(table, "AXRows")
guard !rows.isEmpty, rows.count < 50 else { finish("skip") }
let prefix = "[" + slug + "]"
func matches(_ row: Element) -> Bool {
    (read(row, "AXTitle") as? String)?.lowercased().contains(prefix) == true
}
func selected(_ row: Element) -> Bool { has(row, "x7") }
let targets = rows.filter(matches)
guard !targets.isEmpty, !rows.contains(where: { selected($0) && !matches($0) }) else { finish("skip") }
func verify() {
    check()
    let current = children(table, "AXRows")
    guard results(), current.count == rows.count, zip(current, rows).allSatisfy({ CFEqual($0, $1) }) else { pauseSelection() }
}
for row in targets where !selected(row) {
    guard let box = find(row, "AXCheckBox", { has($0, "oZ-jc") }) else { pauseSelection() }
    verify()
    guard matches(row), !selected(row), AXUIElementPerformAction(box, "AXPress" as CFString) == .success else { pauseSelection() }
    for _ in 0..<10 {
        if selected(row) { break }
        usleep(15000)
    }
    guard selected(row) else { pauseSelection() }
}
verify()
guard rows.allSatisfy({ selected($0) == matches($0) }), rows.filter(selected).count == targets.count else { pauseSelection() }
finish(String(targets.count))
