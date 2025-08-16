// Reemplaza con tus credenciales de Supabase
const SUPABASE_URL = "https://xbpogciuwqjenirhnbgs.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhicG9nY2l1d3FqZW5pcmhuYmdzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUzMTI2NDksImV4cCI6MjA3MDg4ODY0OX0.ooaaXJa28O2s2Ez8uo3lyhiL8mt9a0BqoY8cbeKIV7M";
const BUCKET = "15smaria"; // debe existir y ser público
const supa = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Elementos UI
const fileInput = document.getElementById("fileInput");
const uploadBtn = document.getElementById("uploadBtn");
const refreshBtn = document.getElementById("refreshBtn");
const statusEl = document.getElementById("status");
const galleryEl = document.getElementById("gallery");
const emptyEl = document.getElementById("emptyState");

// Helpers UI
const setStatus = (msg) => (statusEl.textContent = msg ?? "");
const disable = (el, v) => (el.disabled = !!v);

// Genera un nombre único
function uniqueName(ext = "jpg") {
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${ts}-${rnd}.${ext}`;
}

// Convierte File -> DataURL
function fileToDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

// Cargar imagen para canvas
function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

// Compresión simple
async function compressImage(file, maxSize = 1600, quality = 0.82) {
  const dataURL = await fileToDataURL(file);
  const img = await loadImage(dataURL);

  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);

  return await new Promise((res) =>
    canvas.toBlob((blob) => res(blob), "image/jpeg", quality)
  );
}

// Subir fotos
uploadBtn.addEventListener("click", async () => {
  const files = Array.from(fileInput.files || []);
  if (!files.length) {
    alert("Selecciona al menos una foto");
    return;
  }
  disable(uploadBtn, true);
  setStatus(`Subiendo ${files.length} foto(s)…`);

  let ok = 0;
  for (const file of files) {
    try {
      const jpegBlob = await compressImage(file);
      const filePath = uniqueName("jpg");

      const { error } = await supa.storage.from(BUCKET).upload(filePath, jpegBlob, {
        contentType: "image/jpeg",
        cacheControl: "3600",
        upsert: false,
      });
      if (error) throw error;
      ok++;
    } catch (err) {
      console.error("Error subiendo:", err);
    }
  }

  setStatus(`✓ Subidas: ${ok}/${files.length}`);
  disable(uploadBtn, false);
  fileInput.value = "";
  await renderGallery();
});

// Pintar galería
async function renderGallery() {
  setStatus("Cargando galería…");
  const { data, error } = await supa.storage.from(BUCKET).list("", {
    limit: 1000,
    sortBy: { column: "updated_at", order: "desc" },
  });

  if (error) {
    console.error(error);
    setStatus("No se pudo cargar la galería");
    return;
  }

  galleryEl.innerHTML = "";
  emptyEl.hidden = data && data.length;

  for (const item of data) {
    const { data: pub } = supa.storage.from(BUCKET).getPublicUrl(item.name);
    const url = `${pub.publicUrl}?t=${Date.now()}`; // 🔥 evita caché viejo

    const card = document.createElement("article");
    card.className = "card";

    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = "Foto del evento";
    img.src = url;
    img.onerror = () => card.remove();

    const meta = document.createElement("div");
    meta.className = "meta";
    const date = new Date(item.updated_at || item.created_at || Date.now());
    meta.textContent = date.toLocaleString();

    card.appendChild(img);
    card.appendChild(meta);
    galleryEl.appendChild(card);
  }
  setStatus("");
}

// Botón refrescar manual
refreshBtn.addEventListener("click", renderGallery);

// Auto-refresh cada 12s
setInterval(renderGallery, 12000);

// Inicial
renderGallery();