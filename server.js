// Subjekte Manager - Express backend with JSON file persistence
const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "subjects.json");
const SCHEMA_FILE = path.join(DATA_DIR, "schema.json");

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

function readJSON(p) {
  try {
    const raw = fs.readFileSync(p, "utf-8");
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function writeJSON(p, obj) {
  fs.writeFileSync(p, JSON.stringify(obj, null, 2), "utf-8");
}

function loadData() {
  const arr = readJSON(DATA_FILE);
  if (!Array.isArray(arr)) return [];
  return arr;
}

function saveData(arr) {
  writeJSON(DATA_FILE, arr);
}

function loadSchema() {
  const sch = readJSON(SCHEMA_FILE) || { all_keys: [] };
  return sch;
}

app.get("/api/schema", (req, res) => {
  res.json(loadSchema());
});

app.get("/api/subjects", (req, res) => {
  res.json(loadData());
});

// Add subject
app.post("/api/subjects", (req, res) => {
  const payload = req.body || {};
  let items = loadData();

  // Auto id
  const newId = items.reduce((m, it) => Math.max(m, Number(it.id)||0), 0) + 1;
  payload.id = newId;

  // Optional uniqueness on NIPT if present
  const schema = loadSchema();
  const niptKey = schema.nipt_key;
  if (niptKey && payload[niptKey]) {
    const exists = items.some(it => (String(it[niptKey]||"").trim().toLowerCase() === String(payload[niptKey]).trim().toLowerCase()));
    if (exists) {
      return res.status(409).json({ error: "NIPT ekziston tashmë" });
    }
  }

  items.push(payload);
  saveData(items);
  res.status(201).json(payload);
});

// Update
app.put("/api/subjects/:id", (req, res) => {
  const id = Number(req.params.id);
  const updates = req.body || {};
  let items = loadData();
  const idx = items.findIndex(it => Number(it.id) === id);
  if (idx === -1) return res.status(404).json({ error: "Nuk u gjet" });

  // If NIPT change, enforce uniqueness
  const schema = loadSchema();
  const niptKey = schema.nipt_key;
  if (niptKey && updates[niptKey]) {
    const exists = items.some(it => Number(it.id)!==id && String(it[niptKey]||"").trim().toLowerCase() === String(updates[niptKey]).trim().toLowerCase());
    if (exists) return res.status(409).json({ error: "NIPT ekziston" });
  }

  items[idx] = { ...items[idx], ...updates };
  saveData(items);
  res.json(items[idx]);
});

// Delete
app.delete("/api/subjects/:id", (req, res) => {
  const id = Number(req.params.id);
  let items = loadData();
  const before = items.length;
  items = items.filter(it => Number(it.id)!==id);
  if (items.length === before) return res.status(404).json({ error: "Nuk u gjet" });
  saveData(items);
  res.json({ ok: true });
});

// Export backup
app.get("/api/export", (req, res) => {
  const items = loadData();
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=\"subjects_backup.json\"");
  res.send(JSON.stringify(items, null, 2));
});

// Import (overwrite) from JSON array
app.post("/api/import", (req, res) => {
  const arr = req.body;
  if (!Array.isArray(arr)) return res.status(400).json({ error: "Prisja një array JSON" });
  saveData(arr);
  res.json({ ok: true, count: arr.length });
});

// Health
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Listening on http://localhost:${PORT}`);
});
