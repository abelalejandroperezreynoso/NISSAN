// 32-lideres.js — El ranking de líderes de trabajo de cada grupo: el punto 14 de la
// auditoría de las 5 Reglas.
//
//   - **Está certificado quien tiene 80% o más en todas las encuestas de «Líder 5
//     Reglas»** —los exámenes y la práctica—, contestadas en los últimos doce meses
//     (`window.estadosDeLider`). Sólo un certificado se puede designar, y sólo un
//     certificado sale como líder en la observación (`29-observacion.js`).
//   - El supervisor ordena a su gente, designa y firma con su PIN; su jefe inmediato lo
//     aprueba con el suyo. Una fila por supervisor en `lideres_grupo`, con las cifras
//     de ese día: es lo que se firmó.
//   - Se pide actualizarlo cuando cambia el grupo, cuando un designado pierde la
//     certificación y cuando alguien la obtiene (`porQueCambiar`).
//   - Badge y panel cuentan con `lideresPendientes`.
(() => {
    const { esc, el, usuario, ficha, asegurarPlantilla, montar, visible, PALOMITA } = window.piezas5S;
    const clave = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    const esDeLider = (ev) => !!ev && clave(ev.category).startsWith('lider');
    const nombre = (id) => (ficha(id) || {}).name || `ID ${id}`;
    const contar = ({ data, error }) => { if (error) throw error; if (!data || !data.length) throw new Error('la base no lo guardó (sin permiso, o ya cambió).'); return data; };
    const fecha = (f) => new Date(f).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const pct = (n) => n === null || n === undefined ? '—' : `${n}%`;
    // Quienes pueden ser líderes: sus técnicos y líderes directos.
    const suGente = (sup) => (window.todosLosEmpleadosData || []).filter(e => String(e.supId) === String(sup) && window.empleadoActivo(e) && /^(tecnico|lider)$/.test(clave(e.puesto)));
    const haceRanking = (id) => window.haceDespliegue(id) && suGente(id).length > 0;

    // ---------- Quién está certificado ----------
    let encuestas = null;
    const encuestasDeLider = () => encuestas || (encuestas = (async () => {
        const { data, error } = await sb.from('evaluations').select('id, title, category, mode').eq('active', true).order('id');
        if (error) throw error;
        return data.filter(esDeLider);
    })().catch(e => { encuestas = null; throw e; }));

    window.estadosDeLider = async (ids) => {
        const salida = new Map(), gente = [...new Set((ids || []).map(String))];
        if (!gente.length) return salida;
        const [evs] = await Promise.all([encuestasDeLider(), window.cargarEncuestasQuePuntuan()]);
        const desde = window.periodoDeDoceMeses(new Date()).inicio, filas = [];
        for (let i = 0; evs.length; i += 1000) {
            const { data, error } = await sb.from('evaluation_responses').select('id, evaluation_id, employee_id, submitted_at, review_status, grades_json')
                .in('evaluation_id', evs.map(e => e.id)).in('employee_id', gente).gte('submitted_at', desde.toISOString())
                .order('submitted_at', { ascending: false }).order('id', { ascending: false }).range(i, i + 999);
            if (error) throw error;
            filas.push(...data);
            if (data.length < 1000) break;
        }
        gente.forEach(id => {
            const notas = evs.map(ev => {
                const suyas = filas.filter(r => String(r.employee_id) === id && r.evaluation_id === ev.id);
                // La que espera calificación todavía no quita la anterior.
                const r = suyas.find(x => x.review_status !== 'Pendiente');
                const puntaje = r ? window.puntajeDeRespuesta(r) : null;
                return { ev, puntaje, cuando: r && r.submitted_at, bien: puntaje !== null && puntaje >= window.UMBRAL_CERTIFICACION, espera: !r && suyas.length > 0 };
            });
            const media = (l) => l.length ? Math.round(l.reduce((s, n) => s + (n.puntaje || 0), 0) / l.length) : null;
            const certificado = notas.length > 0 && notas.every(n => n.bien);
            const vence = certificado ? new Date(Math.min(...notas.map(n => new Date(n.cuando)))) : null;
            if (vence) vence.setFullYear(vence.getFullYear() + 1);
            salida.set(id, {
                certificado, vence: vence ? vence.toISOString() : null,
                practica: media(notas.filter(n => n.ev.mode === 'boss')), teoria: media(notas.filter(n => n.ev.mode !== 'boss')),
                falta: notas.filter(n => !n.bien).map(n => `${n.ev.title} (${n.puntaje !== null ? n.puntaje + '%' : n.espera ? 'por calificar' : 'sin resultado'})`)
            });
        });
        return salida;
    };

    // ---------- El ranking de cada supervisor ----------
    const traer = async (sup) => {
        const { data, error } = await sb.from('lideres_grupo').select('*').eq('supervisor_id', String(sup)).maybeSingle();
        if (error) throw error;
        return data;
    };
    // Los designados de un supervisor, en su orden.
    window.lideresDesignados = async (sup) => { const d = await traer(sup); return d ? d.lista.filter(p => p.designado).map(p => String(p.id)) : []; };
    const porQueCambiar = (d, estados) => {
        const gente = suGente(d.supervisor_id), hoy = new Set(gente.map(e => String(e.id))), antes = new Map(d.lista.map(p => [String(p.id), p]));
        const l = (que, t) => que.length ? [`${que.join(', ')} ${t(que.length > 1)}.`] : [];
        const est = (id) => (estados.get(String(id)) || {}).certificado;
        return [
            ...l(gente.filter(e => !antes.has(String(e.id))).map(e => e.name), v => v ? 'entraron a tu grupo' : 'entró a tu grupo'),
            ...l(d.lista.filter(p => !hoy.has(String(p.id))).map(p => p.nombre), v => v ? 'ya no están en tu grupo' : 'ya no está en tu grupo'),
            ...l(d.lista.filter(p => hoy.has(String(p.id)) && p.designado && !est(p.id)).map(p => p.nombre), v => v ? 'ya no están certificados' : 'ya no está certificado'),
            ...l(d.lista.filter(p => hoy.has(String(p.id)) && !p.certificado && est(p.id)).map(p => p.nombre), v => v ? 'ya se certificaron' : 'ya se certificó')
        ].join(' ');
    };

    window.lideresPendientes = async (empId) => {
        try {
            await asegurarPlantilla();
            const salida = [], suyos = (window.todosLosEmpleadosData || []).filter(e => String(e.supId) === String(empId) && window.empleadoActivo(e) && haceRanking(e.id));
            if (haceRanking(empId)) {
                const d = await traer(empId);
                if (!d) salida.push({ paso: 'hacer', sup: String(empId) });
                else {
                    const porque = porQueCambiar(d, await window.estadosDeLider(suGente(empId).map(e => e.id)));
                    if (porque) salida.push({ paso: 'actualizar', sup: String(empId), porque });
                }
            }
            if (suyos.length) {
                const { data, error } = await sb.from('lideres_grupo').select('supervisor_id').in('supervisor_id', suyos.map(e => String(e.id))).is('firma_jefe', null);
                if (error) throw error;
                data.forEach(d => salida.push({ paso: 'aprobar', sup: d.supervisor_id }));
            }
            return salida;
        } catch (e) { console.warn('Ranking de líderes:', e.message || e); return []; }
    };
    window.tarjetaDeLideres = ({ paso, sup, porque }) => {
        const [titulo, chapa, detalle, boton] = paso === 'hacer' ? ['Haz el ranking de líderes de tu grupo', 'Ranking de líderes', 'Designa a tus líderes de trabajo y pon el orden en que toman el mando.', 'Hacer']
            : paso === 'actualizar' ? ['Actualiza tu ranking de líderes', 'Ranking de líderes', porque, 'Actualizar']
            : [nombre(sup), 'Ranking de líderes por aprobar', 'Revisa a quién designó y firma.', 'Revisar'];
        const accion = `window.abrirRankingDeLideres('${esc(sup)}'${paso === 'aprobar' ? '' : ', true'})`;
        return `
        <div class="incident-card" style="border-left: 5px solid #b45309;">
            <div class="card-header" style="align-items: flex-start;">
                <div class="card-info" onclick="${accion}" style="cursor:pointer; flex:1;">
                    <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${esc(titulo)}</h3>
                    <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;"><span class="badge-type" style="background-color:#b45309">${chapa}</span></div>
                    <div style="font-size:0.85rem; color:#475569; line-height:1.4;">${esc(detalle)}</div>
                </div>
                <div class="card-actions" style="align-self: center;"><button class="btn-firmar" onclick="${accion}" style="color:white; background:#b45309; border:none;">${boton}</button></div>
            </div>
        </div>`;
    };

    // ---------- La hoja ----------
    const estadoEnHoja = (p) => p.designado ? 'Líder designado' : p.certificado ? 'Certificado' : 'En formación';
    window.hojaDeLideres = async (d) => {
        const E = 2.6, ANCHO = 620, ALTO = 802, X = 26, W = ANCHO - X * 2, f = ficha(d.supervisor_id) || {};
        const l = document.createElement('canvas');
        l.width = Math.round(ANCHO * E); l.height = Math.round(ALTO * E);
        const c = l.getContext('2d');
        c.scale(E, E);
        c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO);
        const letra = (px, b) => { c.font = `${b ? 'bold ' : ''}${px}px Calibri, Carlito, Helvetica, Arial, sans-serif`; };
        const partir = (t, w) => { const o = []; let r = ''; String(t).split(/\s+/).filter(Boolean).forEach(q => { const j = r ? `${r} ${q}` : q; if (r && c.measureText(j).width > w) { o.push(r); r = q; } else r = j; }); return o.concat(r || []); };
        const celda = (x, y, w, h, t, { px = 12, b, a = 'left', color = '#222', fondo } = {}) => {
            if (fondo) { c.fillStyle = fondo; c.fillRect(x, y, w, h); }
            c.strokeStyle = '#777'; c.lineWidth = 0.7; c.strokeRect(x, y, w, h);
            let r;
            for (;; px -= 0.5) { letra(px, b); r = String(t ?? '').split('\n').flatMap(q => partir(q, w - 10)); if (px <= 6 || (r.length * px * 1.2 <= h - 2 && r.every(q => c.measureText(q).width <= w - 8))) break; }
            c.fillStyle = color; c.textAlign = a;
            r.forEach((q, i) => c.fillText(q, a === 'center' ? x + w / 2 : x + 6, y + h / 2 - r.length * px * 0.6 + px * 1.2 * i + px * 0.95));
            c.textAlign = 'left';
        };
        let y = 24;
        celda(X, y, W, 38, 'Ranking de líderes de trabajo', { px: 19, b: 1, a: 'center', color: '#fff', fondo: '#1e3a5f' });
        y += 38;
        [['Supervisor', nombre(d.supervisor_id), 'Fecha', fecha(d.actualizado_en)], ['Departamento', f.department || f.dept || '', 'Integrantes', String(d.lista.length)]].forEach(([a, b, k, v]) => {
            celda(X, y, 90, 26, a, { b: 1, fondo: '#eef2f7' }); celda(X + 90, y, W - 270, 26, b);
            celda(X + W - 180, y, 80, 26, k, { b: 1, fondo: '#eef2f7' }); celda(X + W - 100, y, 100, 26, v);
            y += 26;
        });
        y += 14;
        const COL = [['No.', 34], ['Nombre', 0], ['Estado', 112], ['Práctica', 58], ['Teoría', 58], ['Vence', 76]];
        COL[1][1] = W - COL.reduce((s, x) => s + x[1], 0);
        const renglon = (vals, h, o) => { let x = X; vals.forEach((v, i) => { celda(x, y, COL[i][1], h, v, { a: i === 1 ? 'left' : 'center', ...(typeof o === 'function' ? o(i) : o) }); x += COL[i][1]; }); y += h; };
        renglon(COL.map(k => k[0]), 26, { b: 1, a: 'center', fondo: '#dbe4ef' });
        const FIRMAS = 96, NOTAS = 108, alto = Math.min(32, (ALTO - 24 - FIRMAS - NOTAS - y) / Math.max(1, d.lista.length));
        d.lista.forEach((p, i) => renglon([i + 1, p.nombre, estadoEnHoja(p), pct(p.practica), pct(p.teoria), p.vence ? fecha(p.vence) : '—'], alto,
            (k) => ({ fondo: p.designado ? '#e8f5e9' : null, b: p.designado && k < 3, color: k === 2 ? (p.designado ? '#166534' : p.certificado ? '#1e40af' : '#92400e') : '#222' })));
        y += 16;
        letra(11.5);
        [`Certificado: ${window.UMBRAL_CERTIFICACION}% o más en cada examen de «Líder 5 Reglas» y en la evaluación práctica, con vigencia de 12 meses.`,
            'El supervisor asigna al líder de cada trabajo. Si no está en el taller, toma el mando el líder designado presente con el número más bajo.',
            'Quien está en formación no dirige trabajos.'].forEach(t => {
            c.fillStyle = '#333';
            partir(t, W - 14).forEach((r, i) => { if (!i) c.fillText('•', X, y + 9); c.fillText(r, X + 12, y + 9); y += 14.5; });
        });
        y = ALTO - 24 - FIRMAS;
        [['Supervisor', d.supervisor_id, d.firma], ['Aprobó: jefe inmediato', (d.firma_jefe || {}).por, d.firma_jefe]].forEach(([rol, id, s], i) => {
            const w = W / 2, x = X + w * i, Q = 62;
            celda(x, y, w, 22, rol, { b: 1, a: 'center', fondo: '#eef2f7' });
            c.strokeRect(x, y + 22, w, FIRMAS - 22);
            if (!s) { letra(12); c.fillStyle = '#b91c1c'; c.textAlign = 'center'; c.fillText('Pendiente de firma', x + w / 2, y + 64); c.textAlign = 'left'; return; }
            window.dibujarQrDeFirma(c, x + 6, y + 28, Q, id, s.codigo);
            letra(11.5, 1); c.fillStyle = '#222';
            let z = y + 42;
            partir(nombre(id), w - Q - 22).slice(0, 2).forEach(r => { c.fillText(r, x + Q + 14, z); z += 14; });
            letra(10.5);
            [`No. ${s.por} · ${fecha(s.en)}`, s.codigo].forEach(r => { c.fillText(r, x + Q + 14, z); z += 13; });
        });
        return new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.92));
    };

    // ---------- Verlo, hacerlo y aprobarlo ----------
    let abierto = null;   // { sup, d, estados, lista (al editar), url, ocupado }
    const cambioDeLista = (a) => {
        // El orden que ya tenía; los nuevos, al final. Los certificados van siempre delante.
        const antes = new Map(((a.d && a.d.lista) || []).map((p, i) => [String(p.id), { ...p, i }]));
        const l = suGente(a.sup).map(e => { const s = a.estados.get(String(e.id)), v = antes.get(String(e.id)); return { id: String(e.id), nombre: e.name, ...s, designado: s.certificado && (!v || !v.certificado || v.designado), i: v && !!v.certificado === s.certificado ? v.i : 999 }; });
        return l.sort((x, y) => y.certificado - x.certificado || x.i - y.i || (y.practica || 0) - (x.practica || 0) || (y.teoria || 0) - (x.teoria || 0) || x.nombre.localeCompare(y.nombre)).map(({ i, ...p }) => p);
    };
    const FLECHA = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"></path></svg>`;
    const pintarEdicion = () => {
        const a = abierto, c = el('cuerpo-modal-lideres'), arriba = c.scrollTop;
        el('btn-guardar-lideres').hidden = false;
        el('sub-modal-lideres').innerText = 'Ordena y designa';
        const hay = a.lista.some(p => p.certificado);
        c.innerHTML = `
            <div class="riesgo-aviso">${hay ? 'El 1 es quien toma el mando cuando no estás. Marca a quienes designas como líderes: sólo se puede a los certificados.' : 'Nadie de tu grupo está certificado todavía. Fírmalo así: queda registrado qué le falta a cada quien, y se te pide actualizarlo cuando alguien lo logre.'}</div>
            <div class="lista-ios">${a.lista.map((p, i) => `<div class="fila-ios lideres-fila">
                <span class="lideres-numero${p.designado ? ' designado' : ''}">${i + 1}</span>
                <span class="fila-ios-texto"><span class="fila-ios-titulo mejora-punto">${esc(p.nombre)}</span>
                    <span class="fila-ios-detalle fila-ios-detalle--envuelve">Práctica ${pct(p.practica)} · Teoría ${pct(p.teoria)}${p.certificado ? `<br>Certificado hasta el ${fecha(p.vence)}` : `<br>Le falta: ${esc(p.falta.join(', '))}`}</span>
                    ${p.certificado ? `<label class="lideres-designar"><input type="checkbox" ${p.designado ? 'checked' : ''} onchange="window.designarLider(${i}, this.checked)"> Líder designado</label>` : '<span class="lideres-formacion">En formación</span>'}</span>
                <span class="lideres-flechas">
                    <button type="button" onclick="window.moverLider(${i}, -1)" ${i && a.lista[i - 1].certificado === p.certificado ? '' : 'disabled'} aria-label="Subir a ${esc(p.nombre)}">${FLECHA('M6 15l6-6 6 6')}</button>
                    <button type="button" onclick="window.moverLider(${i}, 1)" ${a.lista[i + 1] && a.lista[i + 1].certificado === p.certificado ? '' : 'disabled'} aria-label="Bajar a ${esc(p.nombre)}">${FLECHA('M6 9l6 6 6-6')}</button></span></div>`).join('')}</div>
            <button type="button" id="btn-firmar-lideres" class="eval-accion-secundaria" onclick="window.guardarLideres()">Firmar con mi PIN</button>
            <div class="observacion-nota">Después lo aprueba tu jefe inmediato.</div>`;
        c.scrollTop = arriba;
    };
    window.moverLider = (i, paso) => { const l = abierto && !abierto.ocupado && abierto.lista; if (!l || !l[i + paso]) return; [l[i], l[i + paso]] = [l[i + paso], l[i]]; pintarEdicion(); };
    window.designarLider = (i, si) => { if (!abierto || abierto.ocupado || !abierto.lista[i].certificado) return; abierto.lista[i].designado = si; pintarEdicion(); };
    const pintarVista = async () => {
        const a = abierto, { d } = a, u = String(usuario().id), url = URL.createObjectURL(await window.hojaDeLideres(d));
        if (a !== abierto) { URL.revokeObjectURL(url); return; }
        if (a.url) URL.revokeObjectURL(a.url);
        a.url = url;
        el('btn-guardar-lideres').hidden = true;
        el('sub-modal-lideres').innerText = d.firma_jefe ? 'Aprobado' : 'Falta que lo apruebe su jefe inmediato';
        const esMio = u === a.sup, esJefe = String((ficha(a.sup) || {}).supId) === u, porque = porQueCambiar(d, a.estados);
        el('cuerpo-modal-lideres').innerHTML = `
            <button type="button" class="observacion-miniatura" onclick="window.abrirVisorImagenes([this.firstElementChild.src])" aria-label="Ver la hoja en grande"><img src="${url}" alt="Ranking de líderes de trabajo"></button>
            ${porque ? `<div class="riesgo-aviso">${esc(porque)}${esMio ? ' Actualízalo.' : ''}</div>` : ''}
            ${esJefe && !d.firma_jefe ? '<button type="button" id="btn-aprobar-lideres" class="riesgo-boton" onclick="window.aprobarLideres()">Aprobar y firmar</button><div class="observacion-nota">Si algo no está bien, pídele que lo actualice antes de firmar.</div>' : ''}
            ${esMio ? '<button type="button" class="eval-accion-secundaria" onclick="window.editarLideres()">Actualizar ranking</button><div class="observacion-nota">Al actualizarlo se vuelve a firmar.</div>' : ''}`;
    };
    window.editarLideres = () => { if (!abierto || abierto.ocupado) return; abierto.lista = cambioDeLista(abierto); pintarEdicion(); el('cuerpo-modal-lideres').scrollTop = 0; };
    window.abrirRankingDeLideres = async (sup, editar) => {
        const u = usuario();
        if (!u) return;
        document.body.style.cursor = 'wait';
        try {
            await asegurarPlantilla();
            sup = String(sup || u.id);
            const [d, estados] = await Promise.all([traer(sup), window.estadosDeLider(suGente(sup).map(e => e.id))]);
            const esMio = sup === String(u.id);
            if (!d && !esMio) throw new Error('todavía no lo ha hecho.');
            montar('modal-lideres', 1000002, 'Ranking de líderes', `<button id="btn-guardar-lideres" type="button" onclick="window.guardarLideres()" class="ios-boton-icono" title="Firmar" aria-label="Firmar">${PALOMITA}</button>`, 'window.cerrarLideres()');
            abierto = { sup, d, estados, lista: null, url: null, ocupado: false };
            if (esMio && (!d || (editar && porQueCambiar(d, estados)))) window.editarLideres(); else await pintarVista();
            el('modal-lideres').style.display = 'flex';
        } catch (e) { alert('No se pudo abrir: ' + (e.message || e)); } finally { document.body.style.cursor = 'default'; }
    };
    window.cerrarLideres = () => { if (abierto && abierto.ocupado) return; if (abierto && abierto.url) URL.revokeObjectURL(abierto.url); abierto = null; el('modal-lideres').style.display = 'none'; };
    const refrescar = () => {
        if (visible('modal-pendientes') && window.mostrandoPendientes) window.cargarVistaPendientes();
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.calcularPendientesBatch([usuario().id]);
    };
    // Pide el PIN, escribe y enseña cómo quedó.
    const firmar = async (id, escribir) => {
        const a = abierto;
        if (!a || a.ocupado) return;
        a.ocupado = true;
        const sub = el('sub-modal-lideres'), antes = sub.innerText;
        let d = null;
        try {
            const firma = await window.pedirFirma({ id, nombre: nombre(id), evaluacion: null });
            if (!firma) return;
            sub.innerText = 'Guardando…';
            d = contar(await escribir(firma, a))[0];
        } catch (e) { alert('No se pudo guardar: ' + (e.message || e)); } finally { a.ocupado = false; if (!d) sub.innerText = antes; }
        if (!d) return;
        a.d = d;
        await pintarVista();
        refrescar();
    };
    window.guardarLideres = () => {
        const a = abierto;
        if (!a || a.ocupado || !a.lista) return;
        const faltan = a.lista.some(p => p.certificado) && !a.lista.some(p => p.designado);
        if (faltan) { alert('Designa al menos a un líder.'); return; }
        return firmar(a.sup, (firma) => sb.from('lideres_grupo').upsert({ supervisor_id: a.sup, lista: a.lista, firma, firma_jefe: null, actualizado_en: new Date().toISOString() }, { onConflict: 'supervisor_id' }).select('*'));
    };
    // Si lo cambió mientras se veía, esa firma no es de lo que hay ahora.
    window.aprobarLideres = () => firmar(String(usuario().id), (firma, a) =>
        sb.from('lideres_grupo').update({ firma_jefe: firma }).eq('supervisor_id', a.sup).eq('actualizado_en', a.d.actualizado_en).is('firma_jefe', null).select('*'));

    // ---------- En la hoja de la encuesta y en la carpeta ----------
    window.bloqueDeLideres = async (ev, imparte) => {
        const u = usuario();
        if (!u || !esDeLider(ev)) return '';
        try {
            await asegurarPlantilla();
            let html = '';
            if (haceRanking(u.id)) html += `<div class="pase-tarjeta"><div class="pase-rotulo">Ranking de líderes</div>
                <div class="pase-nota">A quién designas como líder de trabajo y en qué orden.</div>
                <button type="button" class="eval-accion-secundaria" onclick="window.abrirRankingDeLideres()">Ver mi ranking</button></div>`;
            if (imparte) {
                const { data, error } = await sb.from('lideres_grupo').select('supervisor_id, lista, firma_jefe').limit(1000);
                if (error) throw error;
                const por = new Map(data.map(d => [d.supervisor_id, d]));
                const sups = window.todosLosEmpleadosData.filter(e => window.empleadoActivo(e) && haceRanking(e.id));
                const si = sups.filter(e => por.has(String(e.id))).map(e => { const d = por.get(String(e.id)), n = d.lista.filter(p => p.designado).length; return { ...e, puesto: `${n === 1 ? '1 líder' : `${n} líderes`} de ${d.lista.length}${d.firma_jefe ? '' : ' · falta aprobarlo'}` }; });
                html += `<div class="pase-tarjeta"><div class="pase-rotulo">Ranking de líderes por supervisor</div><div class="pase-cifra"><span class="pase-cifra-numero">${si.length}</span><span class="pase-cifra-total">de ${sups.length} lo tienen</span></div>
                    ${window.listaDePaseDeLista('Lo tienen', si, 'asistio')}${window.listaDePaseDeLista('Falta', sups.filter(e => !por.has(String(e.id))), 'falto')}</div>`;
            }
            return html;
        } catch (e) { console.warn('Ranking de líderes:', e.message || e); return ''; }
    };
    window.documentosDeLideres = async (empId) => {
        try {
            await asegurarPlantilla();
            const d = await traer(empId);
            if (!d) return [];
            const evs = await encuestasDeLider(), id = 'ranking-lideres';
            return [{ r: { id, evaluation_id: id, submitted_at: d.actualizado_en }, ev: { id, title: 'Ranking de líderes de trabajo', category: (evs[0] || {}).category || 'Líder 5 Reglas' },
                pie: d.firma_jefe ? 'Aprobado' : 'Falta la firma de tu jefe', dibujar: async () => [await window.hojaDeLideres(d)] }];
        } catch (e) { console.warn('Ranking de líderes:', e.message || e); return []; }
    };
})();
