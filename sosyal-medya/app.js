(function () {
  "use strict";
  const DATA = window.SM_DATA || { days: [], bonus: [], library: { groups: [] }, packages: [], links: {}, counts: {} };
  const app = document.getElementById("app");
  const headMeta = document.getElementById("headMeta");
  const modal = document.getElementById("modal");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const footInfo = document.getElementById("footInfo");
  const WD = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
  const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const LS = { done: "sm_done_v1", notes: "sm_notes_v1", custom: "sm_custom_v1" };

  function storeGet(k, fallback) {
    try { const v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
  }
  function storeSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  let done = storeGet(LS.done, {});
  if (!done || typeof done !== "object" || Array.isArray(done)) done = {};
  let quickNotes = storeGet(LS.notes, "");
  if (typeof quickNotes !== "string") quickNotes = "";
  let custom = storeGet(LS.custom, []);
  if (!Array.isArray(custom)) custom = [];
  custom = custom.filter(c => c && typeof c === "object" && c.id);

  function saveDone() { storeSet(LS.done, done); }
  function saveNotes() { storeSet(LS.notes, quickNotes); }
  function saveCustom() { storeSet(LS.custom, custom); }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function parseISO(iso) { const p = String(iso || "").split("-").map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function isoOf(dt) { return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0"); }
  function todayISO() { return isoOf(new Date()); }
  function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return isoOf(d); }
  function fmtDateLong(dt) { return dt.getDate() + " " + MONTHS[dt.getMonth()] + " " + dt.getFullYear() + ", " + WD[dt.getDay()]; }
  function fmtDateShort(iso) { const d = parseISO(iso); return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear(); }
  function fmtViews(n) { return Number(n || 0).toLocaleString("tr-TR"); }

  const BASE_DAYS = (DATA.days || []).slice();
  const BASE_MAP = {};
  for (const d of BASE_DAYS) BASE_MAP[d.date] = d;
  let _daysCache = null;

  function customToItem(c) {
    const blocks = [];
    if (c.caption) blocks.push(["Açıklama / metin", c.caption]);
    if (c.pinned) blocks.push(["Sabit yorum / ilk yanıt", c.pinned]);
    let video = null;
    if (c.url) {
      const isFile = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(c.url);
      video = { url: c.url, preview_url: isFile ? c.url : "", full: true, isFile: isFile, meta: isFile ? "Bağlantı videosu" : "Bağlantı", name: (c.url.split("/").pop() || c.url).split("?")[0].slice(0, 64), zip_name: "", zip_url: "", kit_path: "" };
    }
    return {
      id: c.id, date: c.date || "", time: c.time || "", platform: c.platform || "Yeni içerik", pill: "custom", channel: "other",
      lang: c.lang || "", kind: "Yerel ekleme", title: c.title || "", blocks: blocks, notes: c.notes || "", file: c.url || "",
      video: video, source: "custom", label: "Yerel"
    };
  }

  function invalidateDays() { _daysCache = null; }
  function daysList() {
    if (_daysCache) return _daysCache;
    const map = {};
    for (const d of BASE_DAYS) map[d.date] = { date: d.date, weekday: d.weekday, label: d.label, items: (d.items || []).slice() };
    for (const c of custom) {
      if (!c.date) continue;
      let d = map[c.date];
      if (!d) {
        const dt = parseISO(c.date);
        d = map[c.date] = { date: c.date, weekday: WD[dt.getDay()], label: fmtDateLong(dt), items: [] };
      }
      d.items.push(customToItem(c));
    }
    const arr = Object.keys(map).sort().map(k => {
      const d = map[k];
      d.items.sort((a, b) => String(a.time || "99:99").localeCompare(String(b.time || "99:99")) || String(a.platform || "").localeCompare(String(b.platform || "")));
      return d;
    });
    _daysCache = arr;
    return arr;
  }
  function getDay(iso) { return daysList().find(d => d.date === iso) || null; }
  function dayItems(iso) { const d = getDay(iso); return d ? d.items : []; }
  function findItem(id) {
    for (const d of daysList()) for (const it of d.items) if (it.id === id) return it;
    for (const it of (DATA.bonus || [])) if (it.id === id) return it;
    return null;
  }
  function itemDone(id) { return !!done[id]; }
  function todayOrInitial() {
    const t = todayISO();
    if (getDay(t)) return t;
    const h = DATA.today_hint;
    if (h && getDay(h)) return h;
    const days = daysList();
    if (!days.length) return t;
    const next = days.find(d => d.date >= t && d.items.length);
    return (next || days[days.length - 1]).date;
  }
  function initialDate() { return todayOrInitial(); }
  function nextDayWithItems(iso) {
    const days = daysList();
    return days.find(d => d.date > iso && d.items.length) || null;
  }

  const PILL_TEXT = {};
  const state = {
    view: "today",
    date: initialDate(),
    channel: "all",
    query: "",
    hideDone: false,
    openDays: new Set(),
    scrollToBonus: false
  };

  function matchItem(it, q, channel, hideDone) {
    if (channel !== "all" && it.channel !== channel) return false;
    if (hideDone && itemDone(it.id)) return false;
    if (q) {
      const hay = [it.platform, it.lang, it.kind, it.title, it.file, it.notes, (it.blocks || []).map(b => b[0] + " " + b[1]).join(" ")].join(" ").toLocaleLowerCase("tr");
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function mediaHTML(item) {
    const v = item.video;
    if (!v) return "";
    const name = v.name || (item.file || "").split("/").pop() || "Dosya";
    let h = '<div class="media"><div class="media-info"><span class="media-name">🎬 ' + esc(name) + "</span>";
    if (v.meta) h += '<span class="media-meta">' + esc(v.meta) + "</span>";
    h += '</div><div class="media-actions">';
    if (v.url && v.isFile !== false) {
      h += '<a class="btn dl" href="' + esc(v.url) + '" download="' + esc(name) + '" target="_blank" rel="noopener">⬇ Tam kalite indir (MP4)</a>';
    } else if (v.url) {
      h += '<a class="btn dl" href="' + esc(v.url) + '" target="_blank" rel="noopener">🔗 Bağlantıyı aç</a>';
    } else if (v.zip_url) {
      h += '<a class="btn dl" href="' + esc(v.zip_url) + '" target="_blank" rel="noopener">⬇ Tam kalite paketi indir (ZIP)</a>';
    }
    if (v.preview_url) {
      h += '<button class="btn ghost" type="button" data-act="preview" data-id="' + esc(item.id) + '">▶ Önizle</button>';
    }
    if (v.zip_url && v.url) {
      h += '<a class="btn ghost" href="' + esc(v.zip_url) + '" target="_blank" rel="noopener">Paket (ZIP)</a>';
    }
    h += "</div>";
    if (v.url && v.isFile !== false) {
      h += '<div class="media-note">Tam kalite — orijinal dosya doğrudan iner. (İndirme başlamazsa sağ tık → Bağlantıyı farklı kaydet.)</div>';
    } else if (!v.url && v.zip_url) {
      h += '<div class="media-note">Bu satırın tam kalite dosyası <b>' + esc(v.zip_name || "paket") + '</b> içinde: ' + esc(v.zip_label || "") + ". Önizleme 480p'dir.</div>";
    }
    h += "</div>";
    return h;
  }

  function blocksHTML(item) {
    return (item.blocks || []).map((b, i) =>
      '<div class="block"><div class="bh"><span class="blabel">' + esc(b[0]) + '</span><button class="copy" type="button" data-act="copy" data-id="' + esc(item.id) + '" data-bi="' + i + '">Kopyala</button></div><pre class="btext">' + esc(b[1]) + "</pre></div>"
    ).join("");
  }

  function cardHTML(item) {
    const on = itemDone(item.id);
    const del = item.source === "custom" ? '<button class="copy" type="button" data-act="del-custom" data-id="' + esc(item.id) + '">Sil</button>' : "";
    let h = '<article class="card' + (on ? " done" : "") + '" data-card="' + esc(item.id) + '">';
    h += '<div class="card-top"><div class="badges">';
    if (item.time) h += '<span class="time">' + esc(item.time) + "</span>";
    h += '<span class="pill ' + esc(item.pill || "info") + '">' + esc(item.platform || "") + "</span>";
    if (item.lang) h += '<span class="lang">' + esc(item.lang) + "</span>";
    if (item.kind) h += '<span class="kind">' + esc(item.kind) + "</span>";
    if (item.source === "custom") h += '<span class="lang local">Yerel</span>';
    h += '</div><div class="badges">' + del + '<button class="donebtn' + (on ? " on" : "") + '" type="button" data-act="done" data-id="' + esc(item.id) + '" aria-pressed="' + (on ? "true" : "false") + '">' + (on ? "✓ Yapıldı" : "○ Yapılmadı") + "</button></div></div>";
    if (item.title) h += "<h3>" + esc(item.title) + "</h3>";
    if (item.file) h += '<div class="srcpath">📁 ' + esc(item.file) + "</div>";
    h += mediaHTML(item) + blocksHTML(item);
    if (item.notes) h += '<div class="note">📝 ' + esc(item.notes) + "</div>";
    h += "</article>";
    return h;
  }

  function renderHeader() {
    const t = todayOrInitial();
    const items = dayItems(t);
    const dn = items.filter(it => itemDone(it.id)).length;
    const days = daysList();
    let all = 0, allDn = 0;
    for (const d of days) for (const it of d.items) { all++; if (itemDone(it.id)) allDn++; }
    if (headMeta) {
      headMeta.innerHTML = '<div>Bugün: <b>' + esc(fmtDateShort(t)) + "</b> · " + items.length + " gönderi · <b>" + dn + "/" + items.length + "</b> yapıldı</div>" +
        "<div>Takvim: <b>" + all + "</b> satır (" + allDn + " yapıldı) · " + ((DATA.bonus || []).length) + " bonus klip · " + (DATA.counts ? DATA.counts.direct_videos : 0) + " doğrudan video</div>";
    }
    if (footInfo) footInfo.textContent = "Veri: " + (DATA.generated_at || "") + " · işaretler/notlar yalnız bu tarayıcıda saklanır";
  }

  function renderToday() {
    const date = state.date;
    const d = getDay(date);
    const items = d ? d.items : [];
    const isToday = date === todayISO();
    const dn = items.filter(it => itemDone(it.id)).length;
    let h = '<div class="daybar"><button class="btn ghost" type="button" data-act="move-day" data-delta="-1">‹ Önceki</button>';
    h += '<div class="daytitle"><h2>' + esc(d ? d.label : fmtDateLong(parseISO(date))) + (isToday ? '<span class="tag-today">BUGÜN</span>' : "") + "</h2><small>" + (items.length ? items.length + " gönderi · " + dn + "/" + items.length + " yapıldı" : "planlı gönderi yok") + "</small></div>";
    h += '<button class="btn ghost" type="button" data-act="move-day" data-delta="1">Sonraki ›</button>';
    h += '<input type="date" id="datePick" value="' + esc(date) + '" aria-label="Tarih seç">';
    h += '<button class="btn ghost" type="button" data-act="goto-today">Bugüne dön</button></div>';
    if (items.length) {
      h += '<div class="progress-row"><div class="bar"><i style="width:' + Math.round(dn * 100 / items.length) + '%"></i></div><span>' + dn + " / " + items.length + " yapıldı</span></div>";
      h += '<div class="cards">' + items.map(cardHTML).join("") + "</div>";
    } else {
      const nd = nextDayWithItems(date);
      h += '<div class="empty"><b>Bu gün için takvimde gönderi yok.</b><br>' + (nd ? 'Sonraki planlı gün: <a href="#" data-act="goto-day" data-date="' + esc(nd.date) + '">' + esc(nd.label) + "</a> (" + nd.items.length + " gönderi)" : "Takvimde başka gün yok.") + "</div>";
    }
    h += '<div class="today-links"><span>Hızlı:</span><button class="copy" type="button" data-act="nav" data-view="calendar">Tüm takvim</button><button class="copy" type="button" data-act="nav" data-view="library">Kütüphane / videolar</button><button class="copy" type="button" data-act="nav" data-view="packages">Paketler</button>';
    if ((DATA.bonus || []).length) h += '<button class="copy" type="button" data-act="goto-bonus">Bonus dikey klipler (' + DATA.bonus.length + ")</button>";
    h += '<button class="copy" type="button" data-act="nav" data-view="views">İzlenmeler</button>';
    h += "</div>";
    app.innerHTML = h;
  }

  function renderViews() {
    const V = DATA.views || { platforms: [], total_views: 0, updated_at: "", note: "" };
    let h = '<div class="views-hero"><div><div class="vh-label">Toplam görüntülenme</div><div class="vh-total">' + fmtViews(V.total_views) + '</div></div><div class="vh-meta">' + esc(V.note || "") + '<br><b>Son güncelleme:</b> ' + esc(V.updated_at || "—") + '</div></div>';
    if (!(V.platforms || []).length) {
      h += '<div class="empty"><b>Henüz izlenme verisi çekilmedi.</b><br><code>python3 tools/sosyal_izlenme.py</code> çalıştırıp siteyi yeniden üret.</div>';
    }
    for (const p of (V.platforms || [])) {
      const items = (p.items || []);
      const ptotal = items.reduce((s, it) => s + (Number(it.views) || 0), 0);
      h += '<section class="plat ' + esc(p.id || "") + '"><div class="plat-head"><div class="plat-name"><span class="plat-dot"></span>' + esc(p.name || p.id || "") + '</div><div class="plat-total">' + fmtViews(ptotal) + ' <small>görüntülenme</small></div></div>';
      if ((p.profiles || []).length) {
        h += '<div class="plat-profiles">';
        for (const pr of p.profiles) {
          h += '<a class="profile-chip" href="' + esc(pr.url || "#") + '" target="_blank" rel="noopener"><b>' + esc(pr.handle || pr.name || "") + '</b>' + (pr.name && pr.name !== pr.handle ? ' · ' + esc(pr.name) : "") + (pr.meta ? ' · ' + esc(pr.meta) : "") + '</a>';
        }
        h += '</div>';
      }
      if (p.note) h += '<div class="plat-note">' + esc(p.note) + '</div>';
      if (items.length) {
        const sorted = items.slice().sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0));
        sorted.forEach((it, idx) => {
          const meta = [];
          if (it.channel) meta.push(it.channel);
          if (it.date) meta.push(it.date);
          if (it.likes !== null && it.likes !== undefined) meta.push(fmtViews(it.likes) + " beğeni");
          if (it.comments !== null && it.comments !== undefined) meta.push(fmtViews(it.comments) + " yorum");
          if (it.extra) meta.push(it.extra);
          h += '<a class="view-row" href="' + esc(it.url) + '" target="_blank" rel="noopener"><span class="vrank">' + (idx + 1) + '</span><span class="vviews">' + fmtViews(it.views) + '<small>görüntülenme</small></span><span class="vbody"><span class="vtitle">' + esc(it.title) + '</span><span class="vmeta">' + esc(it.handle || "") + (meta.length ? ' · ' + esc(meta.join(" · ")) : "") + '</span></span><span class="vopen">Aç ↗</span></a>';
        });
      } else if (!p.note) {
        h += '<div class="empty">Bu platformda henüz video yok.</div>';
      }
      h += '</section>';
    }
    h += '<div class="views-refresh">Güncellemek için: <code>python3 tools/sosyal_izlenme.py</code> → <code>python3 tools/sosyal_site.py --build --deploy-dir build/ayna-systems/sosyal-medya</code> → <code>cd build/ayna-systems &amp;&amp; git add sosyal-medya &amp;&amp; git commit -m "İzlenmeler" &amp;&amp; git push</code>. Veriler herkese açık sayfalardan çekilir (YouTube, TikTok, Instagram); X hesabı doğrulanamadı.</div>';
    app.innerHTML = h;
  }

  function renderCalendar() {
    const chips = [["all", "Tümü"], ["yt", "YouTube"], ["tt", "TikTok"], ["ig", "Instagram"], ["x", "X"], ["other", "Diğer"]];
    let h = '<div class="cal-controls"><input type="search" id="calSearch" placeholder="Ara: metin, platform, dosya…" value="' + esc(state.query) + '"><div class="chips" id="calChips">';
    for (const c of chips) h += '<button class="chip' + (state.channel === c[0] ? " active" : "") + '" type="button" data-act="channel" data-channel="' + c[0] + '">' + c[1] + "</button>";
    h += '</div><label class="chk"><input type="checkbox" id="hideDone"' + (state.hideDone ? " checked" : "") + '> Sadece yapılmayanlar</label><button class="btn ghost small" type="button" data-act="goto-today-cal">Bugüne git</button></div><div id="calList"></div>';
    app.innerHTML = h;
    renderCalendarList();
  }

  function renderCalendarList() {
    const listEl = document.getElementById("calList");
    if (!listEl) return;
    const q = state.query.trim().toLocaleLowerCase("tr");
    const autoOpen = q.length > 0 || state.channel !== "all" || state.hideDone;
    const filtered = [];
    for (const d of daysList()) {
      const f = d.items.filter(it => matchItem(it, q, state.channel, state.hideDone));
      if (f.length) filtered.push({ date: d.date, label: d.label, items: f });
    }
    let h = "";
    if (!filtered.length) h += '<div class="empty"><b>Eşleşen gönderi yok.</b> Filtreyi değiştir veya aramayı temizle.</div>';
    for (const d of filtered) {
      const dn = d.items.filter(it => itemDone(it.id)).length;
      const open = autoOpen || state.date === d.date || state.openDays.has(d.date);
      h += '<details class="daybox" data-day="' + esc(d.date) + '"' + (open ? " open" : "") + '><summary><span class="dlabel">' + esc(d.label) + '</span><span class="dcount">' + d.items.length + " gönderi · " + dn + "/" + d.items.length + ' yapıldı</span></summary><div class="cards">' + d.items.map(cardHTML).join("") + "</div></details>";
    }
    const bonus = (DATA.bonus || []).filter(it => matchItem(it, q, state.channel, state.hideDone));
    if (bonus.length) {
      h += '<div class="bonus-wrap" id="bonusWrap"><h2>Bonus dikey kedi klipleri (' + bonus.length + ")</h2><div class=\"section-note\">Tarih serbest · IG Reels / YouTube Shorts / TikTok için 1080×1920 ham klipler (EN + TR caption + sabit yorumlar).</div><div class=\"cards\">" + bonus.map(cardHTML).join("") + "</div></div>";
    }
    listEl.innerHTML = h;
  }

  function renderLibrary() {
    const groups = (DATA.library && DATA.library.groups) || [];
    let h = '<div class="panel"><h2>Kütüphane</h2><p>Buradaki videolar <b>tam kalite (orijinal MP4)</b> olarak sitede durur. <b>Tam kalite indir</b> dosyayı doğrudan indirir; <b>Oynat</b> tarayıcıda açar. Toplam ' + (DATA.counts ? DATA.counts.direct_videos : 0) + " doğrudan video.</p><div class=\"row-actions\"><a class=\"btn ghost small\" href=\"" + esc(DATA.links && DATA.links.kit_videos || "../medya-kiti-v2/videolar.html") + "\" target=\"_blank\" rel=\"noopener\">Kit videolarını 480p izle</a><a class=\"btn ghost small\" href=\"" + esc(DATA.links && DATA.links.kit_page || "../medya-kiti-v2/index.html") + "\" target=\"_blank\" rel=\"noopener\">Medya Kiti v2 sayfası</a></div></div>";
    for (const g of groups) {
      h += '<h2 class="group-title">' + esc(g.title) + '</h2><div class="section-note">' + esc(g.note || "") + '</div><div class="libgrid">';
      for (const v of (g.items || [])) {
        h += '<article class="libcard"><div class="lname">' + esc(v.name) + '</div><div class="lmeta">' + esc(v.meta || "") + '</div><div class="ldesc">' + esc(v.desc || "") + '</div><div class="lactions"><a class="btn dl small" href="' + esc(v.url) + '" download="' + esc(v.name) + '" target="_blank" rel="noopener">⬇ Tam kalite indir</a><button class="btn ghost small" type="button" data-act="preview-url" data-url="' + esc(v.url) + '" data-title="' + esc(v.name) + '">▶ Oynat</button></div></article>';
      }
      h += "</div>";
    }
    app.innerHTML = h;
  }

  function renderPackages() {
    const links = DATA.links || {};
    let h = '<div class="panel"><h2>Paketler &amp; İndirmeler</h2><p>Tüm paketler herkese açık GitHub release\'lerinde durur. Günlük paket sayfası: <a href="' + esc(links.release_daily || "#") + '" target="_blank" rel="noopener">sosyal-medya-gunluk</a> · Medya Kiti v2: <a href="' + esc(links.release_kit || "#") + '" target="_blank" rel="noopener">medya-kit-v2-2026-12-21</a> · <a href="https://github.com/iamolmez/ayna-systems/releases/tag/medya-kit-2026-12-21" target="_blank" rel="noopener">Fan Pack v1</a>.</p><p>Kit takvimindeki tek tek videolar için: <a href="' + esc(links.kit_videos || "#") + '" target="_blank" rel="noopener">480p video önizleme sayfası</a> (117 video). Tam kalite için aşağıdaki kategori zip\'ini indir.</p></div><div class="pkg-grid">';
    for (const p of (DATA.packages || [])) {
      h += '<article class="pkg"><div class="ptag">' + esc(p.tag || "") + '</div><div class="pname">' + esc(p.name) + '</div><div class="pdesc">' + esc(p.desc || "") + '</div><div class="prow"><span class="psize">' + esc(p.size || "") + '</span><a class="btn dl small" href="' + esc(p.url) + '" target="_blank" rel="noopener">⬇ İndir</a></div></article>';
    }
    h += "</div>";
    app.innerHTML = h;
  }

  function customListHTML() {
    if (!custom.length) return '<p class="saved">Henüz yerel ekleme yok.</p>';
    return custom.map(c => {
      const meta = [c.date || "tarihsiz", c.time || "", c.platform || ""].filter(Boolean).join(" · ");
      return '<div class="custom-item"><div><b>' + esc(c.title || (c.caption || "").slice(0, 60) || "İçerik") + '</b><br><span class="saved">' + esc(meta) + '</span></div><button class="copy" type="button" data-act="del-custom" data-id="' + esc(c.id) + '">Sil</button></div>';
    }).join("");
  }

  function renderNotes() {
    const platforms = ["X (@oreon98)", "YouTube Shorts", "TikTok", "Instagram Reels", "Instagram Story", "Diğer"];
    let h = '<div class="panel"><h2>Hızlı notlar</h2><p>Buraya yazdıkların yalnız bu tarayıcıda saklanır (localStorage).</p><textarea id="quickNotes" placeholder="Bugün not: …">' + esc(quickNotes) + '</textarea><div class="row-actions"><span class="saved" id="noteSaved"></span></div></div>';
    h += '<div class="panel"><h2>Yeni içerik ekle (yerel)</h2><p>Yeni bir video/gönderi satırını bu tarayıcıya kaydet; tarih verirsen <b>Takvim</b> ve <b>Bugün</b> ekranında da görünür. Kalıcı yayın için yeni videoyu repoya/siteye ekleyip <code>python3 tools/sosyal_site.py --build</code> ile siteyi yeniden üret (yeni X klipleri, dikey klipler ve <code>DIRECT_KIT_MAP</code> otomatik taranır).</p>';
    h += '<form id="addForm" autocomplete="off"><div class="form-grid">';
    h += '<label>Tarih (boş = tarihsiz)<input type="date" name="date"></label><label>Saat<input type="time" name="time" value="21:00"></label>';
    h += '<label>Platform<select name="platform">' + platforms.map(p => "<option>" + esc(p) + "</option>").join("") + "</select></label>";
    h += '<label>Dil<input type="text" name="lang" placeholder="TR / EN / EN+TR"></label>';
    h += '<label class="wide">Başlık<input type="text" name="title" placeholder="Kısa başlık (isteğe bağlı)"></label>';
    h += '<label class="wide">Açıklama / gönderi metni<textarea name="caption" rows="3" placeholder="Kopyalanacak metin..."></textarea></label>';
    h += '<label class="wide">Sabit yorum / ilk yanıt<textarea name="pinned" rows="2"></textarea></label>';
    h += '<label class="wide">Video / dosya bağlantısı (MP4 URL veya link)<input type="url" name="url" placeholder="https://..."></label>';
    h += '<label class="wide">Not<input type="text" name="notes"></label>';
    h += '</div><div class="row-actions"><button class="btn dl" type="submit">＋ Kaydet</button><span class="saved" id="addStatus"></span></div></form>';
    h += '<div class="custom-list" id="customList">' + customListHTML() + "</div></div>";
    h += '<div class="panel"><h2>Yedek</h2><p>İşaretler, notlar ve yerel eklemeler bu tarayıcıda tutulur; başka cihaza taşımak için JSON indir/yükle.</p><div class="row-actions"><button class="btn ghost" type="button" data-act="export-backup">⬇ Yedeği indir (JSON)</button><label class="btn ghost">⬆ Yedeği yükle<input type="file" id="importFile" accept="application/json,.json" hidden></label><button class="btn ghost" type="button" data-act="clear-done">İşaretleri sıfırla</button></div></div>';
    app.innerHTML = h;
  }

  function render() {
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === state.view));
    renderHeader();
    if (state.view === "calendar") renderCalendar();
    else if (state.view === "views") renderViews();
    else if (state.view === "library") renderLibrary();
    else if (state.view === "packages") renderPackages();
    else if (state.view === "notes") renderNotes();
    else renderToday();
    if (state.scrollToBonus) {
      state.scrollToBonus = false;
      const b = document.getElementById("bonusWrap");
      if (b) setTimeout(() => b.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    }
  }

  function openPreviewUrl(url, title, dlUrl) {
    if (!url) return;
    modalTitle.textContent = title || "Önizleme";
    modalBody.innerHTML = '<video controls autoplay playsinline preload="metadata" src="' + esc(url) + '"></video>' + (dlUrl ? '<div class="modal-dl"><a class="btn dl" href="' + esc(dlUrl) + '" target="_blank" rel="noopener" download>⬇ Tam kalite indir</a></div>' : "");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    modalBody.innerHTML = "";
    document.body.style.overflow = "";
  }

  async function copyText(text, btn) {
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
    } catch (e) {}
    if (!ok) {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.left = "-9999px"; ta.style.top = "0";
      document.body.appendChild(ta); ta.focus(); ta.select();
      try { ok = document.execCommand("copy"); } catch (e) {}
      ta.remove();
    }
    if (btn) {
      const old = btn.textContent;
      btn.textContent = ok ? "Kopyalandı ✓" : "Kopyalanamadı";
      btn.classList.add("copied");
      setTimeout(() => { btn.textContent = old; btn.classList.remove("copied"); }, 1400);
    }
  }

  function refreshAfterDone() {
    renderHeader();
    if (state.view === "today") { const y = window.scrollY; renderToday(); window.scrollTo(0, y); }
    else if (state.view === "calendar") { renderCalendarList(); }
  }

  app.addEventListener("click", async (e) => {
    const trg = e.target.closest ? e.target.closest("[data-act]") : null;
    if (!trg) return;
    const act = trg.dataset.act;
    if (act === "nav") { e.preventDefault(); state.view = trg.dataset.view; render(); window.scrollTo(0, 0); return; }
    if (act === "goto-today") { state.date = todayOrInitial(); state.view = "today"; render(); window.scrollTo(0, 0); return; }
    if (act === "goto-today-cal") { state.date = todayOrInitial(); state.view = "today"; render(); window.scrollTo(0, 0); return; }
    if (act === "goto-day") { e.preventDefault(); state.date = trg.dataset.date; state.view = "today"; render(); window.scrollTo(0, 0); return; }
    if (act === "move-day") { e.preventDefault(); state.date = addDays(state.date, Number(trg.dataset.delta) || 0); render(); window.scrollTo(0, 0); return; }
    if (act === "goto-bonus") { e.preventDefault(); state.view = "calendar"; state.channel = "all"; state.query = ""; state.hideDone = false; state.scrollToBonus = true; render(); return; }
    if (act === "channel") { state.channel = trg.dataset.channel || "all"; renderCalendar(); return; }
    if (act === "copy") {
      e.preventDefault();
      const item = findItem(trg.dataset.id);
      const bi = Number(trg.dataset.bi);
      if (item && item.blocks && item.blocks[bi]) await copyText(String(item.blocks[bi][1] || ""), trg);
      return;
    }
    if (act === "done") {
      e.preventDefault();
      const id = trg.dataset.id;
      if (done[id]) delete done[id]; else done[id] = 1;
      saveDone();
      refreshAfterDone();
      return;
    }
    if (act === "preview") {
      e.preventDefault();
      const item = findItem(trg.dataset.id);
      const v = item && item.video;
      if (v && v.preview_url) openPreviewUrl(v.preview_url, v.name || item.title || "Önizleme", v.url || "");
      return;
    }
    if (act === "preview-url") {
      e.preventDefault();
      openPreviewUrl(trg.dataset.url, trg.dataset.title || "Önizleme", trg.dataset.url);
      return;
    }
    if (act === "del-custom") {
      e.preventDefault();
      const id = trg.dataset.id;
      if (!confirm("Bu yerel eklemeyi silmek istiyor musun?")) return;
      custom = custom.filter(c => c.id !== id);
      saveCustom(); invalidateDays();
      if (done[id]) { delete done[id]; saveDone(); }
      if (state.view === "notes") {
        const cl = document.getElementById("customList");
        if (cl) cl.innerHTML = customListHTML();
        renderHeader();
      } else { render(); }
      return;
    }
    if (act === "export-backup") {
      e.preventDefault();
      const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), done: done, quickNotes: quickNotes, custom: custom }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "sosyal-medya-masasi-yedek-" + todayISO() + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return;
    }
    if (act === "clear-done") {
      e.preventDefault();
      if (!confirm("Tüm 'Yapıldı' işaretleri silinsin mi?")) return;
      done = {}; saveDone(); renderHeader(); render();
      return;
    }
  });

  app.addEventListener("input", (e) => {
    const t = e.target;
    if (!t) return;
    if (t.id === "calSearch") { state.query = t.value; renderCalendarList(); return; }
    if (t.id === "quickNotes") {
      quickNotes = t.value; saveNotes();
      const s = document.getElementById("noteSaved");
      if (s) { s.textContent = "kaydedildi ✓"; clearTimeout(s._t); s._t = setTimeout(() => { s.textContent = ""; }, 1200); }
    }
  });

  app.addEventListener("change", (e) => {
    const t = e.target;
    if (!t) return;
    if (t.id === "datePick" && t.value) { state.date = t.value; render(); return; }
    if (t.id === "hideDone") { state.hideDone = !!t.checked; renderCalendarList(); return; }
    if (t.id === "importFile") {
      const f = t.files && t.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const obj = JSON.parse(String(reader.result || "{}"));
          if (obj && typeof obj === "object") {
            if (obj.done && typeof obj.done === "object" && !Array.isArray(obj.done)) done = obj.done;
            if (typeof obj.quickNotes === "string") quickNotes = obj.quickNotes;
            if (Array.isArray(obj.custom)) custom = obj.custom.filter(c => c && typeof c === "object" && c.id);
            saveDone(); saveNotes(); saveCustom(); invalidateDays();
            alert("Yedek yüklendi.");
            if (state.view === "notes") renderNotes(); else render();
          } else alert("Geçersiz yedek dosyası.");
        } catch (err) { alert("Yedek okunamadı: " + err.message); }
      };
      reader.readAsText(f);
      return;
    }
  });

  app.addEventListener("submit", (e) => {
    if (!e.target || e.target.id !== "addForm") return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const c = {
      id: "c-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      date: String(fd.get("date") || "").trim(),
      time: String(fd.get("time") || "").trim(),
      platform: String(fd.get("platform") || "Yeni içerik"),
      lang: String(fd.get("lang") || "").trim(),
      title: String(fd.get("title") || "").trim(),
      caption: String(fd.get("caption") || "").trim(),
      pinned: String(fd.get("pinned") || "").trim(),
      url: String(fd.get("url") || "").trim(),
      notes: String(fd.get("notes") || "").trim()
    };
    const st = document.getElementById("addStatus");
    if (!c.title && !c.caption && !c.url) { if (st) st.textContent = "Başlık, metin veya bağlantıdan biri gerekli."; return; }
    custom.push(c); saveCustom(); invalidateDays();
    e.target.reset();
    if (st) { st.textContent = "kaydedildi ✓"; setTimeout(() => { if (st) st.textContent = ""; }, 1400); }
    const cl = document.getElementById("customList");
    if (cl) cl.innerHTML = customListHTML();
    renderHeader();
  });

  app.addEventListener("toggle", (e) => {
    const t = e.target;
    if (t && t.dataset && t.dataset.day) {
      if (t.open) state.openDays.add(t.dataset.day); else state.openDays.delete(t.dataset.day);
    }
  }, true);

  modal.addEventListener("click", (e) => { if (e.target === modal || e.target.id === "modalClose") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => {
    state.view = t.dataset.view;
    render();
    window.scrollTo(0, 0);
  }));

  render();
})();
