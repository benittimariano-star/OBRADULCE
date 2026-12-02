// Obra Dulce — catálogo leído desde productos.xlsx, carrito y consulta por WhatsApp.
// No hace falta tocar este archivo para agregar o quitar productos: se edita productos.xlsx.
(() => {
  "use strict";

  const C = window.CONFIG;
  const EXTENSIONES = ["jpeg", "jpg", "png", "webp", "JPEG", "JPG", "PNG"];
  const CLAVE_CARRITO = "obradulce-carrito";
  const LOGO = "assets/logo.png";

  const $ = (s) => document.querySelector(s);
  const estado = { productos: [], categoria: "Todos", carrito: leerCarrito() };
  const galeria = { fotos: [], indice: 0 };

  const moneda = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  const formatoPrecio = (n) => moneda.format(n);

  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const texto = (v) => String(v ?? "").trim();
  const claveColumna = (k) => texto(k).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "");

  // ---------- Lectura del Excel ----------
  function parsePrecio(v) {
    if (typeof v === "number") return isFinite(v) && v > 0 ? Math.round(v) : null;
    // Acepta "9000", "9.000", "9,000", "$ 9.000,50": quita separadores de miles y deja el decimal
    const s = texto(v).replace(/[^\d.,]/g, "")
      .replace(/[.,](?=\d{3}(?:[.,]|$))/g, "")
      .replace(",", ".");
    if (!s) return null;
    const n = Number(s);
    return isFinite(n) && n > 0 ? Math.round(n) : null;
  }

  async function cargarProductos() {
    if (typeof XLSX === "undefined") throw new Error("No se pudo cargar el lector de Excel. Revisá la conexión a internet.");
    const resp = await fetch(`${C.archivoProductos}?v=${Date.now()}`, { cache: "no-store" });
    if (!resp.ok) throw new Error(`No se encontró ${C.archivoProductos} en el sitio (error ${resp.status}).`);
    const libro = XLSX.read(await resp.arrayBuffer(), { type: "array" });
    const hoja = libro.Sheets[C.hojaProductos] || libro.Sheets[libro.SheetNames[0]];
    const filas = XLSX.utils.sheet_to_json(hoja, { defval: "", raw: false, rawNumbers: true });

    const vistos = new Set();
    return filas
      .map((fila) => {
        const f = {};
        for (const k in fila) f[claveColumna(k)] = fila[k];
        return {
          codigo: texto(f.codigo),
          nombre: texto(f.nombre),
          categoria: texto(f.categoria) || "Otros",
          medida: texto(f.medida),
          descripcion: texto(f.descripcion),
          precio: parsePrecio(f.precio),
          imagenes: texto(f.imagenes || f.imagen).split(/[,;]/).map(texto).filter(Boolean),
          activo: !/^(no|n|0|false|falso)$/i.test(texto(f.activo)),
        };
      })
      .filter((p) => {
        if (!p.codigo || !p.nombre || !p.activo || vistos.has(p.codigo)) return false;
        vistos.add(p.codigo);
        return true;
      });
  }

  // ---------- Imágenes ----------
  function rutasFoto(codigo) {
    const base = `${C.carpetaImagenes}/${encodeURIComponent(codigo)}`;
    return /\.(jpe?g|png|webp|gif|avif)$/i.test(codigo) ? [base] : EXTENSIONES.map((e) => `${base}.${e}`);
  }

  // Prueba extensiones hasta encontrar la foto; si no hay, muestra el logo.
  function cargarFoto(img, codigo) {
    if (!codigo) return ponerSinFoto(img);
    const rutas = rutasFoto(codigo);
    let i = 0;
    img.onerror = () => {
      i += 1;
      if (i < rutas.length) img.src = rutas[i];
      else { img.onerror = null; ponerSinFoto(img); }
    };
    img.onload = () => img.classList.remove("sin-foto");
    img.src = rutas[0];
  }
  function ponerSinFoto(img) { img.onerror = null; img.src = LOGO; img.classList.add("sin-foto"); }

  // ---------- Carrito ----------
  function leerCarrito() {
    try { return JSON.parse(localStorage.getItem(CLAVE_CARRITO)) || {}; } catch { return {}; }
  }
  function guardarCarrito() {
    try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(estado.carrito)); } catch { /* sin almacenamiento */ }
  }
  function cambiarCantidad(codigo, delta) {
    const nueva = (estado.carrito[codigo] || 0) + delta;
    if (nueva <= 0) delete estado.carrito[codigo];
    else estado.carrito[codigo] = Math.min(nueva, 99);
    guardarCarrito();
    actualizarProducto(codigo);
    dibujarPedido();
  }
  const productoPorCodigo = (c) => estado.productos.find((p) => p.codigo === c);
  const itemsCarrito = () => Object.entries(estado.carrito)
    .map(([codigo, cantidad]) => ({ p: productoPorCodigo(codigo), cantidad }))
    .filter((x) => x.p);

  // ---------- Catálogo ----------
  function controlCantidad(p) {
    const n = estado.carrito[p.codigo] || 0;
    if (!n) return `<button class="agregar" type="button" data-sumar="${escapar(p.codigo)}">Agregar al pedido</button>`;
    return `<div class="cantidad" role="group" aria-label="Cantidad de ${escapar(p.nombre)}">
      <button type="button" data-restar="${escapar(p.codigo)}" aria-label="Quitar uno">−</button>
      <output>${n}</output>
      <button type="button" data-sumar="${escapar(p.codigo)}" aria-label="Agregar uno">+</button>
    </div>`;
  }

  function dibujarFiltros() {
    const cats = ["Todos", ...new Set(estado.productos.map((p) => p.categoria))];
    const cont = $("#filtros");
    if (cats.length <= 2) { cont.innerHTML = ""; return; }
    cont.innerHTML = cats.map((c) =>
      `<button type="button" data-categoria="${escapar(c)}" aria-pressed="${c === estado.categoria}">${escapar(c)}</button>`).join("");
  }

  function dibujarCatalogo() {
    const lista = estado.productos.filter((p) => estado.categoria === "Todos" || p.categoria === estado.categoria);
    const grilla = $("#grilla");
    grilla.innerHTML = lista.map((p) => `
      <li class="producto" data-codigo="${escapar(p.codigo)}">
        <button class="producto-foto" type="button" data-galeria="${escapar(p.codigo)}" aria-label="Ver fotos de ${escapar(p.nombre)}">
          <img alt="${escapar(p.nombre)}" loading="lazy" data-foto="${escapar(p.imagenes[0] || "")}">
          ${p.imagenes.length > 1 ? `<span class="cuantas">${p.imagenes.length} fotos</span>` : ""}
        </button>
        ${p.medida ? `<div class="cota" aria-label="Medida ${escapar(p.medida)}"><i></i><span>${escapar(p.medida)}</span><i></i></div>` : ""}
        <h3>${escapar(p.nombre)}</h3>
        ${p.descripcion ? `<p class="descripcion">${escapar(p.descripcion)}</p>` : ""}
        <div class="producto-pie">
          ${p.precio ? `<span class="precio">${formatoPrecio(p.precio)}</span>` : `<span class="precio consultar">Precio a consultar</span>`}
          <span class="control">${controlCantidad(p)}</span>
        </div>
      </li>`).join("");
    grilla.querySelectorAll("img[data-foto]").forEach((img) => cargarFoto(img, img.dataset.foto));
  }

  function actualizarProducto(codigo) {
    const li = document.querySelector(`.producto[data-codigo="${CSS.escape(codigo)}"] .control`);
    const p = productoPorCodigo(codigo);
    if (li && p) li.innerHTML = controlCantidad(p);
  }

  // ---------- Pedido ----------
  function dibujarPedido() {
    const items = itemsCarrito();
    const unidades = items.reduce((a, x) => a + x.cantidad, 0);
    const contador = $("#contador");
    if (contador.textContent !== String(unidades)) {
      contador.textContent = unidades;
      contador.classList.remove("salto"); void contador.offsetWidth; contador.classList.add("salto");
    }

    $("#items").innerHTML = items.map(({ p, cantidad }) => `
      <li class="item">
        <img alt="" data-foto="${escapar(p.imagenes[0] || "")}">
        <div>
          <div class="item-nombre">${escapar(p.nombre)}</div>
          <div class="item-detalle">${[p.medida, p.precio ? formatoPrecio(p.precio * cantidad) : "A consultar"].filter(Boolean).map(escapar).join(" | ")}</div>
        </div>
        <div class="cantidad" role="group" aria-label="Cantidad de ${escapar(p.nombre)}">
          <button type="button" data-restar="${escapar(p.codigo)}" aria-label="Quitar uno">−</button>
          <output>${cantidad}</output>
          <button type="button" data-sumar="${escapar(p.codigo)}" aria-label="Agregar uno">+</button>
        </div>
      </li>`).join("");
    $("#items").querySelectorAll("img[data-foto]").forEach((img) => cargarFoto(img, img.dataset.foto));

    const total = items.reduce((a, x) => a + (x.p.precio || 0) * x.cantidad, 0);
    $("#total").textContent = formatoPrecio(total);
    $("#notaConsultar").hidden = !items.some((x) => !x.p.precio);
    $("#pedidoVacio").hidden = items.length > 0;
    $("#datos").hidden = items.length === 0;
  }

  function armarMensaje(datos) {
    const items = itemsCarrito();
    const total = items.reduce((a, x) => a + (x.p.precio || 0) * x.cantidad, 0);
    const lineas = [`¡Hola ${C.nombreNegocio}! Quiero hacer una consulta por este pedido:`, ""];
    for (const { p, cantidad } of items) {
      const nombre = p.medida ? `${p.nombre} (${p.medida})` : p.nombre;
      const precio = p.precio ? formatoPrecio(p.precio * cantidad) : "a consultar";
      lineas.push(`• ${cantidad} x ${nombre} [cód. ${p.codigo}]: ${precio}`);
    }
    lineas.push("", `Total estimado: ${formatoPrecio(total)}`);
    if (items.some((x) => !x.p.precio)) lineas.push("(sin contar los productos a consultar)");
    lineas.push("", `Nombre: ${datos.nombre}`);
    if (datos.fecha) {
      const [a, m, d] = datos.fecha.split("-");
      lineas.push(`Fecha de entrega: ${d}/${m}/${a}`);
    }
    lineas.push(`Entrega: ${datos.entrega}`);
    if (datos.entrega === "Envío") lineas.push(`Dirección: ${datos.direccion}`);
    if (datos.comentarios) lineas.push(`Comentarios: ${datos.comentarios}`);
    return lineas.join("\n");
  }

  function enviarPedido(ev) {
    ev.preventDefault();
    const form = ev.target;
    const datos = {
      nombre: texto(form.nombre.value),
      fecha: form.fecha.value,
      entrega: form.entrega.value,
      direccion: texto(form.direccion.value),
      comentarios: texto(form.comentarios.value),
    };
    const error = $("#errorPedido");
    form.nombre.removeAttribute("aria-invalid");
    form.direccion.removeAttribute("aria-invalid");

    let falta = null;
    if (!itemsCarrito().length) falta = ["Agregá al menos un producto al pedido.", null];
    else if (!datos.nombre) falta = ["Escribí tu nombre para que sepamos quién consulta.", form.nombre];
    else if (datos.entrega === "Envío" && !datos.direccion) falta = ["Escribí la dirección de envío.", form.direccion];
    if (falta) {
      error.textContent = falta[0]; error.hidden = false;
      if (falta[1]) { falta[1].setAttribute("aria-invalid", "true"); falta[1].focus(); }
      return;
    }
    error.hidden = true;
    try { localStorage.setItem(CLAVE_CARRITO + "-nombre", datos.nombre); } catch { /* nada */ }

    const url = `https://wa.me/${String(C.whatsapp).replace(/\D/g, "")}?text=${encodeURIComponent(armarMensaje(datos))}`;
    // Pestaña nueva; si el navegador la bloquea, abre WhatsApp en la misma
    const ventana = window.open(url, "_blank");
    if (ventana) ventana.opener = null;
    else location.href = url;
  }

  // ---------- Galería ----------
  function abrirGaleria(codigo) {
    const p = productoPorCodigo(codigo);
    if (!p) return;
    galeria.fotos = p.imagenes.length ? p.imagenes : [""];
    galeria.indice = 0;
    $("#tituloGaleria").textContent = p.nombre;
    $("#fotoGrande").alt = p.nombre;
    $("#miniaturas").innerHTML = galeria.fotos.length > 1 ? galeria.fotos.map((f, i) =>
      `<button type="button" data-foto-indice="${i}" aria-label="Foto ${i + 1}"><img alt="" data-foto="${escapar(f)}"></button>`).join("") : "";
    $("#miniaturas").querySelectorAll("img[data-foto]").forEach((img) => cargarFoto(img, img.dataset.foto));
    mostrarFoto(0);
    $("#galeria").showModal();
  }
  function mostrarFoto(i) {
    const n = galeria.fotos.length;
    galeria.indice = (i + n) % n;
    cargarFoto($("#fotoGrande"), galeria.fotos[galeria.indice]);
    $("#anterior").hidden = $("#siguiente").hidden = n < 2;
    document.querySelectorAll("#miniaturas button").forEach((b, j) =>
      b.setAttribute("aria-current", String(j === galeria.indice)));
  }

  // ---------- Eventos ----------
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("button");
    if (!t) return;
    if (t.dataset.sumar) cambiarCantidad(t.dataset.sumar, +1);
    else if (t.dataset.restar) cambiarCantidad(t.dataset.restar, -1);
    else if (t.dataset.categoria) {
      estado.categoria = t.dataset.categoria;
      dibujarFiltros(); dibujarCatalogo();
    } else if (t.dataset.galeria) abrirGaleria(t.dataset.galeria);
    else if (t.dataset.fotoIndice) mostrarFoto(Number(t.dataset.fotoIndice));
    else if (t.hasAttribute("data-cerrar")) t.closest("dialog").close();
  });

  // Cerrar diálogos tocando el fondo
  document.querySelectorAll("dialog").forEach((d) =>
    d.addEventListener("click", (ev) => { if (ev.target === d) d.close(); }));

  $("#abrirPedido").addEventListener("click", () => { dibujarPedido(); $("#pedido").showModal(); });
  $("#anterior").addEventListener("click", () => mostrarFoto(galeria.indice - 1));
  $("#siguiente").addEventListener("click", () => mostrarFoto(galeria.indice + 1));
  $("#galeria").addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowLeft") mostrarFoto(galeria.indice - 1);
    if (ev.key === "ArrowRight") mostrarFoto(galeria.indice + 1);
  });
  $("#datos").addEventListener("submit", enviarPedido);
  $("#datos").addEventListener("input", (ev) => {
    ev.target.removeAttribute("aria-invalid");
    $("#errorPedido").hidden = true;
  });
  document.querySelectorAll('input[name="entrega"]').forEach((r) =>
    r.addEventListener("change", () => { $("#campoDireccion").hidden = $("#datos").entrega.value !== "Envío"; }));

  // ---------- Inicio ----------
  function iniciarPie() {
    const links = [`<a href="https://wa.me/${String(C.whatsapp).replace(/\D/g, "")}" target="_blank" rel="noopener">Escribinos por WhatsApp</a>`];
    if (C.instagram) links.push(`<a href="https://instagram.com/${escapar(C.instagram.replace(/^@/, ""))}" target="_blank" rel="noopener">Instagram</a>`);
    $("#pieLinks").innerHTML = links.join("");
  }

  async function iniciar() {
    iniciarPie();
    const hoy = new Date();
    $("#fecha").min = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    try { $("#nombre").value = localStorage.getItem(CLAVE_CARRITO + "-nombre") || ""; } catch { /* nada */ }

    const msj = $("#estado");
    msj.textContent = "Cargando productos…";
    try {
      estado.productos = await cargarProductos();
      // Quita del carrito productos que ya no existen
      for (const c of Object.keys(estado.carrito)) if (!productoPorCodigo(c)) delete estado.carrito[c];
      guardarCarrito();
      msj.textContent = estado.productos.length ? "" : "Todavía no hay productos cargados. Volvé a mirar en unos días.";
      dibujarFiltros();
      dibujarCatalogo();
      dibujarPedido();
    } catch (e) {
      console.error(e);
      msj.innerHTML = `No pudimos mostrar los productos. ${escapar(e.message)}<br><button class="boton" type="button" id="reintentar">Volver a intentar</button>`;
      $("#reintentar").addEventListener("click", iniciar);
    }
  }

  iniciar();
})();
