from pathlib import Path

import quickjs


ROOT = Path(__file__).resolve().parent


def run_js(script):
    context = quickjs.Context()
    context.eval((ROOT / "fluxline-core.js").read_text(encoding="utf-8"))
    return context.eval(script)


def test_initial_state():
    assert run_js("JSON.stringify(FluxlineCore.createGame().player)") == '{"x":1,"y":1}'
    assert run_js("FluxlineCore.createGame().remaining") == 4
    assert run_js("FluxlineCore.currentPolarity(FluxlineCore.createGame())") == "cyan"


def test_gate_requires_matching_polarity():
    script = """
    (function () {
      var state = FluxlineCore.createGame();
      state.player = { x: 2, y: 3 };
      var blocked = FluxlineCore.move(state, "right");
      state = FluxlineCore.setPolarity(state, "magenta");
      var opened = FluxlineCore.move(state, "right");
      return blocked.player.x === 2 && opened.player.x === 3 && opened.lastEvent === "gate";
    })()
    """
    assert run_js(script) is True


def test_relay_stays_locked_until_fuses_are_collected():
    script = """
    (function () {
      var state = FluxlineCore.createGame();
      state.player = { x: 8, y: 7 };
      state = FluxlineCore.setPolarity(state, "amber");
      var locked = FluxlineCore.move(state, "right");
      state.remaining = 0;
      state.player = { x: 8, y: 7 };
      var won = FluxlineCore.move(state, "right");
      return locked.status === "playing" && locked.player.x === 8 && won.status === "won";
    })()
    """
    assert run_js(script) is True


def test_tick_can_end_game():
    script = """
    (function () {
      var state = FluxlineCore.createGame();
      state.energy = 0.01;
      state = FluxlineCore.tick(state, 0.2);
      return state.status === "lost";
    })()
    """
    assert run_js(script) is True
