/* EN LA NOTA. — conexión con el servidor.
   Se carga después del script principal: reemplaza el guardado local por llamadas a /api. */
LS.set = () => {}; // ya no se guarda nada en el navegador

const api = async (u, o = {}) => {
  const r = await fetch(u, { credentials: "same-origin", ...o, headers: typeof o.body === "string" ? { "Content-Type": "application/json" } : {} });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Error del servidor");
  return d;
};
let apiStats = {}, MG = [], SH = [];

async function apiLoad() {
  const d = await api("/api/data");
  albums = d.albums; songs = d.songs; artists = d.artists; MG = d.mags; SH = d.shows; apiStats = d.stats; sess = d.me;
  photos = {}; if (d.me && d.me.photo) photos[d.me.user] = d.me.photo;
  votes = {}; let k = 0; // se reconstruye el mapa de votos que usa la interfaz
  for (const id in d.votes) { let n = d.votes[id] - (id === d.myVote ? 1 : 0); while (n-- > 0) votes["v" + k++] = id; }
  if (d.myVote && sess) votes[sess.user] = d.myVote;
  props = sess && sess.admin ? await api("/api/proposals") : [];
  renderAll();
  if (typeof extraRender === "function") extraRender();
  if ($("#ovd").classList.contains("on")) renderAdmin();
}

function renderStats() {
  const s = apiStats;
  $("#stats").innerHTML = [["Personas registradas", s.users], ["Álbumes nominados", albums.length], ["Temas publicados", songs.length],
    ["Artistas descubiertos", artists.length], ["Propuestas recibidas", s.proposals], ["Países en escena", s.countries], ["Votos emitidos", s.votes]]
    .map(([l, n]) => `<div class="stat"><b>${n || 0}</b>${l}</div>`).join("");
}

async function play(id) {
  const s = songs.find(x => x.id === id);
  if (!s || !s.audio) return;
  if (cur === id && au.src) { au.paused ? au.play() : au.pause(); return; }
  cur = id; au.src = s.audio;
  try { await au.play(); } catch (e) { toast("No se pudo reproducir el audio"); }
  $("#pt").textContent = s.name; $("#pr").textContent = s.artist;
  const c = $("#pc"); c.style.backgroundImage = s.cover ? `url('${s.cover}')` : ""; c.textContent = s.cover ? "" : "♪";
  renderSongs();
}

// Votar y borrar (captura el clic antes que los manejadores locales)
const APIDEL = { da: "albums", ds: "songs", dr: "artists", dp: "proposals", dm: "mags", dh: "shows" };
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-vote],[data-da],[data-ds],[data-dr],[data-dp],[data-dm],[data-dh]");
  if (!t) return;
  e.stopPropagation(); e.preventDefault();
  const k = ["vote", "da", "ds", "dr", "dp", "dm", "dh"].find(x => x in t.dataset);
  if (k === "vote" && !sess) return openAuth("Iniciá sesión para votar");
  if (k !== "vote" && t.dataset.c !== "1") { t.dataset.c = "1"; t.textContent = "¿Seguro?"; return; }
  try {
    if (k === "vote") await api("/api/vote", { method: "POST", body: JSON.stringify({ albumId: t.dataset.vote }) });
    else await api(`/api/${APIDEL[k]}/${t.dataset[k]}`, { method: "DELETE" });
    if (k === "ds" && cur === t.dataset.ds) { au.pause(); au.removeAttribute("src"); cur = null; }
    await apiLoad();
    if (k === "vote") toast("¡Voto registrado!");
  } catch (x) { toast(x.message); }
}, true);

// Sesión
$("#fin").onsubmit = async e => {
  e.preventDefault();
  try {
    await api("/api/login", { method: "POST", body: JSON.stringify({ user: $("#li").value.trim(), pass: $("#lp").value }) });
    $("#ova").classList.remove("on"); $("#fin").reset(); await apiLoad(); toast("Sesión iniciada");
  } catch (x) { $("#lm").textContent = x.message; }
};
$("#fup").onsubmit = async e => {
  e.preventDefault();
  try {
    await api("/api/register", { method: "POST", body: JSON.stringify({ name: $("#rn").value, email: $("#re").value, pass: $("#rp").value }) });
    $("#ova").classList.remove("on"); $("#fup").reset(); await apiLoad(); toast("Cuenta creada");
  } catch (x) { $("#rm").textContent = x.message; }
};
$("#fout").onsubmit = async e => {
  e.preventDefault();
  await api("/api/logout", { method: "POST" }).catch(() => {});
  $("#ova").classList.remove("on"); await apiLoad(); toast("Sesión cerrada");
};
$("#pphoto").onchange = async e => {
  const f = e.target.files[0]; if (!sess || !f) return;
  const fd = new FormData(); fd.append("photo", f);
  try { await api("/api/me/photo", { method: "POST", body: fd }); await apiLoad(); setAvb(); toast("Foto actualizada"); }
  catch (x) { toast(x.message); }
};

// Propuestas
$("#pf").onsubmit = async e => {
  e.preventDefault();
  try {
    await api("/api/proposals", { method: "POST", body: JSON.stringify({ name: $("#pn").value, artist: $("#pa").value, desc: $("#pd").value }) });
    e.target.reset(); $("#pm").textContent = "¡Propuesta enviada! Gracias por sumar."; await apiLoad();
  } catch (x) { $("#pm").textContent = x.message; }
};

// Panel admin: guardar álbumes, canciones y artistas
const form = (fields, files) => {
  const f = new FormData();
  for (const k in fields) f.append(k, fields[k]);
  for (const k in files) { const x = $(files[k]).files[0]; if (x) f.append(k, x); }
  return f;
};
const save = (t, id, f) => api(`/api/${t}${id ? "/" + id : ""}`, { method: id ? "PUT" : "POST", body: f });

$("#fa").onsubmit = async e => {
  e.preventDefault();
  try {
    await save("albums", ea, form({ name: $("#an").value, artist: $("#aa").value, country: $("#ak").value, desc: $("#ad").value }, { cover: "#ac" }));
    resetA(); await apiLoad(); renderAdmin(); toast("Álbum guardado");
  } catch (x) { $("#am").textContent = x.message; }
};
$("#fs").onsubmit = async e => {
  e.preventDefault();
  try {
    await save("songs", es, form({ name: $("#sn").value, artist: $("#sa").value, country: $("#sk").value, desc: $("#sd").value }, { cover: "#sc", audio: "#sf" }));
    resetS(); await apiLoad(); renderAdmin(); toast("Canción guardada");
  } catch (x) { $("#sm").textContent = x.message; }
};
$("#far").onsubmit = async e => {
  e.preventDefault();
  try {
    await save("artists", ear, form({ name: $("#arn").value, country: $("#ark").value, desc: $("#ard").value, ig: $("#ari").value.trim() }, { cover: "#arc" }));
    resetAr(); await apiLoad(); renderArAdmin(); toast("Artista guardado");
  } catch (x) { $("#arm").textContent = x.message; }
};

apiLoad().catch(() => toast("No se pudo conectar con el servidor"));
