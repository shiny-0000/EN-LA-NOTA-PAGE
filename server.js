// EN LA NOTA. — backend (Express + Postgres en Neon + archivos en Cloudinary)
const express = require("express"), { Pool } = require("pg"), cloudinary = require("cloudinary").v2, os = require("os"), bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken"), multer = require("multer"), cookie = require("cookie-parser");
const fs = require("fs"), path = require("path"), crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const faltan = ["DATABASE_URL", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "ADMIN_PASSWORD"].filter(k => !process.env[k]);
if (faltan.length) { console.error("Faltan variables de entorno: " + faltan.join(", ")); process.exit(1); }

cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET, secure: true });
const ADMIN = process.env.ADMIN_USER || "admin";
const APASS = process.env.ADMIN_PASSWORD;
// Sin JWT_SECRET, se deriva de la clave de Cloudinary para que las sesiones sobrevivan a los reinicios.
const SECRET = process.env.JWT_SECRET || crypto.createHmac("sha256", process.env.CLOUDINARY_API_SECRET).update("sesion-nota").digest("hex");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.on("error", e => console.error("Base de datos:", e.message));
const rows = async (sql, ...p) => (await pool.query(sql, p)).rows;
const one = async (sql, ...p) => (await rows(sql, ...p))[0];

async function init() {
  await pool.query(`
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY, name TEXT, email TEXT, hash TEXT, photo TEXT, is_admin INTEGER DEFAULT 0, created BIGINT);
CREATE UNIQUE INDEX IF NOT EXISTS users_name ON users(lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(lower(email));
CREATE TABLE IF NOT EXISTS albums(id SERIAL PRIMARY KEY, name TEXT, artist TEXT, country TEXT, descr TEXT, cover TEXT, created BIGINT);
CREATE TABLE IF NOT EXISTS songs(id SERIAL PRIMARY KEY, name TEXT, artist TEXT, country TEXT, descr TEXT, cover TEXT, audio TEXT, created BIGINT);
CREATE TABLE IF NOT EXISTS artists(id SERIAL PRIMARY KEY, name TEXT, country TEXT, descr TEXT, ig TEXT, cover TEXT, created BIGINT);
CREATE TABLE IF NOT EXISTS proposals(id SERIAL PRIMARY KEY, name TEXT, artist TEXT, descr TEXT, author TEXT, created BIGINT);
CREATE TABLE IF NOT EXISTS votes(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, album_id INTEGER REFERENCES albums(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS shows(id SERIAL PRIMARY KEY, name TEXT, opener TEXT, date TEXT, venue TEXT, duration TEXT, descr TEXT, tracklist TEXT, ticket TEXT, cover TEXT, created BIGINT);
CREATE TABLE IF NOT EXISTS mags(id SERIAL PRIMARY KEY, title TEXT, pages TEXT, created BIGINT);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY);`);

  // Cuenta admin: se crea o se actualiza en cada arranque con las variables de entorno.
  const ah = bcrypt.hashSync(APASS, 10), ex = await one("SELECT id FROM users WHERE lower(name) = lower($1)", ADMIN);
  if (ex) await rows("UPDATE users SET hash = $1, is_admin = 1 WHERE id = $2", ah, ex.id);
  else await rows("INSERT INTO users(name, email, hash, is_admin, created) VALUES($1,$2,$3,1,$4)", ADMIN, ADMIN + "@local", ah, Date.now());

  // Tres revistas en blanco, solo la primera vez
  if (await one("INSERT INTO meta(key) VALUES('seeded') ON CONFLICT DO NOTHING RETURNING key"))
    for (const t of ["Tapa 1", "Tapa 2", "Tapa 3"]) await rows("INSERT INTO mags(title,pages,created) VALUES($1,$2,$3)", t, BLANK, Date.now());
}

const app = express();
for (const m of ["get", "post", "put", "delete"]) { // Express 4 no captura errores async
  const orig = app[m].bind(app);
  app[m] = (p, ...h) => (h.length ? orig(p, ...h.map(f => (f.constructor.name === "AsyncFunction" ? (q, s, n) => f(q, s, n).catch(n) : f))) : orig(p));
}
app.set("trust proxy", 1);
app.use(express.json({ limit: "400kb" }), cookie());
app.use((q, s, n) => { s.set("X-Content-Type-Options", "nosniff"); n(); });

const str = (v, n) => String(v ?? "").trim().slice(0, n);
const U = f => (f ? "/uploads/" + f : null);
const AUDIO = /\.(mp3|wav|ogg|webm|m4a|aac|flac)$/; // Cloudinary trata el audio como "video"
const kind = f => (AUDIO.test(f) ? "video" : "image");
const pid = f => "nota/" + f.replace(/\.[^.]+$/, "");
const rm = f => { if (f) cloudinary.uploader.destroy(pid(f), { resource_type: kind(f), invalidate: true }).catch(e => console.error("No se pudo borrar", f, e.message)); };
const IG = /^https:\/\/(www\.)?instagram\.com\//;

// Sesión (cookie httpOnly con JWT)
app.use(async (q, s, n) => {
  q.user = null;
  let id;
  try { id = jwt.verify(q.cookies.nota, SECRET).id; } catch (e) { return n(); }
  try { q.user = (await one("SELECT id,name,photo,is_admin FROM users WHERE id = $1", id)) || null; n(); }
  catch (e) { n(e); }
});
const sign = (q, s, id) => s.cookie("nota", jwt.sign({ id }, SECRET, { expiresIn: "30d" }), { httpOnly: true, sameSite: "lax", secure: q.secure, maxAge: 30 * 864e5 });
const need = (q, s, n) => (q.user ? n() : s.status(401).json({ error: "Iniciá sesión." }));
const adm = (q, s, n) => (q.user && q.user.is_admin ? n() : s.status(403).json({ error: "Solo el administrador puede hacer esto." }));

// Límite de intentos por IP
const hits = new Map();
const limit = (max, ms) => (q, s, n) => {
  const k = q.ip + q.path, t = Date.now(), a = (hits.get(k) || []).filter(x => t - x < ms);
  if (a.length >= max) return s.status(429).json({ error: "Demasiados intentos. Esperá un rato." });
  a.push(t); hits.set(k, a); n();
};
setInterval(() => hits.clear(), 36e5).unref();

// Auth
app.post("/api/register", limit(10, 36e5), async (q, s) => {
  const n = str(q.body.name, 30), e = str(q.body.email, 120).toLowerCase(), p = String(q.body.pass || "");
  if (!n || !/^\S+@\S+\.\S+$/.test(e) || p.length < 6) return s.status(400).json({ error: "Revisá los datos: la contraseña necesita 6 caracteres o más." });
  try {
    const r = await one("INSERT INTO users(name,email,hash,created) VALUES($1,$2,$3,$4) RETURNING id", n, e, bcrypt.hashSync(p, 10), Date.now());
    sign(q, s, r.id); s.json({ ok: 1 });
  } catch (x) { if (x.code !== "23505") throw x; s.status(409).json({ error: "Ese usuario o correo ya existe." }); }
});
app.post("/api/login", limit(10, 9e5), async (q, s) => {
  const u = str(q.body.user, 120), r = await one("SELECT * FROM users WHERE lower(name) = lower($1) OR lower(email) = lower($1)", u);
  if (!r || !bcrypt.compareSync(String(q.body.pass || ""), r.hash)) return s.status(401).json({ error: "Usuario o contraseña incorrectos." });
  sign(q, s, r.id); s.json({ ok: 1 });
});
app.post("/api/logout", (q, s) => { s.clearCookie("nota"); s.json({ ok: 1 }); });

// Datos públicos
const mAl = r => ({ id: String(r.id), name: r.name, artist: r.artist, country: r.country, desc: r.descr, cover: U(r.cover) });
const mSo = r => ({ ...mAl(r), audio: U(r.audio) });
const mAr = r => ({ id: String(r.id), name: r.name, country: r.country, desc: r.descr, ig: r.ig, cover: U(r.cover) });
const mSh = r => ({ id: String(r.id), name: r.name, opener: r.opener, date: r.date, venue: r.venue, duration: r.duration, desc: r.descr, tracks: r.tracklist, ticket: r.ticket, cover: U(r.cover) });
const mMg = r => ({ id: String(r.id), title: r.title, pages: JSON.parse(r.pages) });
const all = async (t, m) => (await rows(`SELECT * FROM ${t} ORDER BY id`)).map(m);
const count = async t => (await one(`SELECT COUNT(*)::int n FROM ${t}`)).n;

app.get("/api/data", async (q, s) => {
  const votes = {};
  (await rows("SELECT album_id a, COUNT(*)::int n FROM votes GROUP BY album_id")).forEach(r => (votes[r.a] = r.n));
  const my = q.user ? await one("SELECT album_id a FROM votes WHERE user_id = $1", q.user.id) : null;
  const [albums, songs, artists, shows, mags] = await Promise.all([all("albums", mAl), all("songs", mSo), all("artists", mAr), all("shows", mSh), all("mags", mMg)]);
  const countries = new Set([...albums, ...songs, ...artists].map(x => x.country).filter(Boolean)).size;
  s.json({
    albums, songs, artists, shows, mags, votes, myVote: my ? String(my.a) : null,
    me: q.user ? { user: q.user.name, admin: !!q.user.is_admin, photo: U(q.user.photo) } : null,
    stats: { users: (await count("users")) - 1, proposals: await count("proposals"), votes: await count("votes"), countries },
  });
});

// Votos (uno por persona, se puede cambiar)
app.post("/api/vote", need, async (q, s) => {
  const id = +q.body.albumId;
  if (!(await one("SELECT 1 FROM albums WHERE id = $1", id))) return s.status(404).json({ error: "Ese álbum no existe." });
  await rows("INSERT INTO votes(user_id, album_id) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET album_id = excluded.album_id", q.user.id, id);
  s.json({ ok: 1 });
});

// Propuestas de temas
app.post("/api/proposals", limit(20, 36e5), async (q, s) => {
  const n = str(q.body.name, 80), a = str(q.body.artist, 80);
  if (!n || !a) return s.status(400).json({ error: "Completá el tema y el artista." });
  await rows("INSERT INTO proposals(name,artist,descr,author,created) VALUES($1,$2,$3,$4,$5)", n, a, str(q.body.desc, 300), q.user ? q.user.name : "anónimo", Date.now());
  s.json({ ok: 1 });
});
app.get("/api/proposals", adm, async (q, s) =>
  s.json((await rows("SELECT * FROM proposals ORDER BY id")).map(r => ({ id: String(r.id), name: r.name, artist: r.artist, desc: r.descr, by: r.author }))));
app.delete("/api/proposals/:id", adm, async (q, s) => { await rows("DELETE FROM proposals WHERE id = $1", +q.params.id); s.json({ ok: 1 }); });

// Subidas (solo tipos permitidos; el nombre del archivo lo genera el servidor)
const IMG = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };
const AUD = { "audio/mpeg": ".mp3", "audio/mp3": ".mp3", "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/wave": ".wav", "audio/ogg": ".ogg", "audio/webm": ".webm", "audio/mp4": ".m4a", "audio/x-m4a": ".m4a", "audio/aac": ".aac", "audio/flac": ".flac" };
const mk = max => multer({
  storage: multer.diskStorage({ destination: os.tmpdir(), filename: (q, f, cb) => cb(null, crypto.randomBytes(12).toString("hex") + (IMG[f.mimetype] || AUD[f.mimetype] || "")) }),
  limits: { fileSize: max, files: 2 },
  fileFilter: (q, f, cb) => { const ok = f.fieldname === "audio" ? AUD[f.mimetype] : IMG[f.mimetype]; cb(ok ? null : new Error("Formato de archivo no permitido."), !!ok); },
});
const upA = mk(80 * 1024 * 1024), upP = mk(5 * 1024 * 1024);

// Pasa lo que recibió multer a Cloudinary y borra la copia temporal
const nube = async (q, s, n) => {
  const list = q.file ? [q.file] : Object.values(q.files || {}).flat(), done = [];
  try {
    for (const f of list) {
      await cloudinary.uploader.upload(f.path, { public_id: pid(f.filename), resource_type: kind(f.filename) });
      done.push(f.filename);
    }
    n();
  } catch (e) { done.forEach(rm); n(new Error("No se pudo subir el archivo: " + (e.message || "error de Cloudinary"))); }
  finally { list.forEach(f => fs.unlink(f.path, () => {})); }
};

app.post("/api/me/photo", need, upP.single("photo"), nube, async (q, s) => {
  if (!q.file) return s.status(400).json({ error: "Elegí una imagen." });
  rm(q.user.photo);
  await rows("UPDATE users SET photo = $1 WHERE id = $2", q.file.filename, q.user.id);
  s.json({ ok: 1 });
});

// CRUD del administrador: álbumes, canciones y artistas
const files = q => ({ cover: q.files?.cover?.[0]?.filename, audio: q.files?.audio?.[0]?.filename });
function crud(t, cols, hasAudio) {
  const fl = [{ name: "cover", maxCount: 1 }].concat(hasAudio ? [{ name: "audio", maxCount: 1 }] : []);
  const L = { descr: t === "shows" ? 1000 : 300, tracklist: 2000, ig: 200, ticket: 200 };
  const body = q => Object.fromEntries(cols.map(c => [c, str(q.body[c === "descr" ? "desc" : c], L[c] || 80)]));
  const invalid = o => !o.name || ((t === "albums" || t === "songs") && !o.artist) || (t === "artists" && o.ig && !IG.test(o.ig)) || (t === "shows" && o.ticket && !/^https:\/\//.test(o.ticket));

  app.post(`/api/${t}`, adm, upA.fields(fl), nube, async (q, s) => {
    const o = body(q), f = files(q), bad = m => { rm(f.cover); rm(f.audio); return s.status(400).json({ error: m }); };
    if (invalid(o)) return bad(t === "artists" ? "Revisá el nombre y el enlace de Instagram." : t === "shows" ? "Completá el artista principal y revisá que el link de entradas empiece con https://" : "Completá el nombre y el artista.");
    if (hasAudio && !f.audio) return bad("Subí un archivo de audio.");
    const k = [...cols, "cover", ...(hasAudio ? ["audio"] : []), "created"];
    const v = [...cols.map(c => o[c]), f.cover || null, ...(hasAudio ? [f.audio] : []), Date.now()];
    await rows(`INSERT INTO ${t}(${k}) VALUES(${k.map((_, i) => "$" + (i + 1))})`, ...v);
    s.json({ ok: 1 });
  });

  app.put(`/api/${t}/:id`, adm, upA.fields(fl), nube, async (q, s) => {
    const id = +q.params.id, old = await one(`SELECT * FROM ${t} WHERE id = $1`, id), o = body(q), f = files(q);
    if (!old || invalid(o)) { rm(f.cover); rm(f.audio); return s.status(old ? 400 : 404).json({ error: old ? "Revisá los datos." : "No existe." }); }
    const k = [...cols], v = cols.map(c => o[c]);
    if (f.cover) { k.push("cover"); v.push(f.cover); }
    if (f.audio) { k.push("audio"); v.push(f.audio); }
    await rows(`UPDATE ${t} SET ${k.map((c, i) => `${c} = $${i + 1}`)} WHERE id = $${k.length + 1}`, ...v, id);
    if (f.cover) rm(old.cover);
    if (f.audio) rm(old.audio);
    s.json({ ok: 1 });
  });

  app.delete(`/api/${t}/:id`, adm, async (q, s) => {
    const old = await one(`SELECT * FROM ${t} WHERE id = $1`, +q.params.id);
    if (old) { await rows(`DELETE FROM ${t} WHERE id = $1`, old.id); rm(old.cover); rm(old.audio); }
    s.json({ ok: 1 });
  });
}
crud("albums", ["name", "artist", "country", "descr"], false);
crud("songs", ["name", "artist", "country", "descr"], true);
crud("artists", ["name", "country", "descr", "ig"], false);
crud("shows", ["name", "opener", "date", "venue", "duration", "descr", "tracklist", "ticket"], false);

// Revistas (editor tipo Canva): las páginas se guardan como JSON validado
const num = (v, a, b, d) => Math.min(b, Math.max(a, Number.isFinite(Number(v)) ? Number(v) : d));
const HEX = /^#[0-9a-f]{6}$/i;
const cleanPages = p => (Array.isArray(p) ? p : []).slice(0, 40).map(pg => ({
  bg: HEX.test(pg && pg.bg) ? pg.bg : "#ffffff",
  els: (Array.isArray(pg && pg.els) ? pg.els : []).slice(0, 60).map(e => {
    if (!e || typeof e !== "object") return null;
    const o = { type: e.type === "img" ? "img" : "text", x: num(e.x, -50, 150, 10), y: num(e.y, -50, 150, 10), w: num(e.w, 2, 200, 40), rot: num(e.rot, -360, 360, 0) };
    if (o.type === "img") { if (!/^\/uploads\/[a-f0-9]{24}\.(jpg|png|webp|gif)$/.test(e.src)) return null; o.src = e.src; }
    else Object.assign(o, { text: str(e.text, 800), size: num(e.size, 1, 80, 6), color: HEX.test(e.color) ? e.color : "#3b0a27", font: e.font === "b" ? "b" : "t", vert: !!e.vert });
    return o;
  }).filter(Boolean),
}));
const BLANK = JSON.stringify([{ bg: "#ffffff", els: [] }]);
app.post("/api/mags", adm, async (q, s) => {
  const r = await one("INSERT INTO mags(title,pages,created) VALUES($1,$2,$3) RETURNING id", str(q.body.title, 80) || "Sin título", BLANK, Date.now());
  s.json({ id: String(r.id) });
});
app.put("/api/mags/:id", adm, async (q, s) => {
  const pages = cleanPages(q.body.pages); if (!pages.length) pages.push(JSON.parse(BLANK)[0]);
  await rows("UPDATE mags SET title = $1, pages = $2 WHERE id = $3", str(q.body.title, 80) || "Sin título", JSON.stringify(pages), +q.params.id);
  s.json({ ok: 1 });
});
app.delete("/api/mags/:id", adm, async (q, s) => { await rows("DELETE FROM mags WHERE id = $1", +q.params.id); s.json({ ok: 1 }); });
app.post("/api/mags/image", adm, upA.single("img"), nube, (q, s) => (q.file ? s.json({ url: U(q.file.filename) }) : s.status(400).json({ error: "Elegí una imagen." })));

// La página sigue usando /uploads/...: se redirige al archivo en Cloudinary
app.get("/uploads/:f", (q, s) => {
  const f = q.params.f;
  if (!/^[a-f0-9]{24}\.[a-z0-9]+$/.test(f)) return s.status(404).end();
  s.redirect(cloudinary.url("nota/" + f, { resource_type: kind(f) }));
});
app.use(express.static(path.join(__dirname, "public")));
app.use("/api", (q, s) => s.status(404).json({ error: "No encontrado." }));
app.use((e, q, s, n) => s.status(e.status && e.status < 500 ? e.status : 400).json({ error: e.message || "Error." }));

init()
  .then(() => app.listen(PORT, () => console.log(`EN LA NOTA. escuchando en http://localhost:${PORT}`)))
  .catch(e => { console.error("No se pudo arrancar:", e.message); process.exit(1); });
