// ==========================================
// 3-incidentes.js (CURSOS, ELIMINAR Y MIGRAR REGISTROS, Y EL VISOR DE IMÁGENES)
// ==========================================
//
// El sistema viejo de incidentes, difusiones y juntas se retiró: hoy son
// encuestas de firma. De la tabla `incidents` sólo quedan sus capacitaciones,
// que en la pantalla se llaman «Cursos» y no se firman: título, fecha y sus
// imágenes. El visor del final lo usa media aplicación —el material de una
// encuesta, las evidencias—, así que este archivo no se puede quitar entero.

window.recargarListadoCompleto = () => {
    window.paginaActual = 0;
    window.cargarIncidentes();
};

window.realizarBusqueda = () => { window.recargarListadoCompleto(); };

window.limpiarBusqueda = () => {
    document.getElementById('search-input-text').value = '';
    document.getElementById('search-input-date').value = '';
    window.recargarListadoCompleto();
};

window.TAMANO_PAGINA_CURSOS = 30;

window.cargarIncidentes = async function() {
    const container = document.getElementById('container-incidentes');
    const loading = document.getElementById('loading-indicator');
    const btnMas = document.getElementById('btn-mas');
    document.getElementById('search-bar-container').style.display = 'flex';
    container.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fill, minmax(110px, 1fr)); gap:15px; padding:10px 5px;';
    if (window.paginaActual === 0) container.innerHTML = '';
    loading.style.display = 'block';
    btnMas.style.display = 'none';

    const aviso = (texto) => {
        container.style.display = 'block';
        container.innerHTML = `<p style="text-align:center; color:#64748b; margin-top:20px;">${texto}</p>`;
    };
    try {
        const texto = document.getElementById('search-input-text').value.trim();
        const fecha = document.getElementById('search-input-date').value;
        const desde = window.paginaActual * window.TAMANO_PAGINA_CURSOS;
        let consulta = sb.from('incidents').select('id, title, date, tipo, image_url').eq('tipo', 'Capacitación')
            .order('date', { ascending: false }).order('id')
            .range(desde, desde + window.TAMANO_PAGINA_CURSOS - 1);
        if (texto) consulta = consulta.ilike('title', `%${texto}%`);
        if (fecha) consulta = consulta.eq('date', fecha);
        const { data, error } = await consulta;
        if (error) throw error;
        if (data.length === 0) {
            if (window.paginaActual === 0) aviso('No hay cursos.');
            return;
        }
        window.paginaActual++;
        data.forEach(c => { window.incidentCache[c.id] = c; });
        container.insertAdjacentHTML('beforeend', data.map(c => `
            <div id="card-${c.id}" onclick="window.abrirDetalleCurso('${c.id}')" style="display:flex; flex-direction:column; align-items:center; text-align:center; cursor:pointer; background:white; padding:15px 10px; border-radius:16px; border:1px solid #f1f5f9; width:100%; box-sizing:border-box;">
                <div style="width:60px; height:60px; display:flex; align-items:center; justify-content:center; margin-bottom:10px; background:#f8fafc; border-radius:14px; padding:5px;">
                    <img src="Difusion.png" alt="" style="max-width:100%; max-height:100%; object-fit:contain;">
                </div>
                <div style="font-weight:700; color:#334155; font-size:0.75rem; line-height:1.2; overflow:hidden; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; margin-bottom:4px; word-break:break-word;">${window.sanitizeForHTML(c.title || '')}</div>
                <div style="font-size:0.65rem; color:#94a3b8; margin-top:auto;">${c.date || ''}</div>
            </div>`).join(''));
        if (data.length === window.TAMANO_PAGINA_CURSOS) btnMas.style.display = 'block';
    } catch (err) {
        console.error("Error al cargar los cursos:", err);
        aviso('No se pudo cargar la lista. Recarga la página.');
    } finally {
        loading.style.display = 'none';
    }
};
document.getElementById('btn-mas').onclick = () => window.cargarIncidentes();

// La hoja de un curso: su portada, que abre el visor con todas sus imágenes, y
// administrando, editar y borrar.
window.abrirDetalleCurso = (id) => {
    const curso = window.incidentCache[id];
    if (!curso) return;
    let modal = document.getElementById('modal-detalle-independiente');
    if (!modal) {
        document.body.insertAdjacentHTML('beforeend', `
            <div id="modal-detalle-independiente" class="hoja-overlay" style="z-index:2500;">
                <div class="form-content hoja-contenido" style="max-width:600px; background:#f8fafc; overflow:hidden; padding:12px 0 0;">
                    <div class="hoja-encabezado-lista">
                        <h3 id="titulo-modal-detalle" class="hoja-titulo"></h3>
                        <button onclick="document.getElementById('modal-detalle-independiente').style.display='none'" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button>
                    </div>
                    <div id="contenido-modal-detalle" style="flex:1; overflow-y:auto; padding:20px;"></div>
                </div>
            </div>`);
        modal = document.getElementById('modal-detalle-independiente');
    }
    document.getElementById('titulo-modal-detalle').innerText = curso.title || 'Curso';
    const url = curso.image_url && window.procesarUrlImagen(curso.image_url);
    const cerrar = `document.getElementById('modal-detalle-independiente').style.display='none';`;
    const boton = 'flex:1; min-width:100px; background:white; padding:10px; border-radius:8px; font-weight:bold; cursor:pointer;';
    document.getElementById('contenido-modal-detalle').innerHTML = (url
        ? `<img src="${url}" onclick="window.abrirVisor('${id}')" style="width:100%; border-radius:12px; cursor:pointer; box-shadow:0 4px 6px rgba(0,0,0,0.05);" title="Toca para ver todas las imágenes" alt="">`
        : '<p style="text-align:center; color:#64748b;">Sin imágenes registradas.</p>')
        + (window.modoAdminActivo ? `
        <div style="display:flex; gap:10px; margin-top:20px;">
            <button onclick="${cerrar} window.editar('${id}');" style="${boton} color:#0284c7; border:1px solid #bae6fd;">Editar</button>
            <button onclick="${cerrar} window.borrar('${id}');" style="${boton} color:#ef4444; border:1px solid #fecaca;">Borrar</button>
        </div>` : '');
    modal.style.display = 'flex';
};

window.galleryState = [];
const galleryContainer = document.getElementById('gallery-preview-container');
if(galleryContainer) {
    galleryContainer.addEventListener('dragover', e => {
        e.preventDefault();
        const draggable = document.querySelector('.dragging');
        if (!draggable) return;
        const afterElement = getDragAfterElement(galleryContainer, e.clientX, e.clientY);
        if (afterElement == null) galleryContainer.appendChild(draggable);
        else galleryContainer.insertBefore(draggable, afterElement);
    });
    galleryContainer.addEventListener('drop', e => e.preventDefault());
}

window.abrirModal = async () => {
    document.getElementById('modal-form').style.display = 'flex';
    window.galleryState = [];
    document.getElementById('inp-foto').value = '';
    const curso = window.idEditando ? (window.incidentCache[window.idEditando] || {}) : null;
    document.getElementById('form-title').innerText = curso ? "Editar curso" : "Nuevo curso";
    document.getElementById('inp-titulo').value = curso ? (curso.title || '') : '';
    document.getElementById('inp-fecha').value = curso ? (curso.date || '') : window.diaLocal(new Date());
    renderGallery();
    document.getElementById('btn-guardar-db').disabled = false;
    if (!curso) return;
    // Guardar reescribe la galería entera con lo que haya aquí: mientras no
    // llegue —o si no llega— no se puede guardar, o se borraría.
    const btn = document.getElementById('btn-guardar-db');
    const editando = window.idEditando;
    btn.disabled = true;
    const { data: pics, error } = await sb.from('incident_gallery').select('*').eq('incident_id', editando).order('position', {ascending: true}).order('id', {ascending: true});
    if (window.idEditando !== editando) return;
    if (error) { alert("No se pudieron leer las imágenes del curso: " + error.message); return; }
    pics.forEach(p => {
        let name = "Imagen";
        try { const parts = p.image_url.split('/'); name = decodeURIComponent(parts[parts.length - 1]).replace(/^\d+_/, ''); } catch(e){}
        window.galleryState.push({ id: p.id, url: p.image_url, isNew: false, internalId: Math.random().toString(36), fileName: name });
    });
    btn.disabled = false;
    renderGallery();
};

document.getElementById('inp-foto').addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    files.forEach(file => { window.galleryState.push({ id: `temp-${Date.now()}-${Math.random()}`, url: URL.createObjectURL(file), file: file, isNew: true, internalId: Math.random().toString(36), fileName: file.name }); });
    renderGallery();
});

document.getElementById('btn-paste').onclick = async () => {
    try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
            if (item.types.includes('image/png') || item.types.includes('image/jpeg')) {
                const blob = await item.getType(item.types[0]);
                const name = "pasted_" + Date.now() + ".png";
                const file = new File([blob], name, { type: blob.type });
                window.galleryState.push({ id: `temp-paste-${Date.now()}`, url: URL.createObjectURL(file), file: file, isNew: true, internalId: Math.random().toString(36), fileName: name });
            }
        }
        renderGallery();
    } catch (err) { alert("No se pudo pegar la imagen."); }
};

function renderGallery() {
    galleryContainer.innerHTML = '';
    window.galleryState.forEach((item, index) => {
        if(item.isDeleted) return;
        const div = document.createElement('div');
        div.className = 'gallery-preview-item'; div.draggable = true; div.dataset.internalId = item.internalId;
        div.innerHTML = `<div class="gallery-index-badge">${index + 1}</div><img src="${item.url}"><div class="gallery-filename">${item.fileName}</div><button class="btn-remove-img" onclick="removerItemGaleria(${index})">✕</button>`;
        div.addEventListener('dragstart', () => div.classList.add('dragging'));
        div.addEventListener('dragend', () => { div.classList.remove('dragging'); actualizarOrdenLogico(); });
        galleryContainer.appendChild(div);
    });
}

function actualizarOrdenLogico() {
    const newOrder = [];
    const domItems = galleryContainer.querySelectorAll('.gallery-preview-item');
    domItems.forEach(node => {
        const intId = node.dataset.internalId;
        const item = window.galleryState.find(x => x.internalId === intId);
        if(item) newOrder.push(item);
    });
    window.galleryState.forEach(x => { if(x.isDeleted) newOrder.push(x); });
    window.galleryState = newOrder;
    renderGallery();
}

function getDragAfterElement(container, x, y) {
    const draggableElements = [...container.querySelectorAll('.gallery-preview-item:not(.dragging)')];
    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offsetX = x - (box.left + box.width / 2);
        const offsetY = y - (box.top + box.height / 2);
        const dist = (offsetX * offsetX) + (offsetY * offsetY);
        if (dist < closest.dist) return { dist: dist, element: child }; else return closest;
    }, { dist: Number.POSITIVE_INFINITY }).element;
}

window.removerItemGaleria = (index) => {
    if(!confirm("¿Quitar imagen?")) return;
    const visualItems = window.galleryState.filter(x => !x.isDeleted);
    const itemToRemove = visualItems[index];
    if (itemToRemove) {
        if(itemToRemove.isNew) window.galleryState = window.galleryState.filter(x => x !== itemToRemove);
        else itemToRemove.isDeleted = true;
    }
    renderGallery();
};

document.getElementById('btn-cancelar').onclick = () => document.getElementById('modal-form').style.display = 'none';

document.getElementById('btn-guardar-db').onclick = async () => {
    const btn = document.getElementById('btn-guardar-db');
    const modalContent = document.querySelector('#modal-form .form-content');
    
    btn.disabled = true;
    btn.innerText = "⏳ Guardando...";
    btn.style.opacity = '0.7';
    btn.style.cursor = 'not-allowed';
    
    if (modalContent) {
        modalContent.style.pointerEvents = 'none';
        modalContent.style.opacity = '0.8';
    }

    try {
        const titulo = document.getElementById('inp-titulo').value;
        const fecha = document.getElementById('inp-fecha').value;
        if(!titulo || !fecha) throw new Error("Faltan campos obligatorios");
        
        let recordId = window.idEditando;
        const payload = { title: titulo, date: fecha };
        
        if (recordId) {
            const { data, error } = await sb.from('incidents').update(payload).eq('id', recordId).select('id');
            if (error) throw error;
            if (!data || data.length === 0) throw new Error("La base no dejó guardar el cambio.");
        } else {
            const { data, error } = await sb.from('incidents').insert({ ...payload, tipo: 'Capacitación' }).select().single();
            if(error) throw error;
            recordId = data.id;
        }
        
        for (const item of window.galleryState) {
            if (item.isNew && !item.isDeleted) {
                const ext = item.file.name.split('.').pop() || 'jpg';
                const fileName = `gallery/${recordId}/${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${ext}`;
                const { error: upErr } = await sb.storage.from('incident-images').upload(fileName, item.file);
                if (upErr) throw upErr;
                const { data: urlData } = sb.storage.from('incident-images').getPublicUrl(fileName);
                item.url = urlData.publicUrl;
                item.isNew = false;
            }
        }
        
        await sb.from('incident_gallery').delete().eq('incident_id', recordId);
        const inserts = [];
        let firstImageUrl = null;
        window.galleryState.forEach((item, index) => {
            if (!item.isDeleted) {
                inserts.push({ incident_id: recordId, image_url: item.url, position: index });
                if (!firstImageUrl) firstImageUrl = item.url;
            }
        });
        
        if (inserts.length > 0) await sb.from('incident_gallery').insert(inserts);
        
        await sb.from('incidents').update({ image_url: firstImageUrl }).eq('id', recordId);
        
        if(window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        
        alert("Guardado correctamente");
        document.getElementById('modal-form').style.display = 'none';
        window.recargarListadoCompleto();
        
    } catch (e) {
        alert("Error: " + e.message);
    } finally {
        btn.disabled = false;
        btn.innerText = "Guardar";
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
        if (modalContent) { modalContent.style.pointerEvents = 'auto'; modalContent.style.opacity = '1'; }
    }
};

window.editar = (id) => { window.idEditando = id; window.abrirModal(); };

// =========================================================
// --- ELIMINAR UN REGISTRO POR COMPLETO ---
// =========================================================
// Un registro (incidente, difusión o capacitación) deja tres cosas: su fila,
// las filas de sus firmas y de su galería, y los archivos de esas firmas y
// fotos en Storage. El espacio está en lo último —una imagen por firma, unos
// 450 por registro—, así que borrar sólo la fila no libera casi nada y deja
// los archivos sin dueño. Esto lo borra todo, y lo usan el bote de basura de
// la tarjeta y el asistente: dos maneras de borrar acabarían borrando cosas
// distintas.

window.BUCKET_FIRMAS_INCIDENTES = 'signatures';
window.BUCKET_IMAGENES_INCIDENTES = 'incident-images';

// Todas las filas de una consulta, de mil en mil: un registro con 455 firmas
// cabe en una página, pero el tope de PostgREST corta en silencio.
window.todasLasFilas = async (armar) => {
    const filas = [];
    for (let desde = 0; ; desde += 1000) {
        const { data, error } = await armar().range(desde, desde + 999);
        if (error) throw error;
        filas.push(...(data || []));
        if (!data || data.length < 1000) return filas;
    }
};

// Lo que hay en una carpeta de un bucket, paginando. Un bucket que la
// política no deja listar devuelve vacío sin error —pasa con el de firmas—,
// así que esto sólo suma a las rutas que dicen las filas, nunca las sustituye.
window.archivosDeCarpeta = async (bucket, carpeta) => {
    const rutas = [];
    try {
        for (let desde = 0; ; desde += 1000) {
            const { data, error } = await sb.storage.from(bucket).list(carpeta, { limit: 1000, offset: desde });
            if (error || !data || !data.length) break;
            data.forEach(o => { if (o.id && o.name !== '.emptyFolderPlaceholder') rutas.push(`${carpeta}/${o.name}`); });
            if (data.length < 1000) break;
        }
    } catch (e) { /* sin listado, valen las filas */ }
    return rutas;
};

// La ruta dentro del bucket de una url pública; '' si es de otro bucket.
window.rutaDeArchivoIncidente = (url, bucket) => {
    if (window.rutaDeUrlDeBucket) return window.rutaDeUrlDeBucket(url, bucket);
    const texto = String(url || '');
    const marca = `/${bucket}/`;
    const corte = texto.indexOf(marca);
    if (corte < 0) return '';
    let ruta = texto.slice(corte + marca.length).split('?')[0].split('#')[0];
    try { ruta = decodeURIComponent(ruta); } catch (e) { /* tal cual */ }
    return ruta;
};

// ¿Deja Storage borrar en este bucket? Se prueba con un archivo de un byte
// que se sube y se borra: una política que no deje borrar no da error, sólo
// devuelve una lista vacía, y eso no se puede saber de otra manera. true,
// false, o null si ni siquiera se pudo subir (entonces no se sabe y se
// sigue: lo que no se borre se dirá al final). Una vez por bucket y sesión.
window.permisoDeBorradoStorage = {};
window.storageDejaBorrar = async (bucket) => {
    if (bucket in window.permisoDeBorradoStorage) return window.permisoDeBorradoStorage[bucket];
    let deja = null;
    try {
        const ruta = `_sonda/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: errSubir } = await sb.storage.from(bucket).upload(ruta, new Blob(['x'], { type: 'image/jpeg' }), { contentType: 'image/jpeg' });
        if (!errSubir) {
            const { data } = await sb.storage.from(bucket).remove([ruta]);
            deja = (data || []).length > 0;
        }
    } catch (e) { deja = null; }
    if (deja !== null) window.permisoDeBorradoStorage[bucket] = deja;
    return deja;
};

// Cuánto se lleva un registro, sin traerse ninguna fila: lo que se enseña en
// la confirmación.
window.resumenDeBorradoIncidente = async (ids) => {
    const lista = (Array.isArray(ids) ? ids : [ids]).filter(v => v != null);
    const contar = async (consulta) => { try { const { count, error } = await consulta; return error ? null : (count || 0); } catch (e) { return null; } };
    const [firmas, fotos, vinculados] = await Promise.all([
        contar(sb.from('incident_signatures').select('id', { count: 'exact', head: true }).in('incident_id', lista)),
        contar(sb.from('incident_gallery').select('id', { count: 'exact', head: true }).in('incident_id', lista)),
        contar(sb.from('incidents').select('id', { count: 'exact', head: true }).in('linked_incident_id', lista)
            .not('id', 'in', `(${lista.join(',')})`))
    ]);
    return { firmas, fotos, vinculados };
};

// El texto de esa confirmación, el mismo en la tarjeta y en el asistente.
window.textoDeBorradoIncidente = (r) => {
    const n = (v, uno, varios) => v == null ? `${varios} sin contar` : `${v} ${v === 1 ? uno : varios}`;
    const partes = [n(r.firmas, 'firma de enterado', 'firmas de enterado'), n(r.fotos, 'foto', 'fotos')];
    let texto = `Se borran ${partes.join(' y ')}, con sus archivos. Sin vuelta atrás.`;
    if (r.vinculados) texto += ` ${r.vinculados === 1 ? 'Un registro vinculado se queda' : `${r.vinculados} registros vinculados se quedan`} sin vínculo (no se borra${r.vinculados === 1 ? '' : 'n'}).`;
    return texto;
};

// Borra un registro y todo lo suyo. Nunca lanza: devuelve lo que de verdad
// pasó, que es lo que se le dice a quien lo pidió.
//
// El orden es el de lo que no tiene vuelta atrás: primero se reúnen las
// rutas (de las filas, que el bucket de firmas no se deja listar), después se
// borra la fila —si la base se niega, no se ha perdido nada— y sólo entonces
// los archivos. Y sólo los de SU carpeta: una difusión sin fotos propias
// guarda en `image_url` la primera foto del registro al que está vinculada,
// y borrarla dejaría a aquél sin foto.
//
// Con `{ conservarRutas: Set }` —lo que pide la migración a encuesta— se quedan
// los archivos de firma de esas rutas: las respuestas de la encuesta nueva los
// nombran. Los demás —la gente que ya no está y las firmas repetidas— se
// borran. Y no se prueba antes el permiso de Storage: lo probó la previa de la
// migración, y a esas alturas la encuesta ya existe.
// `{ conservarFirmas: true }` conserva todas.
window.eliminarIncidenteCompleto = async (id, avisar, opciones = {}) => {
    const decir = (t) => { try { if (avisar) avisar(t); } catch (e) { /* sólo informa */ } };
    const r = { ok: false, id, firmasBorradas: 0, fotosBorradas: 0, archivosBorrados: 0,
        archivosPedidos: 0, archivosPendientes: [], vinculadosDesligados: 0, avisos: [] };
    const bF = window.BUCKET_FIRMAS_INCIDENTES, bI = window.BUCKET_IMAGENES_INCIDENTES;
    const carpetaFirmas = `signatures/${id}/`, carpetaFotos = `gallery/${id}/`;
    // Las fotos de los registros más viejos no están en su carpeta sino sueltas
    // en `migrated/`, con el id del registro al principio del nombre.
    const fotoSuelta = `migrated/${id}_`;
    const esFotoSuya = (p) => p.startsWith(carpetaFotos) || p.startsWith(fotoSuelta);

    try {
        decir('Buscando sus archivos…');
        const { data: inc, error: errInc } = await sb.from('incidents').select('id, title, tipo, image_url').eq('id', id).maybeSingle();
        if (errInc) throw errInc;
        if (!inc) { r.error = 'Ese registro ya no existe.'; return r; }
        r.titulo = inc.title; r.tipo = inc.tipo || 'Incidente';

        const firmas = await window.todasLasFilas(() => sb.from('incident_signatures').select('id, signature_data').eq('incident_id', id).order('id'));
        const fotos = await window.todasLasFilas(() => sb.from('incident_gallery').select('id, image_url').eq('incident_id', id).order('id'));

        const rutasFirmas = new Set(), rutasFotos = new Set();
        firmas.forEach(f => { const p = window.rutaDeArchivoIncidente(f.signature_data, bF); if (p.startsWith(carpetaFirmas)) rutasFirmas.add(p); });
        fotos.forEach(f => { const p = window.rutaDeArchivoIncidente(f.image_url, bI); if (esFotoSuya(p)) rutasFotos.add(p); });
        const portada = window.rutaDeArchivoIncidente(inc.image_url, bI);
        if (esFotoSuya(portada)) rutasFotos.add(portada);
        // Lo que se dejó atrás antes —una firma borrada de una en una se lleva
        // la fila y no el archivo— sólo se encuentra listando la carpeta.
        (await window.archivosDeCarpeta(bF, carpetaFirmas.slice(0, -1))).forEach(p => rutasFirmas.add(p));
        (await window.archivosDeCarpeta(bI, carpetaFotos.slice(0, -1))).forEach(p => rutasFotos.add(p));

        // Antes de tocar la fila, que Storage deje borrar: después ya no habría
        // de dónde sacar las rutas para reintentarlo, y el registro se iría
        // dejando sus archivos ocupando sitio para siempre.
        const migrando = !!(opciones.conservarFirmas || opciones.conservarRutas);
        if (opciones.conservarFirmas) rutasFirmas.clear();
        if (opciones.conservarRutas) opciones.conservarRutas.forEach(p => rutasFirmas.delete(p));
        for (const [bucket, rutas] of (migrando ? [] : [[bF, rutasFirmas], [bI, rutasFotos]])) {
            if (rutas.size && await window.storageDejaBorrar(bucket) === false) {
                r.error = `No se borró nada: Storage no deja borrar archivos del bucket «${bucket}», así que el registro se iría y sus archivos seguirían ocupando sitio. Falta darle el permiso de borrado.`;
                r.sinPermiso = bucket;
                return r;
            }
        }

        // La fila. Si las firmas o la galería la tienen declarada sin borrado en
        // cascada, la base responde 23503: se quita lo que la sujeta y se
        // reintenta una vez.
        decir('Borrando el registro…');
        const borrarFila = () => sb.from('incidents').delete().eq('id', id).select('id');
        let { data: borrada, error: errBorrar } = await borrarFila();
        if (errBorrar && errBorrar.code === '23503') {
            const { data: desligados } = await sb.from('incidents').update({ linked_incident_id: null }).eq('linked_incident_id', id).select('id');
            r.vinculadosDesligados += (desligados || []).length;
            await sb.from('incident_signatures').delete().eq('incident_id', id);
            await sb.from('incident_gallery').delete().eq('incident_id', id);
            ({ data: borrada, error: errBorrar } = await borrarFila());
        }
        if (errBorrar) { r.error = 'La base no dejó borrarlo: ' + errBorrar.message; return r; }
        if (!borrada || !borrada.length) { r.error = 'La base no dejó borrarlo (una política de seguridad lo impide). No se borró nada.'; return r; }
        r.ok = true;

        // Lo que colgaba de ella. Con borrado en cascada ya no queda nada y
        // esto no toca ninguna fila; sin él, son las que se quedarían huérfanas.
        const quedan = async (tabla, campo) => {
            const { data, error } = await sb.from(tabla).delete().eq(campo, id).select('id');
            if (error) r.avisos.push(`No se pudieron borrar sus filas de ${tabla}: ${error.message}`);
            return (data || []).length;
        };
        const sueltasFirmas = await quedan('incident_signatures', 'incident_id');
        const sueltasFotos = await quedan('incident_gallery', 'incident_id');
        r.firmasBorradas = Math.max(firmas.length, sueltasFirmas);
        r.fotosBorradas = Math.max(fotos.length, sueltasFotos);

        // Los que estaban vinculados a él se quedan, sin el vínculo, y sin la
        // foto que tomaban prestada de su carpeta.
        const { data: vinc } = await sb.from('incidents').select('id, image_url').eq('linked_incident_id', id);
        for (const v of (vinc || [])) {
            const cambios = { linked_incident_id: null };
            if (esFotoSuya(window.rutaDeArchivoIncidente(v.image_url, bI))) cambios.image_url = null;
            const { data } = await sb.from('incidents').update(cambios).eq('id', v.id).select('id');
            r.vinculadosDesligados += (data || []).length;
        }
        // Y los que ya no lo apuntan pero siguen con su foto (la base pudo
        // poner el vínculo a null por su cuenta).
        for (const inicio of [carpetaFotos, fotoSuelta]) {
            await sb.from('incidents').update({ image_url: null }).like('image_url', `%/${bI}/${inicio}%`);
        }

        // Los archivos, de cien en cien, contando lo que de verdad se fue: una
        // política que no deje borrar no da error, sólo devuelve una lista vacía.
        const quitar = async (bucket, rutas) => {
            const lista = [...rutas];
            const antes = r.archivosBorrados;
            r.archivosPedidos += lista.length;
            for (let i = 0; i < lista.length; i += 100) {
                decir(`Borrando archivos… ${Math.min(i + 100, lista.length)} de ${lista.length}`);
                const tanda = lista.slice(i, i + 100);
                try {
                    const { data, error } = await sb.storage.from(bucket).remove(tanda);
                    const idos = new Set((data || []).map(o => o.name));
                    r.archivosBorrados += idos.size;
                    tanda.filter(p => !idos.has(p)).forEach(p => r.archivosPendientes.push({ bucket, ruta: p, motivo: error ? error.message : null }));
                } catch (e) {
                    tanda.forEach(p => r.archivosPendientes.push({ bucket, ruta: p, motivo: e.message }));
                }
            }
            return r.archivosBorrados - antes;
        };
        r.archivosFirmasPedidos = rutasFirmas.size;
        r.archivosFirmasBorrados = await quitar(bF, rutasFirmas);
        await quitar(bI, rutasFotos);
        if (r.archivosPendientes.length) {
            const porBucket = {};
            r.archivosPendientes.forEach(p => { porBucket[p.bucket] = (porBucket[p.bucket] || 0) + 1; });
            Object.entries(porBucket).forEach(([b, n]) =>
                r.avisos.push(`Storage no dejó borrar ${n} ${n === 1 ? 'archivo' : 'archivos'} del bucket «${b}»: le falta el permiso de borrado.`));
        }
    } catch (e) {
        r.error = (r.ok ? 'El registro se borró, pero falló la limpieza: ' : 'No se borró: ') + (e.message || e);
    }
    if (r.ok && window.invalidarCacheDashboard) window.invalidarCacheDashboard();
    return r;
};

// Lo que se le dice a quien lo pidió, en una frase.
window.textoDeIncidenteEliminado = (r) => {
    if (!r.ok) return r.error || 'No se borró.';
    let t = `Se borró «${r.titulo}» con ${r.firmasBorradas} ${r.firmasBorradas === 1 ? 'firma' : 'firmas'} y ${r.fotosBorradas} ${r.fotosBorradas === 1 ? 'foto' : 'fotos'}; `
        + `${r.archivosBorrados} de ${r.archivosPedidos} archivos liberados.`;
    if (r.vinculadosDesligados) t += ` ${r.vinculadosDesligados} vinculado${r.vinculadosDesligados === 1 ? '' : 's'} quedó sin vínculo.`;
    if (r.avisos.length) t += ' ' + r.avisos.join(' ');
    if (r.error) t += ' ' + r.error;
    return t;
};

window.borrar = async (id) => {
    const inc = (window.incidentCache || {})[id] || {};
    const resumen = await window.resumenDeBorradoIncidente(id);
    const nombre = inc.title ? `«${inc.title}»` : 'este registro';
    if (!confirm(`¿Eliminar ${nombre} por completo?\n\n${window.textoDeBorradoIncidente(resumen)}`)) return;

    const card = document.getElementById(`card-${id}`);
    if (card) { card.style.opacity = '0.5'; card.style.pointerEvents = 'none'; }
    const loading = document.getElementById('loading-indicator');
    const avisar = (t) => { if (loading) { loading.innerText = t; loading.style.display = 'block'; } };
    avisar('Borrando registro y archivos...');

    const r = await window.eliminarIncidenteCompleto(id, avisar);
    if (loading) { loading.style.display = 'none'; loading.innerText = 'Buscando datos...'; }
    alert(window.textoDeIncidenteEliminado(r));
    if (r.ok) window.recargarListadoCompleto();
    else if (card) { card.style.opacity = '1'; card.style.pointerEvents = 'auto'; }
};

// =========================================================
// --- MIGRAR UN REGISTRO A ENCUESTA ---
// =========================================================
// Los incidentes, difusiones y capacitaciones ya se cargan como encuestas de
// firma en una clasificación propia. Migrar uno viejo es dejarlo como si se
// hubiera cargado así desde el principio:
//
// - una encuesta nueva, copiada de otra de esa clasificación (el «modelo»):
//   a quién va dirigida, sus revisores y sus opciones; de «única vez», con el
//   nombre y la fecha del registro, y su pregunta de firma;
// - sus fotos, como el material de la encuesta: cada una pasa por el mismo
//   encogido que lo que se sube a mano, con su portada y su miniatura;
// - cada firma, como una respuesta ya revisada de esa persona, con su fecha y
//   su misma imagen —el archivo no se mueve: la respuesta lo nombra—;
// - y el registro viejo, fuera del listado: se elimina, conservando los
//   archivos de las firmas.
//
// Todo o nada: si algo falla antes de quitar el registro viejo, se deshace lo
// que se creó y el registro se queda como estaba.

// La encuesta más reciente de una clasificación, que sirve de modelo.
window.modeloDeClasificacion = async (clasificacion, modeloId) => {
    if (modeloId) {
        const { data, error } = await sb.from('evaluations').select('*').eq('id', modeloId).maybeSingle();
        if (error) throw error;
        return data;
    }
    const norma = window.normalizarClasificacion || ((t) => String(t || '').trim().toLowerCase());
    const campos = 'id, title, category, created_at';
    const { data, error } = await sb.from('evaluations').select(window.camposConVigencia ? await window.camposConVigencia(campos) : campos)
        .order('created_at', { ascending: false }).limit(2000);
    if (error) throw error;
    // Por su fecha y no por su alta: con los incidentes migrados en diciembre, la
    // última que se dio de alta era una de enero de 2025.
    const elegida = (data || []).filter(ev => norma(ev.category) === norma(clasificacion)).sort(window.porEncuestaMasReciente)[0];
    if (!elegida) return null;
    const { data: fila, error: err2 } = await sb.from('evaluations').select('*').eq('id', elegida.id).maybeSingle();
    if (err2) throw err2;
    return fila;
};

// Lo que no se copia del modelo: lo que es de aquella encuesta y no de la forma
// de las de su clasificación. Los enlaces son el reporte de aquel incidente: el
// primero que se migró salió con el documento de otro.
window.COLUMNAS_QUE_NO_SE_COPIAN = ['id', 'created_at', 'relaunched_at', 'assigned_by', 'vigente_desde', 'destacado', 'enlaces'];

// Todo lo que dice la tarjeta, sin escribir nada. Lanza si no se puede migrar.
window.previaDeMigracion = async (id, clasificacion, modeloId) => {
    const { data: inc, error } = await sb.from('incidents').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!inc) throw new Error(`No hay ningún registro de incidentes con el id ${id}.`);

    const modelo = await window.modeloDeClasificacion(clasificacion, modeloId);
    if (!modelo) throw new Error(`No hay ninguna encuesta en «${clasificacion}» que sirva de modelo. Elige una clasificación que ya tenga encuestas.`);

    // La pregunta de firma del modelo, con su texto; sin ninguna, una de siempre.
    const { data: preguntas } = await sb.from('evaluation_questions').select('*')
        .eq('evaluation_id', modelo.id).order('order_index', { ascending: true });
    const deFirma = (preguntas || []).find(q => window.esPreguntaDeFirma ? window.esPreguntaDeFirma(q) : q.question_type === 'signature');
    const pregunta = {};
    if (deFirma) Object.entries(deFirma).forEach(([k, v]) => { if (!['id', 'evaluation_id', 'created_at'].includes(k)) pregunta[k] = v; });
    else Object.assign(pregunta, { question_text: 'Firmo de enterado', question_type: window.TIPO_PREGUNTA_FIRMA || 'signature' });
    pregunta.order_index = 0;

    // Una respuesta por persona —la primera vez que firmó—, y sólo de quien
    // sigue en la organización: la firma de alguien dado de baja, o que ya no
    // está en la plantilla, no pasa a la encuesta y se elimina con el registro.
    // Hace falta la plantilla para saberlo; sin ella no se migra, que se
    // borrarían firmas de gente que sí está.
    if (!(window.todosLosEmpleadosData || []).length && window.cargarDatosEmpleados) {
        try { await window.cargarDatosEmpleados(); } catch (e) { /* se comprueba abajo */ }
    }
    const plantilla = window.todosLosEmpleadosData || [];
    if (!plantilla.length) throw new Error('No se pudo cargar la plantilla, y sin ella no se sabe qué firmas son de gente que sigue en la organización. Inténtalo de nuevo.');
    const fichaDe = new Map(plantilla.map(e => [String(e.id), e]));
    const sigue = (e) => window.empleadoActivo ? window.empleadoActivo(e) : (e.isActive !== false && e.is_active !== false);

    const firmas = await window.todasLasFilas(() => sb.from('incident_signatures')
        .select('employee_id, signature_data, created_at').eq('incident_id', id).order('created_at', { ascending: true }));
    const porPersona = new Map();
    firmas.forEach(f => { const k = String(f.employee_id); if (f.employee_id != null && !porPersona.has(k)) porPersona.set(k, f); });
    const firmantes = [], descartados = [];
    let bajas = 0, fuera = 0;
    porPersona.forEach((f, k) => {
        const emp = fichaDe.get(k);
        if (emp && sigue(emp)) firmantes.push(f);
        else { descartados.push(f); if (emp) bajas++; else fuera++; }
    });
    const quedan = new Set(firmantes.map(f => String(f.employee_id)));

    // Los archivos que se quedan son los de esas firmas; los demás de su
    // carpeta —los de la gente que ya no está y las firmas repetidas— se borran.
    // Antes de crear nada, que Storage deje borrarlos: si no, se quedarían
    // ocupando sitio sin ninguna fila que dijera dónde están.
    const bF = window.BUCKET_FIRMAS_INCIDENTES, carpeta = `signatures/${id}/`;
    const rutasConservar = new Set();
    firmantes.forEach(f => { const p = window.rutaDeArchivoIncidente(f.signature_data, bF); if (p) rutasConservar.add(p); });
    const porBorrar = firmas.filter(f => {
        const p = window.rutaDeArchivoIncidente(f.signature_data, bF);
        return p.startsWith(carpeta) && !rutasConservar.has(p);
    }).length;
    if (porBorrar && await window.storageDejaBorrar(bF) === false) {
        throw new Error(`No se migró: hay ${porBorrar} ${porBorrar === 1 ? 'firma' : 'firmas'} de gente que ya no está o repetidas que habría que borrar, y Storage no deja borrar archivos del bucket «${bF}». Falta darle el permiso de borrado.`);
    }

    // Las fotos: las suyas y, en una difusión sin fotos propias, las del
    // registro al que está vinculada, que es lo que se enseñaba.
    let fotos = await window.todasLasFilas(() => sb.from('incident_gallery').select('image_url, position')
        .eq('incident_id', id).order('position', { ascending: true }).order('id', { ascending: true }));
    if (!fotos.length && inc.linked_incident_id) {
        fotos = await window.todasLasFilas(() => sb.from('incident_gallery').select('image_url, position')
            .eq('incident_id', inc.linked_incident_id).order('position', { ascending: true }).order('id', { ascending: true }));
    }
    if (!fotos.length && inc.image_url) fotos = [{ image_url: inc.image_url }];
    const urls = fotos.map(f => f.image_url).filter(Boolean);

    const fecha = window.fechaDeRegistro ? window.fechaDeRegistro(inc.date) : new Date(inc.date + 'T00:00:00');
    const fechaValida = !!fecha && typeof fecha.getTime === 'function' && !isNaN(fecha.getTime());
    const tipo = inc.tipo || 'Incidente';
    const titulo = window.tituloDeCopia ? window.tituloDeCopia(inc.title, fechaValida ? fecha : new Date()) : inc.title;

    const fila = {};
    Object.entries(modelo).forEach(([k, v]) => { if (!window.COLUMNAS_QUE_NO_SE_COPIAN.includes(k)) fila[k] = v; });
    fila.title = titulo;
    fila.frequency = 'once';
    fila.active = true;
    // El grado ya empieza por «Incidente»: no se dice dos veces.
    const grado = String(inc.grado || '').trim();
    const detalle = [grado.startsWith(tipo) ? '' : tipo, grado, inc.origen].filter(t => t && String(t).trim()).join(' · ');
    fila.description = [detalle, 'Migrado del registro de incidentes.'].filter(Boolean).join('\n');
    if (fechaValida && window.hayColumnaVigencia && await window.hayColumnaVigencia()) fila.vigente_desde = fecha.toISOString();

    // A quién le va a tocar, con la regla de siempre.
    let padron = null, pendientes = null;
    if ((window.todosLosEmpleadosData || []).length && window.padronDeLaEncuesta) {
        const gente = window.padronDeLaEncuesta({ ...fila, id: '__previa_migracion' });
        padron = gente.length;
        pendientes = gente.filter(e => !quedan.has(String(e.id))).length;
    }

    // Los que están vinculados a éste se quedan sin vínculo, y una difusión sin
    // fotos propias se queda además sin las que tomaba prestadas: se dice antes.
    const { count: vinculados } = await sb.from('incidents').select('id', { count: 'exact', head: true }).eq('linked_incident_id', id);

    return { inc, tipo, modelo, pregunta, firmantes, descartados, bajas, fuera, rutasConservar, firmasPorBorrar: porBorrar,
        urls, fila, titulo, fecha: fechaValida ? fecha : null, padron, pendientes, vinculados: vinculados || 0 };
};

// Unas fotos como un documento de material de una encuesta: cada una pasa por el
// encogido de siempre y al final van su miniatura y sus fichas. `traer` son
// funciones que devuelven el blob, para bajarlas de una en una. Lo que sube se
// apunta en `subidos`, que es lo que hay que borrar si algo falla. Lanza.
window.subirFotosComoMaterial = async (evaluationId, nombre, traer, subidos, avisar) => {
    const user = JSON.parse(localStorage.getItem('usuarioLogueado') || 'null');
    const carpeta = window.carpetaDeMaterial(evaluationId, nombre);
    const fichas = [];
    let primera = null;
    for (let i = 0; i < traer.length; i++) {
        if (avisar) avisar(i + 1, traer.length);
        const crudo = await traer[i]();
        const [pagina] = await window.paginasDeArchivo(new File([crudo], `foto-${i + 1}.jpg`, { type: crudo.type || 'image/jpeg' }));
        if (!primera) primera = pagina;
        const { archivo, url } = await window.subirPaginaMaterial(pagina, window.rutaDePagina(carpeta, i, pagina.extensionSugerida));
        subidos.push(archivo);
        fichas.push({ evaluation_id: evaluationId, nombre, archivo, url,
            tipo: pagina.type || 'image/webp', bytes: pagina.size, subido_por: user ? String(user.id) : null });
    }
    if (primera && window.subirMiniaturaMaterial) {
        await window.subirMiniaturaMaterial(primera, carpeta);
        if (window.rutaDeMiniatura) subidos.push(window.rutaDeMiniatura(carpeta));
    }
    const { data, error } = await sb.from('materiales_encuesta').insert(fichas).select('id');
    if (error) throw new Error('La base no aceptó el material: ' + error.message);
    if ((data || []).length !== fichas.length) throw new Error('La base no guardó las fichas del material: una política de seguridad lo impide.');
    return fichas.length;
};

// `sinRefrescar`: quien migra varios seguidos rehace las pantallas una sola vez,
// al terminar el último.
window.migrarIncidenteAEncuesta = async (previa, avisar, { sinRefrescar } = {}) => {
    const decir = (t) => { try { if (avisar) avisar(t); } catch (e) { /* sólo informa */ } };
    const r = { ok: false, titulo: previa.titulo, respuestas: 0, fotos: 0, avisos: [] };
    const creado = { evId: null, archivos: [] };

    try {
        decir('Creando la encuesta…');
        const { data: ev, error: errEv } = await sb.from('evaluations').insert(previa.fila).select('id').single();
        if (errEv) throw new Error('La base no aceptó la encuesta: ' + errEv.message);
        creado.evId = ev.id;

        const { data: q, error: errQ } = await sb.from('evaluation_questions')
            .insert({ ...previa.pregunta, evaluation_id: ev.id }).select('id').single();
        if (errQ) throw new Error('La base no aceptó la pregunta de firma: ' + errQ.message);

        // El material: cada foto se baja, se encoge como lo subido a mano y se
        // sube a la carpeta del documento.
        if (previa.urls.length) {
            r.fotos = await window.subirFotosComoMaterial(ev.id, previa.titulo, previa.urls.map((u, i) => async () => {
                const resp = await fetch(u, { cache: 'no-store' });
                if (!resp.ok) throw new Error(`No se pudo bajar la foto ${i + 1} (${resp.status}).`);
                return resp.blob();
            }), creado.archivos, (i, n) => decir(`Pasando las fotos al material… ${i} de ${n}`));
        }

        // Cada firma, una respuesta ya revisada: la firma deja constancia y no
        // se califica, así que no hay nada que revisar.
        const fichaDe = new Map((window.todosLosEmpleadosData || []).map(e => [String(e.id), e]));
        const filas = previa.firmantes.map(f => {
            const emp = fichaDe.get(String(f.employee_id));
            let area = emp && window.areaDeEmpleado ? window.areaDeEmpleado(emp) : null;
            if (area === 'Sin Área') area = null;
            return { evaluation_id: ev.id, employee_id: String(f.employee_id), employee_area: area,
                answers_json: { [q.id]: f.signature_data }, grades_json: {},
                review_status: 'Revisado', submitted_at: f.created_at || (previa.fecha || new Date()).toISOString() };
        });
        for (let i = 0; i < filas.length; i += 200) {
            decir(`Pasando las firmas… ${Math.min(i + 200, filas.length)} de ${filas.length}`);
            const tanda = filas.slice(i, i + 200);
            const { data, error } = await sb.from('evaluation_responses').insert(tanda).select('id');
            if (error) throw new Error('La base no aceptó las firmas: ' + error.message);
            if ((data || []).length !== tanda.length) throw new Error('La base guardó menos firmas de las enviadas: una política de seguridad lo impide.');
            r.respuestas += data.length;
        }

        // Y el registro viejo, fuera: sus fotos ya están en el material y sus
        // firmas en las respuestas, que siguen nombrando los mismos archivos.
        decir('Quitando el registro viejo…');
        const borrado = await window.eliminarIncidenteCompleto(previa.inc.id, decir, { conservarRutas: previa.rutasConservar || new Set() });
        if (!borrado.ok) throw new Error('No se pudo quitar el registro viejo: ' + (borrado.error || 'la base no lo dejó') + '.');
        r.avisos.push(...(borrado.avisos || []));
        r.descartadas = (previa.descartados || []).length;
        r.archivosFirmasBorrados = borrado.archivosFirmasBorrados || 0;
        r.vinculadosDesligados = borrado.vinculadosDesligados || 0;
        r.ok = true;
        r.evaluationId = ev.id;
    } catch (e) {
        r.error = e.message || String(e);
        // Se deshace lo creado, de lo que cuelga a lo que sostiene.
        if (creado.evId) {
            decir('Deshaciendo…');
            try {
                await sb.from('evaluation_responses').delete().eq('evaluation_id', creado.evId);
                await sb.from('materiales_encuesta').delete().eq('evaluation_id', creado.evId);
                if (creado.archivos.length) await sb.storage.from(window.BUCKET_MATERIALES).remove(creado.archivos);
                await sb.from('evaluation_questions').delete().eq('evaluation_id', creado.evId);
                const { data } = await sb.from('evaluations').delete().eq('id', creado.evId).select('id');
                if (!data || !data.length) r.avisos.push(`La encuesta a medio crear (id ${creado.evId}) no se pudo borrar: hay que quitarla a mano.`);
            } catch (e2) {
                r.avisos.push(`La encuesta a medio crear (id ${creado.evId}) no se pudo borrar del todo: ${e2.message || e2}.`);
            }
        }
    }

    if (r.ok && !sinRefrescar) {
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.evalCache = null;
        if (window.refrescarTarjetaDeEncuestas) window.refrescarTarjetaDeEncuestas();
        const lista = document.getElementById('container-incidentes');
        if (lista && lista.offsetParent !== null && window.recargarListadoCompleto) window.recargarListadoCompleto();
    }
    return r;
};

window.textoDeMigracion = (r) => {
    if (!r.ok) {
        const motivo = /[.!?]$/.test(r.error || '') ? r.error : `${r.error}.`;
        return `No se migró: ${motivo}${r.avisos.length ? ' ' + r.avisos.join(' ') : ''} El registro sigue como estaba.`;
    }
    let t = `«${r.titulo}» ya es una encuesta: ${r.respuestas} ${r.respuestas === 1 ? 'firma' : 'firmas'} y ${r.fotos} ${r.fotos === 1 ? 'foto' : 'fotos'}. Ya no sale en el listado de incidentes.`;
    if (r.descartadas) t += ` Se eliminaron ${r.descartadas} ${r.descartadas === 1 ? 'firma' : 'firmas'} de gente que ya no está en la organización.`;
    if (r.vinculadosDesligados) t += ` ${r.vinculadosDesligados} registro${r.vinculadosDesligados === 1 ? '' : 's'} vinculado${r.vinculadosDesligados === 1 ? '' : 's'} quedó sin vínculo.`;
    if (r.avisos.length) t += ' ' + r.avisos.join(' ');
    return t;
};

window.abrirVisor = async (incidentId) => {
    const modal = document.getElementById('modal-visor');
    const content = document.getElementById('visor-content');
    if (window.reiniciarZoomVisor) window.reiniciarZoomVisor();
    modal.style.display = 'block';
    content.innerHTML = '<div style="color:white; margin-top:50px; text-align:center;">Cargando...</div>';
    const { data: images } = await sb.from('incident_gallery').select('*').eq('incident_id', incidentId).order('position', { ascending: true }).order('id', { ascending: true });
    content.innerHTML = '';
    let imagesToShow = images || [];
    if(imagesToShow.length === 0) {
        const inc = window.incidentCache[incidentId];
        if (imagesToShow.length === 0) {
            if(inc && inc.image_url) imagesToShow = [{ image_url: inc.image_url }];
            else { content.innerHTML = '<div style="color:white; margin-top:50px; text-align:center;">Sin imágenes adicionales</div>'; return; }
        }
    }
    imagesToShow.forEach(img => {
        const safeUrl = window.procesarUrlImagen ? window.procesarUrlImagen(img.image_url) : img.image_url;
        content.insertAdjacentHTML('beforeend', `<div class="visor-image-wrapper"><img src="${safeUrl}" class="visor-img-item"></div>`);
    });
};

// El visor de arriba busca las imágenes de un incidente; a veces la lista ya se
// tiene y no hay nada que consultar —las páginas del material de una encuesta,
// que se leen una debajo de otra como se lee un documento—.
window.abrirVisorImagenes = (urls) => {
    const modal = document.getElementById('modal-visor');
    const content = document.getElementById('visor-content');
    const lista = (Array.isArray(urls) ? urls : [urls]).filter(Boolean);
    if (!modal || !content || lista.length === 0) return;

    if (window.reiniciarZoomVisor) window.reiniciarZoomVisor();
    modal.style.display = 'block';
    // Una página puede venir como `{ url, papel: true }`: se enseña impresa sobre
    // una hoja carta, acostada si la imagen lo es (el anexo de «Mi carpeta»).
    content.innerHTML = lista.map(u => u.papel
        ? `<div class="visor-image-wrapper"><img src="${u.url}" class="visor-img-item visor-papel" loading="lazy" onload="this.classList.toggle('visor-papel--acostado', this.naturalWidth > this.naturalHeight)"></div>`
        : `<div class="visor-image-wrapper"><img src="${u}" class="visor-img-item" loading="lazy"></div>`
    ).join('');
    // Se entra por la primera página aunque se haya salido del visor a media
    // lectura la vez anterior.
    content.scrollTop = 0;
};

// Una sola, que es el caso de la foto del área de una evaluación.
window.abrirVisorImagen = (url) => window.abrirVisorImagenes([url]);

// ==========================================
// EL ZOOM DEL VISOR
// ==========================================
// El visor es lo único de esta aplicación que va a pantalla completa a
// propósito, y desde que el material de una encuesta son imágenes es donde se
// lee un documento: una diapositiva de 16:9 en un teléfono de 375 deja la letra
// del cuerpo en 6px, así que **sin zoom no se puede leer lo que se vino a
// leer**. Lo trae puesto, así que vale igual para las fotos de un incidente.
//
// No se delega en el zoom del navegador: `user-scalable=no` y la aplicación
// instalada en la pantalla de inicio lo dejan fuera, y aunque no lo hicieran,
// ampliar el documento entero movería también el botón de cerrar y el
// desplazamiento entre páginas.
//
//   - **Con dos dedos**, que es el gesto que espera el dedo en iOS.
//   - **Doble toque**, que amplía de golpe donde se tocó y vuelve al tamaño.
//   - **En un escritorio**, ctrl (o ⌘) con la rueda —que es también el pellizco
//     del trackpad—, doble click y arrastrar para moverse.
//
// Y sin ningún botón: hubo dos, de más y de menos, en la esquina de enfrente de
// la cruz, y encima de un documento son dos discos flotando sobre lo que se
// está leyendo para decir lo que los dedos ya saben hacer. El doble toque —y el
// doble click— llega a todo lo que llegaban ellos, incluido volver al tamaño.
//
// La rueda a secas se queda para pasar de página, que es de lo que vive un
// documento de veinte; con el zoom puesto pasa a mover la imagen, que ahí ya no
// hay páginas que recorrer.
window.MAX_ZOOM_VISOR = 6;
window.ZOOM_DE_UN_TOQUE = 2.5;

// La imagen ampliada y por dónde va. `img` es la que se está mirando: el zoom
// es de una página y no del visor entero, y cambiar de página lo suelta.
window.zoomVisor = { img: null, escala: 1, x: 0, y: 0 };

// Por dónde iba la lista antes de ampliar: mientras hay zoom el contenedor va
// con `overflow:hidden` —el dedo mueve la imagen, no la lista—, y devolverlo
// sin esto dejaría el documento en la primera página.
window.desplazamientoVisor = null;

// La que se está mirando es la del contenedor cuyo centro cae más cerca del
// centro de la pantalla: el pellizco puede empezar sobre el fondo gris de al
// lado, así que no vale preguntarle al elemento que recibió el toque.
// Con el punto que se tocó, la que está ahí: en «Mi carpeta» van encimadas y la
// de arriba es la primera.
window.imagenActualDelVisor = (punto) => {
    const content = document.getElementById('visor-content');
    if (!content) return null;
    const medio = punto ? punto.y : window.innerHeight / 2;
    let mejor = null, cerca = Infinity;
    content.querySelectorAll('.visor-image-wrapper').forEach(marco => {
        const caja = marco.getBoundingClientRect();
        const d = punto && caja.top <= medio && caja.bottom >= medio ? 0 : Math.abs((caja.top + caja.bottom) / 2 - medio);
        // A igual distancia, la última: en «Mi carpeta» es la que está encima.
        if (d <= cerca) { cerca = d; mejor = marco.querySelector('img'); }
    });
    return mejor;
};

// La imagen no se sale de su marco: ampliada 2× sólo puede moverse la mitad de
// lo que le sobra por cada lado. Sin esto se pierde de vista y no hay manera de
// traerla de vuelta. `offsetWidth` es la medida de maqueta, o sea la de antes
// de escalar, que es con la que hay que contar.
window.acotarZoomVisor = () => {
    const z = window.zoomVisor;
    if (!z.img) return;
    if (z.escala <= 1.01) { z.escala = 1; z.x = 0; z.y = 0; return; }
    const marco = z.img.parentElement.getBoundingClientRect();
    // En la carpeta la página no llena el hueco donde se ve: ahí el tope son las
    // orillas de la carpeta y no las de la hoja.
    if (document.getElementById('modal-visor').classList.contains('en-carpeta')) {
        const c = document.getElementById('visor-content').getBoundingClientRect();
        const tope = (v, ini, fin, centro, mide) => Math.max(Math.min(0, fin - centro - mide / 2), Math.min(Math.max(0, ini - centro + mide / 2), v));
        z.x = tope(z.x, c.left, c.right, marco.left + marco.width / 2, z.img.offsetWidth * z.escala);
        z.y = tope(z.y, c.top, c.bottom, marco.top + marco.height / 2, z.img.offsetHeight * z.escala);
        return;
    }
    const sobraX = Math.max(0, (z.img.offsetWidth * z.escala - marco.width) / 2);
    const sobraY = Math.max(0, (z.img.offsetHeight * z.escala - marco.height) / 2);
    z.x = Math.min(sobraX, Math.max(-sobraX, z.x));
    z.y = Math.min(sobraY, Math.max(-sobraY, z.y));
};

window.aplicarZoomVisor = (conTransicion) => {
    const z = window.zoomVisor;
    const modal = document.getElementById('modal-visor');
    const content = document.getElementById('visor-content');
    if (z.img) {
        // Los botones y el doble toque sí se animan; el pellizco no, que ahí la
        // imagen tiene que ir pegada a los dedos.
        z.img.style.transition = conTransicion ? 'transform 0.18s ease-out' : 'none';
        z.img.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.escala})`;
    }

    const ampliado = z.escala > 1.01;
    if (modal) modal.classList.toggle('esta-ampliado', ampliado);
    if (!content) return;

    // El desplazamiento se apaga y se enciende con el zoom, guardando por dónde
    // iba: con `overflow:hidden` el gesto de un dedo es para mover la imagen.
    if (ampliado && window.desplazamientoVisor === null) {
        window.desplazamientoVisor = content.scrollTop;
    } else if (!ampliado && window.desplazamientoVisor !== null) {
        const volver = window.desplazamientoVisor;
        window.desplazamientoVisor = null;
        content.scrollTop = volver;
    }
};

// El punto que se tiene debajo del dedo —o del cursor— se queda donde está: es
// lo que hace que ampliar sobre una palabra la deje debajo del dedo en vez de
// llevarse la vista al centro de la página.
window.ponerZoomVisor = (escala, punto, conTransicion) => {
    const z = window.zoomVisor;
    // Sin zoom puesto se vuelve a preguntar cuál se está mirando: lo apuntado
    // es de la última vez y entre medias se pudo pasar de página, así que
    // ampliar en la segunda ampliaba la primera —fuera de la pantalla, o sea
    // sin que pasara nada—. Con el zoom puesto no hay que preguntar: la lista
    // está quieta y la imagen es la que se está moviendo.
    const img = (z.escala > 1.01 && z.img) ? z.img : window.imagenActualDelVisor(punto);
    if (!img || !img.parentElement) return;
    // Otra página: el zoom es de la que se está mirando, así que se empieza de
    // cero y se suelta la anterior.
    if (img !== z.img) {
        if (z.img) { z.img.style.transition = 'none'; z.img.style.transform = ''; }
        z.img = img; z.escala = 1; z.x = 0; z.y = 0;
    }

    const nueva = Math.min(window.MAX_ZOOM_VISOR, Math.max(1, escala));
    const marco = img.parentElement.getBoundingClientRect();
    const cx = marco.left + marco.width / 2;
    const cy = marco.top + marco.height / 2;
    const q = punto || { x: cx, y: cy };
    const razon = nueva / (z.escala || 1);

    z.x = q.x - cx - razon * (q.x - cx - z.x);
    z.y = q.y - cy - razon * (q.y - cy - z.y);
    z.escala = nueva;
    window.acotarZoomVisor();
    window.aplicarZoomVisor(conTransicion);
};

// El doble toque: amplía donde se tocó, y si ya estaba ampliada la devuelve a
// su tamaño. Un solo gesto para las dos cosas, que es lo que se espera de él.
window.alternarZoomVisor = (punto) => {
    const z = window.zoomVisor;
    if (z.escala > 1.01) window.ponerZoomVisor(1, null, true);
    else window.ponerZoomVisor(window.ZOOM_DE_UN_TOQUE, punto, true);
};

// Al abrir y al cerrar el visor. El transform se quita del todo: la imagen
// puede seguir en el documento si sólo se cerró la capa.
window.reiniciarZoomVisor = () => {
    const z = window.zoomVisor;
    if (z.img) { z.img.style.transition = 'none'; z.img.style.transform = ''; }
    z.img = null; z.escala = 1; z.x = 0; z.y = 0;
    window.desplazamientoVisor = null;
    const modal = document.getElementById('modal-visor');
    if (modal) modal.classList.remove('esta-ampliado');
};

// Los gestos. Se enganchan una sola vez, al cargar, sobre el contenedor que
// siempre está en el documento —lo que cambia son las imágenes de dentro—.
(() => {
    const content = document.getElementById('visor-content');
    if (!content) return;

    let pellizco = null;   // { distancia, escala }
    let arrastre = null;   // { x, y, ox, oy }
    let huboGesto = false; // para no confundir un arrastre con un toque
    let ultimoToque = 0, dondeElUltimo = null;

    const separacion = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const entreLosDos = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

    content.addEventListener('touchstart', (e) => {
        const z = window.zoomVisor;
        if (e.touches.length === 2) {
            const img = z.escala > 1.01 ? z.img : window.imagenActualDelVisor(entreLosDos(e.touches));
            if (!img) return;
            if (img !== z.img) { window.ponerZoomVisor(1, entreLosDos(e.touches), false); }
            pellizco = { distancia: separacion(e.touches) || 1, escala: window.zoomVisor.escala };
            arrastre = null;
            huboGesto = true;
        } else if (e.touches.length === 1 && z.escala > 1.01) {
            arrastre = { x: e.touches[0].clientX, y: e.touches[0].clientY, ox: z.x, oy: z.y };
        }
    }, { passive: false });

    // No pasivo a propósito: cancelar el desplazamiento del navegador sólo se
    // puede desde aquí. Es la misma razón por la que el gesto de las hojas va
    // con eventos de toque y no de puntero.
    content.addEventListener('touchmove', (e) => {
        const z = window.zoomVisor;
        if (pellizco && e.touches.length === 2) {
            e.preventDefault();
            huboGesto = true;
            window.ponerZoomVisor(
                pellizco.escala * (separacion(e.touches) / pellizco.distancia),
                entreLosDos(e.touches), false);
        } else if (arrastre && e.touches.length === 1 && z.escala > 1.01) {
            e.preventDefault();
            const dx = e.touches[0].clientX - arrastre.x;
            const dy = e.touches[0].clientY - arrastre.y;
            if (Math.hypot(dx, dy) > 6) huboGesto = true;
            z.x = arrastre.ox + dx;
            z.y = arrastre.oy + dy;
            window.acotarZoomVisor();
            window.aplicarZoomVisor(false);
        }
    }, { passive: false });

    content.addEventListener('touchend', (e) => {
        const z = window.zoomVisor;
        pellizco = null;

        // Levantar un dedo de dos no acaba el gesto: el que queda pasa a mover
        // la imagen sin dar un salto.
        if (e.touches.length === 1 && z.escala > 1.01) {
            arrastre = { x: e.touches[0].clientX, y: e.touches[0].clientY, ox: z.x, oy: z.y };
            return;
        }
        if (e.touches.length > 0) return;
        arrastre = null;

        // Soltando el pellizco por debajo de 1 se vuelve al tamaño, animado:
        // dejarlo en 1 a secas corta el gesto en seco.
        const t = e.changedTouches[0];
        if (huboGesto) { huboGesto = false; window.ultimoToqueVisor = Date.now(); return; }
        window.ultimoToqueVisor = Date.now();

        const ahora = Date.now();
        const cerca = dondeElUltimo && t &&
            Math.hypot(t.clientX - dondeElUltimo.x, t.clientY - dondeElUltimo.y) < 40;
        if (t && cerca && ahora - ultimoToque < 320) {
            // Y se le quita al navegador su propio doble toque, que ampliaría
            // el documento entero por debajo del nuestro.
            e.preventDefault();
            window.alternarZoomVisor({ x: t.clientX, y: t.clientY });
            ultimoToque = 0; dondeElUltimo = null;
        } else if (t) {
            ultimoToque = ahora; dondeElUltimo = { x: t.clientX, y: t.clientY };
        }
    }, { passive: false });

    content.addEventListener('touchcancel', () => { pellizco = null; arrastre = null; huboGesto = false; });

    // Rueda: con ctrl —o ⌘, o el pellizco del trackpad, que llega así— amplía;
    // a secas pasa de página, salvo con el zoom puesto, donde mueve la imagen.
    content.addEventListener('wheel', (e) => {
        const z = window.zoomVisor;
        if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const paso = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
            window.ponerZoomVisor((z.escala || 1) * Math.exp(-paso * 0.01),
                { x: e.clientX, y: e.clientY }, false);
        } else if (z.escala > 1.01) {
            e.preventDefault();
            z.x -= e.deltaX;
            z.y -= e.deltaY;
            window.acotarZoomVisor();
            window.aplicarZoomVisor(false);
        }
    }, { passive: false });

    // Doble click en un escritorio. El doble toque de un teléfono sintetiza uno
    // detrás, así que se descarta el que llega pegado a un toque: si no,
    // ampliaría y volvería a reducir en el mismo gesto.
    content.addEventListener('dblclick', (e) => {
        if (Date.now() - (window.ultimoToqueVisor || 0) < 600) return;
        window.alternarZoomVisor({ x: e.clientX, y: e.clientY });
    });

    // Arrastrar con el ratón, que con el zoom puesto es lo que se espera. El
    // movimiento y el soltar van en `window`: el cursor se sale de la imagen.
    let raton = null;
    content.addEventListener('mousedown', (e) => {
        if (window.zoomVisor.escala <= 1.01) return;
        e.preventDefault();
        raton = { x: e.clientX, y: e.clientY, ox: window.zoomVisor.x, oy: window.zoomVisor.y };
    });
    window.addEventListener('mousemove', (e) => {
        if (!raton) return;
        const z = window.zoomVisor;
        z.x = raton.ox + (e.clientX - raton.x);
        z.y = raton.oy + (e.clientY - raton.y);
        window.acotarZoomVisor();
        window.aplicarZoomVisor(false);
    });
    window.addEventListener('mouseup', () => { raton = null; });

    // Arrastrar una imagen es el gesto de moverla, no el de llevársela a otra
    // ventana: el navegador la ofrece como archivo y deja el fantasma pegado al
    // cursor a media panorámica.
    content.addEventListener('dragstart', (e) => e.preventDefault());

    // Al girar el teléfono la imagen cabe de otra manera, así que lo que se
    // había movido puede quedarse fuera de sus topes.
    window.addEventListener('resize', () => {
        if (window.zoomVisor.escala > 1.01) {
            window.acotarZoomVisor();
            window.aplicarZoomVisor(false);
        }
    });
})();

document.getElementById('txt-cerrar').onclick = () => {
    window.reiniciarZoomVisor();
    document.getElementById('modal-visor').style.display = 'none';
};
if(document.getElementById('btn-mas')) document.getElementById('btn-mas').onclick = () => window.cargarIncidentes();

console.log("✅ Incidentes v16: Texto actualizado.");
