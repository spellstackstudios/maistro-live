"""Keeps this editor connected to the Maistro app.

The editor calls Maistro, not the other way round, so there are no ports, addresses or tokens to set up. Maistro
writes its address and token to %LOCALAPPDATA%/Maistro/link.json, and this file reads them from there.
A background thread waits for work; the work itself runs on Unreal's main thread, where it is safe to change a level.
"""
import json
import os
import queue
import subprocess
import threading
import time
import urllib.request
import uuid

import unreal

import maistro_tools

LINK = os.environ.get("MAISTRO_LINK") or os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/.local/share"), "Maistro", "link.json")
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # never send this through a proxy
ID = uuid.uuid4().hex[:12]
SLICE = 0.2  # seconds of work per frame, so the editor stays responsive

_todo = queue.Queue()
_info = {}
_state = {"on": False, "stop": False, "tick": time.time(), "said": None, "handle": None, "thread": None}
_waiting = []  # (job, check, deadline) for tools that finish on a later frame


def link():
    with open(LINK, encoding="utf-8") as f:
        return json.load(f)


def call(path, body, timeout):
    c = link()
    req = urllib.request.Request(
        "http://127.0.0.1:%d%s" % (int(c.get("port") or 8787), path),
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + str(c.get("token", ""))},
    )
    with HTTP.open(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def _loop():
    """Background thread: ask Maistro for work, forever. No unreal calls in here."""
    while not _state["stop"]:
        try:
            got = call("/editor/poll", dict(_info, id=ID, idle=round(time.time() - _state["tick"], 1)), 20)
            _state["on"] = True
            for job in got.get("jobs", []):
                _todo.put(job)
        except Exception:
            _state["on"] = False
            time.sleep(2)


def _reply(job, ok, result):
    body = {"id": ID, "job": job["id"], "ok": ok, "result": result}

    def send():
        for _ in range(5):
            try:
                return call("/editor/result", body, 10)
            except Exception:
                time.sleep(1)

    threading.Thread(target=send, daemon=True).start()


def _run(job):
    try:
        result = maistro_tools.run(job["tool"], job.get("args") or {})
    except Exception as e:
        return _reply(job, False, str(e) or type(e).__name__)
    if callable(result):
        _waiting.append((job, result, time.time() + 30))
    else:
        _reply(job, True, result)


def _refresh_info():
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    _info.update(
        project=unreal.Paths.get_base_filename(unreal.Paths.get_project_file_path()),
        path=unreal.Paths.convert_relative_path_to_full(unreal.Paths.get_project_file_path()),
        engine=unreal.SystemLibrary.get_engine_version().split("-")[0],
        level=world.get_name() if world else _info.get("level", ""),  # empty for a moment when the game stops
        pid=os.getpid(),
    )


def _tick(_delta):
    now = time.time()
    if now - _state["tick"] > 2 or int(now) != int(_state["tick"]):  # about once a second
        try:
            _refresh_info()
        except Exception:
            pass
    _state["tick"] = now
    if _info and not _state["thread"]:  # the editor is ready: start calling Maistro
        _state["thread"] = threading.Thread(target=_loop, name="Maistro", daemon=True)
        _state["thread"].start()
    if _state["on"] != _state["said"]:
        _state["said"] = _state["on"]
        unreal.log("Maistro: connected." if _state["on"] else "Maistro: waiting for the Maistro app. Open Maistro and it connects by itself.")
    for item in list(_waiting):
        job, check, deadline = item
        try:
            result = check()
            if result is None and now < deadline:
                continue
            _waiting.remove(item)
            _reply(job, result is not None, result if result is not None else "Unreal took too long to answer.")
        except Exception as e:
            _waiting.remove(item)
            _reply(job, False, str(e))
    while not _todo.empty() and time.time() - now < SLICE:
        _run(_todo.get())


def open_app():
    """The Maistro button: open the app, starting it first if it is closed."""
    try:
        c = link()
        if c.get("exe") and os.path.isfile(c["exe"]):  # brings its window to the front if it already runs
            return subprocess.Popen([c["exe"]])
        if _state["on"]:
            return os.startfile("http://127.0.0.1:%d" % int(c.get("port") or 8787))
    except Exception as e:
        unreal.log_warning("Maistro: " + str(e))
    unreal.EditorDialog.show_message("Maistro", "Maistro is not open. Start Maistro.exe and this project connects by itself.", unreal.AppMsgType.OK)


def show_status():
    unreal.EditorDialog.show_message(
        "Maistro",
        "Connected. Describe what you want in the Maistro app." if _state["on"] else "Not connected yet. Open Maistro.exe. This project connects by itself within a few seconds.",
        unreal.AppMsgType.OK,
    )


def _menus():
    menus = unreal.ToolMenus.get()
    icon = unreal.Name("EditorStyle")

    def entry(menu, section, name, label, tip, code, kind=unreal.MultiBlockType.MENU_ENTRY):
        e = unreal.ToolMenuEntry(name=name, type=kind)
        e.set_label(label)
        e.set_tool_tip(tip)
        e.set_icon(icon, "Icons.Play" if name == "MaistroOpen" else "Icons.Info")
        e.set_string_command(unreal.ToolMenuStringCommandType.PYTHON, "", code)
        menu.add_menu_entry(section, e)

    bar = menus.extend_menu("LevelEditor.MainMenu")
    if bar:
        sub = bar.add_sub_menu("LevelEditor.MainMenu", "", "Maistro", "Maistro", "Build with Maistro")
        sub.add_section("Maistro", "Maistro")
        entry(sub, "Maistro", "MaistroOpen", "Open Maistro", "Open the Maistro app", "import maistro_link; maistro_link.open_app()")
        entry(sub, "Maistro", "MaistroStatus", "Check connection", "See if this project is connected", "import maistro_link; maistro_link.show_status()")
    tools = menus.extend_menu("LevelEditor.LevelEditorToolBar.User")
    if tools:
        tools.add_section("Maistro", "Maistro")
        entry(tools, "Maistro", "MaistroButton", "Maistro", "Open the Maistro app", "import maistro_link; maistro_link.open_app()", unreal.MultiBlockType.TOOL_BAR_BUTTON)
    menus.refresh_all_widgets()


def stop():
    _state["stop"] = True
    if _state["handle"]:
        unreal.unregister_slate_post_tick_callback(_state["handle"])
        _state["handle"] = None


def start():
    if _state["handle"]:
        return
    try:
        _menus()
    except Exception as e:
        unreal.log_warning("Maistro: the menu could not be added (%s). The connection still works." % e)
    _state["handle"] = unreal.register_slate_post_tick_callback(_tick)
    unreal.register_python_shutdown_callback(stop)
