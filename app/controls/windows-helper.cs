// Reads the buttons of the window in front through Windows UI Automation.
// It runs in its own process, because a single app that doesn't answer can block
// it for good. Requests carry only a process ID, flags, a window token and a point.
//
// Releases contain it already built and signed, so nothing is compiled on
// people's computers. Build it with "npm run windows-helper".
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Automation;

[assembly: AssemblyTitle("Opensky screen controls")]
[assembly: AssemblyProduct("Opensky")]
[assembly: AssemblyVersion("1.0.0.0")]

public sealed class ControlInfo {
  public string id, role, name;
  public double x, y, width, height;
  public bool? state;

  public bool Same(ControlInfo other) {
    return other != null && id == other.id && role == other.role && name == other.name &&
      x == other.x && y == other.y && width == other.width && height == other.height &&
      state == other.state;
  }
}

// Words, or a box to type in. Only read when the request asks for them.
public sealed class TextInfo {
  public string role, name, value;
  public bool focus;
  public double x, y, width, height;
}

public sealed class Place {
  public string id;
  public double x, y, width, height;

  public static Place From(Rect box) {
    return box.IsEmpty || box.Width < 1 || box.Height < 1 ? null :
      new Place { x = box.X, y = box.Y, width = box.Width, height = box.Height };
  }
}

public sealed class FocusInfo {
  public string window;
  public Place frame, field, outer, visible;
}

public sealed class ActiveWindow {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr window, out int pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr window);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out WindowRect rect);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(
    IntPtr window, int attribute, out WindowRect rect, int size);
  struct WindowRect {
    public int left, top, right, bottom;
    public Place Box() {
      return new Place { x = left, y = top, width = right - left, height = bottom - top };
    }
  }
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, int flags);
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Pixel point);
  struct Pixel { public int x, y; }

  public string window;
  public List<ControlInfo> controls = new List<ControlInfo>();
  public List<TextInfo> text;
  public bool truncated;
  public bool pointerOnly;
  readonly IntPtr handle;
  readonly Pixel? anchor;
  readonly int owner, self;
  readonly AutomationElement root;
  readonly CacheRequest cache = new CacheRequest();
  readonly TreeWalker walker = TreeWalker.ControlViewWalker;
  readonly Stopwatch timer = Stopwatch.StartNew();
  int remaining = 512;
  AutomationElement target;

  static readonly SHA256 sha = SHA256.Create();

  static string Identity(AutomationElement element, string prefix) {
    int[] id = element.GetRuntimeId();
    if (id == null || id.Length == 0) throw new InvalidOperationException();
    var bytes = Encoding.UTF8.GetBytes(prefix + ":" + String.Join(".", id));
    return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
  }

  public ActiveWindow(int self) : this(self, null) {}

  public ActiveWindow(int self, int x, int y) : this(self, new Pixel { x = x, y = y }) {}

  ActiveWindow(int self, Pixel? point) {
    this.self = self;
    // PER_MONITOR_AWARE_V2 keeps the native hit test in UIA physical pixels.
    if (SetThreadDpiAwarenessContext(new IntPtr(-4)) == IntPtr.Zero)
      throw new InvalidOperationException();
    anchor = point;
    handle = point.HasValue ? GetAncestor(WindowFromPoint(point.Value), 2) : GetForegroundWindow();
    GetWindowThreadProcessId(handle, out owner);
    if (self <= 0 || owner == self || owner <= 0 || !Active()) throw new InvalidOperationException();
    root = AutomationElement.FromHandle(handle);
    if (root.Current.ProcessId == self || root.Current.IsPassword || root.Current.IsOffscreen)
      throw new InvalidOperationException();
    using (var app = Process.GetProcessById(owner))
      window = Identity(root, owner + ":" + app.StartTime.Ticks + ":" + handle);
    cache.Add(AutomationElement.ControlTypeProperty);
    cache.Add(AutomationElement.ProcessIdProperty);
    cache.Add(AutomationElement.IsPasswordProperty);
    cache.Add(AutomationElement.IsOffscreenProperty);
    cache.Add(AutomationElement.IsEnabledProperty);
    cache.Add(AutomationElement.BoundingRectangleProperty);
    cache.Add(AutomationElement.IsTogglePatternAvailableProperty);
  }

  public bool Active() {
    int pid;
    var front = GetForegroundWindow();
    bool visible = anchor.HasValue ?
      front != IntPtr.Zero && front != handle && GetAncestor(WindowFromPoint(anchor.Value), 2) == handle :
      front == handle;
    return handle != IntPtr.Zero && visible &&
      GetWindowThreadProcessId(handle, out pid) != 0 && pid == owner &&
      IsWindowVisible(handle) && IsWindowEnabled(handle) && !IsIconic(handle);
  }

  // Which control gets the keys. Only an opaque ID and a place. Its name, kind
  // and text are never asked for.
  public static FocusInfo Focus(int self) {
    var view = new ActiveWindow(self);
    var info = new FocusInfo {
      window = view.window, frame = Place.From(view.root.Current.BoundingRectangle)
    };
    try {
      var element = AutomationElement.FocusedElement;
      if (element != null && element.Current.ProcessId != self && element.Current.HasKeyboardFocus &&
          !Automation.Compare(element, view.root)) {
        var field = Place.From(element.Current.BoundingRectangle);
        if (field != null) {
          field.id = Identity(element, view.window);
          info.field = field;
        }
      }
    } catch (Exception) {
      info.field = null;
    }
    // GetWindowRect includes invisible resize borders on maximized windows.
    // DWM reports the visible frame in the same physical screen coordinates.
    WindowRect outer, visible;
    if (IsZoomed(view.handle) && GetWindowRect(view.handle, out outer) &&
        DwmGetWindowAttribute(view.handle, 9 /* DWMWA_EXTENDED_FRAME_BOUNDS */,
          out visible, Marshal.SizeOf(typeof(WindowRect))) == 0) {
      info.outer = outer.Box();
      info.visible = visible.Box();
    }
    return view.Active() ? info : null;
  }

  bool Allowed(AutomationElement element) {
    var info = element.Cached;
    var type = info.ControlType;
    return info.ProcessId > 0 && info.ProcessId != self && info.IsEnabled && !info.IsPassword && !info.IsOffscreen &&
      type != ControlType.Edit && type != ControlType.ComboBox && type != ControlType.Spinner &&
      type != ControlType.Window;
  }

  static string Role(ControlType type) {
    if (type == ControlType.Button) return "button";
    if (type == ControlType.Hyperlink) return "link";
    if (type == ControlType.CheckBox) return "checkbox";
    if (type == ControlType.TabItem) return "tab";
    if (type == ControlType.RadioButton) return "radio";
    if (type == ControlType.MenuItem) return "menuitem";
    return null;
  }

  AutomationElement Hit(int x, int y, AutomationElement expected = null) {
    var hwnd = WindowFromPoint(new Pixel { x = x, y = y });
    if (hwnd == IntPtr.Zero || GetAncestor(hwnd, 2 /* GA_ROOT */) != handle) return null;
    var element = AutomationElement.FromPoint(new Point(x, y));
    // A button's caption or icon can be the deepest element at its center.
    for (int i = 0; i < 4 && element != null; i++) {
      if (expected != null && Automation.Compare(element, expected)) return element;
      var type = element.Current.ControlType;
      if (type != ControlType.Text && type != ControlType.Image) return element;
      element = walker.GetParent(element);
    }
    return null;
  }

  // Ignore UIA defaults. A missing pattern must never look like "off".
  static bool? State(AutomationElement element, string role, bool cached = false) {
    Func<AutomationProperty, object> get = property => cached ?
      element.GetCachedPropertyValue(property, true) : element.GetCurrentPropertyValue(property, true);
    if (role == "checkbox" || role == "switch") {
      var value = get(TogglePattern.ToggleStateProperty);
      if (value is ToggleState) {
        if ((ToggleState)value == ToggleState.On) return true;
        if ((ToggleState)value == ToggleState.Off) return false;
      }
    } else if (role == "radio" || role == "tab") {
      return get(SelectionItemPattern.IsSelectedProperty) as bool?;
    } else if (role == "menuitem") {
      var value = get(ExpandCollapsePattern.ExpandCollapseStateProperty);
      if (value is ExpandCollapseState) {
        if ((ExpandCollapseState)value == ExpandCollapseState.Expanded) return true;
        if ((ExpandCollapseState)value == ExpandCollapseState.Collapsed) return false;
      }
    }
    return null;
  }

  ControlInfo Read(AutomationElement element, int? hitX = null, int? hitY = null) {
    var info = element.Cached;
    string role = Role(info.ControlType);
    var box = info.BoundingRectangle;
    if (role == null || box.IsEmpty || box.Width < 1 || box.Height < 1) return null;
    int x = checked((int)Math.Floor(box.X + box.Width / 2));
    int y = checked((int)Math.Floor(box.Y + box.Height / 2));
    if (hitX != x || hitY != y) {
      var hit = Hit(x, y, element);
      if (hit == null || !Automation.Compare(element, hit)) return null;
    }
    if (role == "button" && (bool)element.GetCachedPropertyValue(AutomationElement.IsTogglePatternAvailableProperty))
      role = "switch";
    // Never cache Name across the tree or inspect text/value patterns.
    string name = element.Current.Name;
    if (String.IsNullOrWhiteSpace(name) || name.Length > 96) return null;
    return new ControlInfo {
      id = Identity(element, info.ProcessId.ToString()), role = role, name = name,
      state = State(element, role),
      x = box.X, y = box.Y, width = box.Width, height = box.Height
    };
  }

  bool Done(bool named) {
    // A local name lookup must finish the walk to establish uniqueness.
    // Keep the ordinary model map small even on a busy desktop.
    if (remaining <= 0 || timer.ElapsedMilliseconds >= (named ? 3000 : 600) ||
        (!named && controls.Count >= 96))
      truncated = true;
    return truncated;
  }

  public void Walk(bool named) { Visit(root, 0, named); }

  void Visit(AutomationElement parent, int depth, bool named) {
    if (Done(named) || (!named && depth >= 32)) return;
    var node = walker.GetFirstChild(parent, cache);
    if (depth >= 32 && node != null) { truncated = true; return; }
    while (node != null && !Done(named)) {
      remaining--;
      if (Allowed(node)) {
        var row = Read(node);
        if (row != null) controls.Add(row);
        Visit(node, depth + 1, named);
      }
      if (Done(named)) return;
      node = walker.GetNextSibling(node, cache);
    }
  }

  static string Short(string words, int most) {
    return words == null ? "" : words.Length > most ? words.Substring(0, most) : words;
  }

  // Everything readable in one question, since asking a page about one element
  // at a time takes seconds. Password boxes are left out, with all they contain.
  // A control isn't hit-tested here. Probe does that right before a click.
  public void ReadAll() {
    text = new List<TextInfo>();
    var all = new CacheRequest { TreeFilter = Automation.ControlViewCondition };
    foreach (var property in new AutomationProperty[] {
      AutomationElement.NameProperty, AutomationElement.ControlTypeProperty,
      AutomationElement.ProcessIdProperty, AutomationElement.RuntimeIdProperty,
      AutomationElement.IsPasswordProperty, AutomationElement.IsOffscreenProperty,
      AutomationElement.IsEnabledProperty, AutomationElement.BoundingRectangleProperty,
      AutomationElement.HasKeyboardFocusProperty, AutomationElement.IsTogglePatternAvailableProperty,
      ValuePattern.ValueProperty, ValuePattern.IsReadOnlyProperty,
      TogglePattern.ToggleStateProperty, SelectionItemPattern.IsSelectedProperty,
      ExpandCollapsePattern.ExpandCollapseStateProperty
    }) all.Add(property);
    AutomationElementCollection found;
    using (all.Activate())
      found = root.FindAll(TreeScope.Descendants, new AndCondition(
        new PropertyCondition(AutomationElement.IsOffscreenProperty, false),
        new PropertyCondition(AutomationElement.IsPasswordProperty, false)));
    foreach (AutomationElement element in found) {
      if (controls.Count >= 400 || text.Count >= 600) { truncated = true; break; }
      var info = element.Cached;
      var box = info.BoundingRectangle;
      if (info.ProcessId <= 0 || info.ProcessId == self || info.IsPassword || info.IsOffscreen ||
          box.IsEmpty || box.Width < 1 || box.Height < 1) continue;
      var type = info.ControlType;
      string name = info.Name;
      string role = Role(type);
      if (role != null) {
        if (!info.IsEnabled || String.IsNullOrWhiteSpace(name)) continue;
        if (name.Length <= 96) {
          if (role == "button" && (bool)element.GetCachedPropertyValue(AutomationElement.IsTogglePatternAvailableProperty))
            role = "switch";
          controls.Add(new ControlInfo {
            id = Identity(element, info.ProcessId.ToString()), role = role, name = name,
            state = State(element, role, true),
            x = box.X, y = box.Y, width = box.Width, height = box.Height
          });
          continue;
        }
      }
      bool field = role == null && info.IsEnabled && (type == ControlType.Edit || type == ControlType.ComboBox ||
        (type == ControlType.Document &&
          Object.Equals(element.GetCachedPropertyValue(ValuePattern.IsReadOnlyProperty, true), false)));
      if (!field && role == null && type != ControlType.Text) continue;
      if (!field && String.IsNullOrWhiteSpace(name)) continue;
      text.Add(new TextInfo {
        role = field ? "textbox" : "text", name = Short(name, 1000),
        value = field ? Short(element.GetCachedPropertyValue(ValuePattern.ValueProperty, true) as string, 1000) : null,
        focus = field && info.HasKeyboardFocus,
        x = box.X, y = box.Y, width = box.Width, height = box.Height
      });
    }
  }

  public void Probe(int x, int y) {
    var hit = Hit(x, y);
    if (hit == null) return;
    var node = hit.GetUpdatedCache(cache);
    var ancestor = node;
    for (int depth = 0; depth < 32 && ancestor != null; depth++) {
      if (!Allowed(ancestor)) return;
      ancestor = walker.GetParent(ancestor, cache);
      if (ancestor != null && Automation.Compare(ancestor, root)) {
        var row = Read(node, x, y);
        if (row == null) return;
        // A visible button may have no InvokePattern. Keep its identity for
        // read-only checks, but never arm an invocation for that button.
        object pattern;
        pointerOnly = row.role == "button" &&
          !node.TryGetCurrentPattern(InvokePattern.Pattern, out pattern);
        if (!pointerOnly) target = node;
        controls.Add(row);
        return;
      }
    }
  }

  public bool Press() {
    object pattern;
    if (target == null || controls.Count != 1 || controls[0].role != "button" ||
        !target.TryGetCurrentPattern(InvokePattern.Pattern, out pattern)) return false;
    var current = target.GetUpdatedCache(cache);
    if (!Allowed(current) || !controls[0].Same(Read(current)) ||
        !current.Current.IsEnabled || !Active()) return false;
    ((InvokePattern)pattern).Invoke();
    return true;
  }
}

// Reads one request per line from Opensky and answers on its own output. It has
// no window, opens no files and no connections, and ends with its input.
public static class Helper {
  static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 1 << 20 };
  static StreamWriter writer;

  static void Send(object value) { writer.WriteLine(json.Serialize(value)); }

  static object Get(IDictionary<string, object> request, string key) {
    object value;
    return request.TryGetValue(key, out value) ? value : null;
  }
  static int Number(IDictionary<string, object> request, string key) {
    object value = Get(request, key);
    return value is int ? (int)value : 0;
  }
  static bool Flag(IDictionary<string, object> request, string key) {
    object value = Get(request, key);
    return value is bool && (bool)value;
  }

  [MTAThread]
  public static int Main() {
    writer = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
    var reader = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
    try {
      string line = reader.ReadLine();
      if (line == null) return 0;
      var request = json.Deserialize<Dictionary<string, object>>(line);
      return Flag(request, "follow") ? Follow(reader, line) : Once(reader, request);
    } catch (Exception) {
      // The reason could quote another app, so only say that it failed.
      return 1;
    }
  }

  // Starting takes a moment, so this one stays and answers until its input
  // closes. It only reads, and looks again every time.
  static int Follow(TextReader reader, string line) {
    for (; line != null; line = reader.ReadLine()) {
      var request = json.Deserialize<Dictionary<string, object>>(line);
      int self = Number(request, "self");
      var window = Get(request, "window") as string;
      var reply = new Dictionary<string, object> { { "id", Get(request, "id") }, { "focus", null } };
      try {
        bool named = Flag(request, "named");
        if (Flag(request, "text") && self != 0) {
          var view = new ActiveWindow(self);
          view.ReadAll();
          if (view.Active()) reply["view"] = view;
        } else if ((named || Flag(request, "walk")) && self != 0) {
          // Never cache a previous walk. Only the process is reused.
          var view = new ActiveWindow(self);
          view.Walk(named);
          if (view.Active()) reply["view"] = view;
        } else if (window != null) {
          var view = new ActiveWindow(self);
          if (view.window == window) {
            view.Probe(Number(request, "x"), Number(request, "y"));
            if (view.Active()) reply["view"] = view;
          }
        } else if (self != 0) reply["focus"] = ActiveWindow.Focus(self);
      } catch (Exception) {
        // An app that can't be read right now is unknown.
      }
      Send(reply);
    }
    return 0;
  }

  static int Once(TextReader reader, IDictionary<string, object> request) {
    // Starting took until here. From now on the app is being asked.
    Send("ready");
    int self = Number(request, "self");
    var at = Get(request, "at") as IDictionary<string, object>;
    var window = Get(request, "window") as string;
    var view = at == null ? new ActiveWindow(self) :
      new ActiveWindow(self, Number(at, "x"), Number(at, "y"));
    if (window == null) view.Walk(Flag(request, "named"));
    else if (window != view.window) return 1;
    else view.Probe(Number(request, "x"), Number(request, "y"));
    if (!view.Active()) return 1;
    Send(view);
    if (Flag(request, "press") && reader.ReadLine() == "invoke") Send(view.Press());
    return 0;
  }
}
