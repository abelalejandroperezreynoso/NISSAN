// 25-carpeta.js — «Mi carpeta»: los documentos de quien tiene el teléfono, para
// enseñarlos en una auditoría.
//
// En el inicio hay una carpeta; dentro, otra por clasificación, con su
// pestaña, y en cada una una hoja por cada registro suyo —la firma de enterado de un incidente, la
// asistencia a una junta, un examen, una auditoría con sus fotos—. Tocar una la
// abre en el visor de imágenes, dibujada como la hoja impresa.
//
//   - **No se guarda nada nuevo**: cada hoja se dibuja al abrirla con lo que ya
//     dice la respuesta, y el lienzo se suelta al cerrar la carpeta.
//   - **Es una imagen y no HTML** para que el visor le sirva tal cual, con su
//     zoom y su paso de página. El material de la encuesta va detrás, como
//     anexo, y ése sí es la imagen de siempre puesta sobre papel con CSS: así se
//     pide sólo la página a la que se llega.
//   - **Las anuladas no salen**: no son constancia de nada.
(() => {
    let docs = null;           // [{ r, ev }], de la más reciente a la más vieja
    let deQuien = '';
    let separador = null;      // la clasificación abierta, normalizada; null son todas
    let vuelta = 0;
    let urls = [];             // las hojas dibujadas, por soltar
    const preguntasDe = {};    // { idEncuesta: [preguntas] }

    const esc = (t) => window.sanitizeForHTML(String(t ?? ''));
    const usuario = () => { try { return JSON.parse(localStorage.getItem('usuarioLogueado') || 'null'); } catch (e) { return null; } };
    const el = (id) => document.getElementById(id);
    const claveDe = (ev) => window.normalizarClasificacion(ev.category || 'General');
    const enPlano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const dia = (f, largo) => {
        const d = f ? new Date(f) : null;
        return !d || isNaN(d) ? '' : d.toLocaleDateString('es-MX', { day: 'numeric', month: largo ? 'long' : 'short', year: 'numeric' });
    };

    // Cómo quedó: lo que va en el sello de la hoja.
    const estadoDe = (r) => {
        const puntaje = window.puntajeDeRespuesta(r);
        if (puntaje === null) return 'En revisión';
        if (window.encuestaPuntua(r.evaluation_id)) return `${Math.round(puntaje)}%`;
        const pide = window.constanciasDeEncuesta({ id: r.evaluation_id }) || [];
        return pide.includes('signature') ? 'Firmado' : pide.includes('attendance') ? 'Asistencia' : 'Entregado';
    };

    const cargar = async (id) => {
        const [resp] = await Promise.all([
            sb.from('evaluation_responses').select('id, evaluation_id, submitted_at, review_status, grades_json')
                .eq('employee_id', String(id)).neq('review_status', 'Falsa')
                .order('submitted_at', { ascending: false }).order('id', { ascending: false }),
            window.cargarEncuestasQuePuntuan()
        ]);
        if (resp.error) throw resp.error;
        const ids = [...new Set((resp.data || []).map(r => r.evaluation_id))];
        if (!ids.length) return [];
        const evs = await sb.from('evaluations').select('id, title, category, description').in('id', ids);
        if (evs.error) throw evs.error;
        const porId = new Map((evs.data || []).map(e => [String(e.id), e]));
        return resp.data.filter(r => porId.has(String(r.evaluation_id))).map(r => ({ r, ev: porId.get(String(r.evaluation_id)) }));
    };

    // ---------- La carpeta abierta ----------
    const pintar = () => {
        const busca = enPlano(el('buscador-carpeta').value.trim());
        const grupos = new Map();
        docs.forEach((d, i) => {
            const k = claveDe(d.ev);
            if (!grupos.has(k)) grupos.set(k, { k, nombre: d.ev.category || 'General', hojas: [] });
            grupos.get(k).hojas.push(i);
        });
        const lista = [...grupos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
        if (!grupos.has(separador)) separador = null;
        // Buscando se mira la carpeta entera, no sólo la del tema abierto.
        const abierta = !busca && separador !== null;
        const temas = !busca && !abierta && lista.length > 0;
        el('hojas-carpeta').className = temas ? 'son-temas' : abierta ? 'esta-abierta' : '';
        el('btn-volver-carpeta').hidden = !abierta;
        el('separadores-carpeta').innerHTML = abierta
            ? `<span class="carpeta-tema-pestana">${esc(grupos.get(separador).nombre)}</span>` : '';

        // Las carpetas de los temas, una delante de otra y con las pestañas
        // corridas, como en un archivero.
        if (temas) {
            el('hojas-carpeta').innerHTML = lista.map((g, n) => `
            <button type="button" class="carpeta-tema" data-separador="${esc(g.k)}" style="--corrida:${n % 3}">
                <span class="carpeta-tema-pestana">${esc(g.nombre)}</span>
                <span class="carpeta-tema-fondo" aria-hidden="true"><span></span></span>
                <span class="carpeta-tema-frente">
                    <span>${g.hojas.length} ${g.hojas.length === 1 ? 'documento' : 'documentos'}</span>
                    <span>${esc(dia(docs[g.hojas[0]].r.submitted_at))}</span>
                </span>
            </button>`).join('');
            return;
        }
        const palabras = busca.split(/\s+/);
        const hojas = busca
            ? docs.map((d, i) => i).filter(i => {
                const t = enPlano(`${docs[i].ev.title} ${docs[i].ev.category} ${dia(docs[i].r.submitted_at, true)}`);
                return palabras.every(p => t.includes(p));
            })
            : abierta ? grupos.get(separador).hojas : [];
        el('hojas-carpeta').innerHTML = hojas.length ? hojas.map(i => {
            const { r, ev } = docs[i];
            return `
            <button type="button" class="carpeta-hoja" data-hoja="${i}">
                <span class="carpeta-hoja-clase">${esc(ev.category || 'General')}</span>
                <span class="carpeta-hoja-titulo">${esc(ev.title)}</span>
                <span class="carpeta-hoja-renglones" aria-hidden="true"></span>
                <span class="carpeta-hoja-pie"><span>${esc(dia(r.submitted_at))}</span><b>${esc(estadoDe(r))}</b></span>
            </button>`;
        }).join('') : `<div class="persona-vacio carpeta-vacia">${busca ? 'Ninguna hoja con esas palabras.' : 'Todavía no tienes documentos. Aquí se guarda cada encuesta que contestas y cada firma que das.'}</div>`;
    };

    let alturaDeTemas = 0;
    const abrirTema = (k) => {
        if (k !== null) alturaDeTemas = el('hojas-carpeta').scrollTop;
        separador = k;
        el('buscador-carpeta').value = '';
        pintar();
        el('hojas-carpeta').scrollTop = k === null ? alturaDeTemas : 0;
    };
    window.volverATemasDeCarpeta = () => abrirTema(null);

    window.abrirMiCarpeta = async () => {
        const u = usuario();
        if (!u || !u.id) return;
        const mia = ++vuelta;
        if (deQuien !== String(u.id)) docs = null;
        separador = null;
        el('btn-volver-carpeta').hidden = true;
        el('hojas-carpeta').className = '';
        deQuien = String(u.id);
        el('modal-carpeta').style.display = 'flex';
        el('subtitulo-carpeta').innerText = '';
        el('buscador-carpeta').value = '';
        el('separadores-carpeta').innerHTML = '';
        el('hojas-carpeta').innerHTML = '<div class="persona-vacio carpeta-vacia">Abriendo tu carpeta…</div>';
        try {
            const nuevos = await cargar(u.id);
            if (mia !== vuelta) return;
            docs = nuevos;
            el('subtitulo-carpeta').innerText = `${u.name} · ${docs.length} ${docs.length === 1 ? 'documento' : 'documentos'}`;
            pintar();
        } catch (e) {
            console.error('Carpeta:', e);
            if (mia === vuelta) el('hojas-carpeta').innerHTML = '<div class="persona-vacio carpeta-vacia">No se pudo abrir la carpeta. Revisa tu conexión y vuelve a intentarlo.</div>';
        }
    };

    const soltar = () => { urls.forEach(x => URL.revokeObjectURL(x)); urls = []; };
    window.cerrarMiCarpeta = () => {
        vuelta++;
        el('modal-carpeta').style.display = 'none';
        el('hojas-carpeta').innerHTML = '';
        soltar();
    };

    // ---------- Una hoja ----------
    const imagen = (url) => new Promise(ok => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => ok(img);
        img.onerror = () => ok(null);
        img.src = window.procesarUrlImagen ? window.procesarUrlImagen(url) : url;
    });

    // La proporción de una hoja carta, dibujada a más del doble para que aguante
    // el zoom.
    const ANCHO = 740, ALTO = 958, ESCALA = 2.3, M = 52, UTIL = ANCHO - M * 2, FONDO = ALTO - 70;
    const NEGRO = '#111', GRIS = '#555', LINEA = '#999';

    window.hojasDeRegistro = async ({ r, ev, preguntas }) => {
        const emp = (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(r.employee_id)) || {};
        const respuestas = r.answers_json || {}, notas = r.grades_json || {};
        const enviada = new Date(r.submitted_at);
        // El filtro de la hoja de detalle: lo agregado después no se contestó.
        const suyas = preguntas.filter(q => !(q.created_at && +new Date(q.created_at) > +enviada + 60000 && !respuestas[q.id]));
        const fotoArea = window.fotoDeArea(r);
        const fotos = new Map(await Promise.all([
            ...suyas.filter(q => (window.esPreguntaDeFoto(q) || window.esPreguntaDeFirma(q)) && respuestas[q.id])
                .map(async q => [String(q.id), await imagen(respuestas[q.id])]),
            ...(fotoArea ? [(async () => ['area', await imagen(fotoArea)])()] : [])
        ]));

        const lienzos = [];
        let c, y;
        const nueva = () => {
            const l = document.createElement('canvas');
            l.width = Math.round(ANCHO * ESCALA); l.height = Math.round(ALTO * ESCALA);
            c = l.getContext('2d');
            c.scale(ESCALA, ESCALA);
            c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO);
            lienzos.push(l);
            y = M;
        };
        const cabe = (alto) => { if (y + alto > FONDO) { nueva(); return false; } return true; };
        const fuente = (talla, estilo = '') => { c.font = `${estilo} ${talla}px Helvetica, Arial, sans-serif`; };
        const partir = (texto, ancho) => {
            const out = [];
            String(texto ?? '').split('\n').forEach(parrafo => {
                let linea = '';
                parrafo.split(/\s+/).filter(Boolean).forEach(p => {
                    while (c.measureText(p).width > ancho) {   // una palabra más ancha que la hoja
                        let n = p.length;
                        while (n > 1 && c.measureText(p.slice(0, n)).width > ancho) n--;
                        if (linea) { out.push(linea); linea = ''; }
                        out.push(p.slice(0, n)); p = p.slice(n);
                    }
                    const junta = linea ? `${linea} ${p}` : p;
                    if (c.measureText(junta).width > ancho) { out.push(linea); linea = p; } else linea = junta;
                });
                out.push(linea);
            });
            return out;
        };
        // Un párrafo que pasa de hoja si hace falta.
        const parrafo = (texto, { x = M, ancho = UTIL - (x - M), talla = 15, estilo = '', color = NEGRO } = {}) => {
            fuente(talla, estilo);
            partir(texto, ancho).forEach(l => {
                cabe(talla * 1.35);
                fuente(talla, estilo); c.fillStyle = color; c.textAlign = 'left';
                y += talla * 1.35;
                c.fillText(l, x, y - talla * 0.35);
            });
        };
        const raya = (x1, x2, z, color = LINEA, grosor = 1) => {
            c.strokeStyle = color; c.lineWidth = grosor;
            c.beginPath(); c.moveTo(x1, z); c.lineTo(x2, z); c.stroke();
        };
        // Entera y sin deformar, en un hueco de `ancho` por `alto` como mucho.
        const foto = (img, x, ancho, alto, marco) => {
            const e = Math.min(ancho / img.naturalWidth, alto / img.naturalHeight, 1.6);
            const w = img.naturalWidth * e, h = img.naturalHeight * e;
            cabe(h + 12);
            c.drawImage(img, x, y + 6, w, h);
            if (marco) { c.strokeStyle = LINEA; c.lineWidth = 1; c.strokeRect(x, y + 6, w, h); }
            y += h + 12;
            return w;
        };

        nueva();
        // Encabezado
        fuente(13, 'bold'); c.fillStyle = GRIS; c.fillText((ev.category || 'General').toUpperCase(), M, y + 4);
        c.textAlign = 'right'; fuente(13); c.fillText(`Folio ${r.id}`, ANCHO - M, y + 4); c.textAlign = 'left';
        y += 18;
        parrafo(ev.title, { talla: 25, estilo: 'bold' });
        y += 8; raya(M, ANCHO - M, y, NEGRO, 2); y += 16;

        // Los datos de quién y cuándo, en una tabla de dos columnas. El puesto y
        // el departamento son los de hoy —la respuesta no guarda los de aquel
        // día— y por eso se dice.
        const sello = window.selloDeRevision(r);
        const deApoyo = r.relevo_de && (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(r.relevo_de));
        const datos = [
            ['Nombre', emp.name || (usuario() || {}).name], ['Número de empleado', r.employee_id],
            ['Puesto actual', emp.puesto], ['Departamento actual', emp.dept],
            ['Fecha', dia(r.submitted_at, true)], ['Área', [r.employee_area, emp.area].find(a => a && a !== 'Sin Área')],
            ['Resultado', estadoDe(r)],
            sello.estado === 'firmada' ? ['Revisó', sello.nombre + (sello.fecha ? ` · ${dia(sello.fecha)}` : '')] : null,
            deApoyo ? ['En apoyo de', deApoyo.name] : null
        ].filter(d => d && d[1]);
        const mitad = UTIL / 2;
        for (let i = 0; i < datos.length; i += 2) {
            const par = datos.slice(i, i + 2);
            fuente(15);
            const textos = par.map(d => partir(d[1], (par.length === 1 ? UTIL : mitad) - 20));
            const alto = 24 + Math.max(...textos.map(t => t.length)) * 19;
            par.forEach(([rotulo], n) => {
                const x = M + n * mitad, w = par.length === 1 ? UTIL : mitad;
                c.strokeStyle = LINEA; c.lineWidth = 1; c.strokeRect(x, y, w, alto);
                fuente(11); c.fillStyle = GRIS; c.fillText(rotulo, x + 10, y + 15);
                fuente(15); c.fillStyle = NEGRO;
                textos[n].forEach((l, k) => c.fillText(l, x + 10, y + 33 + k * 19));
            });
            y += alto;
        }
        y += 14;
        if (ev.description && ev.description.trim()) { parrafo(ev.description.trim(), { talla: 14, color: GRIS }); y += 8; }
        if (fotos.get('area')) { parrafo('Foto del área', { talla: 13, color: GRIS }); foto(fotos.get('area'), M, 420, 300, true); }

        suyas.forEach((q, i) => {
            const valor = respuestas[q.id];
            const X = M + 28;
            // Que el enunciado no se quede solo al pie de una hoja.
            const suya = fotos.get(String(q.id));
            y += 12;
            cabe(!suya ? 70 : 70 + (window.esPreguntaDeFirma(q) ? 150 : Math.min(380, 1.6 * suya.naturalHeight, 520 * suya.naturalHeight / suya.naturalWidth) + 12));
            fuente(15, 'bold'); c.fillStyle = NEGRO; c.fillText(`${i + 1}.`, M, y + 15);
            const p = window.puntuacionDePregunta(q, notas[q.id], valor);
            const puntua = !window.esPreguntaDeConstancia(q);
            const nota = !puntua ? '' : p.estado === 'Correcto' || p.estado === 'Incorrecto' ? p.estado : p.pct === null ? '' : p.puntos;
            if (nota) { c.textAlign = 'right'; c.fillText(nota, ANCHO - M, y + 15); c.textAlign = 'left'; }
            const enunciado = window.esPreguntaDeCursoPrevio(q) ? `Curso previo requerido: ${window.cursoDeLaPregunta(q)}` : window.enunciadoDePregunta(q);
            parrafo(enunciado, { x: X, ancho: UTIL - 28 - (nota ? 100 : 0), estilo: 'bold' });
            y += 4;

            const img = suya;
            if (window.esPreguntaDeFirma(q)) {
                cabe(150);
                if (img) foto(img, X, 300, 110); else y += 40;
                raya(X, X + 300, y);
                y += 3;
                parrafo(valor ? (emp.name || (usuario() || {}).name || '') : 'Sin firma', { x: X, talla: 13 });
                if (valor) parrafo(`${img ? 'Firmó' : 'Firmó (la imagen no se pudo cargar)'} el ${dia(r.submitted_at, true)}`, { x: X, talla: 12, color: GRIS });
            } else if (window.esPreguntaDeFoto(q)) {
                if (img) foto(img, X, 520, 380, true);
                else parrafo(valor ? 'La fotografía no se pudo cargar.' : 'Sin fotografía', { x: X, color: GRIS });
            } else if (window.esPreguntaDeAsistencia(q)) {
                parrafo(valor === window.TEXTO_ASISTENCIA ? `Asistió · registrado el ${dia(r.submitted_at, true)}` : 'Sin registrar', { x: X });
            } else {
                const texto = window.respuestaEnTexto(q, valor);
                const guia = q.question_type === 'range' && texto ? window.textoGuiaDeValor(q, valor) : '';
                // En una escala ya calificada el número va a la derecha: aquí,
                // sólo lo que significa.
                const dicho = q.question_type === 'range' && nota ? guia : [texto || 'Sin contestar', guia].filter(Boolean).join(' — ');
                if (dicho) parrafo(dicho, { x: X });
            }
            const motivo = window.motivoDePregunta(r, q.id);
            if (motivo) parrafo(`Comentario: ${motivo}`, { x: X, talla: 14, estilo: 'italic', color: GRIS });
        });

        const hoy = dia(new Date(), true);
        return Promise.all(lienzos.map((l, n) => {
            const k = l.getContext('2d');
            k.textAlign = 'left'; k.font = '11px Helvetica, Arial, sans-serif'; k.fillStyle = GRIS;
            k.strokeStyle = LINEA; k.lineWidth = 1;
            k.beginPath(); k.moveTo(M, ALTO - 50); k.lineTo(ANCHO - M, ALTO - 50); k.stroke();
            k.fillText(`Panel de Mantenimiento · consultado el ${hoy}`, M, ALTO - 34);
            k.textAlign = 'right'; k.fillText(`Folio ${r.id} · Hoja ${n + 1} de ${lienzos.length}`, ANCHO - M, ALTO - 34);
            return new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.9));
        }));
    };

    let abriendo = false;
    const abrirHoja = async (boton) => {
        const d = docs[Number(boton.dataset.hoja)];
        if (!d || abriendo) return;
        abriendo = true;
        const mia = vuelta;
        boton.classList.add('esta-abriendo');
        try {
            const id = d.ev.id;
            const [resp, preg, portadas] = await Promise.all([
                sb.from('evaluation_responses').select('*').eq('id', d.r.id).single(),
                preguntasDe[id] ? { data: preguntasDe[id] } : sb.from('evaluation_questions').select('*').eq('evaluation_id', id).order('order_index'),
                window.portadasDeEncuestas([id]).catch(() => ({}))
            ]);
            if (resp.error || preg.error) throw resp.error || preg.error;
            preguntasDe[id] = preg.data || [];
            const blobs = await window.hojasDeRegistro({ r: resp.data, ev: d.ev, preguntas: preguntasDe[id] });
            if (mia !== vuelta) return;
            soltar();
            urls = blobs.map(b => URL.createObjectURL(b));
            window.abrirVisorImagenes([...urls, ...((portadas[String(id)] || {}).paginas || []).map(url => ({ url, papel: true }))]);
        } catch (e) {
            console.error('Hoja:', e);
            if (mia === vuelta) alert('No se pudo abrir el documento. Revisa tu conexión y vuelve a intentarlo.');
        } finally {
            abriendo = false;
            boton.classList.remove('esta-abriendo');
        }
    };

    el('buscador-carpeta').addEventListener('input', () => { if (docs) pintar(); });
    el('modal-carpeta').addEventListener('click', (e) => {
        const s = e.target.closest('[data-separador]');
        if (s) { abrirTema(s.dataset.separador); return; }
        const h = e.target.closest('[data-hoja]');
        if (h) abrirHoja(h);
    });
})();
