// 24-tapar-imagen.js — Tapar partes de una imagen antes de guardarla.
//
// Lo que se tapa se pinta **dentro** de la imagen: lo que sale de aquí es otra
// imagen con esas partes difuminadas, no la original con algo encima.
//
// Y no es un desenfoque corriente, del que un número corto se puede adivinar: de
// cada parte sólo queda el color medio de unos pocos bloques, con algo de ruido.
//
// El asistente propone los recuadros (`ocultar`, en `crear_encuesta_copiando`) y
// quien confirma los revisa: un modelo se equivoca de sitio o se deja algo, y lo
// que se sube lo leen cientos de personas.
//
//   material = { url, original, cajas: [{ que, x0, y0, x1, y1 }] }   en píxeles de `original`

window.cargarImagenParaTapar = (url) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    img.src = url;
});

// Difumina una caja: el promedio de cada bloque —de un renglón queda una sola
// fila, de una cara una rejilla de seis— estirado con suavizado. Los bloques se
// guardan en la caja, que si no el ruido parpadearía al redibujar.
const difuminarCaja = (c, img, k) => {
    const w = k.x1 - k.x0, h = k.y1 - k.y0;
    if (!k.bloques) {
        const zona = document.createElement('canvas');
        zona.width = w; zona.height = h;
        const z = zona.getContext('2d');
        z.fillStyle = '#ffffff';
        z.fillRect(0, 0, w, h);
        z.drawImage(img, k.x0, k.y0, w, h, 0, 0, w, h);
        const px = z.getImageData(0, 0, w, h).data;
        const lado = Math.max(0.018 * Math.max(img.naturalWidth, img.naturalHeight), Math.min(w, h) / 6);
        const cols = Math.max(1, Math.floor(w / lado)), filas = Math.max(1, Math.floor(h / lado));
        const suma = new Float64Array(cols * filas * 4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const b = (Math.floor(y * filas / h) * cols + Math.floor(x * cols / w)) * 4, i = (y * w + x) * 4;
            suma[b] += px[i]; suma[b + 1] += px[i + 1]; suma[b + 2] += px[i + 2]; suma[b + 3]++;
        }
        k.bloques = document.createElement('canvas');
        k.bloques.width = cols; k.bloques.height = filas;
        const cb = k.bloques.getContext('2d'), datos = cb.createImageData(cols, filas);
        for (let b = 0; b < suma.length; b += 4) {
            const ruido = (Math.random() - 0.5) * 30;
            for (let j = 0; j < 3; j++) datos.data[b + j] = suma[b + j] / suma[b + 3] + ruido;
            datos.data[b + 3] = 255;
        }
        cb.putImageData(datos, 0, 0);
    }
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(k.bloques, k.x0, k.y0, w, h);
};

// La imagen con sus cajas difuminadas, como data URL. Sin cajas, la original.
window.taparImagen = async (original, cajas) => {
    if (!cajas.length) return original;
    const img = await window.cargarImagenParaTapar(original);
    const lienzo = document.createElement('canvas');
    lienzo.width = img.naturalWidth;
    lienzo.height = img.naturalHeight;
    const c = lienzo.getContext('2d');
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, lienzo.width, lienzo.height);
    c.drawImage(img, 0, 0);
    cajas.forEach(k => difuminarCaja(c, img, k));
    return lienzo.toDataURL('image/jpeg', 0.92);
};

// Unas coordenadas sueltas, puestas dentro de la imagen y con un margen: las del
// modelo son aproximadas y una letra que asoma ya se lee. null si no valen.
window.cajaParaTapar = (k, ancho, alto, margen = 0) => {
    const n = ['x0', 'y0', 'x1', 'y1'].map(c => Number(k && k[c]));
    if (n.some(v => !isFinite(v))) return null;
    const m = margen * Math.max(ancho, alto);
    const x0 = Math.max(0, Math.floor(Math.min(n[0], n[2]) - m)), x1 = Math.min(ancho, Math.ceil(Math.max(n[0], n[2]) + m));
    const y0 = Math.max(0, Math.floor(Math.min(n[1], n[3]) - m)), y1 = Math.min(alto, Math.ceil(Math.max(n[1], n[3]) + m));
    return x1 - x0 < 2 || y1 - y0 < 2 ? null : { que: String((k && k.que) || '').trim(), x0, y0, x1, y1 };
};

// La hoja donde se corrige: un dedo dibuja un recuadro, un toque sobre uno lo
// quita y dos dedos amplían, que una hoja completa en 375px no deja apuntar.
// Devuelve las cajas nuevas, o null si se cerró sin guardar.
window.editarPartesTapadas = async (original, cajasDeAntes) => {
    const img = await window.cargarImagenParaTapar(original);
    const W = img.naturalWidth, H = img.naturalHeight;
    let cajas = cajasDeAntes.map(k => ({ ...k }));
    const hoja = document.createElement('div');
    hoja.id = 'modal-tapar-imagen';
    hoja.className = 'hoja-overlay';
    hoja.style.cssText = 'z-index:1000000; display:flex;';
    hoja.innerHTML = `
        <div class="hoja-contenido tapar-hoja" style="max-width:900px; overflow:hidden; padding:12px 0 0;">
            <div class="hoja-encabezado-lista">
                <div style="min-width:0;">
                    <h3 class="hoja-titulo">Tapar partes</h3>
                    <div class="hoja-subtitulo">Arrastra para tapar. Toca un recuadro para quitarlo. Dos dedos amplían.</div>
                </div>
                <div class="hoja-acciones">
                    <button type="button" class="ios-boton-icono" data-tapar="listo" title="Guardar" aria-label="Guardar">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
                    </button>
                    <button type="button" class="ios-boton-cerrar ios-boton-icono" data-tapar="cerrar" title="Cerrar sin guardar" aria-label="Cerrar sin guardar"></button>
                </div>
            </div>
            <div class="tapar-marco"><canvas width="${W}" height="${H}"></canvas></div>
        </div>`;
    document.body.appendChild(hoja);
    const marco = hoja.querySelector('.tapar-marco'), lienzo = hoja.querySelector('canvas'), c = lienzo.getContext('2d');
    const vista = { s: 1, x: 0, y: 0 };
    let nueva = null;

    const pintar = () => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, W, H);
        c.drawImage(img, 0, 0);
        // Con su contorno, que sólo sale aquí: sobre blanco lo difuminado no se ve.
        c.strokeStyle = '#007aff';
        c.lineWidth = Math.max(2, W / 400);
        cajas.forEach(k => { difuminarCaja(c, img, k); c.strokeRect(k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0); });
        if (nueva) { c.fillStyle = 'rgba(0,122,255,0.35)'; c.fillRect(nueva.x0, nueva.y0, nueva.x1 - nueva.x0, nueva.y1 - nueva.y0); }
    };
    // La imagen no se sale de su marco: ampliada sólo se mueve lo que le sobra.
    const colocar = () => {
        const w = lienzo.offsetWidth, h = lienzo.offsetHeight;
        vista.x = Math.min(0, Math.max(w - w * vista.s, vista.x));
        vista.y = Math.min(0, Math.max(h - h * vista.s, vista.y));
        lienzo.style.transform = `translate(${vista.x}px, ${vista.y}px) scale(${vista.s})`;
    };
    const punto = (e) => {
        const r = lienzo.getBoundingClientRect();
        return { x: Math.max(0, Math.min(W, (e.clientX - r.left) * W / r.width)), y: Math.max(0, Math.min(H, (e.clientY - r.top) * H / r.height)) };
    };

    const dedos = new Map();
    let inicio = null, pellizco = null;
    marco.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        marco.setPointerCapture(e.pointerId);
        dedos.set(e.pointerId, e);
        if (dedos.size === 1 && !pellizco) { inicio = { ...punto(e), cx: e.clientX, cy: e.clientY }; return; }
        // El segundo dedo: lo que se estaba dibujando era un pellizco.
        inicio = null; nueva = null; pintar();
        const [a, b] = [...dedos.values()], r = marco.getBoundingClientRect();
        pellizco = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, s: vista.s,
            px: ((a.clientX + b.clientX) / 2 - r.left - vista.x) / vista.s, py: ((a.clientY + b.clientY) / 2 - r.top - vista.y) / vista.s };
    });
    marco.addEventListener('pointermove', (e) => {
        if (!dedos.has(e.pointerId)) return;
        dedos.set(e.pointerId, e);
        if (pellizco && dedos.size >= 2) {
            const [a, b] = [...dedos.values()], r = marco.getBoundingClientRect();
            vista.s = Math.max(1, Math.min(6, pellizco.s * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pellizco.d));
            vista.x = (a.clientX + b.clientX) / 2 - r.left - pellizco.px * vista.s;
            vista.y = (a.clientY + b.clientY) / 2 - r.top - pellizco.py * vista.s;
            colocar();
        } else if (inicio && Math.hypot(e.clientX - inicio.cx, e.clientY - inicio.cy) > 6) {
            const p = punto(e);
            nueva = window.cajaParaTapar({ que: 'a mano', x0: inicio.x, y0: inicio.y, x1: p.x, y1: p.y }, W, H);
            pintar();
        }
    });
    const soltar = (e) => {
        if (!dedos.delete(e.pointerId)) return;
        if (nueva && e.type === 'pointerup') cajas.push(nueva);
        else if (inicio && e.type === 'pointerup') {
            const i = cajas.findLastIndex ? cajas.findLastIndex(k => inicio.x >= k.x0 && inicio.x <= k.x1 && inicio.y >= k.y0 && inicio.y <= k.y1)
                : cajas.map(k => inicio.x >= k.x0 && inicio.x <= k.x1 && inicio.y >= k.y0 && inicio.y <= k.y1).lastIndexOf(true);
            if (i >= 0) cajas.splice(i, 1);
        }
        inicio = null; nueva = null;
        if (!dedos.size) pellizco = null;
        pintar();
    };
    marco.addEventListener('pointerup', soltar);
    marco.addEventListener('pointercancel', soltar);
    pintar();

    return new Promise(resolve => {
        const cerrar = (valor) => { hoja.remove(); resolve(valor); };
        hoja.querySelector('[data-tapar="listo"]').onclick = () => cerrar(cajas);
        hoja.querySelector('[data-tapar="cerrar"]').onclick = () => cerrar(null);
    });
};
