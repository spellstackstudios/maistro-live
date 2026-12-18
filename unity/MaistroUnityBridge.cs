// Maistro Unity bridge. Goes in Assets/Editor. Editor only. Listens on 127.0.0.1:8765.
using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using UnityEditor;
using UnityEngine;

[InitializeOnLoad]
public static class MaistroUnityBridge
{
    static HttpListener L;
    static readonly ConcurrentQueue<Action> Q = new ConcurrentQueue<Action>();

    static MaistroUnityBridge()
    {
        EditorApplication.update += () => { Action a; int n = 0; while (n++ < 8 && Q.TryDequeue(out a)) a(); };
        AssemblyReloadEvents.beforeAssemblyReload += Stop;
        EditorApplication.quitting += Stop;
        Start();
    }

    static void Start()
    {
        try { L = new HttpListener(); L.Prefixes.Add("http://127.0.0.1:8765/"); L.Start(); new Thread(Loop) { IsBackground = true }.Start(); }
        catch (Exception e) { Debug.LogWarning("Maistro bridge: " + e.Message); }
    }

    static void Stop() { try { if (L != null) { L.Stop(); L.Close(); } } catch { } L = null; }

    static void Loop()
    {
        var l = L;
        while (l != null && l.IsListening) { try { Handle(l.GetContext()); } catch { } }
    }

    static string OnMain(Func<string> f)
    {
        string r = null; var d = new ManualResetEventSlim();
        Q.Enqueue(() => { try { r = f(); } catch (Exception e) { r = "error: " + e.Message; } d.Set(); });
        return d.Wait(8000) ? r : "timeout";
    }

    static string Js(string s) { return "\"" + (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n").Replace("\r", "") + "\""; }

    static void Handle(HttpListenerContext c)
    {
        string p = c.Request.Url.AbsolutePath, act = c.Request.QueryString["action"], arg = c.Request.QueryString["arg"] ?? "", body = "", res;
        try { using (var r = new StreamReader(c.Request.InputStream, Encoding.UTF8)) body = r.ReadToEnd(); } catch { }
        if (p == "/status") res = OnMain(() => "{\"ok\":true,\"unity\":" + Js(Application.unityVersion) + ",\"playing\":" + (EditorApplication.isPlaying ? "true" : "false") + "}");
        // A website can send plain requests to this computer, but not with this header.
        else if (p == "/do" && c.Request.Headers["X-Maistro"] == null) res = "{\"error\":\"not allowed\"}";
        else if (p == "/do") res = "{\"result\":" + Js(Do(act, arg, body)) + "}";
        else res = "{\"error\":\"not found\"}";
        var b = Encoding.UTF8.GetBytes(res);
        c.Response.ContentType = "application/json"; c.Response.ContentLength64 = b.Length;
        c.Response.OutputStream.Write(b, 0, b.Length); c.Response.Close();
    }

    static string Do(string act, string arg, string body)
    {
        switch (act)
        {
            case "play": return OnMain(() => { EditorApplication.isPlaying = true; return "playing"; });
            case "stop": return OnMain(() => { EditorApplication.isPlaying = false; return "stopped"; });
            case "refresh": return OnMain(() => { AssetDatabase.Refresh(); return "refreshed"; });
            case "save": return OnMain(() => { AssetDatabase.SaveAssets(); return "saved"; });
            case "menu": return OnMain(() => EditorApplication.ExecuteMenuItem(arg) ? "ran " + arg : "menu item not found: " + arg);
            case "create":
                return OnMain(() =>
                {
                    PrimitiveType t;
                    if (!Enum.TryParse<PrimitiveType>(arg, true, out t)) return "use Cube, Sphere, Capsule, Cylinder, Plane or Quad";
                    var g = GameObject.CreatePrimitive(t);
                    if (body.Length > 0) g.name = body;
                    Undo.RegisterCreatedObjectUndo(g, "Maistro create");
                    return "created " + g.name;
                });
            case "write":
                if (!arg.StartsWith("Assets/") || arg.Contains("..")) return "path must be inside Assets/";
                Directory.CreateDirectory(Path.GetDirectoryName(arg)); File.WriteAllText(arg, body); return "wrote " + arg;
            default: return "unknown action";
        }
    }
}
