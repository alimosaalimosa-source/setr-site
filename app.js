/* SETR site logic: config-driven price, governorates, order form -> Google Apps Script. */
(function () {
  "use strict";
  var CFG = window.SETR_CONFIG || {};
  var P = CFG.PRICING || {};
  var PRE = CFG.MODE !== "instock";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US") + " " + (P.currency || "ج.م"); };

  /* nav */
  var menuBtn = $(".menu-btn"), nav = $(".nav");
  menuBtn.addEventListener("click", function () { menuBtn.setAttribute("aria-expanded", nav.classList.toggle("open")); });
  $$(".nav a").forEach(function (a) { a.addEventListener("click", function () { nav.classList.remove("open"); }); });

  /* source tracking (?src=fb / group / wa) */
  var SOURCE = (function () {
    var q = new URLSearchParams(location.search);
    var raw = (q.get("src") || q.get("utm_source") || "").toLowerCase();
    var map = { fb: "Facebook", facebook: "Facebook", ig: "Instagram", group: "Groups", groups: "Groups", wa: "WhatsApp", whatsapp: "WhatsApp", tt: "TikTok", tiktok: "TikTok" };
    if (raw) sessionStorage.setItem("st_src", JSON.stringify({ source: map[raw] || raw, campaign: q.get("utm_campaign") || "" }));
    var s = sessionStorage.getItem("st_src");
    return s ? JSON.parse(s) : { source: "Website", campaign: "" };
  })();

  /* WhatsApp */
  function waLink(text) { return CFG.WHATSAPP_NUMBER ? "https://wa.me/" + CFG.WHATSAPP_NUMBER + "?text=" + encodeURIComponent(text) : null; }
  var fl = waLink("أهلاً، عايز أستفسر عن طقم ستر لعزل الأتربة");
  if (fl) { $("#waFloat").href = fl; $("#waFloat").hidden = false; }

  /* static text */
  $("#modeBadge").textContent = PRE ? "حجز مسبق — من غير أي دفع دلوقتي" : "الدفع عند الاستلام — التوصيل لكل مصر";
  $("#orderSub").textContent = PRE
    ? "املا بياناتك واحجز طقمك. مش هتدفع أي حاجة دلوقتي."
    : "املا بياناتك، وهنكلمك على واتساب نأكد الطلب قبل الشحن. الدفع عند الاستلام.";
  $("#pKit").textContent = fmt(P.kit);
  if ($("#heroPrice")) $("#heroPrice").textContent = fmt(P.kit);
  if (P.kitFrom2 && P.kitFrom2 < P.kit) $("#pMulti").textContent = fmt(P.kitFrom2); else $("#pMultiRow").hidden = true;
  $("#pShip").textContent = P.shippingNote || "";
  $("#pMode").textContent = PRE ? (CFG.PREORDER_NOTE || "") : "الدفع عند الاستلام، ومن حقك تعاين الشحنة قبل ما تدفع.";
  $("#submitBtn").textContent = PRE ? "احجز طقمك" : "اطلب الآن";

  var gov = $("#govSel");
  (CFG.GOVERNORATES || []).forEach(function (g) { var o = document.createElement("option"); o.textContent = g; gov.appendChild(o); });
  var qty = $("#qtySel");
  for (var i = 1; i <= (CFG.MAX_QTY || 5); i++) { var o = document.createElement("option"); o.value = i; o.textContent = i; qty.appendChild(o); }

  function unit(n) { return (P.kitFrom2 && n >= 2) ? P.kitFrom2 : P.kit; }
  function update() {
    var n = parseInt(qty.value, 10) || 1, u = unit(n), t = u * n;
    $("#summary").innerHTML = "عدد الأطقم: <b>" + n + "</b> — سعر الطقم: <b>" + fmt(u) + "</b> — الإجمالي: <b>" + fmt(t) + "</b> + الشحن";
    return { qty: n, unit: u, total: t };
  }
  qty.addEventListener("change", update);
  update();

  /* form */
  var form = $("#orderForm"), errBox = $("#formErr"), btn = $("#submitBtn");
  var toLatin = function (v) { return String(v || "").replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }); };
  function normPhone(v) { return toLatin(v).replace(/[\s\-()]/g, "").replace(/^\+?0{0,2}20(?=1)/, "0"); }
  function pendingId() {
    var id = sessionStorage.getItem("st_rid");
    if (!id) {
      var d = new Date(), p = function (n) { return ("0" + n).slice(-2); }, chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", rnd = "";
      var a = new Uint32Array(5); window.crypto.getRandomValues(a);
      for (var i = 0; i < 5; i++) rnd += chars[a[i] % chars.length];
      id = "ST-" + String(d.getFullYear()).slice(2) + p(d.getMonth() + 1) + p(d.getDate()) + "-" + rnd;
      sessionStorage.setItem("st_rid", id);
    }
    return id;
  }
  function validate() {
    var f = form.elements, errs = [];
    $$(".bad", form).forEach(function (e) { e.classList.remove("bad"); });
    function bad(el, msg) { el.classList.add("bad"); errs.push(msg); }
    if (f.name.value.trim().length < 2) bad(f.name, "اكتب الاسم");
    var ph = normPhone(f.phone.value);
    if (!/^01[0125]\d{8}$/.test(ph)) bad(f.phone, "رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 010 أو 011 أو 012 أو 015");
    if (!f.gov.value) bad(f.gov, "اختار المحافظة");
    if (f.city.value.trim().length < 2) bad(f.city, "اكتب المدينة أو المنطقة");
    if (!PRE && f.address.value.trim().length < 6) bad(f.address, "اكتب العنوان بالتفصيل عشان الشحن");
    if (!f.consent.checked) bad(f.consent, "لازم توافق على التواصل وسياسة الخصوصية");
    return { ok: !errs.length, errs: errs, phone: ph };
  }
  function showSuccess(rid, name, demo) {
    form.hidden = true;
    var s = $("#success"); s.hidden = false;
    $("#ridOut").textContent = rid;
    $("#successNote").textContent = PRE
      ? "حجزك اتسجل. أول ما الدفعة توصل هنكلمك على واتساب نأكد الطلب وميعاد التوصيل."
      : "هنكلمك على واتساب خلال 24 ساعة نأكد الطلب ومصاريف الشحن.";
    var link = waLink("أهلاً، أنا " + name + "، ورقم طلبي في ستر: " + rid), wb = $("#waBtn");
    if (link) wb.href = link; else wb.hidden = true;
    $("#demoNote").hidden = !demo;
    s.focus();
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    errBox.hidden = true;
    var v = validate();
    if (!v.ok) { errBox.innerHTML = v.errs.join("<br>"); errBox.hidden = false; return; }
    var f = form.elements, rid = pendingId(), calc = update();
    if (f.website.value) { showSuccess(rid, f.name.value.trim(), false); return; } // honeypot
    var payload = {
      requestId: rid, createdAt: new Date().toISOString(), mode: PRE ? "حجز مسبق" : "طلب",
      name: f.name.value.trim(), phone: v.phone, gov: f.gov.value, city: f.city.value.trim(), address: f.address.value.trim(),
      qty: calc.qty, color: f.color.value, unitPrice: calc.unit, total: calc.total, notes: f.notes.value.trim(),
      source: SOURCE.source, campaign: SOURCE.campaign, consent: true
    };
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = "جاري الإرسال…";
    var done = function (demo, serverId) { sessionStorage.removeItem("st_rid"); showSuccess(serverId || rid, payload.name, demo); };
    var fail = function (msg) {
      btn.disabled = false; btn.textContent = label;
      errBox.textContent = msg || "حصلت مشكلة في الإرسال. جرّب تاني، ورقم الطلب هيفضل زي ما هو فمش هيتسجل مرتين.";
      errBox.hidden = false;
    };
    if (!CFG.API_URL) {
      var demo = JSON.parse(localStorage.getItem("st_demo_orders") || "[]");
      if (!demo.some(function (d) { return d.requestId === rid; })) demo.push(payload);
      localStorage.setItem("st_demo_orders", JSON.stringify(demo));
      setTimeout(function () { done(true); }, 400);
      return;
    }
    // text/plain avoids a CORS preflight, which Apps Script web apps do not answer.
    fetch(CFG.API_URL, { method: "POST", body: JSON.stringify({ action: "order", order: payload }) })
      .then(function (r) { return r.json(); })
      .then(function (res) { if (res && res.ok) done(false, res.requestId); else fail(res && res.error === "invalid" ? "في بيانات ناقصة أو غير صحيحة." : null); })
      .catch(function () { fail(); });
  });
})();

/* عداد الزوار: يسجل فتح الصفحة برقم زائر عشوائي بدون بيانات شخصية. لاستبعاد جهازك افتح الموقع مرة بـ ?notrack=1 (وللرجوع ?notrack=0). */
(function () {
  function hit() {
    try {
      var api = (window.SETR_CONFIG || {}).API_URL, q = new URLSearchParams(location.search), nt = q.get("notrack"), LS = localStorage;
      if (nt === "1") LS.setItem("visit_off", "1");
      if (nt === "0") LS.removeItem("visit_off");
      if (LS.getItem("visit_off") || navigator.webdriver || !api || !window.fetch || /^(localhost|127\.)/.test(location.hostname)) return;
      var id = LS.getItem("visit_id"), isNew = !id;
      if (isNew) {
        id = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(12)), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
        LS.setItem("visit_id", id);
      }
      var ref = "";
      try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) { ref = ""; }
      if (ref === location.hostname) ref = "";
      var src = q.get("src") || q.get("utm_source") || (/facebook|fb\.com/.test(ref) ? "facebook" : /google/.test(ref) ? "google" : ref);
      if (src) sessionStorage.setItem("visit_src", src); else src = sessionStorage.getItem("visit_src") || "";
      var page = location.pathname.replace(/^\/+|\/+$/g, "").replace(/(^|\/)index\.html$|\.html$/, "") || "index";
      fetch(api, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "hit", v: id, p: page, s: src, r: ref, m: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 1 : 0, n: isNew ? 1 : 0 }) }).catch(function () {});
    } catch (e) { /* العداد لا يعطل الصفحة */ }
  }
  if (document.readyState === "complete") hit(); else window.addEventListener("load", hit);
})();
