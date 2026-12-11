from pathlib import Path

import quickjs


ROOT = Path(__file__).resolve().parent


def run_js(script):
    context = quickjs.Context()
    context.eval((ROOT / "lumen-core.js").read_text(encoding="utf-8"))
    return context.eval(script)


def test_initial_chart_is_deterministic():
    script = """
    (function () {
      var first = LumenCore.createGame({ seed: 42 });
      var second = LumenCore.createGame({ seed: 42 });
      return first.totalNotes === 20 &&
        first.sync === 100 &&
        JSON.stringify(first.notes.slice(0, 4)) === JSON.stringify(second.notes.slice(0, 4));
    })()
    """
    assert run_js(script) is True


def test_lane_hit_scores_and_builds_combo():
    script = """
    (function () {
      var game = LumenCore.createGame({ seed: 7 });
      var note = game.notes[0];
      game.time = note.hitTime;
      var result = LumenCore.hitLane(game, note.lane);
      return result.hit === true &&
        result.rating === "perfect" &&
        note.state === "hit" &&
        game.combo === 1 &&
        game.score > 0;
    })()
    """
    assert run_js(script) is True


def test_missed_note_breaks_combo_and_costs_sync():
    script = """
    (function () {
      var game = LumenCore.createGame({ seed: 11 });
      game.combo = 4;
      game.time = game.notes[0].hitTime + LumenCore.MISS_WINDOW + 0.02;
      LumenCore.updateGame(game, 0.01);
      return game.notes[0].state === "missed" &&
        game.combo === 0 &&
        game.misses === 1 &&
        game.sync < 89;
    })()
    """
    assert run_js(script) is True


def test_chart_advances_after_every_note_is_resolved():
    script = """
    (function () {
      var game = LumenCore.createGame({ seed: 19 });
      game.notes.forEach(function (note) {
        note.state = "hit";
      });
      game.time = game.lastHitTime + 1;
      LumenCore.updateGame(game, 0.01);
      return game.stage === 2 &&
        game.totalNotes === 24 &&
        LumenCore.pendingCount(game) === 24;
    })()
    """
    assert run_js(script) is True


if __name__ == "__main__":
    tests = [
        test_initial_chart_is_deterministic,
        test_lane_hit_scores_and_builds_combo,
        test_missed_note_breaks_combo_and_costs_sync,
        test_chart_advances_after_every_note_is_resolved,
    ]

    for test in tests:
        test()
        print(f"ok - {test.__name__}")
