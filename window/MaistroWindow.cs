// The Maistro window. It shows the app with WebView2 (part of Windows 11), so no browser is needed.
// scripts/build-window.mjs compiles this with the C# compiler that is part of Windows, so only C# 5 works here.
//   MaistroWindow.exe --data <folder> --exe <Maistro.exe> --pipe       started by launcher.js, which sends lines: say, go, fail
//   MaistroWindow.exe --data <folder> --exe <Maistro.exe> --url <url>  brings the open window to the front, or opens one
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: TargetFramework(".NETFramework,Version=v4.8")]
[assembly: AssemblyTitle("Maistro")]
[assembly: AssemblyProduct("Maistro")]
[assembly: AssemblyCompany("Spell Stack Studios")]

static class Program {
  [STAThread]
  static void Main(string[] a) {
    var o = new Dictionary<string, string>();
    for (int i = 0; i < a.Length; i++) if (a[i].StartsWith("--")) o[a[i].Substring(2)] = i + 1 < a.Length && !a[i + 1].StartsWith("--") ? a[++i] : "";
    if (!o.ContainsKey("data")) return;
    // One window per data folder. A second start only brings the first one to the front.
    string id = "Maistro-" + Path.GetFullPath(o["data"]).ToLowerInvariant().Replace('\\', '/');
    bool first;
    using (var one = new Mutex(true, "Local\\" + id, out first)) {
      if (!first && !o.ContainsKey("pipe")) { Native.ToFront(id); return; }
      // After an update the window of the old version may need a moment to close.
      if (!first) try { one.WaitOne(10000); } catch (AbandonedMutexException) { }
      Application.EnableVisualStyles();
      Application.SetCompatibleTextRenderingDefault(false);
      Application.Run(new Window(o, id));
    }
  }
}

class Window : Form {
  static readonly Color Back = Color.FromArgb(8, 19, 15), Ink = Color.FromArgb(227, 239, 233), Accent = Color.FromArgb(255, 154, 61);
  readonly Dictionary<string, string> o;
  readonly string id, data, place;
  readonly Label text = new Label();
  readonly LinkLabel link = new LinkLabel();
  readonly PictureBox logo = new PictureBox();
  WebView2 web;
  Uri home;

  public Window(Dictionary<string, string> options, string name) {
    o = options; id = name; data = Path.GetFullPath(o["data"]); place = Path.Combine(data, "window.txt");
    Text = "Maistro"; BackColor = Back; MinimumSize = new Size(420, 480);
    try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
    logo.SizeMode = PictureBoxSizeMode.Zoom;
    try { logo.Image = Image.FromStream(Assembly.GetExecutingAssembly().GetManifestResourceStream("logo")); } catch { }
    text.ForeColor = Ink; text.Font = new Font("Segoe UI", 12f); text.TextAlign = ContentAlignment.TopCenter; text.Text = "Starting Maistro\u2026"; text.UseMnemonic = false;
    link.LinkColor = Accent; link.ActiveLinkColor = Ink; link.Font = new Font("Segoe UI", 11f); link.TextAlign = ContentAlignment.TopCenter; link.Visible = false;
    link.LinkClicked += (s, e) => Outside((string)link.Tag);
    Controls.Add(logo); Controls.Add(text); Controls.Add(link);
    Resize += (s, e) => Arrange();
    Remembered(); Arrange();
  }

  void Arrange() {
    float f = DeviceDpi / 96f; Func<int, int> d = n => (int)(n * f);
    int w = Math.Max(d(200), ClientSize.Width - d(48)), y = Math.Max(d(24), ClientSize.Height / 2 - d(130));
    logo.SetBounds((ClientSize.Width - d(96)) / 2, y, d(96), d(96));
    text.SetBounds(d(24), y + d(120), w, d(120)); link.SetBounds(d(24), y + d(244), w, d(32));
  }

  // Opens where it was closed last time, unless that screen is gone.
  void Remembered() {
    var area = Screen.PrimaryScreen.WorkingArea;
    StartPosition = FormStartPosition.Manual;
    int w = Math.Min(1440, area.Width * 9 / 10), h = Math.Min(920, area.Height * 9 / 10);
    Bounds = new Rectangle(area.X + (area.Width - w) / 2, area.Y + (area.Height - h) / 2, w, h);
    try {
      var p = Array.ConvertAll(File.ReadAllText(place).Split(' '), int.Parse); var r = new Rectangle(p[0], p[1], p[2], p[3]);
      foreach (var s in Screen.AllScreens) { var i = Rectangle.Intersect(s.WorkingArea, r); if (i.Width > 200 && i.Height > 200) { Bounds = r; break; } }
      if (p[4] == 1) WindowState = FormWindowState.Maximized;
    } catch { }
  }

  protected override void OnHandleCreated(EventArgs e) {
    base.OnHandleCreated(e);
    int on = 1; try { Native.DwmSetWindowAttribute(Handle, 20, ref on, 4); } catch { } // dark title bar
    Native.SetProp(Handle, id, new IntPtr(1));
    string exe; if (o.TryGetValue("exe", out exe) && exe != "") try { Native.Pin(Handle, exe); } catch { }
  }

  protected override void OnShown(EventArgs e) {
    base.OnShown(e); Activate();
    string url; if (o.TryGetValue("url", out url)) Go(url);
    if (!o.ContainsKey("pipe")) return;
    var t = new Thread(() => {
      var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)); string l;
      try { while ((l = input.ReadLine()) != null) { string line = l; BeginInvoke((Action)(() => Told(line))); } } catch { }
      try { BeginInvoke((Action)Close); } catch { } // Maistro itself has stopped
    });
    t.IsBackground = true; t.Start();
  }

  void Told(string line) {
    int i = line.IndexOf(' '); string what = i < 0 ? line : line.Substring(0, i), rest = i < 0 ? "" : line.Substring(i + 1);
    if (what == "go") Go(rest);
    else if (what == "say") text.Text = rest;
    else if (what == "fail") { Drop(); text.Text = rest; Activate(); }
  }

  void Drop() { if (web == null) return; Controls.Remove(web); web.Dispose(); web = null; }

  async void Go(string url) {
    home = new Uri(url);
    try {
      var w = web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Back, Visible = false };
      Controls.Add(w);
      // Maistro keeps working for Unreal and the API while the window is covered or minimised.
      var args = "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --autoplay-policy=no-user-gesture-required " + Environment.GetEnvironmentVariable("MAISTRO_WINDOW_ARGS");
      var env = await CoreWebView2Environment.CreateAsync(null, data, new CoreWebView2EnvironmentOptions(args.Trim()));
      await w.EnsureCoreWebView2Async(env);
      if (web != w) return;
      var c = w.CoreWebView2;
      c.Settings.IsStatusBarEnabled = false; c.Settings.IsPasswordAutosaveEnabled = false; c.Settings.IsGeneralAutofillEnabled = false;
      c.NewWindowRequested += (s, e) => { e.Handled = true; Outside(e.Uri); };
      c.NavigationStarting += (s, e) => { if (!Ours(e.Uri)) { e.Cancel = true; Outside(e.Uri); } };
      c.PermissionRequested += (s, e) => {
        if (Ours(e.Uri) && (e.PermissionKind == CoreWebView2PermissionKind.Microphone || e.PermissionKind == CoreWebView2PermissionKind.ClipboardRead || e.PermissionKind == CoreWebView2PermissionKind.MultipleAutomaticDownloads)) e.State = CoreWebView2PermissionState.Allow;
      };
      c.WebMessageReceived += (s, e) => { string m = ""; try { m = e.TryGetWebMessageAsString(); } catch { } if (Ours(e.Source) && m.StartsWith("open ")) Outside(m.Substring(5)); };
      c.NavigationCompleted += (s, e) => { if (e.IsSuccess) { w.Visible = true; w.BringToFront(); w.Focus(); } else if (!w.Visible) text.Text = "Maistro did not answer. Close this window and open Maistro again."; };
      c.ProcessFailed += (s, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) c.Reload(); };
      c.Navigate(url);
    } catch (Exception e) {
      if (IsDisposed || Disposing) return;
      Drop();
      // Very old or stripped down Windows. Maistro still works, in the browser, and this window is what stops it.
      bool missing = e is WebView2RuntimeNotFoundException;
      text.Text = (missing ? "A part of Windows that shows this window (WebView2) is missing, so Maistro opened in your browser." : "The window could not open, so Maistro opened in your browser. " + e.Message) + " Keep this window open while you use it.";
      if (missing) { link.Text = "Get WebView2 from Microsoft"; link.Tag = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"; link.Visible = true; }
      Outside(url);
    }
  }

  bool Ours(string u) { Uri x; return Uri.TryCreate(u, UriKind.Absolute, out x) && (x.Scheme == home.Scheme && x.Authority == home.Authority || u == "about:blank"); }

  // Websites belong in the browser. Anything that is not a web address is never started.
  static void Outside(string u) {
    Uri x; if (!Uri.TryCreate(u, UriKind.Absolute, out x) || x.Scheme != "http" && x.Scheme != "https") return;
    try { Process.Start(new ProcessStartInfo(x.AbsoluteUri) { UseShellExecute = true }); } catch { }
  }

  protected override void OnFormClosing(FormClosingEventArgs e) {
    base.OnFormClosing(e); if (e.Cancel) return;
    var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
    try { Directory.CreateDirectory(data); File.WriteAllText(place, r.X + " " + r.Y + " " + r.Width + " " + r.Height + " " + (WindowState == FormWindowState.Maximized ? 1 : 0)); } catch { }
    // What the page saved last must be on the disk before this program ends.
    if (web != null && web.CoreWebView2 != null) {
      Hide();
      try { var b = Process.GetProcessById((int)web.CoreWebView2.BrowserProcessId); web.Dispose(); b.WaitForExit(5000); } catch { }
    }
    Native.RemoveProp(Handle, id);
  }
}

static class Native {
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr h, int what, ref int value, int size);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool SetProp(IntPtr h, string name, IntPtr v);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr RemoveProp(IntPtr h, string name);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetProp(IntPtr h, string name);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int how);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr h, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IPropertyStore s);
  delegate bool Each(IntPtr h, IntPtr p);

  public static void ToFront(string id) {
    for (int i = 0; i < 20; i++) {
      IntPtr w = IntPtr.Zero;
      EnumWindows((h, p) => { if (GetProp(h, id) == IntPtr.Zero) return true; w = h; return false; }, IntPtr.Zero);
      if (w == IntPtr.Zero) { Thread.Sleep(250); continue; } // it is still opening
      if (IsIconic(w)) ShowWindow(w, 9);
      SetForegroundWindow(w); // if Windows does not allow it, the taskbar button blinks
      return;
    }
  }

  // A pinned taskbar button must start Maistro.exe, not this helper.
  public static void Pin(IntPtr h, string exe) {
    var iid = new Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"); IPropertyStore s;
    if (SHGetPropertyStoreForWindow(h, ref iid, out s) != 0) return;
    Put(s, 2, "\"" + exe + "\""); Put(s, 3, exe + ",0"); Put(s, 4, "Maistro"); Put(s, 5, "SpellStackStudios.Maistro");
    s.Commit(); Marshal.ReleaseComObject(s);
  }
  static void Put(IPropertyStore s, uint n, string v) {
    var k = new Key { id = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), n = n }; var p = new Value { type = 31, text = Marshal.StringToCoTaskMemUni(v) };
    s.SetValue(ref k, ref p); Marshal.FreeCoTaskMem(p.text);
  }
  [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Key { public Guid id; public uint n; }
  [StructLayout(LayoutKind.Sequential)] struct Value { public ushort type, a, b, c; public IntPtr text, more; }
  [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPropertyStore {
    [PreserveSig] int GetCount(out uint n); [PreserveSig] int GetAt(uint i, out Key k); [PreserveSig] int GetValue(ref Key k, out Value v);
    [PreserveSig] int SetValue(ref Key k, ref Value v); [PreserveSig] int Commit();
  }
}
