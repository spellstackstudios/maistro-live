# Maistro: starts the Unreal Remote Control web server (port 30010) once the editor is up.
# Needs the Remote Control API and Python Editor Script plugins (the setup file enables them in your .uproject).
import unreal

_n = [0]

def _maistro_go(dt):
    _n[0] += 1
    if _n[0] < 120:
        return
    unreal.unregister_slate_post_tick_callback(_maistro_h)
    w = unreal.EditorLevelLibrary.get_editor_world()
    for c in ("WebControl.EnableServerOnStartup 1", "WebControl.StartServer"):
        unreal.SystemLibrary.execute_console_command(w, c)
    unreal.log("Maistro: Remote Control web server requested on port 30010")

_maistro_h = unreal.register_slate_post_tick_callback(_maistro_go)
