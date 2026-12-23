/* Movie picks section: filters, watched checkboxes, 1–10 ratings, server persistence. */
(function () {
  "use strict";

  var LANG = (document.documentElement.lang || "ru").toLowerCase().indexOf("en") === 0 ? "en" : "ru";
  var DATA = (window.CINEMA_DATA || {})[LANG] || { groups: [], movies: [] };
  var GROUPS = DATA.groups || [];
  var MOVIES = (DATA.movies || []).map(function (m) {
    return Object.assign({}, m, { poster: m.poster ? "/assets/img/posters/" + m.poster : null });
  });

  var TXT = {
    ru: {
      syncLoading: "Загрузка…", syncSaving: "Сохранение…", syncSaved: "Сохранено",
      syncError: "Нет связи", syncLocal: "Только в браузере", syncSearch: "Поиск сервера…",
      syncTitle: "Статус сохранения",
      filters: { all: "Все", watched: "Смотрел", unwatched: "Не смотрел", rated: "С оценкой" },
      statWatched: "Смотрел", statRated: "Оценено", statAvg: "Средняя",
      dataBtn: "Данные", dialogTitle: "Данные оценок",
      dialogHint: "JSON можно скопировать и отдать ИИ — по нему подбираются следующие фильмы.",
      syncInfoServer: "Сервер сохранения подключён: оценки сохраняются на сервере.",
      syncInfoLocal: "Сервер сохранения не найден: данные живут только в этом браузере. Запустите start-server.bat для записи в файл.",
      copy: "Копировать", download: "Скачать .json", importBtn: "Импорт", reset: "Сбросить всё", close: "Закрыть",
      toastCopied: "Скопировано", toastSelect: "Выделите текст и скопируйте вручную",
      toastDownloaded: "Файл сохранён", toastImported: "Импортировано", toastImportError: "Не удалось разобрать JSON",
      toastReset: "Всё сброшено", toastRating: "Оценка: {v}/10", toastRatingCleared: "Оценка сброшена",
      confirmReset: "Сбросить все отметки и оценки?",
      watch: "Смотрел", rateLabel: "Оценка", clearTitle: "Сбросить оценку",
      rateTitle: "Оценка {v} из 10", ariaRate: "Оценка фильма «{title}»",
      posterAlt: "Постер фильма «{title}»",
      kpAria: "Рейтинг Кинопоиска {rating} из 10 — открыть страницу фильма на Кинопоиске",
      kpTitle: "Кинопоиск: {rating} · оценок: {votes} · открыть на Кинопоиске",
      look: "Смотреть", lookAria: "Смотреть «{title}»", lookTitle: "Смотреть «{title}»",
      empty: "Под этот фильтр пока ничего нет."
    },
    en: {
      syncLoading: "Loading…", syncSaving: "Saving…", syncSaved: "Saved",
      syncError: "No connection", syncLocal: "Browser only", syncSearch: "Looking for server…",
      syncTitle: "Save status",
      filters: { all: "All", watched: "Watched", unwatched: "Unwatched", rated: "Rated" },
      statWatched: "Watched", statRated: "Rated", statAvg: "Average",
      dataBtn: "Data", dialogTitle: "Ratings data",
      dialogHint: "You can copy this JSON and hand it to the AI — it uses it to pick the next movies.",
      syncInfoServer: "Save server connected: ratings are stored on the server.",
      syncInfoLocal: "Save server not found: data lives only in this browser. Run start-server.bat to persist it to a file.",
      copy: "Copy", download: "Download .json", importBtn: "Import", reset: "Reset all", close: "Close",
      toastCopied: "Copied", toastSelect: "Select the text and copy it manually",
      toastDownloaded: "File saved", toastImported: "Imported", toastImportError: "Could not parse JSON",
      toastReset: "Everything reset", toastRating: "Rating: {v}/10", toastRatingCleared: "Rating cleared",
      confirmReset: "Reset all watched marks and ratings?",
      watch: "Watched", rateLabel: "Rating", clearTitle: "Clear rating",
      rateTitle: "Rate {v} out of 10", ariaRate: "Rating for {title}",
      posterAlt: "Poster for {title}",
      kpAria: "Kinopoisk rating {rating} out of 10 — open the movie page on Kinopoisk",
      kpTitle: "Kinopoisk: {rating} · votes: {votes} · open on Kinopoisk",
      look: "Watch", lookAria: "Watch {title}", lookTitle: "Watch {title}",
      empty: "Nothing matches this filter yet."
    }
  }[LANG];

  function fmt(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (_, k) { return vars && k in vars ? vars[k] : "{" + k + "}"; });
  }

  /* Kinopoisk badge color: grey at lowest rating in the list -> gold at the highest. */
  var KP_VALUES = MOVIES.filter(function (m) { return m.kp !== null && m.kp !== undefined; }).map(function (m) { return m.kp; });
  var KP_MIN = KP_VALUES.length ? Math.min.apply(null, KP_VALUES) : 0;
  var KP_MAX = KP_VALUES.length ? Math.max.apply(null, KP_VALUES) : 10;
  function kpColor(rating) {
    var t = Math.max(0, Math.min(1, (rating - KP_MIN) / ((KP_MAX - KP_MIN) || 1)));
    var gray = [150, 160, 175], gold = [255, 203, 82];
    return gray.map(function (g, i) { return Math.round(g + (gold[i] - g) * t); });
  }
  for (var mi = 0; mi < MOVIES.length; mi++) {
    var mv = MOVIES[mi];
    mv.kpColor = (mv.kp !== null && mv.kp !== undefined) ? kpColor(mv.kp) : null;
  }

  var KEY = "lk.site.movieRatings.v1";
  var API_BASE = String(window.LK_API_BASE || "").replace(/\/+$/, "");
  var API_CANDIDATES = location.protocol === "file:"
    ? ["http://127.0.0.1:8770/api/ratings"]
    : [API_BASE + "/api/ratings"];

  var listEl = document.getElementById("list");
  var statsEl = document.getElementById("stats");
  var progEl = document.getElementById("progress");
  var filtersEl = document.getElementById("filters");
  var warnEl = document.getElementById("storageWarn");
  var dlg = document.getElementById("dataDialog");
  var dataText = document.getElementById("dataText");
  var toastEl = document.getElementById("c-toast");
  var syncEl = document.getElementById("sync");
  var syncTextEl = document.getElementById("syncText");
  var dataBtn = document.getElementById("dataBtn");
  if (!listEl || !statsEl || !filtersEl) return;

  var state = {};
  var filter = "all";
  var storageOK = true;
  var toastTimer = null;
  var apiUrl = null;
  var syncMode = "local";
  var saveTimer = null;
  var dirty = false;

  function sanitize(obj) {
    var out = {};
    if (!obj || typeof obj !== "object") return out;
    for (var i = 0; i < MOVIES.length; i++) {
      var id = MOVIES[i].id;
      var v = obj[id];
      if (!v || typeof v !== "object") continue;
      var watched = !!v.watched;
      var rating = Number(v.rating);
      rating = isFinite(rating) ? Math.round(rating) : 0;
      if (rating < 1 || rating > 10) rating = 0;
      if (watched || rating) out[id] = { watched: watched || rating > 0, rating: rating || null };
    }
    return out;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return {};
      return sanitize(JSON.parse(raw));
    } catch (e) {
      storageOK = false;
      return {};
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      storageOK = true;
      return true;
    } catch (e) {
      storageOK = false;
      return false;
    }
  }

  function setSync(mode, text) {
    if (!syncEl || !syncTextEl) return;
    syncEl.dataset.state = mode;
    syncTextEl.textContent = text;
  }

  function saveState() {
    var localOK = saveLocal();
    if (!apiUrl) {
      if (!localOK && warnEl) warnEl.hidden = false;
      return;
    }
    if (warnEl) warnEl.hidden = true;
    setSync("saving", TXT.syncSaving);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(pushState, 250);
  }

  function pushState() {
    if (!apiUrl) return Promise.resolve(false);
    dirty = true;
    return fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: 1, ratings: state })
    })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        dirty = false;
        setSync("saved", TXT.syncSaved);
        return true;
      })
      .catch(function () {
        setSync("error", TXT.syncError);
        return false;
      });
  }

  function connectServer() {
    function tryNext(index) {
      if (index >= API_CANDIDATES.length) {
        apiUrl = null;
        syncMode = "local";
        setSync("local", TXT.syncLocal);
        if (!storageOK && warnEl) warnEl.hidden = false;
        return;
      }
      var url = API_CANDIDATES[index];
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 1600);
      fetch(url, { cache: "no-store", signal: ctrl.signal })
        .then(function (res) {
          clearTimeout(timer);
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function (data) {
          var serverState = sanitize((data && data.ratings) || data);
          apiUrl = url;
          syncMode = "server";
          var merged = {};
          for (var k in serverState) merged[k] = serverState[k];
          for (var k2 in state) if (!(k2 in merged)) merged[k2] = state[k2];
          state = merged;
          saveLocal();
          if (warnEl) warnEl.hidden = true;
          setSync("saved", TXT.syncSaved);
          render();
          if (JSON.stringify(state) !== JSON.stringify(serverState)) pushState();
        })
        .catch(function () { tryNext(index + 1); });
    }
    tryNext(0);
  }

  function entryOf(id) { return state[id] || { watched: false, rating: null }; }
  function matchesFilter(id) {
    var e = entryOf(id);
    if (filter === "watched") return !!e.watched;
    if (filter === "unwatched") return !e.watched;
    if (filter === "rated") return !!e.rating;
    return true;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c];
    });
  }
  function fmtVotes(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  }

  function cardHTML(m) {
    var e = entryOf(m.id);
    var watched = !!e.watched;
    var rating = e.rating || 0;

    var rates = "";
    for (var v = 1; v <= 10; v++) {
      rates += '<button class="rate' + (v === rating ? " on" : "") + '" type="button"'
        + ' data-id="' + m.id + '" data-v="' + v + '"'
        + ' aria-pressed="' + (v === rating) + '"'
        + ' title="' + esc(fmt(TXT.rateTitle, { v: v })) + '">' + v + "</button>";
    }

    var poster = m.poster
      ? '<div class="poster"><img src="' + esc(m.poster) + '" alt="' + esc(fmt(TXT.posterAlt, { title: m.title })) + '" loading="lazy" decoding="async" onerror="this.parentNode.classList.add(\'empty\');this.remove();"></div>'
      : '<div class="poster empty" aria-hidden="true"></div>';

    var kpBadge = (m.kp !== null && m.kp !== undefined)
      ? ' <a class="kp" style="--kp-r:' + m.kpColor[0] + ';--kp-g:' + m.kpColor[1] + ';--kp-b:' + m.kpColor[2] + '"'
        + ' href="https://www.kinopoisk.ru/film/' + m.kpId + '/" target="_blank" rel="noopener noreferrer"'
        + ' aria-label="' + esc(fmt(TXT.kpAria, { rating: m.kp.toFixed(1) })) + '"'
        + ' title="' + esc(fmt(TXT.kpTitle, { rating: m.kp.toFixed(1), votes: fmtVotes(m.kpVotes) })) + '">'
        + "<small>Кинопоиск</small>" + m.kp.toFixed(1) + "</a>"
      : "";

    var lookBtn = m.kpId
      ? ' <a class="look" href="https://www.kinopoisk.cx/film/' + m.kpId + '" target="_blank" rel="noopener noreferrer"'
        + ' aria-label="' + esc(fmt(TXT.lookAria, { title: m.title })) + '"'
        + ' title="' + esc(fmt(TXT.lookTitle, { title: m.title })) + '">' + esc(TXT.look) + "</a>"
      : "";

    return '<article class="card' + (watched ? " watched" : "") + '" data-id="' + m.id + '">'
      + poster
      + '<div class="card-body">'
      + '<div class="card-top">'
      + '<div class="titles">'
      + '<h3>' + esc(m.title) + ' <span class="year">' + m.year + "</span>" + kpBadge + lookBtn + "</h3>"
      + '<div class="orig">' + esc(m.original) + " · " + esc(m.country) + "</div>"
      + "</div>"
      + '<label class="watch">'
      + '<input type="checkbox" data-id="' + m.id + '"' + (watched ? " checked" : "") + ">"
      + '<span class="box" aria-hidden="true"></span>'
      + "<span>" + esc(TXT.watch) + "</span>"
      + "</label>"
      + "</div>"
      + '<p class="note">' + esc(m.note) + "</p>"
      + '<div class="rate-row">'
      + '<span class="rate-label">' + esc(TXT.rateLabel) + "</span>"
      + '<div class="rating" role="group" aria-label="' + esc(fmt(TXT.ariaRate, { title: m.title })) + '">' + rates + "</div>"
      + (rating ? '<button class="clear" type="button" data-id="' + m.id + '" title="' + esc(TXT.clearTitle) + '">×</button>' : "")
      + "</div>"
      + "</div>"
      + "</article>";
  }

  function renderFilters() {
    var count = {
      all: MOVIES.length,
      watched: MOVIES.filter(function (m) { return !!entryOf(m.id).watched; }).length,
      unwatched: MOVIES.filter(function (m) { return !entryOf(m.id).watched; }).length,
      rated: MOVIES.filter(function (m) { return !!entryOf(m.id).rating; }).length
    };
    filtersEl.innerHTML = Object.keys(TXT.filters).map(function (f) {
      return '<button class="chip' + (filter === f ? " active" : "") + '" type="button" data-f="' + f + '">'
        + esc(TXT.filters[f]) + ' <span class="n">' + count[f] + "</span></button>";
    }).join("");
  }

  function renderStats() {
    var total = MOVIES.length;
    var entries = Object.keys(state).map(function (k) { return state[k]; });
    var watched = entries.filter(function (v) { return v.watched; }).length;
    var ratings = entries.filter(function (v) { return v.rating; }).map(function (v) { return v.rating; });
    var avg = ratings.length ? (ratings.reduce(function (a, b) { return a + b; }, 0) / ratings.length).toFixed(1) : "—";
    statsEl.innerHTML =
      '<span class="stat">' + esc(TXT.statWatched) + ' <b>' + watched + "</b> / " + total + "</span>"
      + '<span class="stat">' + esc(TXT.statRated) + ' <b>' + ratings.length + "</b></span>"
      + '<span class="stat">' + esc(TXT.statAvg) + ' <b>' + avg + "</b></span>";
    if (progEl) progEl.style.width = (total ? (watched / total) * 100 : 0) + "%";
  }

  function render(keepFocus) {
    var active = keepFocus ? document.activeElement : null;
    var focusSelector = null;
    if (active && active.dataset && active.dataset.id) {
      if (active.classList.contains("rate")) focusSelector = '.rate[data-id="' + active.dataset.id + '"][data-v="' + active.dataset.v + '"]';
      else if (active.type === "checkbox") focusSelector = 'input[type="checkbox"][data-id="' + active.dataset.id + '"]';
      else if (active.classList.contains("clear")) focusSelector = '.clear[data-id="' + active.dataset.id + '"]';
    }

    renderFilters();
    var parts = [];
    for (var gi = 0; gi < GROUPS.length; gi++) {
      var g = GROUPS[gi];
      var items = MOVIES.filter(function (m) { return m.group === g.id && matchesFilter(m.id); });
      if (!items.length) continue;
      parts.push(
        '<section class="group">'
        + '<div class="group-head">'
        + "<h2>" + esc(g.title) + "</h2>"
        + '<span class="group-sub">' + esc(g.sub) + "</span>"
        + '<span class="group-count">' + items.length + "</span>"
        + "</div>"
        + '<div class="cards">' + items.map(cardHTML).join("") + "</div>"
        + "</section>"
      );
    }
    listEl.innerHTML = parts.length ? parts.join("") : '<div class="empty">' + esc(TXT.empty) + "</div>";
    renderStats();

    if (focusSelector) {
      var el = listEl.querySelector(focusSelector);
      if (el) el.focus({ preventScroll: true });
    }
  }

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 1600);
  }

  function setRating(id, value) {
    var cur = entryOf(id);
    var v = value;
    if (cur.rating === v) v = 0;
    var next = { watched: v > 0 ? true : !!cur.watched, rating: v > 0 ? v : null };
    if (next.watched || next.rating) state[id] = next;
    else delete state[id];
    saveState();
    render(true);
    if (v > 0) toast(fmt(TXT.toastRating, { v: v }));
    else toast(TXT.toastRatingCleared);
  }

  function setWatched(id, watched) {
    var cur = entryOf(id);
    var next = { watched: watched, rating: cur.rating || null };
    if (next.watched || next.rating) state[id] = next;
    else delete state[id];
    saveState();
    render(true);
  }

  function exportJSON() {
    return JSON.stringify({ version: 1, updated: new Date().toISOString(), ratings: state }, null, 2);
  }

  listEl.addEventListener("click", function (e) {
    var rate = e.target.closest(".rate");
    if (rate) { setRating(rate.dataset.id, Number(rate.dataset.v)); return; }
    var clear = e.target.closest(".clear");
    if (clear) setRating(clear.dataset.id, 0);
  });

  listEl.addEventListener("change", function (e) {
    var cb = e.target;
    if (cb && cb.matches('input[type="checkbox"][data-id]')) setWatched(cb.dataset.id, cb.checked);
  });

  filtersEl.addEventListener("click", function (e) {
    var chip = e.target.closest(".chip");
    if (!chip) return;
    filter = chip.dataset.f;
    render();
  });

  if (dataBtn && dlg && dataText) {
    dataBtn.addEventListener("click", function () {
      dataText.value = exportJSON();
      dataText.scrollTop = 0;
      var info = document.getElementById("syncInfo");
      if (info) info.textContent = syncMode === "server" ? TXT.syncInfoServer : TXT.syncInfoLocal;
      if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    });
    var closeBtn = document.getElementById("closeBtn");
    if (closeBtn) closeBtn.addEventListener("click", function () {
      if (typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
    });
    var copyBtn = document.getElementById("copyBtn");
    if (copyBtn) copyBtn.addEventListener("click", function () {
      var done = function () { toast(TXT.toastCopied); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(dataText.value).then(done).catch(function () {
          dataText.select();
          try { document.execCommand("copy"); done(); } catch (e) { toast(TXT.toastSelect); }
        });
      } else {
        dataText.select();
        try { document.execCommand("copy"); done(); } catch (e) { toast(TXT.toastSelect); }
      }
    });
    var downloadBtn = document.getElementById("downloadBtn");
    if (downloadBtn) downloadBtn.addEventListener("click", function () {
      var blob = new Blob([dataText.value], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "movie-ratings.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      toast(TXT.toastDownloaded);
    });
    var importBtn = document.getElementById("importBtn");
    if (importBtn) importBtn.addEventListener("click", function () {
      try {
        var obj = JSON.parse(dataText.value);
        var data = (obj && typeof obj === "object" && obj.ratings && typeof obj.ratings === "object") ? obj.ratings : obj;
        state = sanitize(data);
        saveState();
        render();
        if (typeof dlg.close === "function") dlg.close();
        toast(TXT.toastImported);
      } catch (err) {
        toast(TXT.toastImportError);
      }
    });
    var resetBtn = document.getElementById("resetBtn");
    if (resetBtn) resetBtn.addEventListener("click", function () {
      if (!window.confirm(TXT.confirmReset)) return;
      state = {};
      saveState();
      render();
      if (typeof dlg.close === "function") dlg.close();
      toast(TXT.toastReset);
    });
  }

  window.movieRatings = {
    get: function () { return JSON.parse(JSON.stringify(state)); },
    json: exportJSON,
    movieCount: MOVIES.length,
    status: function () { return { mode: syncMode, api: apiUrl, localOK: storageOK }; }
  };

  window.addEventListener("beforeunload", function () {
    if (!apiUrl || !dirty) return;
    try {
      fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: 1, ratings: state }),
        keepalive: true
      });
    } catch (e) {}
  });

  state = loadState();
  render();
  if (!storageOK && warnEl) warnEl.hidden = false;
  setSync("local", TXT.syncSearch);
  connectServer();
})();
