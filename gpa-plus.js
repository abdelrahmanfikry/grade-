/* gpa-plus.js — إضافات لحاسبة المعدل (النسخ القديمة): حفظ تلقائي للمواد، معدل تراكمي، هدف، ملخص، تراجع عن المسح.
   بتشتغل فوق الصفحة من غير تغيير منطق الحساب الأصلي. كل ميزة ليها مفتاح في ⚙ الإعدادات. */
(function () {
  'use strict';
  if (!window.Kit || !window.GpaCore || window.GpaPlus) return;
  var T = Kit.T, G = Kit.get, NS = Kit.id + ':';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var db = {
    get: function (k, d) { try { var v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set: function (k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (_) {} },
    del: function (k) { try { localStorage.removeItem(NS + k); } catch (_) {} }
  };
  var AR = T('1', '0') === '1', C = window.GpaCore;
  function scale() { return (window.GpaPage && GpaPage.scale()) || C.DEFAULT; }
  var hasCalcBtn = !!document.getElementById('calculateGPA');
  var nativeDark = !!document.getElementById('toggleDarkMode');
  var busy = false, undo = null, panel = null, saveT = 0, liveT = 0;

  /* ---------- قراءة المواد من الصفحة ---------- */
  function mode() { var r = $('#rawMode'), n = $('#numberMode'); return r && r.checked ? 'raw' : (n && n.checked ? 'number' : 'grade'); }
  function rows() { return $$('#courseInputs .course-row'); }
  function val(sel, root) { var e = $(sel, root); return e ? e.value : ''; }
  function extract() {
    return { mode: mode(), rows: rows().map(function (r) { return { n: val('.course-name', r), g: val('.course-grade', r), c: val('.course-credits', r), rs: val('.course-raw-score', r), rt: val('.course-raw-total', r) }; }),
      name: val('#studentName'), sid: val('#studentID'), note: val('#resultNote') };
  }
  function worth(d) { return !!(d && d.rows && d.rows.length && (d.rows.length > 1 || (d.rows[0].n || '').trim() || d.rows[0].rs)); }
  function pristine() { var r = rows(); return r.length <= 1 && !r.some(function (x) { return val('.course-name', x).trim() || val('.course-raw-score', x); }); }

  // ساعات الترم ونقاطه من نفس دالة الصفحة
  function term() { var r = C.readRows(rows(), scale()); return { n: r.n, hours: r.hours, qp: r.qp, gpa: r.gpa || 0, waiting: r.waiting, waitHours: r.waitHours, bad: r.bad, list: r.list }; }

  /* ---------- استرجاع المواد ---------- */
  function restore(d) {
    if (!d || !d.rows || !window.GpaPage) return Promise.resolve(false);
    busy = true;
    try {
      GpaPage.setRows(d.rows.map(function (x) { return { name: x.n, grade: C.num(x.g) != null ? C.num(x.g) : x.g, credits: x.c, rawScore: x.rs, rawTotal: x.rt }; }), d.mode);
      [['#studentName', d.name], ['#studentID', d.sid], ['#resultNote', d.note]].forEach(function (a) { var e = $(a[0]); if (e && a[1] && !e.value) e.value = a[1]; });
    } catch (e) { busy = false; return Promise.resolve(false); }
    busy = false; live(true); update(); return Promise.resolve(true);
  }

  /* ---------- حفظ تلقائي ---------- */
  function save() { clearTimeout(saveT); if (busy || !G('autosave')) return; saveT = setTimeout(function () { var d = extract(); if (worth(d)) { db.set('draft', d); flash(); } else db.del('draft'); }, 350); }
  function flash() { var s = $('#gp-saved'); if (!s) return; s.classList.add('on'); clearTimeout(flash.t); flash.t = setTimeout(function () { s.classList.remove('on'); }, 1600); }

  /* ---------- حساب أثناء الكتابة (للنسخة اللي فيها زرار Calculate) ---------- */
  function valid() { return C.readRows(rows(), scale()).n > 0; }
  function live(now) { var b = $('#calculateGPA'); if (!b || !G('live') || busy) return; clearTimeout(liveT); liveT = setTimeout(function () { if (valid()) b.click(); }, now ? 0 : 220); }

  /* ---------- اللوحة ---------- */
  var f2 = C.fixed;
  function num(x) { return String(Math.round(x * 100) / 100); }
  function build() {
    var MAX = C.max(scale());
    var opts = '<option value="">–</option>' + Object.keys(scale()).map(function (k) { return '<option>' + C.esc(k) + '</option>'; }).join('');
    var anchor = $('#addCourse'); anchor = anchor && (anchor.closest('.buttons') || anchor.parentNode); if (!anchor) return;
    panel = document.createElement('div'); panel.id = 'gp-panel'; panel.dir = AR ? 'rtl' : 'ltr'; panel.lang = AR ? 'ar' : 'en';
    var cum = db.get('cum', {});
    panel.innerHTML =
      '<div class="gp-sum" id="gp-sum"></div>' +
      '<div class="gp-grid">' +
        '<div class="gp-card" id="gp-cum"><h3>' + T('المعدل التراكمي', 'Cumulative GPA') + '</h3>' +
          '<div class="gp-row"><label>' + T('المعدل السابق', 'Previous GPA') + '<input type="number" id="gp-pg" inputmode="decimal" min="0" max="' + MAX + '" step="0.01" placeholder="3.20"></label>' +
          '<label>' + T('الساعات السابقة', 'Previous hours') + '<input type="number" id="gp-ph" inputmode="decimal" min="0" step="0.5" placeholder="60"></label></div>' +
          '<div class="gp-out" id="gp-cum-out"></div></div>' +
        '<div class="gp-card" id="gp-tgt"><h3>' + T('عايز أوصل لكام؟', 'Target GPA') + '</h3>' +
          '<div class="gp-row"><label>' + T('المعدل التراكمي المستهدف', 'Target cumulative GPA') + '<input type="number" id="gp-tg" inputmode="decimal" min="0" max="' + MAX + '" step="0.01" placeholder="3.50"></label></div>' +
          '<div class="gp-out" id="gp-tgt-out"></div></div>' +
        '<div class="gp-card" id="gp-ret"><h3>' + T('لو أعدت مادة قديمة', 'Retake an old course') + '</h3>' +
          '<div class="gp-row"><label>' + T('درجتها القديمة', 'Old grade') + '<select id="gp-ro">' + opts + '</select></label>' +
          '<label>' + T('الدرجة الجديدة', 'New grade') + '<select id="gp-rn">' + opts + '</select></label>' +
          '<label>' + T('ساعاتها', 'Its hours') + '<input type="number" id="gp-rh" inputmode="decimal" min="0.5" step="0.5" value="3"></label></div>' +
          '<div class="gp-out" id="gp-ret-out"></div></div>' +
      '</div>' +
      '<div class="gp-actions"><button type="button" id="gp-share">' + T('مشاركة النتيجة', 'Share result') + '</button>' +
        '<button type="button" id="gp-set">' + T('الإعدادات', 'Settings') + '</button>' +
        '<button type="button" id="gp-undo" hidden>' + T('رجّع المواد اللي اتمسحت', 'Undo reset') + '</button>' +
        '<span id="gp-saved">' + T('✓ اتحفظ على الجهاز ده', '✓ Saved on this device') + '</span>' +
        '<a id="gp-newer" href="../GPA-Calculator/">' + T('انقل موادي للنسخة الأحدث ←', 'Move my courses to the newer version →') + '</a></div>';
    anchor.insertAdjacentElement('afterend', panel);
    [['#gp-pg', 'pg'], ['#gp-ph', 'ph'], ['#gp-tg', 'tg']].forEach(function (a) {
      var e = $(a[0], panel); if (cum[a[1]] != null) e.value = cum[a[1]];
      e.addEventListener('input', function () { var c = db.get('cum', {}); if (e.value === '') delete c[a[1]]; else c[a[1]] = e.value; db.set('cum', c); update(); });
    });
    ['#gp-ro', '#gp-rn', '#gp-rh'].forEach(function (s) { $(s, panel).addEventListener('input', update); });
    // الرابط بيشيل المواد والمعدل السابق معاه؛ النسخة الأحدث بتسأل قبل ما تستبدل أي بيانات عندها
    $('#gp-newer', panel).addEventListener('click', function () {
      var t = term(), pg = C.num(val('#gp-pg', panel)), ph = C.num(val('#gp-ph', panel));
      this.href = '../GPA-Calculator/' + (t.n ? '#share=' + C.shareCode({ rows: rows().map(C.rowData).filter(function (c) { return c.name || c.grade !== '' || c.rawScore !== ''; }), scale: scale(), student: val('#studentName'), term: val('#resultNote') || val('#studentID'), prior: pg != null && ph > 0 ? { gpa: pg, credits: ph } : null }) : '');
    });
    $('#gp-share', panel).addEventListener('click', share);
    $('#gp-set', panel).addEventListener('click', function () { Kit.open(); });   // بدل الترس العايم اللي كان بيغطي الخانات
    $('#gp-undo', panel).addEventListener('click', function () { var d = undo; undo = null; this.hidden = true; if (d) restore(d).then(function () { save(); Kit.toast(T('رجعت المواد', 'Courses restored'), 'ok'); }); });
    layout();
  }
  function layout() {
    if (!panel) return;
    $('#gp-sum', panel).hidden = !G('summary'); $('#gp-cum', panel).hidden = !G('cum'); $('#gp-tgt', panel).hidden = !G('cum') || !G('target'); $('#gp-ret', panel).hidden = !G('cum') || !G('retake');
    $('#gp-share', panel).hidden = !G('share'); $('#gp-newer', panel).hidden = !G('newer'); $('#gp-saved', panel).hidden = !G('autosave');
    update();
  }
  function update() {
    if (!panel) return;
    var MAX = C.max(scale()), t = term(), sum = $('#gp-sum', panel);
    sum.innerHTML = t.n ? [[T('معدل الترم', 'Term GPA'), f2(t.gpa)], [T('مواد', 'Courses'), t.n], [T('ساعات', 'Credit hours'), num(t.hours)], [T('نقاط', 'Quality points'), num(t.qp)], [T('المعدل ÷ ' + MAX, 'Out of ' + MAX), Math.round(t.gpa / MAX * 1000) / 10 + '%']].concat(t.waiting ? [[T('لسه من غير درجة', 'Without a grade'), t.waiting]] : [])
      .map(function (c) { return '<span><b>' + c[1] + '</b> ' + c[0] + '</span>'; }).join('') : '';
    var pg = parseFloat(val('#gp-pg', panel)), ph = parseFloat(val('#gp-ph', panel)), tg = parseFloat(val('#gp-tg', panel));
    var co = $('#gp-cum-out', panel), to = $('#gp-tgt-out', panel), hasPrev = pg >= 0 && pg <= MAX && ph > 0;
    var H = hasPrev ? ph : 0, P = hasPrev ? pg : 0, total = H + t.hours, cumG = C.cumulative(P, H, t.qp, t.hours) || 0;
    if (val('#gp-pg', panel) !== '' && !(pg >= 0 && pg <= MAX)) { co.className = 'gp-out bad'; co.textContent = T('المعدل السابق لازم يكون بين 0 و ' + MAX, 'Previous GPA must be between 0 and ' + MAX); }
    else if (!hasPrev) { co.className = 'gp-out dim'; co.textContent = T('اكتب معدلك وساعاتك قبل الترم ده علشان نحسب التراكمي', 'Enter your GPA and hours before this term to get the cumulative'); }
    else if (!t.hours) { co.className = 'gp-out dim'; co.textContent = T('ضيف مواد الترم علشان يتحسب التراكمي الجديد', 'Add this term’s courses to see the new cumulative'); }
    else { var diff = cumG - P; co.className = 'gp-out'; co.innerHTML = T('التراكمي الجديد', 'New cumulative') + ': <b>' + f2(cumG) + '</b> <i class="' + (diff >= 0.005 ? 'up' : diff <= -0.005 ? 'down' : '') + '">' + (diff >= 0.005 ? '▲ +' + f2(diff) : diff <= -0.005 ? '▼ ' + f2(diff) : '=') + '</i> <small>(' + num(total) + ' ' + T('ساعة', 'hours') + ')</small>'; }
    if (isNaN(tg)) { to.className = 'gp-out dim'; to.textContent = T('اكتب المعدل اللي عايز توصله ونقولك محتاج كام في الترم ده', 'Enter a target and see what you need this term'); }
    else if (tg < 0 || tg > MAX) { to.className = 'gp-out bad'; to.textContent = T('الهدف لازم يكون بين 0 و ' + MAX, 'Target must be between 0 and ' + MAX); }
    else if (!t.hours && !t.waitHours) { to.className = 'gp-out dim'; to.textContent = T('ضيف مواد الترم (بالساعات) الأول', 'Add this term’s courses (with hours) first'); }
    else {
      // المواد اللي لسه من غير درجة هي اللي في إيدك؛ لو كلها ليها درجات بنحسب على الترم كله
      var open = t.waitHours > 0, hrs = open ? t.waitHours : t.hours, all = H + t.hours + t.waitHours, base = P * H + (open ? t.qp : 0);
      var need = (tg * all - base) / hrs, best = (base + MAX * hrs) / all, what = open ? T('محتاج متوسط في المواد اللي لسه من غير درجة', 'In the courses without a grade yet you need') : T('محتاج معدل ترم', 'You need a term GPA of');
      if (need > MAX + 1e-9) { to.className = 'gp-out bad'; to.innerHTML = T('مش ممكن الترم ده — أقصى تراكمي توصله', 'Not reachable this term — the best possible cumulative is') + ' <b>' + (Math.floor(best * 100 + 1e-6) / 100).toFixed(2) + '</b>'; }
      else if (need <= 0) { to.className = 'gp-out ok'; to.textContent = T('الهدف متحقق مهما كانت درجات الترم ده ✓', 'Already guaranteed whatever you get this term ✓'); }
      else {
        var okNow = !open && t.gpa + 1e-9 >= need; to.className = 'gp-out ' + (okNow ? 'ok' : '');
        to.innerHTML = what + ' <b>' + C.up(need) + '</b>' + (open ? '' : ' — ' + (okNow ? T('وانت محققه دلوقتي ✓', 'you’re there now ✓') : T('معدلك الحالي', 'you have') + ' ' + f2(t.gpa) + ' (' + T('ناقص', 'short by') + ' ' + C.up(need - t.gpa) + ')'));
      }
    }
    var ro = C.points({ grade: val('#gp-ro', panel) }, scale()), rn = C.points({ grade: val('#gp-rn', panel) }, scale()), rh = parseFloat(val('#gp-rh', panel)), rt = $('#gp-ret-out', panel);
    if (!hasPrev || ro == null || rn == null || !(rh > 0)) { rt.className = 'gp-out dim'; rt.textContent = hasPrev ? T('اختار الدرجتين علشان تشوف أثر الإعادة', 'Pick both grades to see the effect') : T('محتاج معدلك وساعاتك السابقة الأول', 'Needs your previous GPA and hours first'); }
    else { var g2 = C.retake(P, H, ro, rn, rh); rt.className = 'gp-out'; rt.innerHTML = g2 == null ? T('ساعات المادة أكتر من ساعاتك السابقة', 'More hours than your previous total') : T('معدلك السابق يبقى', 'Your previous GPA becomes') + ' <b>' + f2(g2) + '</b> <small>' + T('(لو الجديدة بتلغي القديمة)', '(if the new grade replaces the old)') + '</small>'; }
  }
  function summaryText() {
    var MAX = C.max(scale()), t = term(), pg = parseFloat(val('#gp-pg', panel)), ph = parseFloat(val('#gp-ph', panel)), L = [];
    L.push(T('معدل الترم: ', 'Term GPA: ') + f2(t.gpa) + ' / ' + MAX + ' (' + num(t.hours) + ' ' + T('ساعة', 'credit hours') + ')');
    if (G('cum') && pg >= 0 && pg <= MAX && ph > 0 && t.hours) L.push(T('التراكمي: ', 'Cumulative GPA: ') + f2((pg * ph + t.qp) / (ph + t.hours)) + ' (' + num(ph + t.hours) + ' ' + T('ساعة', 'hours') + ')');
    rows().forEach(function (r) { var n = val('.course-name', r).trim(); if (!n) return; var g = r.querySelector('.course-raw-score') ? val('.course-raw-score', r) + '/' + val('.course-raw-total', r) : val('.course-grade', r); L.push('• ' + n + ': ' + g + ' (' + val('.course-credits', r) + ')'); });
    return L.join('\n');
  }
  function share() {
    var t = term(); if (!t.hours) return Kit.toast(T('ضيف مواد الأول', 'Add courses first'), 'info');
    var txt = summaryText();
    if (navigator.share) navigator.share({ title: document.title, text: txt }).catch(function () {});
    else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { Kit.toast(T('النتيجة اتنسخت', 'Result copied'), 'ok'); }, function () { Kit.toast(T('ماقدرتش أنسخ', 'Could not copy'), 'err'); });
    else Kit.toast(T('المشاركة مش مدعومة هنا', 'Sharing isn’t supported here'), 'err');
  }

  /* ---------- الأحداث ---------- */
  function wire() {
    var box = $('#courseInputs'); if (!box) return;
    document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('#courseInputs, .input-mode, #studentName, #studentID, #resultNote')) { save(); if (e.target.closest('#courseInputs')) { live(); update(); } } }, true);
    document.addEventListener('change', function (e) {
      var isMode = /^(grade|number|raw)Mode$/.test(e.target.id || '');
      if (isMode && busy) return;
      if (e.target.closest && e.target.closest('#courseInputs, .input-mode')) setTimeout(function () { save(); live(); update(); }, 60);
    }, true);
    if (window.MutationObserver) {
      new MutationObserver(function () { if (!busy) { save(); live(); } update(); }).observe(box, { childList: true });
      var gv = $('#gpaValue'); if (gv) new MutationObserver(update).observe(gv, { childList: true, characterData: true, subtree: true });
    }
    // Reset: تأكيد اختياري + تراجع
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#resetCourses'); if (!b) return;
      var d = extract();
      if (worth(d) && G('confirmReset') && !window.confirm(T('تمسح كل المواد؟', 'Clear all courses?'))) { e.stopImmediatePropagation(); e.preventDefault(); return; }
      if (worth(d)) { undo = d; setTimeout(function () { var u = $('#gp-undo'); if (u && undo) { u.hidden = false; clearTimeout(wire.t); wire.t = setTimeout(function () { u.hidden = true; undo = null; }, 30000); } }, 80); }
    }, true);
    // لو مكتبة الـPDF ماحمّلتش: رسالة واضحة بدل خطأ صامت
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#exportPDF, #exportAllResultsPDF'); if (!b || window.jspdf) return;
      e.stopImmediatePropagation(); e.preventDefault();
      Kit.toast(T('مكتبة الـPDF ماحمّلتش — افتح الصفحة مرة والنت شغال', 'The PDF library didn’t load — open the page once while online'), 'err', 4500);
    }, true);
    // Enter: الحقل اللي بعده، وفي آخر صف يضيف مادة جديدة
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || !G('enterAdds') || e.isComposing) return;
      var el = e.target, row = el.closest && el.closest('#courseInputs .course-row'); if (!row || el.tagName === 'BUTTON') return;
      e.preventDefault();
      var fields = $$('input, select', row), i = fields.indexOf(el);
      if (i >= 0 && i < fields.length - 1) { fields[i + 1].focus(); if (fields[i + 1].select) fields[i + 1].select(); return; }
      var all = rows(), k = all.indexOf(row);
      if (k < all.length - 1) { var nx = $('.course-name', all[k + 1]); if (nx) nx.focus(); return; }
      var add = $('#addCourse'); if (!add) return; add.click();
      setTimeout(function () { var r = rows(), nn = r.length && $('.course-name', r[r.length - 1]); if (nn) nn.focus(); }, 60);
    }, true);
  }

  /* ---------- الإعدادات ---------- */
  var accentVar = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() ? '--primary' : '--primary-color';
  var accentDef = (getComputedStyle(document.documentElement).getPropertyValue(accentVar).trim() || '#4a6fa5').toLowerCase();
  var calc = [
    { key: 'autosave', type: 'toggle', default: true, label: T('احفظ المواد تلقائيًا', 'Remember my courses'), hint: T('ترجع لك لما تفتح الصفحة تاني — على الجهاز ده بس', 'They come back when you reopen the page — on this device only'), onChange: function (v) { if (!v) db.del('draft'); else save(); layout(); } }
  ];
  if (hasCalcBtn) calc.push({ key: 'live', type: 'toggle', default: true, label: T('احسب وأنا بكتب', 'Calculate while typing'), hint: T('من غير ما تدوس Calculate كل مرة', 'No need to press Calculate each time'), onChange: function () { live(true); } });
  calc.push(
    { key: 'enterAdds', type: 'toggle', default: true, label: T('Enter ينقل للحقل اللي بعده', 'Enter moves to the next field'), hint: T('وفي آخر مادة يضيف مادة جديدة', 'On the last course it adds a new one') },
    { key: 'confirmReset', type: 'toggle', default: false, label: T('اسألني قبل Reset', 'Ask before Reset'), hint: T('في كل الأحوال بيظهر زرار «تراجع» بعد المسح لمدة 30 ثانية', 'Either way an Undo button appears for 30 seconds') }
  );
  var schema = {
    title: T('إعدادات الحاسبة', 'Calculator settings'),
    look: { accent: { vars: [accentVar], default: accentDef, derive: accentVar === '--primary' ? { '--primary-dark': -0.4, '--primary-light': 0.35 } : { '--secondary-color': -0.25 } }, scale: {}, motion: false },
    groups: [
      { id: 'calc', title: T('الحساب', 'Calculator'), items: calc },
      { id: 'tools', title: T('أدوات إضافية', 'Extra tools'), items: [
        { key: 'summary', type: 'toggle', default: true, label: T('ملخص الترم', 'Term summary'), hint: T('عدد المواد والساعات والنقاط', 'Courses, hours and quality points'), onChange: layout },
        { key: 'cum', type: 'toggle', default: true, label: T('المعدل التراكمي', 'Cumulative GPA'), onChange: layout },
        { key: 'target', type: 'toggle', default: true, label: T('حاسبة الهدف', 'Target planner'), hint: T('محتاج كام الترم ده علشان توصل لمعدل معيّن', 'What you need this term to reach a GPA'), showIf: function (g) { return g('cum'); }, onChange: layout },
        { key: 'retake', type: 'toggle', default: true, label: T('أثر إعادة مادة', 'Retake effect'), showIf: function (g) { return g('cum'); }, onChange: layout },
        { key: 'share', type: 'toggle', default: true, label: T('زرار مشاركة النتيجة', 'Share button'), onChange: layout },
        { key: 'newer', type: 'toggle', default: true, label: T('رابط النسخة الأحدث', 'Link to the newer version'), onChange: layout },
        { key: 'uiLang', type: 'select', default: 'en', label: T('لغة الأدوات والإعدادات', 'Tools & settings language'), options: [['en', 'English'], ['ar', 'العربية']], noReset: true, onChange: function () { setTimeout(function () { location.reload(); }, 150); } }
      ] }
    ],
    install: true,
    data: { keys: [NS + 'draft', NS + 'cum'] }
  };
  if (!nativeDark) schema.look.theme = { type: 'invert' };
  Kit.define(schema);

  function init() {
    if (!$('#courseInputs')) return;
    build(); wire();
    var d = G('autosave') ? db.get('draft', null) : null;
    if (worth(d) && pristine()) restore(d);
  }
  if (document.readyState === 'complete') setTimeout(init, 0); else window.addEventListener('load', function () { setTimeout(init, 0); });
  Kit.pwa('sw.js');
  window.GpaPlus = { term: term, extract: extract, restore: restore, update: update, text: summaryText };
})();
