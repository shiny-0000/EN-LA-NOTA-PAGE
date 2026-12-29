/* EN LA NOTA. — revistas (visor + editor tipo Canva) y shows. Se carga después de api.js */
let ed = null, mp = 0, ms = -1, esh = null, vm = null, vp = 0;
const FT = "'Bagel Fat One',Impact,sans-serif", FB = "Outfit,sans-serif";

/* ---------- Render de páginas ---------- */
const elHTML = (o, i, sel) => {
  const b = `left:${o.x}%;top:${o.y}%;transform:rotate(${o.rot}deg);`, c = `class="el${sel ? " sel" : ""}" data-i="${i}"`;
  if (o.type === "img") return `<div ${c} style="${b}width:${o.w}%"><img src="${esc(o.src)}" alt="" draggable="false"></div>`;
  return `<div ${c} style="${b}${o.vert ? "writing-mode:vertical-rl;" : `width:${o.w}%;`}--s:${o.size};color:${esc(o.color)};font-family:${o.font === "b" ? FB + ";font-weight:800" : FT}">${esc(o.text)}</div>`;
};
const pgHTML = (pg, sel = -1) => `<div class="pg" style="background:${esc(pg.bg)}">${pg.els.map((o, i) => elHTML(o, i, i === sel)).join("")}</div>`;

/* ---------- Secciones públicas ---------- */
document.body.insertAdjacentHTML("beforeend", `
<div class="ov" id="ovm"><div class="mv"><button class="btn sm x" data-x="ovm" aria-label="Cerrar">✕</button><h3 id="mvt"></h3>
<div class="mvs"><button class="btn" id="mvp" aria-label="Anterior">‹</button><div class="pgw" id="mvg"></div><button class="btn" id="mvn" aria-label="Siguiente">›</button></div>
<div id="mvc"></div><div class="chips" id="mvo"></div></div></div>
<div class="ov" id="ovs"><div class="box"><button class="btn sm x" data-x="ovs" aria-label="Cerrar">✕</button><div id="shb"></div></div></div>`);

function renderMags() {
  $("#mags").innerHTML = MG.length
    ? MG.map((m, i) => `<article class="mt" data-open="${m.id}" style="--r:${[-2, 1.5, -1, 2][i % 4]}deg" tabindex="0"><div class="mc">${pgHTML(m.pages[0])}</div><h3>${esc(m.title)}</h3><span class="pill">${m.pages.length} ${m.pages.length === 1 ? "página" : "páginas"}</span></article>`).join("")
    : `<div class="empty" style="grid-column:1/-1">TODAVÍA NO HAY REVISTAS.</div>`;
}
function renderShows() {
  $("#shl").innerHTML = SH.length
    ? SH.map(s => `<article class="shr" data-show="${s.id}" tabindex="0"><div><h3>${esc(s.name)}</h3>${s.opener ? `<div class="op">Telonero: ${esc(s.opener)}</div>` : ""}${s.date || s.venue ? `<span class="pill">${esc([s.date, s.venue].filter(Boolean).join(" · "))}</span>` : ""}</div><button class="btn pk">Ver info del show</button></article>`).join("")
    : `<div class="empty">TODAVÍA NO HAY SHOWS CARGADOS.<small>Cuando se confirme uno, lo vas a ver acá.</small></div>`;
}

/* Visor de revistas: se elige cuál ver y se pasan las páginas */
function openMag(id) { vm = MG.find(m => m.id === id); if (!vm) return; vp = 0; $("#ovm").classList.add("on"); renderMv(); }
function mvGo(d) { if (vm) { vp = Math.max(0, Math.min(vm.pages.length - 1, vp + d)); renderMv(); } }
function renderMv() {
  $("#mvt").textContent = vm.title; $("#mvg").innerHTML = pgHTML(vm.pages[vp]); $("#mvc").textContent = `${vp + 1} / ${vm.pages.length}`;
  $("#mvo").innerHTML = MG.map(m => `<button class="btn sm ${m.id === vm.id ? "pk" : ""}" data-open="${m.id}">${esc(m.title)}</button>`).join("");
}
$("#mvp").onclick = () => mvGo(-1); $("#mvn").onclick = () => mvGo(1);
let sx = null; $("#mvg").onpointerdown = e => (sx = e.clientX);
$("#mvg").onpointerup = e => { if (sx != null && Math.abs(e.clientX - sx) > 50) mvGo(e.clientX < sx ? 1 : -1); sx = null; };

/* Detalle de un show */
function openShow(id) {
  const s = SH.find(x => x.id === id); if (!s) return;
  const tr = (s.tracks || "").split("\n").map(x => x.trim()).filter(Boolean);
  const facts = [["Fecha", s.date], ["Lugar", s.venue], ["Duración", s.duration]].filter(x => x[1]).map(([k, v]) => `<span class="pill">${k}: ${esc(v)}</span>`).join(" ");
  $("#shb").innerHTML = `${s.cover ? `<img class="fly" src="${esc(s.cover)}" alt="">` : ""}<h3 class="shh">${esc(s.name)}</h3>${s.opener ? `<p class="op"><b>Telonero:</b> ${esc(s.opener)}</p>` : ""}<div>${facts}</div>`
    + (s.desc ? `<h4>Info</h4><p style="white-space:pre-line">${esc(s.desc)}</p>` : "")
    + (tr.length ? `<h4>Tracklist</h4><ol>${tr.map(t => `<li>${esc(t)}</li>`).join("")}</ol>` : "")
    + (/^https:\/\//.test(s.ticket || "") ? `<a class="btn pk" style="display:inline-block;text-decoration:none" href="${esc(s.ticket)}" target="_blank" rel="noopener">Entradas</a>` : "");
  $("#ovs").classList.add("on");
}

document.addEventListener("click", e => {
  const x = e.target.closest("[data-x]"); if (x) return $("#" + x.dataset.x).classList.remove("on");
  const m = e.target.closest("[data-open]"); if (m) return openMag(m.dataset.open);
  const s = e.target.closest("[data-show]"); if (s) openShow(s.dataset.show);
});
document.addEventListener("keydown", e => {
  const a = document.activeElement;
  if (e.key === "Enter" && a && a.matches && a.matches("[data-open],[data-show]")) a.click();
  if (e.key === "Escape") ["ovm", "ovs"].forEach(i => $("#" + i).classList.remove("on"));
  if ($("#ovm").classList.contains("on")) { if (e.key === "ArrowRight") mvGo(1); if (e.key === "ArrowLeft") mvGo(-1); }
});

/* ---------- Panel admin: nuevas pestañas ---------- */
const tabs = $("#ovd .tabs");
[["mg", "Revistas"], ["sh", "Shows"]].forEach(([k, l]) => { const b = document.createElement("button"); b.className = "btn sm"; b.dataset.a = k; b.textContent = l; tabs.append(b); });
$("#par").insertAdjacentHTML("afterend", `
<div id="pmg" class="hid"><p>Las revistas empiezan en blanco: agregá textos e imágenes, movelos con el mouse y girá cada elemento.</p>
<button class="btn sm pk" id="mgn">+ Nueva revista en blanco</button><div id="mgl" style="margin:14px 0"></div>
<div id="mge" class="hid"><label for="mgti">Título de la revista</label><input id="mgti" maxlength="80"><div class="tabs" id="mgpg"></div>
<div class="two" style="grid-template-columns:minmax(0,340px) minmax(0,1fr)"><div class="mgcw"><div id="mgcv"></div></div>
<div><div class="tabs"><button class="btn sm" id="mgat">+ Texto</button><label class="btn sm" style="display:inline-block;margin:0;cursor:pointer">+ Imagen<input type="file" id="mgim" accept="image/*" hidden></label>
<label style="display:inline-flex;align-items:center;gap:6px;margin:0">Fondo <input type="color" id="mgbg" style="width:48px;padding:0;height:34px"></label></div><div id="mgpr"></div></div></div>
<p><button class="btn pk" id="mgs">Guardar revista</button> <button class="btn sm" id="mgx">Cerrar editor</button></p></div></div>
<div id="psh" class="hid"><div class="two"><form id="fsh"><label>Flyer o foto (opcional)</label><input type="file" id="shc" accept="image/*">
<label for="shn">Artista principal</label><input id="shn" required maxlength="80" placeholder="Ej: SLIMESANTI NICETO">
<label for="sho">Telonero</label><input id="sho" maxlength="80" placeholder="Ej: newaplz">
<label for="shd">Fecha</label><input id="shd" maxlength="80" placeholder="Ej: sábado 14 de marzo, 21 h">
<label for="shv">Lugar</label><input id="shv" maxlength="80">
<label for="shu">Duración</label><input id="shu" maxlength="80" placeholder="Ej: 1 h 30 min">
<label for="shi">Info del show</label><textarea id="shi" rows="3" maxlength="1000"></textarea>
<label for="sht">Tracklist (un tema por línea)</label><textarea id="sht" rows="5" maxlength="2000"></textarea>
<label for="shk">Link de entradas (opcional, https)</label><input id="shk" type="url">
<p class="msg" id="shm"></p><button class="btn pk">Guardar show</button> <button type="button" class="btn" id="shx">Nuevo</button></form><div id="shal"></div></div></div>`);

tabs.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  if (b.dataset.a === "mg" || b.dataset.a === "sh") {
    ["pal", "pso", "ppr", "par"].forEach(i => $("#" + i).classList.add("hid"));
    $$("#ovd [data-a]").forEach(x => x.classList.toggle("on", x === b));
  }
  ["mg", "sh"].forEach(k => $("#p" + k).classList.toggle("hid", b.dataset.a !== k));
});

/* ---------- Editor de revistas ---------- */
const cvp = () => ed.pages[mp].els[ms];
function drawPages() {
  $("#mgpg").innerHTML = ed.pages.map((_, i) => `<button class="btn sm ${i === mp ? "on" : ""}" data-pg="${i}">Pág ${i + 1}</button>`).join("") + `<button class="btn sm" data-pga="1">+ Página</button><button class="btn sm" data-pgd="1">Quitar página</button>`;
}
function drawCanvas() { const pg = ed.pages[mp]; $("#mgcv").innerHTML = pgHTML(pg, ms); $("#mgbg").value = pg.bg; }
function drawProps() {
  const h = $("#mgpr"), o = ed && ms >= 0 ? cvp() : null;
  if (!o) { h.innerHTML = "<p>Tocá un elemento de la página para editarlo, o agregá un texto o una imagen.</p>"; return; }
  const r = (k, l, a, b, st) => `<label>${l}</label><input type="range" data-k="${k}" min="${a}" max="${b}" step="${st || 1}" value="${o[k]}">`;
  h.innerHTML = (o.type === "text"
    ? `<label>Texto</label><textarea data-k="text" rows="3" maxlength="800">${esc(o.text)}</textarea>${r("size", "Tamaño", 1, 40, .5)}<label>Color</label><input type="color" data-k="color" value="${o.color}" style="padding:0;height:36px"><label>Tipografía</label><select data-k="font"><option value="t"${o.font === "t" ? " selected" : ""}>Título (gruesa)</option><option value="b"${o.font === "b" ? " selected" : ""}>Texto</option></select><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-k="vert" style="width:auto"${o.vert ? " checked" : ""}> Dirección vertical</label>` : "")
    + (o.vert ? "" : r("w", "Ancho", 5, 100)) + r("rot", "Giro (dirección)", -180, 180)
    + `<p style="margin-top:12px"><button class="btn sm" data-ac="dup">Duplicar</button> <button class="btn sm" data-ac="top">Al frente</button> <button class="btn sm" data-ac="del">Borrar</button></p>`;
}
function edOpen(id) {
  const m = MG.find(x => x.id === id); if (!m) return;
  ed = JSON.parse(JSON.stringify(m)); mp = 0; ms = -1;
  $("#mge").classList.remove("hid"); $("#mgti").value = ed.title; drawPages(); drawCanvas(); drawProps();
}
const addEl = o => { const els = ed.pages[mp].els; els.push(o); ms = els.length - 1; drawCanvas(); drawProps(); };

$("#mgn").onclick = async () => {
  try { const r = await api("/api/mags", { method: "POST", body: JSON.stringify({ title: "Sin título" }) }); await apiLoad(); edOpen(r.id); } catch (x) { toast(x.message); }
};
$("#mgat").onclick = () => ed && addEl({ type: "text", text: "Escribí acá", x: 10, y: 10, w: 60, rot: 0, size: 8, color: "#3b0a27", font: "t", vert: false });
$("#mgim").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !ed) return;
  const fd = new FormData(); fd.append("img", f);
  try { const r = await api("/api/mags/image", { method: "POST", body: fd }); addEl({ type: "img", src: r.url, x: 15, y: 15, w: 60, rot: 0 }); } catch (x) { toast(x.message); }
};
$("#mgbg").oninput = e => { if (ed) { ed.pages[mp].bg = e.target.value; drawCanvas(); } };
$("#mgx").onclick = () => { ed = null; $("#mge").classList.add("hid"); };
$("#mgs").onclick = async () => {
  ed.title = $("#mgti").value;
  try { await api(`/api/mags/${ed.id}`, { method: "PUT", body: JSON.stringify({ title: ed.title, pages: ed.pages }) }); await apiLoad(); toast("Revista guardada"); } catch (x) { toast(x.message); }
};
$("#mgpg").onclick = e => {
  const b = e.target.closest("button"); if (!b || !ed) return;
  if (b.dataset.pg) mp = +b.dataset.pg;
  else if (b.dataset.pga) { ed.pages.push({ bg: "#ffffff", els: [] }); mp = ed.pages.length - 1; }
  else if (b.dataset.pgd && ed.pages.length > 1) { ed.pages.splice(mp, 1); mp = Math.max(0, mp - 1); }
  ms = -1; drawPages(); drawCanvas(); drawProps();
};
$("#mgpr").addEventListener("input", e => {
  const k = e.target.dataset.k; if (!k || !ed) return;
  const t = e.target; cvp()[k] = t.type === "checkbox" ? t.checked : t.type === "range" ? +t.value : t.value;
  if (k === "vert") drawProps(); drawCanvas();
});
$("#mgpr").addEventListener("click", e => {
  const a = e.target.dataset.ac; if (!a || !ed) return; const els = ed.pages[mp].els;
  if (a === "dup") { els.push({ ...els[ms], x: els[ms].x + 4, y: els[ms].y + 4 }); ms = els.length - 1; }
  if (a === "top") { els.push(els.splice(ms, 1)[0]); ms = els.length - 1; }
  if (a === "del") { els.splice(ms, 1); ms = -1; }
  drawCanvas(); drawProps();
});
// Mover elementos arrastrando
$("#mgcv").onpointerdown = e => {
  if (!ed) return; const el = e.target.closest(".el"), cv = $("#mgcv");
  if (!el) { ms = -1; drawCanvas(); drawProps(); return; }
  ms = +el.dataset.i; const o = cvp(), r = cv.getBoundingClientRect(), sx0 = e.clientX, sy0 = e.clientY, ox = o.x, oy = o.y;
  drawCanvas(); drawProps();
  const mv = ev => {
    o.x = Math.round((ox + (ev.clientX - sx0) / r.width * 100) * 10) / 10; o.y = Math.round((oy + (ev.clientY - sy0) / r.height * 100) * 10) / 10;
    const n = cv.querySelector(`[data-i="${ms}"]`); if (n) { n.style.left = o.x + "%"; n.style.top = o.y + "%"; }
  };
  const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
  addEventListener("pointermove", mv); addEventListener("pointerup", up); e.preventDefault();
};
$("#pmg").addEventListener("click", e => { const b = e.target.closest("[data-em]"); if (b) edOpen(b.dataset.em); });

/* ---------- Admin de shows ---------- */
const SHF = [["name", "shn"], ["opener", "sho"], ["date", "shd"], ["venue", "shv"], ["duration", "shu"], ["desc", "shi"], ["tracklist", "sht"], ["ticket", "shk"]];
const shReset = () => { esh = null; $("#fsh").reset(); $("#shm").textContent = ""; };
$("#shx").onclick = shReset;
$("#fsh").onsubmit = async e => {
  e.preventDefault(); const f = new FormData();
  SHF.forEach(([k, i]) => f.append(k, $("#" + i).value));
  const c = $("#shc").files[0]; if (c) f.append("cover", c);
  try { await api("/api/shows" + (esh ? "/" + esh : ""), { method: esh ? "PUT" : "POST", body: f }); shReset(); await apiLoad(); toast("Show guardado"); }
  catch (x) { $("#shm").textContent = x.message; }
};
$("#shal").addEventListener("click", e => {
  const b = e.target.closest("[data-esh]"); if (!b) return;
  const s = SH.find(x => x.id === b.dataset.esh); esh = s.id;
  const v = { name: s.name, opener: s.opener, date: s.date, venue: s.venue, duration: s.duration, desc: s.desc, tracklist: s.tracks, ticket: s.ticket };
  SHF.forEach(([k, i]) => ($("#" + i).value = v[k] || "")); $("#fsh").scrollIntoView({ behavior: "smooth" });
});

/* api.js llama a esta función después de cada carga de datos */
function extraRender() {
  renderMags(); renderShows();
  $("#mgl").innerHTML = MG.map(m => `<div class="row"><div class="t"><b>${esc(m.title)}</b><span>${m.pages.length} pág.</span></div><button class="btn sm" data-em="${m.id}">Editar</button><button class="btn sm" data-dm="${m.id}">Quitar</button></div>`).join("") || "<p>Todavía no hay revistas.</p>";
  $("#shal").innerHTML = SH.map(s => `<div class="row"><div class="t"><b>${esc(s.name)}</b><span>${esc(s.opener ? "Telonero: " + s.opener : "")}</span></div><button class="btn sm" data-esh="${s.id}">Editar</button><button class="btn sm" data-dh="${s.id}">Quitar</button></div>`).join("") || "<p>Todavía no hay shows.</p>";
  if (ed && !MG.some(m => m.id === ed.id)) { ed = null; $("#mge").classList.add("hid"); }
}
