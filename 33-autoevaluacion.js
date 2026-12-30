// 33-autoevaluacion.js — La autoevaluación de las 5 Reglas, con el formato V3.
//
//   - Una pregunta de escala cuya guía lleva `__porNivel` (el número del punto, de 1 a
//     17) no se contesta con un número: **se marca cada nivel** —cumple 1, a medias 0.5,
//     no cumple 0— y la suma es la respuesta. Así `answers_json[id]` y `grades_json`
//     son los de cualquier escala y todo lo demás no se entera; las marcas van aparte,
//     en `answers_json.__niveles`.
//   - El comentario es obligatorio siempre, también en el 5 (`pideMotivo`).
//   - Lo que se lleva escrito se guarda en ese teléfono hasta enviarla.
//   - Después su jefe inmediato la firma con su comentario, o la devuelve: devuelta queda
//     anulada, vuelve al supervisor y se le abre con lo que había puesto. Todo eso va en
//     `answers_json.__auditoria`.
//   - En la carpeta es una hoja de auditoría, no la de una encuesta cualquiera.
(() => {
    const { esc, el, usuario, ficha, asegurarPlantilla, montar, visible } = window.piezas5S;
    window.LLAVE_NIVELES = '__niveles';
    window.LLAVE_AUDITORIA = '__auditoria';
    const OPCIONES = [[1, 'Cumple'], [0.5, 'A medias'], [0, 'No cumple']];
    // Los cuatro bloques del resumen de V3: [nombre, del punto, al punto].
    const BLOQUES = [['Sistema de Gestión de Seguridad', 1, 7], ['Acciones del Supervisor', 8, 11], ['5S', 12, 12], ['Implementación de las 5 Reglas', 13, 17]];
    const nombre = (id) => (ficha(id) || {}).name || `ID ${id}`;
    const fecha = (f) => new Date(f).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const punto = (q) => { const g = window.guiaDeEscalaCruda(q); return g && typeof g === 'object' && Number(g[window.LLAVE_POR_NIVEL]) || 0; };
    const nivelesDe = (q) => Object.entries(window.guiaPorValor(q)).filter(([k]) => Number(k) > 0 && Number(k) % 1 === 0).sort((a, b) => a[0] - b[0]);
    const suma = (m) => Object.values(m || {}).reduce((s, v) => s + Number(v), 0);
    const quienContesta = () => String((window.targetUserForEval || usuario() || {}).id || '');
    const llave = () => `autoevaluacion_${window.evalIdRespondiendo}_${quienContesta()}`;
    const preguntas = () => (window.preguntasCacheActual || []).filter(window.sePorNivel);

    // ---------- Contestarla ----------
    let marcas = {};   // { idPregunta: { nivel: 1 | 0.5 | 0 } }
    window.nivelesHtml = (q) => `
        <div class="niveles" data-id="${esc(q.id)}">
            <div class="niveles-carpeta" id="niveles-carpeta-${punto(q)}" hidden></div>
            ${nivelesDe(q).map(([n, t]) => `<div class="nivel" data-n="${n}">
                <div class="nivel-texto"><b>Nivel ${n}</b>${t.split(' · ').map(x => `<p>${esc(x)}</p>`).join('')}</div>
                <div class="nivel-opciones" role="group" aria-label="Nivel ${n}">${OPCIONES.map(([v, r]) => `<button type="button" data-v="${v}" aria-pressed="false" onclick="window.marcarNivel(this)">${r}</button>`).join('')}</div>
            </div>`).join('')}
            <div class="niveles-suma">Calificación <b>—</b></div>
            <input type="radio" name="range-${esc(q.id)}" value="" hidden>
        </div>`;
    const pintar = (caja) => {
        const id = caja.dataset.id, m = marcas[id] || {}, filas = [...caja.querySelectorAll('.nivel')], radio = caja.querySelector('input[type="radio"]');
        filas.forEach(f => f.querySelectorAll('button').forEach(b => {
            const si = m[f.dataset.n] !== undefined && Number(b.dataset.v) === Number(m[f.dataset.n]);
            b.classList.toggle('elegido', si); b.setAttribute('aria-pressed', si);
        }));
        const faltan = filas.filter(f => m[f.dataset.n] === undefined).length;
        // El envío lee este radio, como en cualquier escala: sin todos los niveles, no está contestada.
        radio.checked = !faltan;
        radio.value = faltan ? '' : String(suma(m));
        caja.querySelector('.niveles-suma').innerHTML = faltan ? `Calificación <b>—</b> <span>${faltan === 1 ? 'Falta 1 nivel' : `Faltan ${faltan} niveles`}</span>` : `Calificación <b>${suma(m)}</b> de ${filas.length}`;
    };
    const guardarBorrador = () => {
        if (window.enVistaPreviaDeEncuesta) return;
        const comentarios = {};
        preguntas().forEach(q => { const c = document.querySelector(`.resp-comentario[data-id="${q.id}"]`); if (c && c.value.trim()) comentarios[q.id] = c.value; });
        try { localStorage.setItem(llave(), JSON.stringify({ niveles: marcas, comentarios })); } catch (e) { /* sin sitio: se sigue sin borrador */ }
    };
    window.marcarNivel = (b) => {
        const caja = b.closest('.niveles'), id = caja.dataset.id, n = b.closest('.nivel').dataset.n;
        marcas[id] = { ...marcas[id], [n]: Number(b.dataset.v) };
        pintar(caja);
        guardarBorrador();
    };
    document.addEventListener('input', (e) => { if (e.target.matches && e.target.matches('.resp-comentario') && preguntas().some(q => String(q.id) === e.target.dataset.id)) guardarBorrador(); });
    const ponerLoQueHabia = (d) => {
        marcas = {};
        preguntas().forEach(q => {
            if (d.niveles && d.niveles[q.id]) marcas[q.id] = { ...d.niveles[q.id] };
            const c = document.querySelector(`.resp-comentario[data-id="${q.id}"]`), t = (d.comentarios || {})[q.id];
            if (c && t && !c.value) { c.value = t; c.style.height = ''; c.style.height = c.scrollHeight + 'px'; }
        });
        document.querySelectorAll('.niveles').forEach(pintar);
    };
    // La llama `prepararRespuesta` cuando las tarjetas ya están en el documento.
    window.prepararNiveles = async () => {
        marcas = {};
        if (!preguntas().length) return;
        let d = null;
        if (!window.enVistaPreviaDeEncuesta) try { d = JSON.parse(localStorage.getItem(llave())); } catch (e) { /* sin borrador */ }
        ponerLoQueHabia(d || {});
        if (window.enVistaPreviaDeEncuesta) return;
        const id = quienContesta(), ev = window.evalIdRespondiendo, sigue = () => ev === window.evalIdRespondiendo && id === quienContesta() && document.querySelector('.niveles');
        loDeLaCarpeta(id).then(l => { if (sigue()) Object.entries(l).forEach(([n, t]) => { const c = el(`niveles-carpeta-${n}`); if (c && t) { c.innerText = `En tu carpeta: ${t}`; c.hidden = false; } }); });
        try {
            const { data } = await sb.from('evaluation_responses').select('review_status, answers_json').eq('evaluation_id', ev).eq('employee_id', id).order('submitted_at', { ascending: false }).limit(1);
            const r = (data || [])[0], a = r && r.review_status === 'Falsa' && (r.answers_json || {})[window.LLAVE_AUDITORIA];
            if (!a || !a.devuelta || !sigue()) return;
            document.querySelector('.niveles').closest('.pregunta-card').insertAdjacentHTML('beforebegin', `<div class="aviso-devuelta"><b>${esc(a.nombre)} te la devolvió:</b> ${esc(a.comentario)}</div>`);
            if (!d && !Object.keys(marcas).length) ponerLoQueHabia({ niveles: r.answers_json[window.LLAVE_NIVELES], comentarios: r.answers_json[window.LLAVE_MOTIVOS] });
        } catch (e) { console.warn('Autoevaluación devuelta:', e.message || e); }
    };
    // Lo que se le agrega a la respuesta; null si la encuesta no va por niveles.
    window.nivelesContestados = () => { const l = preguntas(); return l.length ? Object.fromEntries(l.map(q => [q.id, marcas[q.id]])) : null; };
    window.olvidarBorradorDeNiveles = () => { try { localStorage.removeItem(llave()); } catch (e) { /* nada */ } };

    // Lo que ya hay registrado de cada punto. Ayuda a contestar; no califica.
    const loDeLaCarpeta = async (sup) => {
        await asegurarPlantilla();
        const hace = new Date(); hace.setMonth(hace.getMonth() - 3);
        const gente = window.todosLosEmpleadosData.filter(e => String(e.supId) === sup && window.empleadoActivo(e)).length;
        const pide = (p) => Promise.resolve(p).then(({ data, error }) => { if (error) throw error; return data || []; });
        const s = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
        const de = {
            1: async () => { const l = await pide(sb.from('riesgos').select('id, cerrada_en').eq('supervisor_id', sup).gte('fecha', window.diaLocal(hace)));
                return `${s(l.length, 'riesgo', 'riesgos')} en 3 meses (${l.filter(r => r.cerrada_en).length} con contramedida terminada).${gente ? ` Con ${gente} de grupo, el nivel 1 pide ${Math.ceil(Math.round(gente * 6) / 10)} y el nivel 4, ${gente * 3}.` : ''}`; },
            3: async () => { const l = await pide(sb.from('despliegue_horizontal').select('aplica, cerrada_en').eq('employee_id', sup)), si = l.filter(d => d.aplica);
                return `${s(l.length, 'incidente analizado', 'incidentes analizados')} para tu área; ${si.length} te ${si.length === 1 ? 'aplica' : 'aplican'} y ${s(si.filter(d => d.cerrada_en).length, 'tiene', 'tienen')} su contramedida terminada.`; },
            10: async () => { const l = await pide(sb.from('evaluation_responses').select(`id, h:answers_json->${window.LLAVE_OBSERVACION}->fecha, f:answers_json->${window.LLAVE_OBSERVACION}->ssv->por`).eq('employee_id', sup).neq('review_status', 'Falsa').gte('submitted_at', hace.toISOString()).not(`answers_json->${window.LLAVE_OBSERVACION}`, 'is', null));
                return `${s(l.length, 'observación digital', 'observaciones digitales')} en 3 meses.`; },
            12: async () => { const [e, m] = await Promise.all([pide(sb.from('estandares_5s_personas').select('estandar_id').eq('employee_id', sup)), pide(sb.from('mejoras_5s').select('cerrada_en').eq('employee_id', sup))]);
                return `${e.length ? 'tienes estándar de 5S' : 'no tienes estándar de 5S'} y ${s(m.length, 'mejora', 'mejoras')} de 5S${m.length ? `, ${m.filter(x => x.cerrada_en).length} terminadas` : ''}.`; },
            14: async () => { const { designados } = await window.lideresDesignados(sup); return designados.length ? `${s(designados.length, 'líder certificado y designado', 'líderes certificados y designados')} en tu grupo.` : 'nadie de tu grupo está certificado como líder.'; }
        };
        const salida = {};
        await Promise.all(Object.entries(de).map(async ([n, f]) => { try { salida[n] = await f(); } catch (e) { console.warn('Autoevaluación, punto', n, e.message || e); } }));
        return salida;
    };

    // ---------- La hoja: el formato V3 ----------
    // El resumen y sus tres tablas, con los textos, las columnas y los colores del Excel de
    // la auditoría, que están en `33-formato-5rgsm.json`. Cada tabla va en una hoja carta
    // de pie, para que conviva en el montón con las demás; se amplía para leerla.
    let formato = null;
    const traerFormato = () => formato || (formato = fetch(`33-formato-5rgsm.json?v=${window.VERSION_APP}`).then(r => { if (!r.ok) throw new Error('no se encontró el formato'); return r.json(); }).catch(e => { formato = null; throw e; }));
    const AZUL = '#2f5597', OSCURO = '#44546a', SALMON = '#f8cbad';
    const COLOR = { 1: ['#c6efce', '#166534', '1 · Cumple'], 0.5: ['#ffeb9c', '#8a4b08', '0.5 · A medias'], 0: ['#ffc7ce', '#991b1b', '0 · No cumple'] };
    // Una hoja en blanco de `ancho` unidades, con lo que se usa para dibujar en ella.
    const hojaNueva = (ancho, pixeles) => {
        const l = document.createElement('canvas'), alto = Math.round(ancho * 802 / 620), e = pixeles / ancho;
        l.width = pixeles; l.height = Math.round(alto * e);
        const c = l.getContext('2d');
        c.scale(e, e); c.fillStyle = '#fff'; c.fillRect(0, 0, ancho, alto);
        const letra = (px, b) => { c.font = `${b ? 'bold ' : ''}${px}px Arial, Helvetica, sans-serif`; };
        const partir = (t, w) => { const o = []; String(t ?? '').split('\n').forEach(p => { let s = ''; p.split(/\s+/).filter(Boolean).forEach(q => { const j = s ? `${s} ${q}` : q; if (s && c.measureText(j).width > w) { o.push(s); s = q; } else s = j; }); o.push(s); }); return o; };
        const mide = (t, w, px, b) => { letra(px, b); return t ? partir(t, w - 8).length * px * 1.2 + 6 : 0; };
        const celda = (x, y, w, h, t, { px = 9.5, b, a = 'left', arriba, color = '#111', fondo } = {}) => {
            if (fondo) { c.fillStyle = fondo; c.fillRect(x, y, w, h); }
            c.strokeStyle = '#333'; c.lineWidth = 0.7; c.strokeRect(x, y, w, h);
            let s;
            for (;; px -= 0.5) { letra(px, b); s = partir(t, w - 8); if (px <= 5 || (s.length * px * 1.2 <= h - 2 && s.every(q => c.measureText(q).width <= w - 4))) break; }
            c.fillStyle = color; c.textAlign = a;
            const y0 = arriba ? y + 3 : y + h / 2 - s.length * px * 0.6;
            s.forEach((q, i) => c.fillText(q, a === 'center' ? x + w / 2 : x + 4, y0 + px * 1.2 * i + px * 0.95));
            c.textAlign = 'left';
        };
        const parada = (x, y, w, h, t) => { c.strokeStyle = '#333'; c.lineWidth = 0.7; c.strokeRect(x, y, w, h); c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(-Math.PI / 2); letra(11, 1); c.fillStyle = '#111'; c.textAlign = 'center'; c.fillText(t, 0, 4); c.restore(); };
        return { l, c, alto, letra, partir, mide, celda, parada };
    };
    const resumen = (F, r, puntos, a, vieja) => {
        const X = 34, W = 552, { l, c, letra, partir, celda } = hojaNueva(620, 1612), f = ficha(r.employee_id) || {}, media = (de, al) => { const s = puntos.filter(p => p.n >= de && p.n <= al); return s.length ? (s.reduce((t, p) => t + p.v, 0) / s.length).toFixed(1) : '—'; };
        let y = 28;
        letra(12.5, 1); c.fillStyle = '#111'; c.textAlign = 'center'; c.fillText(F.resumen, 310, y + 8); c.textAlign = 'left';
        y += 24;
        [['Supervisor', nombre(r.employee_id), 'Fecha', fecha(r.submitted_at)], ['Departamento', f.department || f.dept || '', 'Folio', r.id]].forEach(([k, v, k2, v2]) => { celda(X, y, 90, 20, k, { b: 1, fondo: '#e7e6e6' }); celda(X + 90, y, W - 230, 20, v, { px: 10.5 }); celda(X + W - 140, y, 50, 20, k2, { b: 1, fondo: '#e7e6e6' }); celda(X + W - 90, y, 90, 20, v2, { px: 10.5 }); y += 20; });
        y += 12;
        const COL = [124, 232, 40, 52, 52, 52], xs = COL.reduce((l2, w) => l2.concat(l2[l2.length - 1] + w), [X]), cab = { b: 1, a: 'center', color: '#fff', fondo: OSCURO, px: 10.5 };
        celda(xs[0], y, COL[0] + COL[1], 22, 'Activity Item', cab); celda(xs[2], y, 40, 22, 'No.', cab); celda(xs[3], y, 52, 22, 'Score', cab); celda(xs[4], y, 104, 22, 'Average', cab);
        y += 22;
        const arriba = y, H = 25;
        BLOQUES.forEach(([t, de, al]) => {
            const h = (al - de + 1) * H;
            celda(xs[0], y, COL[0], h, t, { px: 10.5, a: 'center' }); celda(xs[4], y, 52, h, media(de, al), { px: 12, b: 1, a: 'center' });
            for (let n = de; n <= al; n++) { const p = puntos.find(q => q.n === n); celda(xs[1], y, COL[1], H, F.nombres[n], { px: 9.5 }); celda(xs[2], y, 40, H, n, { a: 'center', px: 10.5 }); celda(xs[3], y, 52, H, p ? p.v : '—', { a: 'center', b: 1, px: 12 }); y += H; }
        });
        celda(xs[5], arriba, 52, y - arriba, media(1, 17), { a: 'center', b: 1, px: 16 });
        y += 14;
        const w = W / 2, h = 98;
        celda(X, y, w, 18, 'Autoevaluó: supervisor', { b: 1, a: 'center', fondo: '#e7e6e6' }); celda(X + w, y, w, 18, 'Revisó: jefe inmediato', { b: 1, a: 'center', fondo: '#e7e6e6' });
        celda(X, y + 18, w, h, `${nombre(r.employee_id)}\nNo. ${r.employee_id} · ${fecha(r.submitted_at)}`, { px: 10.5 }); c.strokeRect(X + w, y + 18, w, h);
        if (a && a.firma) {
            window.dibujarQrDeFirma(c, X + w + 6, y + 25, 58, a.por, a.firma.codigo);
            let z = y + 34;
            [[a.nombre, 10, 1, 2], [`No. ${a.por} · ${fecha(a.firma.en)} · ${a.firma.codigo}`, 8, 0, 2], [a.comentario, 8.5, 0, 5]].forEach(([t, px, b, max]) => { letra(px, b); c.fillStyle = '#222'; partir(t, w - 78).slice(0, max).forEach(s => { c.fillText(s, X + w + 70, z); z += px * 1.25; }); });
        } else { letra(11); c.fillStyle = vieja ? '#666' : '#b91c1c'; c.textAlign = 'center'; c.fillText(vieja ? 'Anterior a la firma en la aplicación' : 'Pendiente de firma', X + w * 1.5, y + 70); c.textAlign = 'left'; }
        if (vieja) { letra(9); c.fillStyle = '#666'; c.fillText('Contestada con una calificación por punto, sin detalle por nivel.', X, y + 18 + h + 16); }
        return l;
    };
    const tabla = (F, son, puntos) => {
        const X = 20, k = hojaNueva(1100, 2530), { l, c, alto, letra, mide, celda, parada } = k;
        // Bloque, punto, No., objetivo, requisitos, rótulo, los cinco niveles y la calificación.
        const COL = [22, 66, 24, 96, 118, 58, 126, 126, 126, 126, 126, 46], xs = COL.reduce((o, w) => o.concat(o[o.length - 1] + w), [X]), RES = 15;
        let y = 34;
        letra(14, 1); c.fillStyle = '#111'; c.textAlign = 'center'; c.fillText(F.titulo, 550, y - 6); c.textAlign = 'left';
        const cab = { b: 1, a: 'center', color: '#fff', fondo: OSCURO, px: 9.5 };
        celda(xs[0], y, COL[0] + COL[1], 24, 'Elementos de actividad', cab);
        ['No.', 'Objetivo de evaluación', 'Resumen de requisitos', '', 'Nivel 1', 'Nivel 2', 'Nivel 3', 'Nivel 4', 'Nivel 5', 'Score'].forEach((t, i) => celda(xs[i + 2], y, COL[i + 2], 24, t, cab));
        y += 24;
        // El triángulo del formato, en la esquina de cada nivel: lleno, a la mitad o vacío.
        const triangulo = (x, b, v) => {
            const A = 18, H = 13, trazo = (...l) => { c.beginPath(); l.forEach(([i, j], n) => n ? c.lineTo(i, j) : c.moveTo(i, j)); c.closePath(); };
            trazo([x, b], [x - A, b], [x, b - H]); c.fillStyle = v === 1 ? AZUL : '#fff'; c.fill();
            if (v === 0.5) { trazo([x, b], [x - A, b], [x - A / 2, b - H / 2]); c.fillStyle = AZUL; c.fill(); trazo([x, b], [x - A, b], [x, b - H]); }
            c.strokeStyle = AZUL; c.lineWidth = 1.1; c.stroke();
        };
        // Sin niveles, los da su número: con 2.5, el 1 y el 2 completos y el 3 a la mitad.
        const alcanza = (d, n) => d.m ? Number(d.m[n]) || 0 : Math.max(0, Math.min(1, d.v - n + 1));
        const datos = son.map(p => ({ p, d: puntos.find(q => q.n === p.n) }));
        const medir = (px) => datos.map(({ p, d }) => {
            const filas = p.filas.map(g => Math.max(mide(g[0], COL[5], px, 1), ...g.slice(1).map((t, i) => t ? mide(t, COL[6 + i], px) + 12 : 0), 20)), res = d && !d.m ? 0 : RES, com = Math.max(26, mide(d ? d.c : '', COL[6], px));
            const propio = filas.reduce((s, h) => s + h, 0) + res + com, total = Math.max(propio, mide(p.objetivo, COL[3], px), mide(p.requisitos, COL[4], px), mide(p.nombre, COL[1], px + 1, 1));
            return { filas, res, com: com + total - propio, total };
        });
        const FIN = alto - 24, entra = (m) => y + m.reduce((s, x) => s + x.total, 0) <= FIN;
        let px = 10, m = medir(px);
        while (!entra(m) && px > 5) m = medir(px -= 0.25);
        const desde = y;
        BLOQUES.forEach(([t, de, al]) => { const h = datos.reduce((s, x, i) => s + (x.p.n >= de && x.p.n <= al ? m[i].total : 0), 0); if (h) { parada(xs[0], y, COL[0], h, h < 170 ? t.split(' de las ')[0] : t); y += h; } });
        y = desde;
        datos.forEach(({ p, d }, i) => {
            const { filas, res, com, total } = m[i], marca = (d || {}).m || {};
            celda(xs[1], y, COL[1], total, p.nombre, { px: px + 1, b: 1, a: 'center' }); celda(xs[2], y, COL[2], total, p.n, { px: 11, a: 'center' });
            celda(xs[3], y, COL[3], total, p.objetivo, { px }); celda(xs[4], y, COL[4], total, p.requisitos, { px }); celda(xs[11], y, COL[11], total, d ? d.v : '—', { px: 20, b: 1, a: 'center' });
            p.filas.forEach((g, j) => { celda(xs[5], y, COL[5], filas[j], g[0], { px, a: 'center', fondo: SALMON }); g.slice(1).forEach((t, n) => { celda(xs[6 + n], y, COL[6 + n], filas[j], t, { px, arriba: 1, fondo: t ? SALMON : null }); if (t && d && !/^contexto/i.test(g[0])) triangulo(xs[7 + n] - 3, y + filas[j] - 3, alcanza(d, n + 1)); }); y += filas[j]; });
            // Las de antes no traen los niveles, así que van sin ese renglón.
            if (res) {
                celda(xs[5], y, COL[5], RES, 'Resultado', { px: 8.5, a: 'center', fondo: SALMON });
                [1, 2, 3, 4, 5].forEach(n => { const o = COLOR[marca[n]]; celda(xs[5 + n], y, COL[5 + n], RES, o ? o[2] : '—', { px: 9, b: 1, a: 'center', color: o && o[1], fondo: o && o[0] }); });
                y += RES;
            }
            celda(xs[5], y, COL[5], com, 'Comentarios', { px: 8.5, a: 'center', fondo: SALMON }); [1, 2, 3, 4, 5].forEach(n => celda(xs[5 + n], y, COL[5 + n], com, d && d.k === n ? d.c : '', { px, arriba: 1 })); y += com;
        });
        return l;
    };
    window.hojaDeAutoevaluacion = async (r, lista) => {
        const F = await traerFormato(), resp = r.answers_json || {}, niveles = resp[window.LLAVE_NIVELES] || {}, motivos = window.motivosDeRespuesta(r) || {};
        // Las de antes traen un solo número por punto: se dibujan igual, sin inventarles los niveles.
        const vieja = !resp[window.LLAVE_NIVELES], hay = (q) => vieja ? resp[q.id] !== undefined && resp[q.id] !== null && resp[q.id] !== '' : niveles[q.id];
        const puntos = lista.filter(q => window.sePorNivel(q) && hay(q)).map(q => ({ n: punto(q), m: niveles[q.id], v: vieja ? Number(resp[q.id]) : suma(niveles[q.id]), c: motivos[q.id] || '' }));
        // El comentario va en la columna del primer nivel que no se cumplió completo; con todos, en el 5.
        puntos.forEach(p => { p.k = (p.m ? [1, 2, 3, 4, 5].find(n => Number(p.m[n]) !== 1) : Math.floor(p.v) + 1) || 5; p.k = Math.min(5, p.k); });
        const lienzos = [resumen(F, r, puntos, resp[window.LLAVE_AUDITORIA], vieja), ...F.hojas.map(h => tabla(F, h, puntos))];
        lienzos.forEach((l, i) => { const k = l.getContext('2d'), e = i ? 1100 : 620, H = l.height / (l.width / e); k.font = `${i ? 9 : 7.5}px Arial, Helvetica, sans-serif`; k.fillStyle = '#666'; k.fillText(`${nombre(r.employee_id)} · ${fecha(r.submitted_at)} · Folio ${r.id}`, 20, H - 9); k.textAlign = 'right'; k.fillText(`Hoja ${i + 1} de ${lienzos.length}`, e - 20, H - 9); });
        return Promise.all(lienzos.map(l => new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.9))));
    };

    // ---------- Quien la revisa ----------
    window.autoevaluacionesPorFirmar = async (empId) => {
        const suyos = (window.todosLosEmpleadosData || []).filter(e => String(e.supId) === String(empId) && window.empleadoActivo(e)).map(e => String(e.id));
        if (!suyos.length) return [];
        const { data, error } = await sb.from('evaluation_responses').select(`id, employee_id, submitted_at, grades_json, niveles:answers_json->${window.LLAVE_NIVELES}`)
            .in('employee_id', suyos).neq('review_status', 'Falsa').not(`answers_json->${window.LLAVE_NIVELES}`, 'is', null).is(`answers_json->${window.LLAVE_AUDITORIA}`, null)
            .order('submitted_at').limit(200);
        if (error) { console.warn('Autoevaluaciones:', error.message); return []; }
        return data.filter(r => r.niveles);
    };
    const promedio = (n) => { const l = Object.values(n); return (l.reduce((s, m) => s + suma(m), 0) / l.length).toFixed(1); };
    window.tarjetaDeAutoevaluacion = (r) => {
        const accion = `window.abrirRevisionDeAutoevaluacion(${Number(r.id)})`;
        return `
        <div class="incident-card" style="border-left: 5px solid #1d4ed8;">
            <div class="card-header" style="align-items: flex-start;">
                <div class="card-info" onclick="${accion}" style="cursor:pointer; flex:1;">
                    <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${esc(nombre(r.employee_id))}</h3>
                    <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;"><span class="badge-type" style="background-color:#1d4ed8">Autoevaluación por revisar</span></div>
                    <div style="font-size:0.85rem; color:#475569; line-height:1.4;">5 Reglas · promedio ${promedio(r.niveles)} de 5 · ${fecha(r.submitted_at)}</div>
                </div>
                <div class="card-actions" style="align-self: center;"><button class="btn-firmar" onclick="${accion}" style="color:white; background:#1d4ed8; border:none;">Revisar</button></div>
            </div>
        </div>`;
    };
    let abierta = null;   // { r, urls, ocupada }
    const leer = async (id) => {
        const { data, error } = await sb.from('evaluation_responses').select('*').eq('id', id).maybeSingle();
        if (error) throw error;
        if (!data || data.review_status === 'Falsa') throw new Error('esa autoevaluación ya no está.');
        if ((data.answers_json || {})[window.LLAVE_AUDITORIA]) throw new Error('ya estaba firmada.');
        return data;
    };
    window.abrirRevisionDeAutoevaluacion = async (id) => {
        document.body.style.cursor = 'wait';
        try {
            await asegurarPlantilla();
            const r = await leer(id), { data, error } = await sb.from('evaluation_questions').select('*').eq('evaluation_id', r.evaluation_id).order('order_index');
            if (error) throw error;
            const urls = (await window.hojaDeAutoevaluacion(r, data)).map(b => URL.createObjectURL(b));
            montar('modal-autoevaluacion', 1000002, 'Autoevaluación 5 Reglas', '', 'window.cerrarRevisionDeAutoevaluacion()');
            abierta = { r, urls, ocupada: false };
            el('sub-modal-autoevaluacion').innerText = nombre(r.employee_id);
            el('cuerpo-modal-autoevaluacion').innerHTML = `
                <button type="button" class="observacion-miniatura" onclick="window.verAutoevaluacionAbierta()" aria-label="Ver la hoja en grande"><img src="${urls[0]}" alt="Hoja de la autoevaluación"></button>
                <div class="observacion-nota">Toca la hoja para ver las 4 páginas en grande, con los comentarios.</div>
                <div class="hoja-grupo-titulo">Tu comentario</div>
                <div class="hoja-grupo"><textarea id="autoevaluacion-comentario" rows="3" maxlength="240" placeholder="Qué revisaste, o qué tiene que corregir"></textarea></div>
                <button type="button" class="riesgo-boton" data-revisar onclick="window.revisarAutoevaluacion(true)">Firmar con mi PIN</button>
                <button type="button" class="eval-accion-secundaria" data-revisar onclick="window.revisarAutoevaluacion(false)">Devolver para que la corrija</button>`;
            el('modal-autoevaluacion').style.display = 'flex';
            el('cuerpo-modal-autoevaluacion').scrollTop = 0;
        } catch (e) { alert('No se pudo abrir: ' + (e.message || e)); } finally { document.body.style.cursor = 'default'; }
    };
    window.verAutoevaluacionAbierta = () => abierta && window.abrirVisorImagenes(abierta.urls);
    window.cerrarRevisionDeAutoevaluacion = () => { if (!abierta || abierta.ocupada) return; abierta.urls.forEach(u => URL.revokeObjectURL(u)); abierta = null; el('modal-autoevaluacion').style.display = 'none'; };
    window.revisarAutoevaluacion = async (bien) => {
        const a = abierta, u = usuario(), comentario = el('autoevaluacion-comentario').value.trim();
        if (!a || a.ocupada || !u) return;
        if (!comentario) { alert(bien ? 'Escribe tu comentario.' : 'Escribe qué tiene que corregir.'); return; }
        if (String((ficha(a.r.employee_id) || {}).supId) !== String(u.id)) { alert('Sólo la revisa el jefe inmediato del supervisor.'); return; }
        const botones = document.querySelectorAll('#modal-autoevaluacion [data-revisar]');
        a.ocupada = true; botones.forEach(b => { b.disabled = true; });
        let listo = false;
        try {
            const s = { por: String(u.id), nombre: nombre(u.id), comentario };
            if (bien) { s.firma = await window.pedirFirma({ id: s.por, nombre: s.nombre, evaluacion: a.r.evaluation_id }); if (!s.firma) return; } else s.devuelta = new Date().toISOString();
            const r = await leer(a.r.id);
            const { data, error } = await sb.from('evaluation_responses').update({ answers_json: { ...r.answers_json, [window.LLAVE_AUDITORIA]: s }, ...(bien ? {} : { review_status: 'Falsa' }) }).eq('id', r.id).is(`answers_json->${window.LLAVE_AUDITORIA}`, null).select('id');
            if (error) throw error;
            if (!data || !data.length) throw new Error('la base no lo guardó (sin permiso, o ya estaba firmada).');
            listo = true;
        } catch (e) { alert('No se pudo guardar: ' + (e.message || e)); } finally { a.ocupada = false; botones.forEach(b => { b.disabled = false; }); }
        if (!listo) return;
        window.cerrarRevisionDeAutoevaluacion();
        if (visible('modal-pendientes') && window.mostrandoPendientes) window.cargarVistaPendientes();
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.calcularPendientesBatch([u.id]);
    };
})();
