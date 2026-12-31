/* 스팀에너지관리 화면 공통 — Ctrl+Z 되돌리기, Ctrl+Shift+Z 다시 실행.
 *
 * · 입력칸 · 선택칸 · 체크칸: 고친 값을 여기서 자동으로 기억한다. 되돌릴 때는 사람이 다시 넣은 것처럼
 *   (포커스 → 값 → input · change → 포커스 해제) 넣어서 화면마다 있는 저장 기능을 그대로 쓴다.
 * · 칸 입력이 아닌 동작(더블클릭 · 끌기 · 행 추가/삭제)은 화면이 SteamUndo.push({ undo, redo }) 로 알려 준다.
 * · 기록은 페이지를 열어 둔 동안만 남는다. 연 · 월 · 탭을 바꾸면 그 화면에서 고친 것만 되돌린다.
 * · 엑셀을 올리거나 값을 한꺼번에 바꾸면(clear) 앞의 기록은 지운다 — 새 값을 옛 값으로 덮지 않게.
 *
 * 기록하지 않을 곳은 data-undo-skip, 저장된 값 없이 기본값만 보여 주는 칸은 data-undo-auto 를 붙인다.
 */
(function (global) {
  "use strict";

  if (global.SteamUndo) return;

  var LIMIT = 200;
  var PERIOD_ID = /(Year|Month)$/;
  // 화면이 그릴 때마다 바뀌는 속성 — 같은 칸을 찾는 열쇠에서 뺀다
  var VOLATILE = /^(rawValue|raw|exact|bound|baseValue|orig|dirty|value|saved|prev|loaded|leave|cancel|status|state|editValue|autoValue|undoSkip|undoAuto)$/;

  var undoStack = [];
  var redoStack = [];
  var applying = false;
  var editing = null;            // 지금 고치고 있는 칸 { el, before, after }
  var known = new WeakMap();     // 선택칸의 바꾸기 전 값
  var typing = null;             // 치고 있는 칸 (아직 벗어나지 않음)
  var inflight = 0;

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ── 칸 찾기 ────────────────────────────────────────────────────────

  function isTextField(el) {
    if (el instanceof HTMLTextAreaElement) return true;
    return el instanceof HTMLInputElement && /^(text|number|search|tel|date|month|time|)$/.test(el.type);
  }
  function isToggle(el) { return el instanceof HTMLInputElement && el.type === "checkbox"; }

  function trackable(el) {
    if (!(isTextField(el) || isToggle(el) || el instanceof HTMLSelectElement)) return false;
    if (el.readOnly || el.disabled) return false;
    return !PERIOD_ID.test(el.id) && !el.closest("[data-undo-skip]");
  }

  function valueOf(el) { return isToggle(el) ? el.checked : el.value; }

  /**
   * 고치기 전 값 — 화면이 반올림해 보여 주는 칸은 원래 값(data-raw-value 등), 기본값만 보여 주던 칸은 빈칸.
   * 보이는 글자를 그대로 되돌리면 소수점 아래가 잘리거나 연동이 끊긴다.
   */
  function storedValue(el) {
    var d = el.dataset;
    if (el.matches("[data-undo-auto],.combo-linked") || (d.autoValue && d.autoValue === el.value)) return "";
    var raw = d.rawValue !== undefined ? d.rawValue : d.raw;
    var text = el.value.replace(/[,\s]/g, "");
    if (!raw || !text || !Number.isFinite(Number(raw)) || !Number.isFinite(Number(text))) return el.value;
    var digits = (text.split(".")[1] || "").length;
    return Math.abs(Number(raw) - Number(text)) <= 0.5000001 * Math.pow(10, -digits) ? raw : el.value;
  }

  function attrsOf(el) {
    var parts = [el.tagName, el.id, el.getAttribute("name") || ""];
    Object.keys(el.dataset).sort().forEach(function (key) {
      if (!VOLATILE.test(key)) parts.push(key + "=" + el.dataset[key]);
    });
    return parts.join("~");
  }

  /** 칸의 열쇠 — 자기와 바깥 요소들의 id · data 속성 */
  function keyOf(el) {
    var parts = [attrsOf(el)];
    for (var e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      if (e.id || Object.keys(e.dataset).length) parts.push(attrsOf(e));
    }
    return parts.join("<");
  }

  function shown(el) { return el.getClientRects().length > 0; }

  function sameKey(tag, key) {
    return Array.prototype.filter.call(document.getElementsByTagName(tag), function (el) { return keyOf(el) === key; });
  }

  function locatorOf(el) {
    var key = keyOf(el);
    return { tag: el.tagName, key: key, index: Math.max(0, sameKey(el.tagName, key).indexOf(el)), el: el };
  }

  function locate(locator) {
    if (locator.el.isConnected && keyOf(locator.el) === locator.key) return shown(locator.el) ? locator.el : null;
    var el = sameKey(locator.tag, locator.key)[locator.index];
    if (!el || !shown(el)) return null;
    locator.el = el;
    return el;
  }

  /** 지금 보는 화면 — 고른 연 · 월 · 날짜와 켜진 탭 */
  function viewKey() {
    var period = Array.prototype.filter.call(document.querySelectorAll("select[id],input[id]"), function (el) { return PERIOD_ID.test(el.id); })
      .map(function (el) { return el.id + "=" + el.value; });
    var tabs = Array.prototype.filter.call(document.querySelectorAll("button.active,button.is-active,[role=tab][aria-selected=true]"), shown)
      .map(function (el) { return el.textContent.trim(); });
    return location.search + "|" + period.join("&") + "|" + tabs.join("&");
  }

  // ── 기록 ───────────────────────────────────────────────────────────

  function add(entry) {
    entry.view = viewKey();
    undoStack.push(entry);
    if (undoStack.length > LIMIT) undoStack.shift();
    redoStack.length = 0;
  }

  function sameValue(a, b) {
    if (a === b) return true;
    if (typeof a !== "string" || typeof b !== "string") return false;
    var x = a.replace(/[,\s]/g, ""), y = b.replace(/[,\s]/g, "");
    return x === y || (x !== "" && y !== "" && Number(x) === Number(y));
  }

  /** 고치던 칸을 한 건으로 남긴다 */
  function commit() {
    var e = editing;
    editing = null;
    if (!e || sameValue(e.shown, e.after)) return;
    add({ at: e.at, before: e.before, after: e.after, shown: e.shown });
  }

  global.addEventListener("beforeinput", function (event) {
    var el = event.target;
    if (applying || !(el instanceof Element) || !isTextField(el) || !trackable(el)) return;
    if (!editing || editing.at.el !== el) {
      commit();
      editing = { at: locatorOf(el), before: storedValue(el), shown: el.value, after: el.value };
    }
  }, true);
  global.addEventListener("input", function (event) {
    if (applying) return;
    typing = event.target;
    if (editing && editing.at.el === typing) editing.after = typing.value;
  }, true);
  global.addEventListener("blur", function (event) {
    if (typing === event.target) typing = null;
    if (!applying && editing && editing.at.el === event.target) commit();
  }, true);

  function remember(event) {
    var el = event.target;
    if (el instanceof HTMLSelectElement) known.set(el, el.value);
  }
  ["focusin", "pointerdown", "keydown"].forEach(function (type) { global.addEventListener(type, remember, true); });

  global.addEventListener("change", function (event) {
    var el = event.target;
    if (applying || !(el instanceof Element)) return;
    if (editing && editing.at.el === el) { editing.after = el.value; commit(); return; }
    if (!trackable(el) || isTextField(el)) return;
    var before = isToggle(el) ? !el.checked : known.get(el);
    if (before === undefined || before === valueOf(el)) return;
    add({ at: locatorOf(el), before: before, after: valueOf(el) });
    known.set(el, el.value);
  }, true);

  // ── 되돌리기 ───────────────────────────────────────────────────────

  function setValue(el, value) {
    var active = document.activeElement;
    applying = true;
    try {
      el.focus({ preventScroll: true });
      if (isToggle(el)) el.checked = value; else el.value = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      if (el.isConnected) el.blur();
      if (active instanceof HTMLElement && active !== document.body && active.isConnected) active.focus({ preventScroll: true });
    } finally {
      applying = false;
    }
  }

  function flash(el) {
    if (!el || !el.isConnected) return;
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (el.animate) el.animate([{ boxShadow: "inset 0 0 0 2px #f59e0b", backgroundColor: "#fef3c7" }, { boxShadow: "none" }], { duration: 900 });
  }

  var toastTimer = null;
  function toast(text) {
    var box = document.getElementById("steamUndoToast");
    if (!box) {
      box = document.createElement("div");
      box.id = "steamUndoToast";
      box.setAttribute("role", "status");
      box.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99999;padding:9px 16px;border-radius:8px;" +
        "background:#1e293b;color:#fff;font-size:13px;box-shadow:0 6px 20px rgba(15,23,42,.25);pointer-events:none;";
      document.body.appendChild(box);
    }
    box.textContent = text;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.hidden = true; }, 2200);
  }

  /** 앞선 저장과 다시 그리기가 끝날 때까지 기다린다 */
  async function settle() {
    var until = Date.now() + 5000;
    var quiet = 0;
    while (quiet < 3 && Date.now() < until) {
      await sleep(25);
      quiet = inflight ? 0 : quiet + 1;
    }
  }

  function pick(stack) {
    var view = viewKey();
    for (var i = stack.length - 1; i >= 0; i -= 1) {
      if (stack[i].view === view && (!stack[i].at || locate(stack[i].at))) return i;
    }
    return -1;
  }

  async function step(redo) {
    var from = redo ? redoStack : undoStack;
    var to = redo ? undoStack : redoStack;
    await settle();
    var index = pick(from);
    // 저장 뒤 표를 다시 그리는 중이면 잠깐 기다렸다 한 번 더 찾는다
    if (index < 0 && from.length) { await sleep(400); await settle(); index = pick(from); }
    if (index < 0) { toast(redo ? "이 화면에서 다시 실행할 내용이 없습니다." : "이 화면에서 되돌릴 내용이 없습니다."); return; }
    var entry = from.splice(index, 1)[0];
    if (entry.at) {
      var el = locate(entry.at);
      setValue(el, redo ? entry.after : entry.before);
      to.push(entry);
      await sleep(220);          // 화면이 잠깐 모았다가 저장하는 시간
      await settle();
      el = locate(entry.at);
      // 원래 값으로 저장한 뒤, 표를 다시 그리지 않는 화면이면 칸은 고치기 전에 보이던 대로 (소수 자리가 다 보이지 않게)
      if (!redo && el && entry.shown !== undefined && entry.before !== "" && el.value === entry.before && el !== document.activeElement) el.value = entry.shown;
      flash(el);
      return;
    }
    applying = true;
    try {
      if ((await (redo ? entry.redo : entry.undo)()) !== false) to.push(entry);
    } catch (error) {
      console.error("[SteamUndo]", error);
      toast("되돌리지 못했습니다: " + (error && error.message ? error.message : error));
    } finally {
      applying = false;
    }
  }

  var queue = Promise.resolve();
  function run(redo) {
    commit();
    queue = queue.then(function () { return step(redo); }).catch(function (e) { console.error("[SteamUndo]", e); });
    return queue;
  }

  global.addEventListener("keydown", function (event) {
    // 한글 입력 상태에서도 되게 글자(key)가 아니라 자판 위치(code)로 본다
    if (event.code !== "KeyZ" || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    var el = event.target;
    if (el === typing && isTextField(el) && el.closest("[data-undo-skip]")) return;   // 치던 글자는 브라우저 기본 되돌리기
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) run(event.shiftKey);
  }, true);

  // ── 저장 · 조회 요청 지켜보기 ──────────────────────────────────────

  var originalFetch = global.fetch;
  if (originalFetch) {
    global.fetch = function (_url, init) {
      inflight += 1;
      var upload = !!init && init.body instanceof FormData;
      return originalFetch.apply(this, arguments).then(function (response) {
        if (upload && response.ok) clear();
        return response;
      }).finally(function () { inflight -= 1; });
    };
  }

  function clear() {
    undoStack.length = 0;
    redoStack.length = 0;
    editing = null;
  }

  global.SteamUndo = {
    /** 동작 한 건을 남긴다 — undo · redo 는 Promise 를 돌려줘도 된다. false 를 돌려주면 실패로 본다 */
    push: function (action) { typing = null; if (!applying) { commit(); add({ undo: action.undo, redo: action.redo }); } },
    /** 방금 남긴 한 건을 지운다 (더블클릭의 첫 누름처럼 화면이 스스로 물린 동작) */
    forgetLast: function () { if (!applying) undoStack.pop(); },
    clear: clear,
    undo: function () { return run(false); },
    redo: function () { return run(true); },
  };
})(window);
