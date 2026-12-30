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

    // ---------- La hoja ----------
    const E = 2.6, ANCHO = 620, ALTO = 802, X = 24, W = ANCHO - X * 2, AZUL = '#1e3a5f', GRIS = '#eef2f7';
    window.hojaDeAutoevaluacion = async (r, lista) => {
        const resp = r.answers_json || {}, niveles = resp[window.LLAVE_NIVELES] || {}, a = resp[window.LLAVE_AUDITORIA], f = ficha(r.employee_id) || {};
        const filas = lista.filter(q => niveles[q.id]).map(q => ({ n: punto(q), t: q.question_text, m: niveles[q.id], v: suma(niveles[q.id]), c: (window.motivosDeRespuesta(r) || {})[q.id] || '' })).sort((x, y) => x.n - y.n);
        const media = (l) => l.length ? (l.reduce((s, x) => s + x.v, 0) / l.length).toFixed(1) : '—';
        const lienzos = [];
        let c;
        const nueva = () => { const l = document.createElement('canvas'); l.width = Math.round(ANCHO * E); l.height = Math.round(ALTO * E); c = l.getContext('2d'); c.scale(E, E); c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO); lienzos.push(l); };
        const letra = (px, b) => { c.font = `${b ? 'bold ' : ''}${px}px Calibri, Carlito, Helvetica, Arial, sans-serif`; };
        const partir = (t, w) => { const o = []; String(t).split('\n').forEach(p => { let s = ''; p.split(/\s+/).filter(Boolean).forEach(q => { const j = s ? `${s} ${q}` : q; if (s && c.measureText(j).width > w) { o.push(s); s = q; } else s = j; }); o.push(s); }); return o; };
        const celda = (x, y, w, h, t, { px = 9.5, b, a: al = 'left', color = '#222', fondo } = {}) => {
            if (fondo) { c.fillStyle = fondo; c.fillRect(x, y, w, h); }
            c.strokeStyle = '#888'; c.lineWidth = 0.6; c.strokeRect(x, y, w, h);
            let s;
            for (;; px -= 0.5) { letra(px, b); s = partir(t ?? '', w - 8); if (px <= 5.5 || (s.length * px * 1.2 <= h - 2 && s.every(q => c.measureText(q).width <= w - 6))) break; }
            c.fillStyle = color; c.textAlign = al;
            s.forEach((q, i) => c.fillText(q, al === 'center' ? x + w / 2 : x + 4, y + h / 2 - s.length * px * 0.6 + px * 1.2 * i + px * 0.95));
            c.textAlign = 'left';
        };
        const COL = [20, 146, 22, 22, 22, 22, 22, 34]; COL.push(W - COL.reduce((s, x) => s + x, 0));
        const FIRMAS = 104, FIN = ALTO - 30;
        let y;
        const titulos = () => { let x = X; ['No.', 'Punto', 'N1', 'N2', 'N3', 'N4', 'N5', 'Calif.', 'Comentarios'].forEach((t, i) => { celda(x, y, COL[i], 18, t, { b: 1, a: i === 1 || i === 8 ? 'left' : 'center', fondo: '#dbe4ef' }); x += COL[i]; }); y += 18; };
        nueva();
        y = 22;
        celda(X, y, W, 28, 'Autoevaluación de las 5 Reglas de Seguridad en Mantenimiento', { px: 15, b: 1, a: 'center', color: '#fff', fondo: AZUL });
        y += 28;
        [['Supervisor', nombre(r.employee_id), 'Fecha', fecha(r.submitted_at)], ['Departamento', f.department || f.dept || '', 'Promedio', `${media(filas)} de 5`]].forEach(([k, v, k2, v2]) => {
            celda(X, y, 80, 19, k, { b: 1, fondo: GRIS }); celda(X + 80, y, W - 230, 19, v, { px: 10.5 });
            celda(X + W - 150, y, 62, 19, k2, { b: 1, fondo: GRIS }); celda(X + W - 88, y, 88, 19, v2, { px: 10.5, b: k2 === 'Promedio' }); y += 19;
        });
        y += 6;
        titulos();
        // La letra más grande con la que cabe todo en una hoja; si ninguna, sigue en otra.
        const alto = (x, px) => { letra(px); const h = partir(x.c, COL[8] - 8).length * px * 1.2 + 5; letra(9, 1); return Math.max(h, partir(x.t, COL[1] - 8).length * 10.8 + 4, 18); };
        const total = (px) => filas.reduce((s, x) => s + alto(x, px), 0) + BLOQUES.length * 15;
        const px = [9.5, 9, 8.5, 8, 7.5, 7].find(p => y + total(p) <= FIN - FIRMAS) || 8.5;
        const COLOR = { 1: ['#dcfce7', '#166534', '1'], 0.5: ['#ffedd5', '#9a3412', '0.5'], 0: ['#fee2e2', '#991b1b', '0'] };
        BLOQUES.forEach(([t, de, al]) => {
            const son = filas.filter(x => x.n >= de && x.n <= al);
            if (!son.length) return;
            if (y + 40 > FIN) { nueva(); y = 24; titulos(); }
            celda(X, y, W, 15, `${t} · promedio ${media(son)}`, { b: 1, px: 9.5, color: AZUL, fondo: GRIS }); y += 15;
            son.forEach(q => {
                const h = alto(q, px);
                if (y + h > FIN) { nueva(); y = 24; titulos(); }
                let x = X;
                celda(x, y, COL[0], h, q.n, { a: 'center', b: 1 }); x += COL[0];
                celda(x, y, COL[1], h, q.t, { px: 9, b: 1 }); x += COL[1];
                [1, 2, 3, 4, 5].forEach(n => { const m = COLOR[q.m[n]]; celda(x, y, 22, h, m ? m[2] : '—', { a: 'center', b: 1, fondo: m && m[0], color: m ? m[1] : '#888' }); x += 22; });
                celda(x, y, COL[7], h, q.v, { a: 'center', b: 1, px: 11.5 }); x += COL[7];
                celda(x, y, COL[8], h, q.c, { px }); y += h;
            });
        });
        if (y > FIN - FIRMAS) { nueva(); y = 24; }
        const yo = FIN - FIRMAS + 6, w2 = W / 2;
        celda(X, yo, w2, 17, 'Autoevaluó: supervisor', { b: 1, a: 'center', fondo: GRIS }); celda(X + w2, yo, w2, 17, 'Revisó: jefe inmediato', { b: 1, a: 'center', fondo: GRIS });
        celda(X, yo + 17, w2, 77, `${nombre(r.employee_id)}\nNo. ${r.employee_id} · ${fecha(r.submitted_at)}\nFolio ${r.id}`, { px: 10.5 });
        c.strokeRect(X + w2, yo + 17, w2, 77);
        if (a && a.firma) {
            window.dibujarQrDeFirma(c, X + w2 + 5, yo + 22, 56, a.por, a.firma.codigo);
            let z = yo + 31;
            const pon = (t, p, b, max) => { letra(p, b); c.fillStyle = '#222'; partir(t, w2 - 76).slice(0, max).forEach(s => { c.fillText(s, X + w2 + 68, z); z += p * 1.25; }); };
            pon(a.nombre, 10, 1, 2); pon(`No. ${a.por} · ${fecha(a.firma.en)} · ${a.firma.codigo}`, 8, 0, 2); pon(a.comentario, 8.5, 0, 4);
        } else { letra(10.5); c.fillStyle = '#b91c1c'; c.textAlign = 'center'; c.fillText('Pendiente de firma', X + w2 * 1.5, yo + 58); c.textAlign = 'left'; }
        lienzos.forEach((l, i) => { const k = l.getContext('2d'); k.font = '7.5px Helvetica, Arial, sans-serif'; k.fillStyle = '#666'; k.fillText('1: cumple · 0.5: a medias · 0: no cumple. La calificación es la suma de los niveles. Formato V3, abril de 2026.', X, ALTO - 14); k.textAlign = 'right'; k.fillText(`Hoja ${i + 1} de ${lienzos.length}`, X + W, ALTO - 14); });
        return Promise.all(lienzos.map(l => new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.92))));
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
                <div class="observacion-nota">Toca la hoja para leerla en grande.</div>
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
