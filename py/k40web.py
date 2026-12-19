"""Puente Python <-> JavaScript para el modo tablet (Pyodide).
JS llama a call(nombre, json_cuerpo, json_config) y recibe JSON con los datos EGV en base64."""
import base64
import json

import k40core
from k40core import CoreError


def _b64(data):
    return base64.b64encode(bytes(data)).decode()


def call(name, body_json, cfg_json):
    body = json.loads(body_json)
    cfg = json.loads(cfg_json)
    bed = (float(cfg["bed_w"]), float(cfg["bed_h"]))
    board = cfg["board"]
    pos = (float(cfg["x"]), float(cfg["y"]))
    stop = [False]
    try:
        if name == "vector_preview":
            res = k40core.vector_preview(body, bed, board, pos)
        elif name == "vector":
            data = k40core.build_vector_egv(body, bed, board, pos, stop)
            res = {"stages": [["trabajo", _b64(data)]], "info": {"egv_bytes": len(data)}}
        elif name == "raster_preview":
            _, info = k40core.build_raster_egv(body, bed, board, stop)
            res = {"info": info}
        elif name == "raster":
            data, info = k40core.build_raster_egv(body, bed, board, stop)
            res = {"stages": [["trabajo", _b64(data)]], "info": info}
        elif name == "combo_preview":
            _, info = k40core.build_combo(body, bed, board, stop)
            res = {"info": info}
        elif name == "combo":
            stages, info = k40core.build_combo(body, bed, board, stop)
            res = {"stages": [[l, _b64(d)] for l, d in stages], "info": info}
        elif name == "frame":
            data = k40core.build_frame(body, bed, board, stop)
            res = {"stages": [["marco", _b64(data)]], "info": {}}
        elif name == "move":
            res = {"data": _b64(k40core.move_data(int(body["dx_mils"]), int(body["dy_mils"])))}
        else:
            raise CoreError("Orden desconocida: %s" % name)
        return json.dumps({"ok": res})
    except CoreError as e:
        return json.dumps({"error": str(e)})
    except Exception as e:  # noqa
        return json.dumps({"error": "Error interno: %s" % e})
