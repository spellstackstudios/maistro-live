"""What Maistro can do in the editor. Each tool takes a dict and returns something simple.

A tool that changes the level is one undo step, so Ctrl+Z or Undo in Maistro takes it back.
Places and sizes are in centimetres, Z is up. Rotations are [roll, pitch, yaw] in degrees: yaw turns it on the spot.
"""
import contextlib
import io
import os
import re
import time
import traceback

import unreal

HOME = "/Game/Maistro"
SHAPES = {"cube": "Cube", "box": "Cube", "sphere": "Sphere", "ball": "Sphere", "cylinder": "Cylinder", "cone": "Cone", "plane": "Plane"}
CLASSES = {
    "point_light": "PointLight", "spot_light": "SpotLight", "rect_light": "RectLight", "directional_light": "DirectionalLight", "sun": "DirectionalLight",
    "sky_light": "SkyLight", "sky_atmosphere": "SkyAtmosphere", "fog": "ExponentialHeightFog", "player_start": "PlayerStart",
    "camera": "CameraActor", "text": "TextRenderActor", "post_process": "PostProcessVolume", "trigger": "TriggerBox", "empty": "Actor",
}


def _actors():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)


def _levels():
    return unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)


def _editor():
    return unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)


def _nums(v, n, name):
    if isinstance(v, (int, float)):
        v = [v] * n
    if not isinstance(v, (list, tuple)) or len(v) != n or not all(isinstance(x, (int, float)) for x in v):
        raise ValueError("%s must be %d numbers" % (name, n))
    return [float(x) for x in v]


def _vec(v, name):
    return unreal.Vector(*_nums(v, 3, name))


def _rot(v):
    r, p, y = _nums(v, 3, "rotate")
    return unreal.Rotator(roll=r, pitch=p, yaw=y)


def _color(v):
    """'#ff9a3d' or [r, g, b] from 0 to 1."""
    if isinstance(v, str):
        m = re.fullmatch(r"#?([0-9a-fA-F]{6})", v.strip())
        if not m:
            raise ValueError("color must look like #ff9a3d")
        v = [int(m.group(1)[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        v = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return unreal.LinearColor(*_nums(v, 3, "color"), 1.0)


def _find(name):
    name = str(name)
    every = _actors().get_all_level_actors()
    hit = [a for a in every if a.get_actor_label() == name] or [a for a in every if a.get_name() == name] or [a for a in every if a.get_actor_label().lower() == name.lower()]
    if not hit:
        close = [a.get_actor_label() for a in every if name.lower() in a.get_actor_label().lower()][:5]
        raise ValueError("Nothing in the level is called '%s'.%s" % (name, " Close: " + ", ".join(close) if close else ""))
    return hit[0]


def _asset(path):
    a = unreal.EditorAssetLibrary.load_asset(str(path)) if unreal.EditorAssetLibrary.does_asset_exist(str(path)) else None
    if not a:
        raise ValueError("There is no asset at %s" % path)
    return a


def _round(v):
    return [round(v.x, 1), round(v.y, 1), round(v.z, 1)]


def _row(a):
    r = a.get_actor_rotation()
    row = {"name": a.get_actor_label(), "type": a.get_class().get_name(), "at": _round(a.get_actor_location())}
    if abs(r.roll) + abs(r.pitch) + abs(r.yaw) > 0.1:
        row["rotate"] = [round(r.roll, 1), round(r.pitch, 1), round(r.yaw, 1)]
    if isinstance(a, unreal.StaticMeshActor):
        row["size"] = [round(x * 2, 1) for x in _round(a.get_actor_bounds(False)[1])]
    light = a.get_component_by_class(unreal.LightComponentBase)
    if light:
        row["brightness"] = round(light.get_editor_property("intensity"), 1)
    return row


# ---------- materials ----------
def _get_or_make(name, cls, factory):
    """An asset in our Materials folder, and whether it is new. If a file is damaged, use the next free name."""
    for n in [name] + ["%s_%d" % (name, i) for i in range(2, 10)]:
        path = HOME + "/Materials/" + n
        if not unreal.EditorAssetLibrary.does_asset_exist(path):
            made = unreal.AssetToolsHelpers.get_asset_tools().create_asset(n, HOME + "/Materials", cls, factory())
            if made:
                return made, True
        else:
            found = unreal.EditorAssetLibrary.load_asset(path)
            if isinstance(found, cls):
                return found, False
    raise ValueError("Unreal could not make a material in %s/Materials" % HOME)


def _base_material():
    mat, new = _get_or_make("M_Maistro", unreal.Material, unreal.MaterialFactoryNew)
    if not new:
        return mat
    lib = unreal.MaterialEditingLibrary

    def node(cls, name, value, y):
        e = lib.create_material_expression(mat, cls, -500, y)
        e.set_editor_property("parameter_name", name)
        e.set_editor_property("default_value", value)
        return e

    color = node(unreal.MaterialExpressionVectorParameter, "Color", unreal.LinearColor(0.5, 0.5, 0.5, 1), 0)
    lib.connect_material_property(color, "", unreal.MaterialProperty.MP_BASE_COLOR)
    lib.connect_material_property(node(unreal.MaterialExpressionScalarParameter, "Metallic", 0.0, 250), "", unreal.MaterialProperty.MP_METALLIC)
    lib.connect_material_property(node(unreal.MaterialExpressionScalarParameter, "Roughness", 0.7, 350), "", unreal.MaterialProperty.MP_ROUGHNESS)
    glow = lib.create_material_expression(mat, unreal.MaterialExpressionMultiply, -200, 450)
    lib.connect_material_expressions(color, "", glow, "A")
    lib.connect_material_expressions(node(unreal.MaterialExpressionScalarParameter, "Glow", 0.0, 500), "", glow, "B")
    lib.connect_material_property(glow, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    try:
        lib.recompile_material(mat)
    except Exception as e:  # an editor without graphics cannot compile it; it compiles the next time it is opened
        unreal.log_warning("Maistro: " + str(e))
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    return mat


def _colors(a):
    """Make the materials a step needs before it starts. Made inside it, Undo would break them for every later job."""
    for v in a.get("items") or [a]:
        if v.get("color") is not None and not v.get("material") and str(v.get("what") or "").lower().replace(" ", "_") not in CLASSES:
            _look(v)


def _look(v):
    return _material(v["color"], float(v.get("metallic") or 0), float(v["roughness"] if v.get("roughness") is not None else 0.7), float(v.get("glow") or 0))


def _material(color, metallic=0.0, roughness=0.7, glow=0.0, name=None):
    c = _color(color)
    auto = "MI_%02x%02x%02x_%d_%d_%d" % (*[int(max(0, min(1, x)) * 255) for x in (c.r, c.g, c.b)], round(metallic * 100), round(roughness * 100), round(glow * 10))
    mi, new = _get_or_make(re.sub(r"[^A-Za-z0-9_]", "_", str(name or auto)), unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew)
    if not new and not name and mi.get_editor_property("parent"):
        return mi  # the name says exactly what it looks like, so there is nothing to change
    lib = unreal.MaterialEditingLibrary
    lib.set_material_instance_parent(mi, _base_material())
    lib.set_material_instance_vector_parameter_value(mi, "Color", c)
    for k, v in (("Metallic", metallic), ("Roughness", roughness), ("Glow", glow)):
        lib.set_material_instance_scalar_parameter_value(mi, k, float(v))
    unreal.EditorAssetLibrary.save_loaded_asset(mi)
    return mi


# ---------- tools ----------
def look(a):
    """What is in the open level."""
    want, limit = str(a.get("find") or "").lower(), max(1, min(int(a.get("limit") or 60), 300))
    every = _actors().get_all_level_actors()
    world = _editor().get_editor_world()
    hit = [x for x in every if want in x.get_actor_label().lower() or want in x.get_class().get_name().lower()]
    kinds = {}
    for x in every:
        k = x.get_class().get_name()
        kinds[k] = kinds.get(k, 0) + 1
    out = {
        "level": world.get_name() if world else "", "count": len(every),
        "kinds": dict(sorted(kinds.items(), key=lambda kv: -kv[1])[:25]),
        "selected": [x.get_actor_label() for x in _actors().get_selected_level_actors()][:20],
        "things": [_row(x) for x in hit[:limit]],
    }
    cam = _editor().get_level_viewport_camera_info()
    if cam:
        out["camera"] = {"at": _round(cam[0]), "yaw": round(cam[1].yaw), "pitch": round(cam[1].pitch)}
    if len(hit) > limit:
        out["more"] = len(hit) - limit
    return out


def _light(actor, v):
    c = actor.get_component_by_class(unreal.LightComponentBase)
    if not c:
        return
    c.set_mobility(unreal.ComponentMobility.MOVABLE)  # lights up straight away, no lighting build
    if v.get("color") is not None:
        c.set_light_color(_color(v["color"]))
    if v.get("brightness") is not None:
        if isinstance(c, unreal.LocalLightComponent):  # projects differ in their default unit, and a candela is far brighter than a lumen
            c.set_intensity_units(unreal.LightUnits.LUMENS)
        c.set_editor_property("intensity", float(v["brightness"]))
    if v.get("reach") is not None and isinstance(c, unreal.LocalLightComponent):
        c.set_attenuation_radius(float(v["reach"]))


def _apply(actor, v):
    """The settings shared by add and change."""
    if v.get("at") is not None:
        actor.set_actor_location(_vec(v["at"], "at"), False, False)
    if v.get("rotate") is not None:
        actor.set_actor_rotation(_rot(v["rotate"]), False)
    mesh = actor.get_component_by_class(unreal.StaticMeshComponent)
    if v.get("scale") is not None:
        actor.set_actor_scale3d(_vec(v["scale"], "scale"))
    if v.get("size") is not None:
        size = _nums(v["size"], 3, "size")
        if not mesh or not mesh.static_mesh:
            raise ValueError("size only works on shapes and meshes. Use scale.")
        b = mesh.static_mesh.get_bounding_box()
        full = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]
        actor.set_actor_scale3d(unreal.Vector(*[size[i] / full[i] if full[i] > 0.01 else 1.0 for i in range(3)]))
    if v.get("material"):
        if not mesh:
            raise ValueError("material only works on shapes and meshes")
        mesh.set_material(0, _asset(v["material"]))
    elif v.get("color") is not None and mesh:
        mesh.set_material(0, _look(v))
    _light(actor, v)
    if v.get("text") is not None:
        t = actor.get_component_by_class(unreal.TextRenderComponent)
        if t:
            t.set_text(str(v["text"]))
            if v.get("color") is not None:
                t.set_text_render_color(unreal.Color(*[int(max(0, min(1, x)) * 255) for x in _srgb(v["color"])], 255))
    if v.get("folder"):
        actor.set_folder_path(str(v["folder"]))
    if v.get("visible") is not None:
        actor.set_is_temporarily_hidden_in_editor(not v["visible"])
        actor.set_actor_hidden_in_game(not v["visible"])
    for k, val in (v.get("props") or {}).items():
        target, key = actor, k
        if "." in k:
            part, key = k.split(".", 1)
            target = next((c for c in actor.get_components_by_class(unreal.ActorComponent) if c.get_name().lower() == part.lower()), None)
            if not target:
                raise ValueError("%s has no part called %s" % (actor.get_actor_label(), part))
        target.set_editor_property(key, val)


def _srgb(v):
    if isinstance(v, str):
        h = v.strip().lstrip("#")
        return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x ** (1 / 2.2) for x in _nums(v, 3, "color")]


def add(a):
    """Put one thing, or a list of items, in the level."""
    items = a.get("items") or [a]
    if len(items) > 500:
        raise ValueError("That is more than 500 things at once. Split it up.")
    made = []
    try:
        for v in items:
            what = str(v.get("what") or "").strip()
            key = what.lower().replace(" ", "_")
            at, turn = _vec(v.get("at") or [0, 0, 0], "at"), _rot(v.get("rotate") or [0, 0, 0])
            if key in SHAPES:
                actor = _actors().spawn_actor_from_object(_asset("/Engine/BasicShapes/" + SHAPES[key]), at, turn)
            elif key in CLASSES:
                actor = _actors().spawn_actor_from_class(getattr(unreal, CLASSES[key]), at, turn)
            elif what.startswith("/"):
                actor = _actors().spawn_actor_from_object(_asset(what), at, turn)
            else:
                raise ValueError("I do not know how to add '%s'. Use one of %s, or an asset path such as /Game/Props/Chair." % (what, ", ".join(sorted(set(SHAPES) | set(CLASSES)))))
            if not actor:
                raise ValueError("Unreal could not place %s" % what)
            made.append(actor)
            actor.set_actor_label(str(v.get("name") or what.split("/")[-1].split(".")[0]))
            _apply(actor, {k: x for k, x in v.items() if k not in ("at", "rotate")})
            if not v.get("folder"):
                actor.set_folder_path("Maistro")
    except Exception:
        for x in made:  # all or nothing, so a failed step leaves no mess behind
            _actors().destroy_actor(x)
        raise
    return {"added": [x.get_actor_label() for x in made]}


def change(a):
    """Move, resize, recolour or rename things that are already there."""
    done, bad = [], []
    for v in a.get("items") or [a]:
        actor = None
        try:
            actor = _find(v.get("name"))
            actor.modify()
            _apply(actor, v)
            if v.get("rename"):
                actor.set_actor_label(str(v["rename"]))
        except Exception as e:
            bad.append("%s: %s" % (v.get("name"), e))
        if actor:
            done.append(_row(actor))
    if bad and not done:
        raise ValueError(" ".join(bad))
    return {"changed": done, "problems": bad} if bad else {"changed": done}


def remove(a):
    names = a.get("names") or ([a["name"]] if a.get("name") else [])
    if not names:
        raise ValueError("Say which things to remove in names")
    found = [_find(n) for n in names]
    labels = [x.get_actor_label() for x in found]
    if not _actors().destroy_actors(found):
        raise ValueError("Unreal did not remove them")
    return {"removed": labels}


def assets(a):
    """Find meshes, Blueprints and other files in the project."""
    words = [w for w in re.split(r"\s+", str(a.get("find") or "").lower()) if w]
    kind, limit = str(a.get("type") or "").lower(), max(1, min(int(a.get("limit") or 40), 200))
    out, more = [], 0
    for d in unreal.AssetRegistryHelpers.get_asset_registry().get_assets_by_path(str(a.get("folder") or "/Game"), recursive=True):
        path, cls = str(d.package_name), str(d.asset_class_path.asset_name)
        if "/__External" in path:  # Unreal's own files for big worlds
            continue
        if all(w in path.lower() for w in words) and kind in cls.lower():
            if len(out) < limit:
                out.append({"path": path, "type": cls})
            else:
                more += 1
    return {"assets": out, "more": more}


def material(a):
    return {"path": _material(a.get("color") or "#808080", float(a.get("metallic") or 0), float(a["roughness"] if a.get("roughness") is not None else 0.7), float(a.get("glow") or 0), a.get("name")).get_path_name().split(".")[0]}


def _unsaved():
    lib = unreal.EditorLoadingAndSavingUtils
    return list(lib.get_dirty_map_packages()) + [p for p in lib.get_dirty_content_packages() if "/__ExternalActors__/" in p.get_name()]


def level(a):
    do, path = str(a.get("do") or "list"), str(a.get("path") or "")
    if do == "list":
        return {"levels": [x["path"] for x in assets({"type": "World", "limit": 200})["assets"]], "open": _editor().get_editor_world().get_path_name().split(".")[0]}
    if do == "open" and path and not unreal.EditorAssetLibrary.does_asset_exist(path):
        levels = level({})["levels"]
        hit = [x for x in levels if x.split("/")[-1].split(".")[0].lower() == path.split("/")[-1].lower()]
        if not hit:
            raise ValueError("There is no level called %s. Levels: %s" % (path, ", ".join(levels[:30]) or "none"))
        path = hit[0].split(".")[0]
    elif path and not path.startswith("/Game/"):
        path = HOME + "/Levels/" + re.sub(r"[^A-Za-z0-9_]", "_", path)
    if do == "save":
        world = _editor().get_editor_world()
        here = world.get_path_name().split(".")[0]
        if path or here.startswith("/Temp/"):
            path = path or HOME + "/Levels/MaistroLevel"
            if unreal.EditorAssetLibrary.does_asset_exist(path) and path != here:
                raise ValueError("There is already a level at %s. Choose another name." % path)
            ok = unreal.EditorLoadingAndSavingUtils.save_map(world, path)
        else:
            path, ok = here, _levels().save_current_level()
        if not ok:
            raise ValueError("Unreal could not save the level")
        return {"saved": path}
    if do in ("new", "open"):
        if not path:
            raise ValueError("Give the level a name in path")
        if _unsaved():  # Unreal would throw these changes away without asking
            raise ValueError("The open level has unsaved changes. Save it first with level {do: 'save'}, or ask the person to save it.")
        if do == "new" and unreal.EditorAssetLibrary.does_asset_exist(path):
            raise ValueError("There is already a level at %s. Open it, or choose another name." % path)
        if not (_levels().new_level(path) if do == "new" else _levels().load_level(path)):
            raise ValueError("Unreal could not %s %s" % ("make" if do == "new" else "open", path))
        if _editor().get_editor_world().get_path_name().split(".")[0] != path.split(".")[0]:
            raise ValueError("Unreal did not open %s" % path)
        return {do: path}
    raise ValueError("do must be list, new, open or save")


def blueprint(a):
    """Make an empty Blueprint class to build on."""
    name = re.sub(r"[^A-Za-z0-9_]", "_", str(a.get("name") or "BP_Maistro"))
    folder = str(a.get("folder") or HOME + "/Blueprints")
    if unreal.EditorAssetLibrary.does_asset_exist(folder + "/" + name):
        raise ValueError("There is already a Blueprint at %s/%s" % (folder, name))
    parent = getattr(unreal, str(a.get("parent") or "Actor"), None)
    if parent is None:
        raise ValueError("I do not know the parent class %s" % a.get("parent"))
    factory = unreal.BlueprintFactory()
    factory.set_editor_property("parent_class", parent)
    bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, unreal.Blueprint, factory)
    if not bp:
        raise ValueError("Unreal could not make the Blueprint")
    unreal.EditorAssetLibrary.save_loaded_asset(bp)
    return {"path": folder + "/" + name}


def view(a):
    """Point the editor camera at something."""
    if a.get("name"):
        origin, extent = _find(a["name"]).get_actor_bounds(False)
        back = max(extent.length() * 2.2, 300)
        at, aim = origin + unreal.Vector(-back * 0.7, -back * 0.5, back * 0.5), origin
    else:
        at, aim = _vec(a.get("at"), "at"), _vec(a.get("aim") or [0, 0, 0], "aim")
    _editor().set_level_viewport_camera_info(at, unreal.MathLibrary.find_look_at_rotation(at, aim))
    _levels().editor_invalidate_viewports()
    return {"camera": _round(at)}


def picture(_a):
    """Take a picture of the viewport. Finishes on a later frame."""
    folder = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()) + "Maistro"
    os.makedirs(folder, exist_ok=True)
    path = "%s/view_%d.png" % (folder, int(time.time() * 1000))
    unreal.AutomationLibrary.take_high_res_screenshot(1280, 720, path)
    size = {"last": -1}

    def check():
        now = os.path.getsize(path) if os.path.exists(path) else -1
        ready, size["last"] = now > 0 and now == size["last"], now
        return {"file": path} if ready else None

    return check


def play(a):
    if str(a.get("do") or "start") == "stop":
        _levels().editor_request_end_play()
        return {"playing": False}
    _levels().editor_request_begin_play()
    return {"playing": True}


def save(_a):
    """Save the level and everything else that changed."""
    out = level({"do": "save"})
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(False, True)
    return out


def _mark():
    """A hidden object that changes with every Maistro step. Undo in Unreal changes it back, so it always tells how far we are."""
    mark = getattr(unreal, "_maistro_mark", None)
    if mark is None:
        mark = unreal._maistro_mark = unreal.new_object(unreal.AssetImportTask)
        unreal._maistro_last = 0
    return mark


def _at():
    return int(_mark().get_editor_property("destination_name") or 0)


def _history(word, times=1):
    for _ in range(times):
        unreal.SystemLibrary.execute_console_command(None, "TRANSACTION " + word)


def undo(a):
    """Go back to how things were before step number `to` (every change reports it), or take back the newest steps."""
    if _levels().is_in_play_in_editor():
        raise ValueError("The game is playing in the editor. Press Stop first.")
    count, tries = 0, 0
    to, steps = a.get("to"), max(1, min(int(a.get("steps") or 1), 100))
    start = _at()
    while (_at() > int(to)) if to is not None else (count < steps and _at() > 0):
        here = _at()
        _history("UNDO")
        tries += 1
        if _at() != here:
            count, tries = count + 1, 0
        elif tries >= 50:  # these were not our steps: put them back
            _history("REDO", tries)
            return {"undone": count, "why": "Unreal no longer remembers this step, so it cannot be undone. It forgets them when a level is opened."}
    if not count and start:
        return {"undone": 0, "already": True}
    return {"undone": count}


def console(a):
    unreal.SystemLibrary.execute_console_command(_editor().get_editor_world(), str(a["command"]))
    return {"ran": a["command"]}


def python(a):
    """Run Python in the editor. Whatever it prints comes back."""
    out, scope = io.StringIO(), {"unreal": unreal, "__name__": "maistro_job"}
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(str(a["code"]), "<maistro>", "exec"), scope)
    except Exception:
        raise RuntimeError((out.getvalue() + traceback.format_exc(limit=-2))[-1500:])
    return {"printed": out.getvalue()[-4000:]}


TOOLS = {f.__name__: f for f in (look, add, change, remove, assets, material, level, blueprint, view, picture, play, save, undo, console, python)}
EDITS = {"add", "change", "remove", "python"}


def run(name, args):
    tool = TOOLS.get(name)
    if not tool:
        raise ValueError("There is no tool called %s" % name)
    if name in EDITS:
        if _levels().is_in_play_in_editor():
            raise ValueError("The game is playing in the editor. Press Stop first.")
        if name in ("add", "change"):
            _colors(args)
        before = _at()
        unreal._maistro_last += 1
        try:
            with unreal.ScopedEditorTransaction("Maistro: " + name) as step:
                try:
                    _mark().set_editor_property("destination_name", str(unreal._maistro_last))
                    result = tool(args)
                except Exception:
                    if name != "python":  # nothing was kept, so leave no undo step
                        step.cancel()
                        _mark().set_editor_property("destination_name", str(before))
                    raise
        except Exception:
            if name == "python" and _at() != before:  # take back whatever the code did before it failed
                _history("UNDO")
            raise
        result["undo"] = before
        return result
    return tool(args)
