// 25-carpeta.js — «Mi carpeta»: los documentos de quien tiene el teléfono, para
// enseñarlos en una auditoría.
//
// En el inicio hay una carpeta; dentro, otra por clasificación, con su
// pestaña, y en cada una una hoja por cada registro suyo —la firma de enterado de un incidente, la
// asistencia a una junta, un examen, una auditoría con sus fotos—. Tocar una la
// saca del montón y la deja entera ahí mismo, dentro de la carpeta, dibujada como
// la hoja impresa. La de encima del montón ya se ve así sin tocarla.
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
    let hechas = new Map();    // { índice: promesa de sus páginas }, mientras esté abierta
    const preguntasDe = {};    // { idEncuesta: [preguntas] }

    const esc = (t) => window.sanitizeForHTML(String(t ?? ''));
    const usuario = () => { try { return JSON.parse(localStorage.getItem('usuarioLogueado') || 'null'); } catch (e) { return null; } };
    const el = (id) => document.getElementById(id);
    const claveDe = (ev) => window.normalizarClasificacion(ev.category || 'General');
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
        const [resp, riesgos, mejoras, estandares, lideres] = await Promise.all([
            sb.from('evaluation_responses').select('id, evaluation_id, submitted_at, review_status, grades_json')
                .eq('employee_id', String(id)).neq('review_status', 'Falsa')
                .order('submitted_at', { ascending: false }).order('id', { ascending: false }),
            window.documentosDeRiesgos(id),
            window.documentosDeMejoras5S(id),
            window.documentosDeEstandares5S(id),
            window.documentosDeLideres(id),
            window.cargarEncuestasQuePuntuan()
        ]);
        if (resp.error) throw resp.error;
        const ids = [...new Set((resp.data || []).map(r => r.evaluation_id))];
        if (!ids.length) return mejoras.concat(estandares, lideres, riesgos);
        // Las de más dicen a quién del grupo le tocaba cada incidente.
        const evs = await sb.from('evaluations').select(await window.camposConOrigen(await window.camposConAplica(await window.camposConVigencia(
            'id, title, category, description, mode, created_at, is_obligatory, target_employees, target_positions, target_departments')))).in('id', ids);
        if (evs.error) throw evs.error;
        const porId = new Map((evs.data || []).map(e => [String(e.id), e]));
        const despliegues = await window.desplieguesDeLaCarpeta(evs.data || [], id);
        // El plan de mejora, el estándar de 5S y el ranking de líderes van al frente de su montón.
        return mejoras.concat(estandares, lideres, resp.data.filter(r => porId.has(String(r.evaluation_id)))
            .map(r => ({ r, ev: porId.get(String(r.evaluation_id)), despliegue: despliegues[String(r.evaluation_id)] || null })), riesgos);
    };

    // ---------- La carpeta abierta ----------
    let temas = new Map();
    // Al abrir un tema el montón está junto, con la del frente a la vista.
    const medirHueco = () => el('hojas-carpeta').style.setProperty('--hasta-abajo', `${window.innerHeight - document.querySelector('.carpeta-abierta').getBoundingClientRect().top}px`);
    window.addEventListener('resize', () => { if (el('modal-carpeta').style.display !== 'none') { guardarYa(); medirHueco(); } });
    const juntar = () => { const h = el('hojas-carpeta'); medirHueco(); h.scrollTop = h.scrollHeight; };
    // Lo mismo, a la vista: las que se jalaron vuelven a subir al montón antes de
    // que la tapa cierre, o se quedarían asomadas por debajo de ella. Y al abrir la
    // grande, al revés: las carpetas de dentro bajan y se reparten (`repartir`).
    const RECOGER = 320, REPARTIR = 480;
    const deslizar = (de, a, ms, sigue) => new Promise(ok => {
        const h = el('hojas-carpeta');
        // Parado el dedo: con la inercia de iOS, el desplazamiento se pelearía.
        h.style.overflowY = 'hidden';
        h.style.scrollSnapType = 'none';
        const t0 = performance.now();
        const paso = (t) => {
            // Interrumpido, ahí ya hay otra pantalla: no se le mueve el desplazamiento.
            const vivo = sigue(), x = vivo ? Math.min(1, Math.max(0, (t - t0) / ms)) : 1;
            if (vivo) h.scrollTop = de + (a - de) * (1 - (1 - x) ** 3);
            if (x < 1) { requestAnimationFrame(paso); return; }
            h.style.overflowY = h.style.scrollSnapType = '';
            ok();
        };
        requestAnimationFrame(paso);
    });
    const recoger = async (sigue) => {
        const h = el('hojas-carpeta'), fin = h.scrollHeight - h.clientHeight;
        // De un montón de ochenta sólo se ve el último tramo.
        if (fin - h.scrollTop >= 2) await deslizar(Math.max(h.scrollTop, fin - window.innerHeight), fin, RECOGER, sigue);
    };
    const repartir = (sigue) => {
        const h = el('hojas-carpeta');
        if (h.scrollTop > 1) deslizar(h.scrollTop, 0, REPARTIR, sigue);
    };
    // La única del montón que se ve entera enseña el documento de verdad.
    const enseñarUltima = async (i) => {
        const boton = document.querySelector(`#hojas-carpeta [data-hoja="${i}"]`);
        try {
            const { suyas, zona } = await paginasDe(i);
            zonas.set(suyas[0], { i, zona: zona && zona.hoja === 0 ? zona : null });
            if (boton.isConnected) boton.insertAdjacentHTML('beforeend', `<img class="carpeta-hoja-imagen" src="${suyas[0]}" alt="">`);
        } catch (e) { console.error('Hoja:', e); }
    };
    // Abierta, la del tema ocupa el sitio de la grande: la hoja toma su cartulina y
    // su pestaña, y la de «Documentos» queda debajo.
    const vestir = (deTema) => document.querySelector('.carpeta-abierta').classList.toggle('con-tema', deTema);
    // El nombre en la pestaña, partido en dos renglones si es largo: se parte a
    // mano porque Safari no mide bien un texto vertical que se envuelve solo.
    const etiquetaDe = (nombre) => {
        const p = String(nombre).split(' ');
        if (nombre.length < 14 || p.length < 2) return `<span>${esc(nombre)}</span>`;
        const cortes = p.slice(1).map((_, i) => [p.slice(0, i + 1).join(' '), p.slice(i + 1).join(' ')]);
        const [a, b] = cortes.sort((x, y) => Math.max(x[0].length, x[1].length) - Math.max(y[0].length, y[1].length))[0];
        return `<span class="en-dos">${esc(a)} <br>${esc(b)}</span>`;
    };
    const frenteDeTema = (g) => `<b>${esc(g.nombre)}</b>
        <span>${g.hojas.length} ${g.hojas.length === 1 ? 'documento' : 'documentos'}</span>
        <span>${esc(dia(docs[g.hojas[0]].r.submitted_at))}</span>`;
    const pintar = () => {
        const grupos = new Map();
        docs.forEach((d, i) => {
            const k = claveDe(d.ev);
            if (!grupos.has(k)) grupos.set(k, { k, nombre: d.ev.category || 'General', hojas: [] });
            grupos.get(k).hojas.push(i);
        });
        const lista = [...grupos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
        if (!grupos.has(separador)) separador = null;
        const abierta = separador !== null;
        const cerradas = !abierta && lista.length > 0;
        temas = grupos;
        vestir(abierta);
        el('hojas-carpeta').className = `hojas-carpeta ${cerradas ? 'son-temas' : abierta ? 'esta-abierta' : ''}`;
        el('separadores-carpeta').innerHTML = abierta
            ? `<button type="button" class="carpeta-tema-pestana" title="Cerrar esta carpeta" aria-label="${esc(grupos.get(separador).nombre)}: cerrar esta carpeta">${etiquetaDe(grupos.get(separador).nombre)}</button>` : '';

        if (abierta) el('hojas-carpeta').classList.toggle('son-dobles', !!docs[grupos.get(separador).hojas[0]].doble);
        // Las carpetas de los temas, apiladas: de cada una se ve la franja de
        // arriba y su pestaña. Las hojas, igual.
        if (cerradas) {
            medirHueco();
            el('hojas-carpeta').style.setProperty('--ultima', Math.min(8, lista.length - 1));
            // El tope va suelto delante de cada una, que es `sticky` y se mueve: así
            // la pila no se queda parada con un nombre a medio tapar.
            el('hojas-carpeta').innerHTML = lista.map((g, n) => `
            <span class="tope-tema" style="--n:${n}"></span>
            <button type="button" class="carpeta-tema" data-separador="${esc(g.k)}" style="--n:${n}">
                <span class="carpeta-tema-cuerpo">
                    <span class="carpeta-tema-pestana">${etiquetaDe(g.nombre)}</span>
                    <span class="carpeta-tema-fondo" aria-hidden="true"><span></span></span>
                    <span class="carpeta-tema-frente">${frenteDeTema(g)}</span>
                </span>
            </button>`).join('');
            return;
        }
        // La más reciente va al frente, o sea la última: las de atrás se asoman por
        // arriba al jalarla hacia abajo.
        const hojas = abierta ? [...grupos.get(separador).hojas].reverse() : [];
        el('hojas-carpeta').innerHTML = hojas.length ? hojas.map((i, n) => {
            const { r, ev, despliegue, pie } = docs[i];
            return `
            <button type="button" class="carpeta-hoja" data-hoja="${i}" style="--p:${hojas.length - 1 - n}">
                <span class="carpeta-hoja-pie"><span>${esc(dia(r.submitted_at))}</span><b>${esc(pie || (despliegue ? window.resumenDeDespliegue(despliegue) : estadoDe(r)))}</b></span>
                <span class="carpeta-hoja-titulo">${esc(ev.title)}</span>
                <span class="carpeta-hoja-renglones" aria-hidden="true"></span>
            </button>`;
        }).join('') : `<div class="persona-vacio carpeta-vacia">Todavía no tienes documentos. Aquí se guarda cada encuesta que contestas y cada firma que das.</div>`;
        if (hojas.length) enseñarUltima(hojas[hojas.length - 1]);
    };

    // ---------- Abrir y cerrar una carpeta ----------
    // Lo hace una copia suelta de la carpeta, en dos tiempos: cerrada, crece desde
    // donde está hasta el sitio donde queda abierta; y ahí **la tapa gira sobre su
    // lomo**, el de la izquierda, como un libro, y se va de la pantalla por ese
    // lado. Lo de dentro no se mueve: es la pantalla de verdad, que ya está
    // dibujada debajo en su sitio. Cerrar es lo mismo al revés. Va igual en la
    // del inicio que en las de adentro.
    //
    // Si algo corta el viaje (`cortarVuelo`), se quita la copia y no falta nada.
    const VIAJE = 360, GIRO = 850;
    let enVuelo = null;
    const quieto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate;
    const esperar = (ms) => new Promise(ok => setTimeout(ok, ms));
    const caja = (n) => { const x = n && n.getBoundingClientRect(); return x && x.width > 20 && x.height > 20 ? x : null; };
    const cortarVuelo = () => { if (!enVuelo) return; const v = enVuelo; enVuelo = null; v.nodo.remove(); v.alCortar.forEach(f => f()); };

    const nuevoVuelo = ({ frente, nombre, clase }) => {
        cortarVuelo();
        const nodo = document.createElement('div');
        nodo.className = `carpeta-vuelo ${clase || ''}`;
        nodo.setAttribute('aria-hidden', 'true');
        nodo.innerHTML = `<div class="vuelo-carpeta">
            <span class="carpeta-tema-pestana">${nombre ? etiquetaDe(nombre) : ''}</span>
            <span class="vuelo-fondo"></span><span class="vuelo-papel"></span>
            <span class="vuelo-tapa"><span class="vuelo-cara">${frente}</span><span class="vuelo-cara vuelo-cara--dentro"></span></span></div>`;
        // Va dentro de la hoja y no en `<body>`: abrirla ancla el fondo y mueve el
        // desplazamiento, y Safari en iOS dejaba la copia corrida hacia arriba esa medida.
        ['click', 'touchstart', 'mousedown'].forEach(x => nodo.addEventListener(x, e => e.stopPropagation(), { passive: true }));
        el('modal-carpeta').appendChild(nodo);
        const v = { nodo, alCortar: [], q: (x) => nodo.querySelector(x) };
        enVuelo = v;
        return v;
    };
    // Cada punta es { caja, radio, asoma }: `asoma` es la tira de papel que la
    // tapa deja ver a la derecha.
    const medidas = (p) => ({ left: `${p.caja.left}px`, top: `${p.caja.top}px`, width: `${p.caja.width}px`, height: `${p.caja.height}px`, borderRadius: p.radio });
    const poner = (v, p) => { Object.assign(v.q('.vuelo-carpeta').style, medidas(p)); v.q('.vuelo-tapa').style.right = `${p.asoma}px`; };
    // La pestaña crece con la carpeta: las mismas medidas que en estilos.css.
    const PESTANA = { cerrada: { top: '4px', height: '91px', fontSize: '0.65rem' }, abierta: { top: '7%', height: '150px', fontSize: '0.84rem' },
        inicio: { top: '7%', height: '34%', width: '15px' }, hoja: { top: '7%', height: '150px', width: '27px' } };
    const viajar = async (v, de, a) => {
        const op = { duration: VIAJE, easing: 'cubic-bezier(.4,.05,.2,1)', fill: 'both' };
        v.q('.vuelo-carpeta').animate([medidas(de), medidas(a)], op);
        v.q('.vuelo-tapa').animate([{ right: `${de.asoma}px` }, { right: `${a.asoma}px` }], op);
        if (de.pestana) v.q('.carpeta-tema-pestana').animate([PESTANA[de.pestana], PESTANA[a.pestana]], op);
        await esperar(VIAJE);
        return enVuelo === v;
    };
    const girarTapa = async (v, abrir) => {
        const ms = abrir ? GIRO : GIRO * 0.75, orden = (x) => abrir ? x : [...x].reverse();
        // Mientras gira, lo que se ve debajo es la pantalla de verdad.
        v.nodo.classList.add('sin-fondo');
        v.q('.vuelo-tapa').animate(orden(['rotateY(0deg)', 'rotateY(-125deg)']).map(transform => ({ transform })), { duration: ms, easing: 'cubic-bezier(.4,.1,.5,.95)', fill: 'both' });
        // Al final se apagan sus caras y no ella: con opacidad, un elemento deja
        // de girar en tres dimensiones.
        const luz = [[1, 0, 0], [1, 0.3, 0.75], [0, 0.35, 1]].map(([opacity, x, o]) => ({ opacity, boxShadow: `inset 0 0 0 600px rgba(70,45,0,${x})`, offset: abrir ? o : 1 - o }));
        v.nodo.querySelectorAll('.vuelo-cara').forEach(c => c.animate(orden(luz), { duration: ms, fill: 'both' }));
        await esperar(ms);
        v.nodo.classList.remove('sin-fondo');
        return enVuelo === v;
    };
    const tapar = (v, nodos) => {
        nodos.forEach(n => { n.style.visibility = 'hidden'; });
        const ver = () => nodos.forEach(n => { n.style.visibility = ''; });
        v.alCortar.push(ver);
        return ver;
    };

    const enInicio = () => {
        const b = document.querySelector('.carpeta-inicio');
        const c = caja(b);
        return c && { b, punta: { caja: c, radio: '3px 7px 7px 3px', asoma: c.width * 0.05, pestana: 'inicio' } };
    };
    const enHoja = () => {
        const h = document.querySelector('.carpeta-abierta');
        return { caja: h.getBoundingClientRect(), radio: '3px 10px 10px 3px', asoma: 9, pestana: 'hoja' };
    };
    const enTema = (t) => ({ caja: t.querySelector('.carpeta-tema-cuerpo').getBoundingClientRect(), radio: '3px 7px 7px 3px', asoma: 8, pestana: 'cerrada' });
    const enPanel = () => ({ ...enHoja(), pestana: 'abierta' });
    const TAPA_INICIO = '<span class="carpeta-inicio-titulo">Documentos</span>';
    const temaDe = (k) => [...document.querySelectorAll('#hojas-carpeta .carpeta-tema')].find(t => t.dataset.separador === k);
    const vueloDeTema = (k) => nuevoVuelo({
        clase: 'es-tema',
        nombre: temas.get(k).nombre,
        frente: `<span class="carpeta-tema-frente">${frenteDeTema(temas.get(k))}</span>`
    });

    let alturaDeTemas = 0;
    const abrirTema = async (k) => {
        cortarVuelo();
        const h = el('hojas-carpeta'), sep = el('separadores-carpeta');
        const t = temaDe(k);
        alturaDeTemas = h.scrollTop;
        separador = k;
        if (!t || quieto()) { pintar(); juntar(); return; }

        const v = vueloDeTema(k), de = enTema(t);
        // Las demás se quedan atrás: una foto de ellas que se apaga.
        const c = h.getBoundingClientRect(), pila = h.cloneNode(true);
        pila.removeAttribute('id');
        pila.className = 'hojas-carpeta son-temas carpeta-pila';
        Object.assign(pila.style, { left: `${c.left}px`, top: `${c.top}px`, width: `${c.width}px`, height: `${c.height}px` });
        [...pila.querySelectorAll('.carpeta-tema')].find(x => x.dataset.separador === k).style.visibility = 'hidden';
        v.nodo.prepend(pila);
        pila.scrollTop = alturaDeTemas;
        pila.animate([{ opacity: 1 }, { opacity: 0 }], { duration: VIAJE, easing: 'ease-in', fill: 'forwards' });

        pintar();
        juntar();
        const ver = tapar(v, [h, sep]), a = enPanel();
        // Hasta que llega, detrás se sigue viendo la carpeta grande.
        vestir(false);
        v.alCortar.push(() => vestir(separador !== null));
        if (!await viajar(v, de, a)) return;
        vestir(true);
        ver();
        if (await girarTapa(v, true)) cortarVuelo();
    };
    window.volverATemasDeCarpeta = async () => {
        cortarVuelo();
        const h = el('hojas-carpeta'), k = separador;
        const volver = () => { separador = null; pintar(); h.scrollTop = alturaDeTemas; };
        if (quieto() || !temas.has(k)) { volver(); return; }
        const v = vueloDeTema(k), de = enPanel();
        poner(v, de);
        v.alCortar.push(() => { if (separador === k) volver(); });
        v.nodo.style.visibility = 'hidden';
        await recoger(() => enVuelo === v);
        if (enVuelo !== v) return;
        v.nodo.style.visibility = '';
        if (!await girarTapa(v, false)) return;
        volver();
        const t = temaDe(k);
        tapar(v, [t]);
        h.animate([{ opacity: 0 }, { opacity: 1 }], { duration: VIAJE });
        if (await viajar(v, de, enTema(t))) cortarVuelo();
    };

    const volarAlInicio = async () => {
        const ini = enInicio();
        if (!ini || quieto()) return false;
        const v = nuevoVuelo({ frente: TAPA_INICIO, clase: 'es-inicio' }), de = enHoja();
        poner(v, de);
        tapar(v, [ini.b]);
        v.alCortar.push(cerrarYa);
        v.nodo.style.visibility = 'hidden';
        await recoger(() => enVuelo === v);
        if (enVuelo !== v) return true;
        v.nodo.style.visibility = '';
        if (!await girarTapa(v, false)) return true;
        // La hoja se cierra al llegar: antes, soltar el fondo correría la copia.
        const modal = el('modal-carpeta'), op = { duration: VIAJE, fill: 'forwards' }, claro = modal.animate([{}, { backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)' }], op);
        v.alCortar.push(() => claro.cancel());
        tapar(v, [document.querySelector('.carpeta-abierta')]);
        if (await viajar(v, de, (enInicio() || ini).punta)) cortarVuelo();
        return true;
    };
    const volarALaHoja = async () => {
        const ini = enInicio();
        if (!ini || quieto()) return;
        const v = nuevoVuelo({ frente: TAPA_INICIO, clase: 'es-inicio' });
        const ver = tapar(v, [document.querySelector('.carpeta-abierta')]);
        tapar(v, [ini.b]);
        if (!await viajar(v, ini.punta, enHoja())) return;
        ver();
        if (await girarTapa(v, true)) cortarVuelo();
    };

    window.abrirMiCarpeta = async () => {
        const u = usuario();
        if (!u || !u.id) return;
        cortarVuelo();
        const mia = ++vuelta;
        if (deQuien !== String(u.id)) docs = null;
        separador = null;
        el('hojas-carpeta').className = 'hojas-carpeta';
        vestir(false);
        deQuien = String(u.id);
        el('modal-carpeta').style.display = 'flex';
        el('separadores-carpeta').innerHTML = '';
        el('hojas-carpeta').innerHTML = '<div class="persona-vacio carpeta-vacia">Abriendo tu carpeta…</div>';
        const vuelo = volarALaHoja();
        try {
            const nuevos = await cargar(u.id);
            if (mia !== vuelta) return;
            docs = nuevos;
            pintar();
            if (quieto()) return;
            // Juntas mientras gira la tapa; abierta, se reparten.
            juntar();
            await vuelo;
            const sigue = () => mia === vuelta && separador === null && !enVuelo;
            if (sigue()) repartir(sigue);
        } catch (e) {
            console.error('Carpeta:', e);
            if (mia === vuelta) el('hojas-carpeta').innerHTML = '<div class="persona-vacio carpeta-vacia">No se pudo abrir la carpeta. Revisa tu conexión y vuelve a intentarlo.</div>';
        }
    };

    const soltar = () => { urls.forEach(x => URL.revokeObjectURL(x)); urls = []; hechas = new Map(); zonas.clear(); };
    const cerrarYa = () => {
        vuelta++;
        guardarYa();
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
    const ESCALA = 2.7;
    // Todo en una sola hoja si se puede: se encogen primero las fotos y después la
    // letra, hasta donde impresa se sigue leyendo (~11 puntos). De más grande a más
    // chico: [letra, alto de las fotos].
    const TAMANOS = [560, 530, 500, 470, 440, 410, 380].map(f => [1, f]).concat([1, 0.92, 0.85, 0.78].flatMap(t => [340, 300, 260, 220, 180].map(f => [t, f])), [[0.78, 140], [0.78, 110]]);
    const AZUL = '#007aff', NEGRO = '#111', GRIS = '#555', LINEA = '#999';

    // `despliegue` es lo de un supervisor con un incidente: su hoja lleva además el
    // reporte, quién de su grupo firmó y qué hizo en su área, que es lo que se le
    // pide en una auditoría. Todo en la primera, a la vista sin tocarla.
    window.hojasDeRegistro = async ({ r, ev, preguntas, despliegue, reporte }) => {
        const emp = (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(r.employee_id)) || {};
        const respuestas = r.answers_json || {}, notas = r.grades_json || {};
        const enviada = new Date(r.submitted_at);
        // El filtro de la hoja de detalle: lo agregado después no se contestó.
        const suyas = preguntas.filter(q => !(q.created_at && +new Date(q.created_at) > +enviada + 60000 && !respuestas[q.id]));
        const fotoArea = window.fotoDeArea(r);
        const fotos = new Map(await Promise.all([
            ...suyas.filter(q => window.esPreguntaDeFoto(q) && respuestas[q.id])
                .map(async q => [String(q.id), await imagen(respuestas[q.id])]),
            ...(fotoArea ? [(async () => ['area', await imagen(fotoArea)])()] : [])
        ]));

        const fotoReporte = despliegue && reporte ? await imagen(reporte.url) : null;
        const fotoContramedida = despliegue && despliegue.fila && despliegue.fila.foto ? await imagen(despliegue.fila.foto) : null;

        const lienzos = [];
        let zona = null;   // dónde quedó el botón de responder, en partes de la hoja
        const pluma = document.createElement('canvas').getContext('2d');   // para medir sin lienzo
        // La letra se encoge ensanchando la hoja: los márgenes y el pie no cambian.
        // `enSeco` sólo cuenta cuántas hojas saldrían.
        // Con `alLado`, un reporte alargado va a la derecha a todo lo alto y lo demás en
        // una columna a su izquierda: encima quedaba tan angosto que no se leía.
        const componer = ([t, altoFoto, alLado], enSeco) => {
        const ANCHO = 620 / t, ALTO = 802 / t, M = 40 / t, UTIL = ANCHO - M * 2, FONDO = ALTO - 62 / t;
        let c = pluma, y, cuantas = 0;
        const nueva = () => {
            cuantas++;
            y = M;
            if (enSeco) return;
            const l = document.createElement('canvas');
            l.width = Math.round(620 * ESCALA); l.height = Math.round(802 * ESCALA);
            c = l.getContext('2d');
            c.scale(ESCALA * t, ESCALA * t);
            c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO);
            lienzos.push(l);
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
        const mide = (texto, ancho, talla = 15, estilo = '') => { fuente(talla, estilo); return partir(texto, ancho).length * talla * 1.35; };
        const raya = (x1, x2, z, color = LINEA, grosor = 1) => {
            c.strokeStyle = color; c.lineWidth = grosor;
            c.beginPath(); c.moveTo(x1, z); c.lineTo(x2, z); c.stroke();
        };
        // Entera y sin deformar, en un hueco de `ancho` por `alto` como mucho.
        // Las evidencias, con su marco y centradas en la hoja; la firma, sobre su raya.
        const foto = (img, x, ancho, alto, marco) => {
            const e = Math.min(ancho / img.naturalWidth, alto / img.naturalHeight, 1.6);
            const w = img.naturalWidth * e, h = img.naturalHeight * e;
            cabe(h + 12);
            if (marco) x += (ancho - w) / 2;
            c.drawImage(img, x, y + 6, w, h);
            if (marco) { c.strokeStyle = LINEA; c.lineWidth = 1; c.strokeRect(x, y + 6, w, h); }
            y += h + 12;
            return w;
        };

        nueva();
        // Encabezado: qué documento es y cómo salió, de quién, y en un renglón lo
        // demás. Sin recuadros, que se llevaban un tercio de la hoja.
        const sello = window.selloDeRevision(r), estado = estadoDe(r), cifra = /%$/.test(estado);
        const deApoyo = r.relevo_de && (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(r.relevo_de));
        fuente(11, 'bold'); c.fillStyle = GRIS; c.fillText((ev.category || 'General').toUpperCase(), M, y + 2);
        c.textAlign = 'right'; fuente(11); c.fillText(`Folio ${r.id}`, ANCHO - M, y + 2);
        const talla = cifra ? 30 : 17;
        fuente(talla, 'bold');
        const anchoEstado = c.measureText(estado).width;
        c.fillStyle = cifra ? window.colorIOS(parseInt(estado, 10)) : NEGRO;
        c.fillText(estado, ANCHO - M, y + (cifra ? 34 : 30)); c.textAlign = 'left';
        y += 8;
        parrafo(ev.title, { talla: 23, estilo: 'bold', ancho: UTIL - anchoEstado - 20 });
        y += 5; raya(M, ANCHO - M, y, NEGRO, 1.5); y += 5;

        // El puesto y el departamento son los de hoy —la respuesta no guarda los de
        // aquel día— y por eso se dice.
        const puesto = [emp.puesto, emp.dept].filter(Boolean).join(', ');
        parrafo(emp.name || (usuario() || {}).name || '', { talla: 15, estilo: 'bold' });
        parrafo([`No. ${r.employee_id}`, puesto && `${puesto} (puesto actual)`].filter(Boolean).join(' · '), { talla: 12, color: GRIS });
        y += 7;
        const datos = [
            ['Fecha', dia(r.submitted_at, true)],
            ['Área', [r.employee_area, emp.area].find(a => a && a !== 'Sin Área')],
            sello.estado === 'firmada' ? [`Revisó${sello.fecha ? ` · ${dia(sello.fecha)}` : ''}`, sello.nombre] : null,
            deApoyo ? ['En apoyo de', deApoyo.name] : null,
            despliegue ? ['Incidente de', window.ORIGEN_DEL_INCIDENTE[ev.incidente_de]] : null
        ].filter(d => d && d[1]);
        const paso = UTIL / datos.length;
        fuente(12.5);
        const textos = datos.map(d => partir(d[1], paso - 14));
        datos.forEach(([rotulo], n) => {
            const x = M + n * paso;
            fuente(10); c.fillStyle = GRIS; c.fillText(rotulo, x, y + 9);
            fuente(12.5); c.fillStyle = NEGRO;
            textos[n].forEach((l, k) => c.fillText(l, x, y + 24 + k * 15));
        });
        y += 16 + Math.max(...textos.map(t => t.length)) * 15;
        raya(M, ANCHO - M, y);
        y += 8;
        let COL = UTIL;
        zona = null;
        // Con el reporte a la vista, lo que pasó ya se lee en él.
        if (!fotoReporte && ev.description && ev.description.trim()) { parrafo(ev.description.trim(), { talla: 14, color: GRIS }); y += 8; }
        if (fotoReporte) {
            let w;
            if (alLado) {
                const razon = fotoReporte.naturalHeight / fotoReporte.naturalWidth;
                w = Math.min(UTIL * 0.54, (FONDO - y - 10) / razon);
                c.drawImage(fotoReporte, ANCHO - M - w, y + 6, w, w * razon);
                c.strokeStyle = LINEA; c.lineWidth = 1; c.strokeRect(ANCHO - M - w, y + 6, w, w * razon);
                COL = UTIL - w - 20;
            } else w = foto(fotoReporte, M, UTIL, altoFoto, true);
            // Si se lee aquí, no hace falta repetirlo en una página detrás.
            reporte.seLee = w * t * ESCALA >= Math.min(850, fotoReporte.naturalWidth * 0.95);
        }
        if (fotos.get('area')) { parrafo('Foto del área', { talla: 13, color: GRIS }); foto(fotos.get('area'), M, UTIL, Math.min(altoFoto, 340) * 0.85, true); }

        suyas.forEach((q, i) => {
            const valor = respuestas[q.id];
            // La suya va con las de su grupo.
            if (despliegue && window.esPreguntaDeFirma(q)) return;
            const X = M + 28;
            const suya = fotos.get(String(q.id));
            const p = window.puntuacionDePregunta(q, notas[q.id], valor);
            const puntua = !window.esPreguntaDeConstancia(q);
            const nota = !puntua ? '' : p.estado === 'Correcto' || p.estado === 'Incorrecto' ? p.estado : p.pct === null ? '' : p.puntos;
            const enunciado = window.esPreguntaDeCursoPrevio(q) ? `Curso previo requerido: ${window.cursoDeLaPregunta(q)}` : window.enunciadoDePregunta(q);
            const texto = puntua || window.esPreguntaDeCursoPrevio(q) ? window.respuestaEnTexto(q, valor) : '';
            const guia = q.question_type === 'range' && texto ? window.textoGuiaDeValor(q, valor) : '';
            // En una escala ya calificada el número va a la derecha: aquí, sólo lo
            // que significa.
            const dicho = (q.question_type === 'range' && nota ? guia : [texto || 'Sin contestar', guia].filter(Boolean).join(' — ')).replace(/\n\s*\n/g, '\n');
            const motivo = window.motivoDePregunta(r, q.id);
            const anchoEnunciado = UTIL - 28 - (nota ? 100 : 0);
            y += 12;
            // Una pregunta no se parte entre dos hojas: si no cabe entera, pasa a la
            // siguiente. Sólo una que se lleve más de media hoja se deja partir.
            const comun = mide(enunciado, anchoEnunciado, 15, 'bold') + 4 + (motivo ? mide(`Comentario: ${motivo}`, UTIL - 28, 14, 'italic') : 0);
            const entera = comun + (dicho ? mide(dicho, UTIL - 28) : 0);
            cabe(window.esPreguntaDeFirma(q) ? comun + 126 : !suya ? (entera < ALTO / 2 ? Math.max(70, entera) : 70) : comun + Math.min(altoFoto, 1.6 * suya.naturalHeight, UTIL * suya.naturalHeight / suya.naturalWidth) + 12);
            fuente(15, 'bold'); c.fillStyle = NEGRO; c.fillText(`${i + 1}.`, M, y + 15);
            if (nota) { c.textAlign = 'right'; c.fillText(nota, ANCHO - M, y + 15); c.textAlign = 'left'; }
            parrafo(enunciado, { x: X, ancho: anchoEnunciado, estilo: 'bold' });
            y += 4;

            const img = suya;
            if (window.esPreguntaDeFirma(q)) {
                // El sello en vez del dibujo, también en las de antes.
                const f = window.datosDeFirma(valor, r);
                if (!f) parrafo('Sin firma', { x: X, color: GRIS });
                else {
                    const LADO = 100, xt = X + LADO + 14;
                    if (!enSeco) window.dibujarQrDeFirma(c, X, y + 4, LADO, f.numero, f.codigo);
                    const abajo = y + LADO + 12;
                    y += 9;
                    parrafo(f.titulo.toUpperCase(), { x: xt, ancho: ANCHO - M - xt, talla: 10, estilo: 'bold', color: GRIS });
                    parrafo(f.nombre || (usuario() || {}).name || '', { x: xt, ancho: ANCHO - M - xt, talla: 15, estilo: 'bold' });
                    parrafo(`No. ${f.numero}`, { x: xt, ancho: ANCHO - M - xt, talla: 12, color: GRIS });
                    parrafo(f.cuando, { x: xt, ancho: ANCHO - M - xt, talla: 12, color: GRIS });
                    parrafo(f.codigo, { x: xt, ancho: ANCHO - M - xt, talla: 12, color: GRIS });
                    y = Math.max(y, abajo);
                }
            } else if (window.esPreguntaDeFoto(q)) {
                if (img) foto(img, M, UTIL, altoFoto, true);
                else parrafo(valor ? 'La fotografía no se pudo cargar.' : 'Sin fotografía', { x: X, color: GRIS });
            } else if (window.esPreguntaDeAsistencia(q)) {
                parrafo(valor === window.TEXTO_ASISTENCIA ? `Asistió · registrado el ${dia(r.submitted_at, true)}` : 'Sin registrar', { x: X });
            } else {
                if (dicho) parrafo(dicho, { x: X });
            }
            if (motivo) parrafo(`Comentario: ${motivo}`, { x: X, talla: 14, estilo: 'italic', color: GRIS });
        });
        if (despliegue) {
            const { firmaron, faltan, fila: f } = despliegue;
            const seccion = (titulo) => { cabe(80); y += 8; parrafo(titulo, { estilo: 'bold', ancho: COL }); y += 3; raya(M, M + COL, y); y += 4; };
            seccion(`${alLado ? 'Firmas de' : 'Firmas de enterado ·'} su grupo: ${firmaron.length} de ${firmaron.length + faltan.length}`);
            // El sello de cada quien con su QR, el del supervisor primero; quien falta
            // deja su lugar vacío.
            const deFirma = suyas.find(q => window.esPreguntaDeFirma(q));
            const mia = deFirma ? window.datosDeFirma(respuestas[deFirma.id], r) : null;
            const todos = [{ ...emp, id: r.employee_id, name: emp.name || (usuario() || {}).name || '', firmo: mia && r.submitted_at, firma: mia }, ...firmaron, ...faltan];
            const columnas = !alLado ? 3 : todos.length > 5 ? 2 : 1, lado = columnas === 2 ? 42 : 54, paso = COL / columnas, ancho = paso - lado - 12;
            todos.forEach((e, n) => {
                const col = n % columnas;
                if (col === 0) { cabe(72); y += 68; }
                const x = M + col * paso, arriba = y - 62;
                if (!e.firmo) {
                    c.strokeStyle = LINEA; c.lineWidth = 1; c.setLineDash([3, 3]);
                    c.strokeRect(x + 4, arriba + 4, lado - 8, lado - 8); c.setLineDash([]);
                } else if (e.firma && !enSeco) window.dibujarQrDeFirma(c, x, arriba, lado, e.id, e.firma.codigo);
                const xt = x + lado + 7;
                let yt = arriba + 10;
                const renglon = (texto, talla, estilo, color) => { fuente(talla, estilo); c.fillStyle = color; c.fillText(texto, xt, yt); yt += talla * 1.22; };
                fuente(11.5, 'bold');
                partir(e.name, ancho).slice(0, 2).forEach(l => renglon(l, 11.5, 'bold', NEGRO));
                renglon(`No. ${e.id}`, 10, '', GRIS);
                if (!e.firmo) renglon('Falta su firma', 10.5, 'bold', '#b91c1c');
                else {
                    renglon(dia(e.firmo), 10, '', GRIS);
                    if (e.firma) renglon(e.firma.codigo, 10, '', GRIS);
                }
            });
            y += 4;
            const tocable = (x, z, w, h) => { zona = { hoja: cuantas - 1, x: x / ANCHO, y: z / ALTO, w: w / ANCHO, h: h / ALTO }; };
            if (f || window.pideDespliegue(ev)) seccion('En su área');
            if (f) {
                fuente(13); c.fillStyle = AZUL; c.textAlign = 'right'; c.fillText('Cambiar', M + COL, y - 12); c.textAlign = 'left';
                tocable(M + COL - 80, y - 34, 90, 38);
            }
            if (!f && window.pideDespliegue(ev)) {
                cabe(48); y += 6;
                c.fillStyle = AZUL; c.beginPath();
                if (c.roundRect) c.roundRect(M, y, COL, 38, 9); else c.rect(M, y, COL, 38);
                c.fill();
                fuente(15, 'bold'); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('Responder si aplica en mi área', M + COL / 2, y + 24); c.textAlign = 'left';
                tocable(M, y - 4, COL, 46);
                y += 42;
            } else if (f && !f.aplica) parrafo(`No aplica: ${f.motivo}`, { talla: 14, ancho: COL });
            else if (f) {
                // La foto va a la derecha del texto; en la columna, debajo.
                let lado = 0, h = 0;
                if (fotoContramedida && !alLado) {
                    const e = Math.min(210 / fotoContramedida.naturalWidth, Math.min(altoFoto, 125) / fotoContramedida.naturalHeight, 1.6);
                    lado = fotoContramedida.naturalWidth * e; h = fotoContramedida.naturalHeight * e;
                    cabe(h + 8);
                    c.drawImage(fotoContramedida, ANCHO - M - lado, y + 4, lado, h);
                    lado += 16;
                }
                const abajo = y + h + 8, hoja = cuantas;
                [['Equipo o trabajo parecido', f.equipo], ['Contramedida', f.contramedida],
                    ['Estado', f.cerrada_en ? `Realizada el ${dia(f.cerrada_en, true)}` : `Pendiente, para el ${dia(`${f.fecha_compromiso}T12:00:00`, true)}`]].forEach(([rotulo, texto]) => {
                    parrafo(rotulo, { talla: 10.5, color: GRIS, ancho: COL - lado });
                    parrafo(texto, { talla: 14, ancho: COL - lado });
                    y += 3;
                });
                if (hoja === cuantas) y = Math.max(y, abajo);
                if (fotoContramedida && alLado) foto(fotoContramedida, M, COL, Math.max(90, Math.min(260, FONDO - y - 14)), true);
            }
        }
        return cuantas;
        };
        let mejor = TAMANOS[0], menos = Infinity;
        // Si un grupo grande no cabe en la columna, se vuelve al acomodo de siempre.
        const alargado = fotoReporte && fotoReporte.naturalHeight > fotoReporte.naturalWidth * 1.2;
        const tamanos = (alargado ? [1, 0.92, 0.85, 0.78].map(k => [k, 0, true]) : []).concat(TAMANOS);
        for (const tamano of tamanos) {
            const n = componer(tamano, true);
            if (n < menos) { menos = n; mejor = tamano; }
            if (n === 1) break;
        }
        componer(mejor);

        const ANCHO = 620, ALTO = 802, M = 40;
        const hoy = dia(new Date(), true);
        const blobs = await Promise.all(lienzos.map((l, n) => {
            const k = l.getContext('2d');
            k.setTransform(ESCALA, 0, 0, ESCALA, 0, 0);
            k.textAlign = 'left'; k.font = '11px Helvetica, Arial, sans-serif'; k.fillStyle = GRIS;
            k.strokeStyle = LINEA; k.lineWidth = 1;
            k.beginPath(); k.moveTo(M, ALTO - 50); k.lineTo(ANCHO - M, ALTO - 50); k.stroke();
            k.fillText(`Panel de Mantenimiento · consultado el ${hoy}`, M, ALTO - 34);
            k.textAlign = 'right'; k.fillText(`Folio ${r.id} · Hoja ${n + 1} de ${lienzos.length}${n + 1 < lienzos.length ? ` · continúa en la ${n + 2}` : ''}`, ANCHO - M, ALTO - 34);
            return new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.9));
        }));
        blobs.zona = zona;
        return blobs;
    };

    // La hoja es una imagen, así que lo que se toca de ella se sabe por el sitio:
    // el botón de responder de un incidente, en el montón y con la hoja fuera.
    const zonas = new Map();   // url de la página → { i, zona }
    const tocaResponder = (img, e) => {
        const d = img && zonas.get(img.src), z = d && d.zona;
        if (!z) return false;
        const c = img.getBoundingClientRect(), x = (e.clientX - c.left) / c.width, y = (e.clientY - c.top) / c.height;
        if (x < z.x || x > z.x + z.w || y < z.y || y > z.y + z.h) return false;
        window.abrirDespliegue(docs[d.i].ev.id);
        return true;
    };
    // Contestado, la hoja se vuelve a dibujar donde estaba.
    window.addEventListener('despliegue-guardado', async (e) => {
        if (!docs || el('modal-carpeta').style.display === 'none') return;
        const i = docs.findIndex(d => d.despliegue && String(d.ev.id) === e.detail.evaluation_id);
        const boton = i >= 0 && document.querySelector(`#hojas-carpeta [data-hoja="${i}"]`);
        if (!boton) return;
        docs[i].despliegue.fila = e.detail;
        hechas.delete(i);
        boton.querySelector('.carpeta-hoja-pie b').innerText = window.resumenDeDespliegue(docs[i].despliegue);
        try { await paginasDe(i); } catch (err) { console.error('Hoja:', err); }
        const abierta = fuera === boton;
        if (abierta) guardarYa();
        const vieja = boton.querySelector('.carpeta-hoja-imagen');
        if (vieja) { vieja.remove(); enseñarUltima(i); }
        if (abierta) abrirHoja(boton);
    });

    // Las páginas de un documento: las suyas, ya dibujadas, y su material.
    const paginasDe = (i) => {
        if (!hechas.has(i)) {
            const mapa = hechas;
            const p = (async () => {
                const d = docs[i], id = d.ev.id;
                // La evaluación de riesgos de un mes no es una encuesta: se dibuja sola.
                if (d.dibujar) {
                    const suyas = (await d.dibujar(imagen)).map(b => URL.createObjectURL(b));
                    if (mapa !== hechas) { suyas.forEach(u => URL.revokeObjectURL(u)); throw new Error('carpeta cerrada'); }
                    urls.push(...suyas);
                    return { suyas, zona: null, material: [] };
                }
                const [resp, preg, portadas] = await Promise.all([
                    sb.from('evaluation_responses').select('*').eq('id', d.r.id).single(),
                    preguntasDe[id] ? { data: preguntasDe[id] } : sb.from('evaluation_questions').select('*').eq('evaluation_id', id).order('order_index'),
                    window.portadasDeEncuestas([id]).catch(() => ({}))
                ]);
                if (resp.error || preg.error) throw resp.error || preg.error;
                preguntasDe[id] = preg.data || [];
                const p1 = portadas[String(id)], reporte = p1 && { url: p1.url };
                // La observación llenada en la aplicación es su propia hoja.
                const observacion = (resp.data.answers_json || {})[window.LLAVE_OBSERVACION];
                const blobs = observacion ? [await window.hojaDeObservacion(observacion)] : (resp.data.answers_json || {})[window.LLAVE_NIVELES] ? await window.hojaDeAutoevaluacion(resp.data, preguntasDe[id]) : await window.hojasDeRegistro({ r: resp.data, ev: d.ev, preguntas: preguntasDe[id], despliegue: d.despliegue, reporte });
                // Cerrada mientras se dibujaba: nadie las soltaría después.
                if (mapa !== hechas) throw new Error('carpeta cerrada');
                const suyas = blobs.map(b => URL.createObjectURL(b));
                urls.push(...suyas);
                return { suyas, zona: blobs.zona, material: ((p1 || {}).paginas || []).slice(reporte && reporte.seLee ? 1 : 0).map(url => ({ url, papel: true })) };
            })();
            hechas.set(i, p);
            p.catch(() => mapa.delete(i));   // sin red la primera vez, la segunda puede salir
        }
        return hechas.get(i);
    };

    // El documento se ve dentro de la carpeta: es el visor de imágenes de siempre
    // —su zoom y sus páginas— metido en ella en vez de a pantalla completa.
    const visor = el('modal-visor'), casaDelVisor = visor.parentNode, trasElVisor = visor.nextSibling;
    const SACAR = 300;
    const SOBRESALE = 70;      // lo que el documento abierto se asoma por arriba, en px
    let fuera = null;          // el botón del documento que está fuera del montón
    let abriendo = false;
    const deBotonAPagina = (boton, marco) => {
        const a = boton.getBoundingClientRect(), b = marco.getBoundingClientRect();
        return `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})`;
    };
    // Las páginas van una debajo de otra, como en la mano: al jalar, la de encima
    // baja y se va, igual que las hojas del montón, y descubre la siguiente. Por
    // eso en el documento van al revés —la primera, al final— y se empieza por
    // abajo. Más de tres por debajo no se enseñan ni se bajan.
    const marcosDelVisor = () => [...visor.querySelectorAll('.visor-image-wrapper')].reverse();
    const paginaDeArriba = (marcos) => Math.max(0, marcos.findIndex(x => x.getBoundingClientRect().top < window.innerHeight - 40));
    const ordenarPaginas = () => {
        const marcos = marcosDelVisor(), i = paginaDeArriba(marcos);
        marcos.forEach((x, n) => {
            x.classList.toggle('al-fondo', n > i + 3);
            x.style.setProperty('--debajo', Math.min(3, Math.max(0, n - i)));
        });
    };
    // Con un documento fuera la pestaña cambia: dice que hay algo abierto, y
    // tocarla lo guarda. Al guardarlo vuelve el nombre de la carpeta.
    const rotular = (abierto) => {
        const b = el('separadores-carpeta').firstElementChild, g = temas.get(separador);
        if (!b || !g || b.classList.contains('con-documento') === abierto) return;
        b.classList.toggle('con-documento', abierto);
        b.innerHTML = etiquetaDe(abierto ? 'Documento abierto' : g.nombre);
        b.title = abierto ? 'Guardar el documento' : 'Cerrar esta carpeta';
        b.setAttribute('aria-label', abierto ? 'Documento abierto: guardarlo en la carpeta' : `${g.nombre}: cerrar esta carpeta`);
    };
    const guardarYa = () => {
        if (!fuera) return;
        fuera = null;
        rotular(false);
        window.reiniciarZoomVisor();
        visor.style.display = 'none';
        visor.classList.remove('en-carpeta', 'es-doble');
        visor.style.inset = '';
        el('visor-content').innerHTML = '';
        casaDelVisor.insertBefore(visor, trasElVisor);
        el('hojas-carpeta').classList.remove('con-hoja-fuera');
    };
    // Devuelve si había alguno que guardar.
    const guardarHoja = () => {
        if (!fuera) return false;
        const boton = fuera, marcos = marcosDelVisor(), marco = marcos[paginaDeArriba(marcos)];
        el('hojas-carpeta').classList.remove('con-hoja-fuera');
        rotular(false);
        if (quieto() || !marco || window.zoomVisor.escala > 1.01) { guardarYa(); return true; }
        marcos.forEach(x => { if (x !== marco) x.style.visibility = 'hidden'; });
        marco.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: deBotonAPagina(boton, marco), opacity: 0 }], { duration: SACAR, easing: 'ease-in-out', fill: 'forwards' });
        // Otro toque mientras vuelve no tiene nada más que guardar.
        setTimeout(() => { if (fuera === boton) guardarYa(); }, SACAR);
        return true;
    };
    const abrirHoja = async (boton) => {
        if (abriendo || fuera) return;
        abriendo = true;
        const mia = vuelta;
        boton.classList.add('esta-abriendo');
        try {
            const { suyas, material, zona } = await paginasDe(Number(boton.dataset.hoja));
            suyas.forEach((u, n) => zonas.set(u, { i: Number(boton.dataset.hoja), zona: zona && zona.hoja === n ? zona : null }));
            if (mia !== vuelta || !boton.isConnected) return;
            fuera = boton;
            visor.classList.add('en-carpeta');
            visor.classList.toggle('es-doble', !!docs[Number(boton.dataset.hoja)].doble);
            // Ocupa la pantalla entera, con la página puesta sobre la carpeta: así la
            // que se quita sale por abajo sin cortarse, y ampliada se lee en todo el
            // ancho.
            const hueco = document.querySelector('.carpeta-abierta'), c = hueco.getBoundingClientRect();
            const derecha = document.documentElement.clientWidth - c.right;
            visor.style.inset = `${-c.top}px ${-derecha}px ${c.bottom - window.innerHeight}px ${-c.left}px`;
            // Sobresale por arriba, como sacada a medias de la carpeta.
            visor.style.setProperty('--arriba', `${Math.max(12, c.top - SOBRESALE)}px`);
            visor.style.setProperty('--izquierda', `${c.left + 8}px`);
            visor.style.setProperty('--derecha', `${derecha + 8}px`);
            hueco.appendChild(visor);
            window.abrirVisorImagenes([...suyas, ...material]);
            const hojas = el('visor-content');
            hojas.append(...marcosDelVisor());
            const marcos = marcosDelVisor(), marco = marcos[0];
            marcos.forEach((x, n) => {
                x.style.setProperty('--n', n);
                x.insertAdjacentHTML('beforebegin', '<div class="tope-pagina"></div>');
            });
            hojas.scrollTop = hojas.scrollHeight;
            ordenarPaginas();
            el('hojas-carpeta').classList.add('con-hoja-fuera');
            rotular(true);
            if (!quieto()) marcos.slice(1, 4).forEach(x => x.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: SACAR }));
            if (!quieto()) marco.animate([{ transform: deBotonAPagina(boton, marco) }, { transform: 'none' }], { duration: SACAR, easing: 'cubic-bezier(.3,.7,.2,1)' });
        } catch (e) {
            console.error('Hoja:', e);
            if (mia === vuelta) alert('No se pudo abrir el documento. Revisa tu conexión y vuelve a intentarlo.');
        } finally {
            abriendo = false;
            boton.classList.remove('esta-abriendo');
        }
    };

    // Las orillas se acomodan con la hoja ya quieta: tocarlas a media bajada le
    // corta el viaje al navegador y la deja a unos píxeles —o a media página— de
    // su sitio. Si aun así no llegó, se acaba de llevar.
    let reposo = 0, dedos = 0;
    const alReposar = () => {
        clearTimeout(reposo);
        reposo = setTimeout(() => {
            if (!fuera || dedos || window.zoomVisor.escala > 1.01) return;
            const caja = el('visor-content');
            const arriba = parseFloat(visor.style.getPropertyValue('--arriba'));
            const falta = [...caja.querySelectorAll('.tope-pagina')].map(x => x.getBoundingClientRect().top - arriba)
                .reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a, Infinity);
            if (Math.abs(falta) > 1.5 && Number.isFinite(falta)) caja.scrollBy({ top: falta, behavior: quieto() ? 'auto' : 'smooth' });
            else ordenarPaginas();
        }, 120);
    };
    el('visor-content').addEventListener('scroll', () => { if (fuera) alReposar(); }, { passive: true });
    ['touchstart', 'touchend', 'touchcancel'].forEach(t => el('visor-content').addEventListener(t, (e) => { dedos = e.touches.length; if (fuera) alReposar(); }, { passive: true }));
    // Al desplazar, las hojas se amontonan arriba (`position: sticky`); de las que
    // ya quedaron tapadas sólo se dejan las tres de más arriba del montón.
    el('hojas-carpeta').addEventListener('scroll', (e) => {
        const tapadas = Math.floor(e.target.scrollTop / 82) - 3;
        [...e.target.children].forEach((h, i) => { if (h.matches('.carpeta-hoja')) h.classList.toggle('al-fondo', i < tapadas); });
    }, { passive: true });
    // Deslizada hacia abajo la hoja ya se fue sola: ahí no hay tapa que cerrar.
    el('modal-carpeta').__cerrarHoja = () => { cortarVuelo(); cerrarYa(); };
    // Con un documento fuera, la pestaña primero lo guarda; tocar la cartulina, también.
    el('separadores-carpeta').addEventListener('click', () => { if (!guardarHoja()) window.volverATemasDeCarpeta(); });
    el('visor-content').addEventListener('click', (e) => { if (fuera && e.target.tagName === 'IMG' && tocaResponder(e.target, e)) return; if (e.target.tagName !== 'IMG' && window.zoomVisor.escala <= 1.01) guardarHoja(); });
    el('modal-carpeta').addEventListener('click', (e) => {
        const s = e.target.closest('[data-separador]');
        if (s) { abrirTema(s.dataset.separador); return; }
        const h = e.target.closest('[data-hoja]');
        if (h && !tocaResponder(h.querySelector('.carpeta-hoja-imagen'), e)) abrirHoja(h);
    });
})();
