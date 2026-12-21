"""scikit-learn cable models for the Material Evaluation app (/mateval).

POST {"samples": [...saved sites...], "x": {size,tanks,dus,cams,indoor,totem}}
Trains, for each cable line (signal, braided, cat6), four regressors on the saved sites:
LinearRegression, DecisionTreeRegressor, RandomForestRegressor, GradientBoostingRegressor,
scores each by cross-validated mean absolute error, and predicts the metres for x.
Stateless: no data is stored here.
"""
from http.server import BaseHTTPRequestHandler
import json
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.tree import DecisionTreeRegressor, export_text
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.model_selection import cross_val_score, KFold

FEATS = ["size", "tanks", "dus", "cams", "indoor", "totem"]
COLS = {"size": "size_m", "tanks": "tanks", "dus": "dus", "cams": "cams", "indoor": "indoor", "totem": "totem"}
LINES = {"signal": "signal_m", "braided": "braided_m", "cat6": "cat6_m"}
MIN = 5


def models():
    return {
        "linear": LinearRegression(),
        "tree": DecisionTreeRegressor(max_depth=4, min_samples_leaf=2, random_state=0),
        "forest": RandomForestRegressor(n_estimators=200, min_samples_leaf=1, random_state=0),
        "boost": GradientBoostingRegressor(n_estimators=150, max_depth=2, learning_rate=0.1, random_state=0),
    }


def fnum(v):
    try:
        f = float(v)
        return f if np.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def run(body):
    samples = body.get("samples") or []
    x = body.get("x") or {}
    xq = np.array([[fnum(x.get(f)) or 0.0 for f in FEATS]])
    out = {"ok": True, "min": MIN, "lines": {}}
    for line, col in LINES.items():
        rows = [s for s in samples if fnum(s.get(col)) is not None]
        res = {"n": len(rows), "ready": len(rows) >= MIN, "models": {}}
        if res["ready"]:
            X = np.array([[fnum(s.get(COLS[f])) or 0.0 for f in FEATS] for s in rows])
            y = np.array([fnum(s.get(col)) for s in rows])
            k = min(5, len(rows))
            cv = KFold(n_splits=k, shuffle=True, random_state=0)
            for name, m in models().items():
                try:
                    mae = float(-cross_val_score(m, X, y, cv=cv, scoring="neg_mean_absolute_error").mean())
                except Exception:
                    mae = None
                m.fit(X, y)
                info = {"pred": round(max(0.0, float(m.predict(xq)[0])), 1), "mae": None if mae is None else round(mae, 1)}
                if name == "linear":
                    info["coef"] = {f: round(float(c), 3) for f, c in zip(FEATS, m.coef_)}
                    info["intercept"] = round(float(m.intercept_), 2)
                if name == "tree":
                    info["rules"] = export_text(m, feature_names=FEATS, decimals=1)[:3000]
                if name in ("forest", "boost"):
                    info["importance"] = {f: round(float(v), 3) for f, v in zip(FEATS, m.feature_importances_)}
                res["models"][name] = info
            scored = [(v["mae"], k2) for k2, v in res["models"].items() if v["mae"] is not None]
            res["best"] = min(scored)[1] if scored else "linear"
        out["lines"][line] = res
    return out


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            n = int(self.headers.get("content-length") or 0)
            body = json.loads(self.rfile.read(min(n, 2_000_000)) or b"{}")
            data, code = run(body), 200
        except Exception as e:  # report, never crash
            data, code = {"ok": False, "error": str(e)[:300]}, 500
        raw = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        raw = json.dumps({"ok": True, "service": "scikit-learn cable models"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(raw)
