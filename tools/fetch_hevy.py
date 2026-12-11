#!/usr/bin/env python3
"""Fetch Christine's recent Hevy workouts into assets/data/hevy.json.

The Hevy API key is a secret, so it never goes into the website's code.
Instead this script runs *before* publishing (by hand, or on a schedule in
GitHub Actions), and only a small public summary is written for the page:
workout title, date, length, and exercise names with set counts, plus an
all-time count of working sets per muscle group (for the spider chart).
No notes, photos, or weights.

Run it:   python3 tools/fetch_hevy.py
The key comes from the HEVY_API_KEY environment variable, or from the
.env file next to index.html (which .gitignore keeps out of git).
"""
import json
import os
import pathlib
import urllib.request
from datetime import datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "data" / "hevy.json"
API = "https://api.hevyapp.com/v1"
HOW_MANY = 5


def api_key():
    key = os.environ.get("HEVY_API_KEY")
    if key:
        return key.strip()
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("HEVY_API_KEY="):
                return line.split("=", 1)[1].strip()
    raise SystemExit("No HEVY_API_KEY found (set it, or add it to .env).")


def get(path, key):
    req = urllib.request.Request(API + path, headers={"api-key": key, "accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.load(res)


def minutes(start, end):
    a = datetime.fromisoformat(start)
    b = datetime.fromisoformat(end)
    return round((b - a).total_seconds() / 60)


# Hevy's muscle names, folded into the six groups its own "muscle distribution"
# chart uses. Cardio, full body and "other" aren't counted.
GROUP = {
    "chest": "chest",
    "lats": "back", "upper_back": "back", "lower_back": "back", "traps": "back",
    "shoulders": "shoulders", "neck": "shoulders",
    "biceps": "arms", "triceps": "arms", "forearms": "arms",
    "quadriceps": "legs", "hamstrings": "legs", "glutes": "legs", "calves": "legs",
    "adductors": "legs", "abductors": "legs",
    "abdominals": "core",
}
ORDER = ["chest", "back", "shoulders", "arms", "legs", "core"]


def all_pages(path, key, field, size):
    """Every item from a paged Hevy list."""
    page, items = 1, []
    while True:
        data = get(f"{path}?page={page}&pageSize={size}", key)
        items += data.get(field, [])
        if page >= data.get("page_count", 1):
            return items
        page += 1


def muscle_breakdown(key):
    templates = {t["id"]: t.get("primary_muscle_group") for t in all_pages("/exercise_templates", key, "exercise_templates", 100)}
    counts = dict.fromkeys(ORDER, 0)
    first = None
    for w in all_pages("/workouts", key, "workouts", 10):
        first = min(first or w["start_time"], w["start_time"])
        for e in w["exercises"]:
            group = GROUP.get(templates.get(e.get("exercise_template_id")))
            if group:
                counts[group] += sum(1 for st in e["sets"] if st.get("type") != "warmup")
    return [{"group": g, "sets": counts[g]} for g in ORDER], (first or "")[:10]


def main():
    key = api_key()
    workouts = get(f"/workouts?page=1&pageSize={HOW_MANY}", key)["workouts"]
    total = get("/workouts/count", key).get("workout_count")
    muscles, first = muscle_breakdown(key)
    summary = {
        "updated": datetime.now().astimezone().isoformat(timespec="minutes"),
        "total_workouts": total,
        "muscles_all_time": muscles,
        "first_workout": first,
        "recent": [
            {
                "title": w["title"],
                "date": w["start_time"][:10],
                "minutes": minutes(w["start_time"], w["end_time"]),
                "exercises": [
                    {"name": e["title"], "sets": len(e["sets"])} for e in w["exercises"]
                ],
            }
            for w in workouts
        ],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(summary, indent=2) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(summary['recent'])} recent workouts, {total} total")
    print("first workout:", first)
    print("all-time sets by muscle group:", ", ".join(f"{m['group']} {m['sets']}" for m in summary["muscles_all_time"]))


if __name__ == "__main__":
    main()
