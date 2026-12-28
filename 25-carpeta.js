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
        el('hojas-carpeta').className = `hojas-carpeta ${temas ? 'son-temas' : abierta ? 'esta-abierta' : ''}`;
        el('btn-volver-carpeta').hidden = !abierta;
        el('separadores-carpeta').innerHTML = abierta
            ? `<span class="carpeta-tema-pestana"><span>${esc(grupos.get(separador).nombre)}</span></span>` : '';

        // Las carpetas de los temas, una delante de otra y con las pestañas
        // corridas, como en un archivero.
        if (temas) {
            el('hojas-carpeta').innerHTML = lista.map((g, n) => `
            <button type="button" class="carpeta-tema" data-separador="${esc(g.k)}" style="--corrida:${n % 3}; --orden:${n}">
                <span class="carpeta-tema-pestana"><span>${esc(g.nombre)}</span></span>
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
        el('hojas-carpeta').innerHTML = hojas.length ? hojas.map((i, n) => {
            const { r, ev } = docs[i];
            return `
            <button type="button" class="carpeta-hoja" data-hoja="${i}" style="--orden:${Math.min(n, 9)}">
                <span class="carpeta-hoja-clase">${esc(ev.category || 'General')}</span>
                <span class="carpeta-hoja-titulo">${esc(ev.title)}</span>
                <span class="carpeta-hoja-renglones" aria-hidden="true"></span>
                <span class="carpeta-hoja-pie"><span>${esc(dia(r.submitted_at))}</span><b>${esc(estadoDe(r))}</b></span>
            </button>`;
        }).join('') : `<div class="persona-vacio carpeta-vacia">${busca ? 'Ninguna hoja con esas palabras.' : 'Todavía no tienes documentos. Aquí se guarda cada encuesta que contestas y cada firma que das.'}</div>`;
    };

    // ---------- Abrir y cerrar una carpeta ----------
    // Lo hace una copia suelta de la carpeta, en tres tiempos: se levanta de donde
    // está al centro de la pantalla; **la tapa gira entera sobre su doblez**, el
    // de abajo, hasta quedar tendida con su cara de adentro a la vista; y la
    // carpeta abierta se acerca hasta ser la pantalla. Cerrar es lo mismo al
    // revés. Va igual en la del inicio que en las de adentro.
    //
    // Lo que se ve dentro es una copia de lo que hay en la pantalla de verdad,
    // que ya está dibujada debajo: si algo corta el viaje (`cortarVuelo`), se
    // quita la copia y no falta nada.
    const VIAJE = 300, GIRO = 720, CRECE = 420;
    let enVuelo = null;
    const quieto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate;
    const esperar = (ms) => new Promise(ok => setTimeout(ok, ms));
    const caja = (n) => { const x = n && n.getBoundingClientRect(); return x && x.width > 20 && x.height > 20 ? x : null; };
    const cortarVuelo = () => { if (!enVuelo) return; const v = enVuelo; enVuelo = null; v.nodo.remove(); v.alCortar.forEach(f => f()); };

    // { de, a }: { caja, radio, asoma, pestana } de cada punta. `pestana` es a
    // cuánto del borde izquierdo va, en píxeles.
    const nuevoVuelo = ({ frente, nombre, clase }) => {
        cortarVuelo();
        const nodo = document.createElement('div');
        nodo.className = `carpeta-vuelo ${clase || ''}`;
        nodo.setAttribute('aria-hidden', 'true');
        nodo.innerHTML = `<div class="vuelo-carpeta">
            <span class="carpeta-tema-pestana">${nombre ? `<span>${esc(nombre)}</span>` : ''}</span>
            <span class="vuelo-fondo"></span><span class="vuelo-papel"></span>
            <div class="vuelo-dentro"><div class="vuelo-contenido"></div></div>
            <span class="vuelo-tapa"><span class="vuelo-cara">${frente}</span><span class="vuelo-cara vuelo-cara--dentro"></span></span></div>`;
        document.body.appendChild(nodo);
        const v = { nodo, alCortar: [], q: (x) => nodo.querySelector(x) };
        enVuelo = v;
        return v;
    };
    const medidas = (p) => ({ left: `${p.caja.left}px`, top: `${p.caja.top}px`, width: `${p.caja.width}px`, height: `${p.caja.height}px`, borderRadius: p.radio });
    const dentroEn = (v, p) => ({ transform: `translateY(${p.dentro || 0}px) scale(${p.caja.width / (v.ancho || p.caja.width)})` });
    const viajar = async (v, de, a, ms) => {
        const op = { duration: ms, easing: 'cubic-bezier(.4,.05,.2,1)', fill: 'both' };
        v.q('.vuelo-carpeta').animate([medidas(de), medidas(a)], op);
        v.q('.vuelo-tapa').animate([{ top: `${de.asoma}px` }, { top: `${a.asoma}px` }], op);
        v.q('.vuelo-contenido').animate([dentroEn(v, de), dentroEn(v, a)], op);
        // La tapa tendida se queda atrás al acercarse. Se apagan sus caras y no
        // ella: con opacidad, un elemento deja de girar en tres dimensiones.
        if (de.llena || a.llena) v.nodo.querySelectorAll('.vuelo-cara').forEach(c => c.animate([{ opacity: de.llena ? 0 : 1 }, { opacity: a.llena ? 0 : 1 }], op));
        v.q('.carpeta-tema-pestana').animate([{ marginLeft: `${de.pestana}px`, opacity: de.sinPestana ? 0 : 1 }, { marginLeft: `${a.pestana}px`, opacity: a.sinPestana ? 0 : 1 }], op);
        await esperar(ms);
        return enVuelo === v;
    };
    const girarTapa = async (v, abrir) => {
        v.girada = abrir;
        const ms = abrir ? GIRO : GIRO * 0.7, op = { duration: ms, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'both' };
        const g = ['rotateX(0deg)', 'rotateX(-180deg)'], luz = [0, 0.3, 0];
        v.q('.vuelo-tapa').animate((abrir ? g : g.reverse()).map(transform => ({ transform })), op);
        // Cerrada asoma papel; lo de dentro se deja ver al despegarse la tapa.
        if (v.nodo.classList.contains('esta-llena')) [['.vuelo-dentro', [0, 1, 1]], ['.vuelo-papel', [1, 0, 0]]].forEach(([q, o]) =>
            v.q(q).animate((abrir ? o : [...o].reverse()).map((opacity, i) => ({ opacity, offset: [0, abrir ? 0.2 : 0.8, 1][i] })), { ...op, easing: 'linear' }));
        v.nodo.querySelectorAll('.vuelo-cara').forEach(c => c.animate(luz.map(x => ({ boxShadow: `inset 0 0 0 600px rgba(70,45,0,${x})` })), op));
        await esperar(ms);
        return enVuelo === v;
    };
    const llenar = (v, ancho) => {
        const h = el('hojas-carpeta');
        if (!h.querySelector('.carpeta-tema, .carpeta-hoja')) return;
        const copia = h.cloneNode(true);
        copia.removeAttribute('id');
        copia.classList.remove('entrando');
        copia.classList.add('carpeta-copia');
        copia.style.cssText = `width:${ancho}px; margin-top:${-h.scrollTop}px`;
        v.q('.vuelo-contenido').replaceChildren(copia);
        v.nodo.classList.add('esta-llena');
        if (v.alPintar) { v.q('.vuelo-dentro').style.opacity = v.girada ? 1 : 0; }
    };
    // Donde se abre: a su tamaño, con el doblez a media pantalla, que la tapa
    // tendida ocupa otro tanto hacia abajo.
    const alCentro = (p) => ({ ...p, pestana: 0, caja: {
        left: (window.innerWidth - p.caja.width) / 2, width: p.caja.width, height: p.caja.height,
        top: Math.max(50, window.innerHeight * 0.5 - p.caja.height) } });

    // Lo de dentro sale por turnos. Si los datos no han llegado, sale al llegar.
    let porSalir = false;
    const sacar = () => {
        const h = el('hojas-carpeta');
        porSalir = !h.querySelector('.carpeta-tema, .carpeta-hoja');
        if (porSalir) return;
        h.classList.add('entrando');
        setTimeout(() => h.classList.remove('entrando'), 1200);
    };

    const enInicio = () => {
        const b = document.querySelector('.carpeta-inicio');
        const c = caja(b);
        return c && { b, punta: { caja: c, radio: '2px 7px 7px 7px', asoma: c.height * 0.065, pestana: 0 } };
    };
    const enHoja = () => ({ llena: true, dentro: el('hojas-carpeta').getBoundingClientRect().top - document.querySelector('.carpeta-abierta').getBoundingClientRect().top, caja: document.querySelector('.carpeta-abierta').getBoundingClientRect(), radio: getComputedStyle(document.querySelector('.carpeta-abierta')).borderTopLeftRadius, asoma: 14, pestana: 0, sinPestana: true });
    const enTema = (t) => {
        const c = t.getBoundingClientRect(), p = t.querySelector('.carpeta-tema-pestana').getBoundingClientRect();
        return { caja: { left: c.left, top: c.top + 35, width: c.width, height: c.height - 35 }, radio: '0px 7px 7px 7px', asoma: 11, pestana: p.left - c.left };
    };
    const enPanel = () => ({ llena: true, caja: el('hojas-carpeta').getBoundingClientRect(), radio: '0px 9px 0px 0px', asoma: 11, pestana: 0 });
    const TAPA_INICIO = '<span class="carpeta-inicio-titulo">Documentos</span>';
    const temaDe = (k) => [...document.querySelectorAll('#hojas-carpeta .carpeta-tema')].find(t => t.dataset.separador === k);
    const vueloDeTema = (t) => nuevoVuelo({
        clase: 'es-tema',
        nombre: t.querySelector('.carpeta-tema-pestana').textContent,
        frente: `<span class="carpeta-tema-frente">${t.querySelector('.carpeta-tema-frente').innerHTML}</span>`
    });
    const tapar = (v, nodos) => {
        nodos.forEach(n => { n.style.visibility = 'hidden'; });
        const ver = () => nodos.forEach(n => { n.style.visibility = ''; });
        v.alCortar.push(ver);
        return ver;
    };

    let alturaDeTemas = 0;
    const abrirTema = async (k) => {
        cortarVuelo();
        const h = el('hojas-carpeta'), sep = el('separadores-carpeta');
        el('buscador-carpeta').value = '';
        const t = temaDe(k);
        alturaDeTemas = h.scrollTop;
        separador = k;
        if (!t || quieto()) { pintar(); h.scrollTop = 0; return; }

        const v = vueloDeTema(t), de = enTema(t);
        // Las demás se quedan atrás: una foto de la pila que baja y se apaga.
        const c = h.getBoundingClientRect(), pila = h.cloneNode(true);
        pila.removeAttribute('id');
        pila.className = 'carpeta-pila';
        Object.assign(pila.style, { left: `${c.left}px`, top: `${c.top}px`, width: `${c.width}px`, height: `${c.height}px` });
        [...pila.querySelectorAll('.carpeta-tema')].find(x => x.dataset.separador === k).style.visibility = 'hidden';
        v.q('.vuelo-dentro').style.opacity = 0;
        v.nodo.prepend(pila);
        pila.scrollTop = alturaDeTemas;
        pila.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46px)', opacity: 0 }], { duration: VIAJE * 0.8, easing: 'ease-in', fill: 'forwards' });

        pintar();
        h.scrollTop = 0;
        const panel = enPanel(), centro = alCentro(de);
        v.ancho = panel.caja.width;
        llenar(v, v.ancho);
        tapar(v, [h, sep]);
        if (!await viajar(v, de, centro, VIAJE)) return;
        if (!await girarTapa(v, true)) return;
        if (await viajar(v, centro, panel, CRECE)) cortarVuelo();
    };
    window.volverATemasDeCarpeta = async () => {
        cortarVuelo();
        const h = el('hojas-carpeta'), k = separador;
        const de = enPanel();
        const volver = () => { separador = null; pintar(); h.scrollTop = alturaDeTemas; };
        if (quieto()) { volver(); return; }
        // Se dibuja la pila para saber cuál es la suya y se vuelve a la abierta
        // mientras se cierra la tapa: es el mismo fotograma, no se ve.
        const altura = h.scrollTop;
        volver();
        const t0 = temaDe(k);
        if (!t0) return;
        const v = vueloDeTema(t0), centro = alCentro(enTema(t0));
        separador = k; pintar(); h.scrollTop = altura;
        v.ancho = de.caja.width;
        llenar(v, v.ancho);
        const ver = tapar(v, [h, el('separadores-carpeta')]);
        v.alCortar.push(() => { if (separador === k) volver(); });
        v.q('.vuelo-tapa').style.transform = 'rotateX(-180deg)';
        v.q('.vuelo-papel').style.opacity = 0;
        if (!await viajar(v, de, centro, CRECE * 0.8)) return;
        if (!await girarTapa(v, false)) return;
        volver();
        ver();
        const t = temaDe(k);
        tapar(v, [t]);
        h.animate([{ opacity: 0 }, { opacity: 1 }], { duration: VIAJE });
        if (await viajar(v, centro, enTema(t), VIAJE)) cortarVuelo();
    };

    const volarAlInicio = async () => {
        const ini = enInicio(), hoja = document.querySelector('.carpeta-abierta');
        // Deslizada hacia abajo, la hoja ya se fue sola.
        if (!ini || quieto() || hoja.style.transform.includes('calc')) return false;
        const v = nuevoVuelo({ frente: TAPA_INICIO, clase: 'es-inicio' }), de = enHoja();
        v.ancho = de.caja.width;
        llenar(v, v.ancho);
        const centro = alCentro(ini.punta);
        tapar(v, [hoja, ini.b]);
        v.alCortar.push(() => cerrarYa());
        v.q('.vuelo-tapa').style.transform = 'rotateX(-180deg)';
        v.q('.vuelo-papel').style.opacity = 0;
        if (!await viajar(v, de, centro, CRECE * 0.8)) return true;
        if (!await girarTapa(v, false)) return true;
        v.alCortar.pop();
        cerrarYa();
        // La del inicio se vuelve a medir: cerrar la hoja suelta el fondo.
        if (await viajar(v, centro, (enInicio() || ini).punta, VIAJE)) cortarVuelo();
        return true;
    };
    const volarALaHoja = async () => {
        const ini = enInicio();
        if (!ini || quieto()) return;
        const hoja = document.querySelector('.carpeta-abierta');
        const v = nuevoVuelo({ frente: TAPA_INICIO, clase: 'es-inicio' });
        const centro = alCentro(ini.punta);
        v.ancho = hoja.getBoundingClientRect().width;
        v.alPintar = () => llenar(v, v.ancho);
        tapar(v, [hoja, ini.b]);
        if (!await viajar(v, ini.punta, centro, VIAJE)) return;
        if (!await girarTapa(v, true)) return;
        if (!await viajar(v, centro, enHoja(), CRECE)) return;
        const yaSalio = v.nodo.classList.contains('esta-llena');
        cortarVuelo();
        if (!yaSalio) sacar();
        [...hoja.children].filter(x => x.id !== 'hojas-carpeta').forEach(x => x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }));
    };

    window.abrirMiCarpeta = async () => {
        const u = usuario();
        if (!u || !u.id) return;
        cortarVuelo();
        const mia = ++vuelta;
        if (deQuien !== String(u.id)) docs = null;
        separador = null;
        el('btn-volver-carpeta').hidden = true;
        el('hojas-carpeta').className = 'hojas-carpeta';
        deQuien = String(u.id);
        el('modal-carpeta').style.display = 'flex';
        el('subtitulo-carpeta').innerText = '';
        el('buscador-carpeta').value = '';
        el('separadores-carpeta').innerHTML = '';
        el('hojas-carpeta').innerHTML = '<div class="persona-vacio carpeta-vacia">Abriendo tu carpeta…</div>';
        volarALaHoja();
        try {
            const nuevos = await cargar(u.id);
            if (mia !== vuelta) return;
            docs = nuevos;
            el('subtitulo-carpeta').innerText = `${u.name} · ${docs.length} ${docs.length === 1 ? 'documento' : 'documentos'}`;
            pintar();
            if (enVuelo && enVuelo.alPintar) enVuelo.alPintar();
            if (porSalir) sacar();
        } catch (e) {
            console.error('Carpeta:', e);
            if (mia === vuelta) el('hojas-carpeta').innerHTML = '<div class="persona-vacio carpeta-vacia">No se pudo abrir la carpeta. Revisa tu conexión y vuelve a intentarlo.</div>';
        }
    };

    const soltar = () => { urls.forEach(x => URL.revokeObjectURL(x)); urls = []; };
    const cerrarYa = () => {
        vuelta++;
        porSalir = false;
        el('modal-carpeta').style.display = 'none';
        el('hojas-carpeta').innerHTML = '';
        soltar();
    };
    window.cerrarMiCarpeta = async () => {
        // A medio cerrarse, otro toque termina de golpe.
        cortarVuelo();
        if (el('modal-carpeta').style.display === 'none') return;
        if (!await volarAlInicio()) cerrarYa();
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
