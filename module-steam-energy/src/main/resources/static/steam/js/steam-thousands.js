/* 스팀에너지관리 화면 공통 — 입력칸의 숫자에 천 단위 쉼표를 보여 준다.
 *
 * <body data-thousands> 인 화면의 글자 입력칸(type=text)에만 쓴다. 화면 코드는 고치지 않아도 된다.
 *   · 보이는 글자에만 쉼표가 붙는다. 화면 코드가 읽는 input.value 는 늘 쉼표 없는 숫자다 (저장 · 계산 · 비교가 그대로).
 *   · 칸에 들어가면 쉼표를 빼고, 나오면 다시 붙인다.
 * data-decimals="1" 을 붙인 칸은 소수 첫째 자리까지만 보여 준다. 저장된 값은 그대로이고 칸에 들어가면 다 보인다.
 * 날짜 · 비고처럼 숫자가 아닌 칸은 class="text", combo-text-input 또는 data-no-thousands 로 뺀다.
 */
(function (global) {
  "use strict";

  if (global.SteamThousands) return;

  var native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  var NUMBER = /^-?\d+(\.\d*)?$/;
  var shownAs = new WeakMap();   // 칸 → { text: 보이는 글자, raw: 원래 값 }
  var GROUPED = /^-?\d{1,3}(,\d{3})+(\.\d*)?$/;

  function target(el) {
    return !!document.body && document.body.hasAttribute("data-thousands") && el instanceof HTMLInputElement
      && el.type === "text" && !el.matches(".text,.combo-text-input,[data-no-thousands]");
  }

  function rawOf(el) {
    var text = native.get.call(el);
    var saved = shownAs.get(el);
    if (saved && saved.text === text) return saved.raw;
    return GROUPED.test(text) && target(el) ? text.replace(/,/g, "") : text;
  }

  function group(text, decimals) {
    if (!NUMBER.test(text)) return text;
    if (decimals !== undefined && (text.split(".")[1] || "").length > decimals) {
      var scale = Math.pow(10, decimals);
      text = String((Math.sign(text) * Math.round(Number((Math.abs(text) * scale).toPrecision(14)))) / scale);
    }
    var parts = text.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+$)/g, ",");
    return parts.join(".");
  }

  function show(el) {
    if (!target(el) || el === document.activeElement) return;
    var raw = rawOf(el);
    var text = group(raw, el.dataset.decimals === undefined ? undefined : Number(el.dataset.decimals));
    if (text === raw) return;
    native.set.call(el, text);
    shownAs.set(el, { text: text, raw: raw });
  }

  Object.defineProperty(HTMLInputElement.prototype, "value", {
    configurable: true,
    enumerable: native.enumerable,
    get: function () {
      return rawOf(this);
    },
    set: function (value) {
      shownAs.delete(this);
      native.set.call(this, value);
      show(this);
    },
  });

  global.addEventListener("focus", function (event) {
    var el = event.target;
    if (!target(el)) return;
    var text = native.get.call(el);
    var raw = rawOf(el);
    if (raw === text) return;
    var all = el.selectionStart === 0 && el.selectionEnd === text.length;   // Tab 으로 들어와 전체 선택된 상태는 지킨다
    shownAs.delete(el);
    native.set.call(el, raw);
    if (all) el.select();
  }, true);

  global.addEventListener("blur", function (event) { show(event.target); }, true);

  // innerHTML 로 그린 칸(value="…")
  function showAll(root) {
    if (root instanceof HTMLInputElement) show(root);
    else if (root.querySelectorAll) root.querySelectorAll("input").forEach(show);
  }
  new MutationObserver(function (records) {
    if (!document.body || !document.body.hasAttribute("data-thousands")) return;
    records.forEach(function (record) { record.addedNodes.forEach(showAll); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  global.SteamThousands = { group: group };
})(window);
