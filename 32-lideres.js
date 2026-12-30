// 32-lideres.js — El ranking de líderes de trabajo de cada grupo: el punto 14 de la
// auditoría de las 5 Reglas.
//
//   - **Está certificado quien tiene 80% o más en todas las encuestas de «Líder 5
//     Reglas»** —los exámenes y la práctica—, contestadas en los últimos doce meses
//     (`window.estadosDeLider`). Sólo un certificado se puede designar, y sólo un
//     certificado sale como líder en la observación (`29-observacion.js`).
//   - **El ranking se hace solo** (`rankingDe`), con los resultados de hoy: primero los
//     certificados, por su práctica y después por los exámenes. Todo certificado queda
//     designado; el supervisor puede quitar a uno escribiendo el motivo.
//   - Lo que se guarda en `lideres_grupo` es la validación: la firma del supervisor y la
//     de su jefe sobre **quiénes** son los certificados. Se vuelve a pedir sólo cuando
//     cambian ellos (`porQueCambiar`), no con cada calificación; sin ninguno, nunca.
//   - Badge y panel cuentan con `lideresPendientes`.
//   - **Sin nadie certificado, el supervisor desarrolla a uno** (`lideres_desarrollo`):
//     elige a quién y para cuándo, 30 días como mucho. A esa persona le salen los
//     exámenes que reprobó y al supervisor la práctica; se acaba cuando alguien del
//     grupo se certifica (`planDe`).
//   - **Todo supervisor tiene que estar certificado** con la misma vara: le sale cada
//     examen que reprobó, con 30 días (`limiteDeSupervisor`); la práctica se la evalúa su
//     jefe. Certificado, también puede salir como líder en la observación.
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
        const desde = window.periodoDeDoceMeses(new Date()).inicio, porVencer = new Date(desde), filas = [];
        porVencer.setDate(porVencer.getDate() + 31);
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
                const bien = puntaje !== null && puntaje >= window.UMBRAL_CERTIFICACION;
                // Lo reprobado que nadie le pide: lo nunca contestado, lo anulado, lo mal
                // revisado y lo que está por vencer ya son pendientes por su cuenta.
                const repetir = !!r && !bien && puntaje !== null && suyas[0] === r && !/^(Falsa|Mal Revisada)$/.test(r.review_status) && new Date(r.submitted_at) > porVencer;
                return { ev, puntaje, primera: repetir ? suyas[suyas.length - 1].submitted_at : null, cuando: r && r.submitted_at, bien, repetir, espera: !r && suyas.length > 0 };
            });
            const media = (l) => l.length ? Math.round(l.reduce((s, n) => s + (n.puntaje || 0), 0) / l.length) : null;
            const certificado = notas.length > 0 && notas.every(n => n.bien);
            const vence = certificado ? new Date(Math.min(...notas.map(n => new Date(n.cuando)))) : null;
            if (vence) vence.setFullYear(vence.getFullYear() + 1);
            salida.set(id, {
                certificado, vence: vence ? vence.toISOString() : null,
                practica: media(notas.filter(n => n.ev.mode === 'boss')), teoria: media(notas.filter(n => n.ev.mode !== 'boss')),
                desde: notas.flatMap(n => n.primera || []).sort()[0] || null, faltan: notas.filter(n => !n.bien).length, de: notas.length,
                falta: notas.filter(n => !n.bien).map(n => `${n.ev.title} (${n.puntaje !== null ? n.puntaje + '%' : n.espera ? 'por calificar' : 'sin resultado'})`),
                repetir: notas.filter(n => n.repetir).map(n => ({ id: n.ev.id, title: n.ev.title, mode: n.ev.mode || 'self', puntaje: n.puntaje }))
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
    // Quiénes estaban certificados cuando se firmó, y a quién se dejó fuera y por qué.
    const firmados = (d) => ((d && d.lista) || []).filter(p => p.certificado);
    // El ranking de hoy: { d, lista, porque, vigente }. `vigente`: la firma es de estos mismos.
    const armar = (sup, d, estados) => {
        const antes = new Map(firmados(d).map(p => [String(p.id), p]));
        const lista = suGente(sup).map(e => {
            const { certificado, vence, practica, teoria } = estados.get(String(e.id)), v = antes.get(String(e.id));
            const motivo = (certificado && v && !v.designado && v.motivo) || '';
            return { id: String(e.id), nombre: e.name, certificado, vence, practica, teoria, designado: certificado && !motivo, motivo };
        }).sort((x, y) => y.certificado - x.certificado || (y.practica || 0) - (x.practica || 0) || (y.teoria || 0) - (x.teoria || 0) || x.nombre.localeCompare(y.nombre));
        const porque = porQueCambiar(d, lista);
        return { d, lista, porque, vigente: !!d && !porque && lista.some(p => p.certificado) };
    };
    const porQueCambiar = (d, lista) => {
        const hoy = lista.filter(p => p.certificado), antes = firmados(d), en = (l, p) => l.some(x => String(x.id) === String(p.id));
        if (!hoy.length) return '';
        const l = (que, t) => que.length ? [`${que.map(p => p.nombre).join(', ')} ${t(que.length > 1)}.`] : [];
        return [
            ...l(hoy.filter(p => !en(antes, p)), v => v ? 'están certificados' : 'está certificado'),
            ...l(antes.filter(p => !en(lista, p)), v => v ? 'ya no están en tu grupo' : 'ya no está en tu grupo'),
            ...l(antes.filter(p => en(lista, p) && !en(hoy, p)), v => v ? 'ya no están certificados' : 'ya no está certificado')
        ].join(' ');
    };
    const rankingDe = async (sup, estados) => {
        const [d, e] = await Promise.all([traer(sup), estados || window.estadosDeLider(suGente(sup).map(x => x.id))]);
        return { ...armar(sup, d, e), estados: e };
    };
    // Los designados de un supervisor, en su orden, y a quiénes dejó fuera.
    window.lideresDesignados = async (sup) => {
        const { lista } = await rankingDe(sup);
        return { designados: lista.filter(p => p.designado).map(p => p.id), quitados: lista.filter(p => p.motivo).map(p => p.id) };
    };

    // ---------- Desarrollar a uno, cuando no hay ninguno ----------
    const DIAS_DESARROLLO = 30;
    let encuestasContadas = 0;
    const enDias = (n) => { const f = new Date(); f.setDate(f.getDate() + n); return window.diaLocal(f); };
    const diaDe = (t) => fecha(window.fechaDeRegistro(t));
    const hayLider = (estados) => [...estados.values()].some(s => s.certificado);
    // El plan que sigue en pie: { fila, estados, vencido }, o fila null si no hay a quién.
    const planDe = async (sup, estados) => {
        if (!estados) estados = await window.estadosDeLider(suGente(sup).map(e => e.id));
        if (!estados.size || hayLider(estados)) return { fila: null, estados, sobra: true };
        const { data, error } = await sb.from('lideres_desarrollo').select('*').eq('supervisor_id', String(sup)).maybeSingle();
        if (error) throw error;
        const fila = data && estados.has(String(data.empleado_id)) ? data : null;
        return { fila, estados, vencido: !!fila && fila.fecha < window.diaLocal(new Date()) };
    };
    // Del que está más cerca al que está más lejos.
    const porCercania = (sup, estados) => suGente(sup).map(e => ({ e, s: estados.get(String(e.id)) }))
        .sort((a, b) => a.s.falta.length - b.s.falta.length || (b.s.practica || 0) + (b.s.teoria || 0) - (a.s.practica || 0) - (a.s.teoria || 0) || a.e.name.localeCompare(b.e.name));
    const loQueFalta = (s) => `le ${s.falta.length === 1 ? 'falta' : 'faltan'} ${s.falta.length} de ${encuestasContadas}: ${s.falta.join(', ')}`;
    // ---------- Los supervisores también ----------
    const esSupervisor = (e) => !!e && window.empleadoActivo(e) && clave(e.puesto) === 'supervisor';
    const INICIO_SUPERVISORES = '2026-12-30T12:00:00';   // cuando se empezó a pedir
    // 30 días desde su primer intento, no desde el último: repetirlo mal no da más plazo.
    const limiteDeSupervisor = (s) => { const f = new Date(Math.max(new Date(INICIO_SUPERVISORES), s.desde ? new Date(s.desde) : 0)); f.setDate(f.getDate() + DIAS_DESARROLLO); return window.diaLocal(f); };
    const certificacionDe = (s) => s.certificado ? `Certificado hasta el ${fecha(s.vence)}` : `Sin certificar: le ${s.faltan === 1 ? 'falta' : 'faltan'} ${s.faltan} de ${s.de}`;
    const pendientesDeSupervisores = async (empId) => {
        const yo = esSupervisor(ficha(empId)), suyos = window.todosLosEmpleadosData.filter(e => esSupervisor(e) && String(e.supId) === String(empId)).map(e => String(e.id));
        if (!yo && !suyos.length) return [];
        const estados = await window.estadosDeLider(suyos.concat(yo ? String(empId) : [])), hoy = window.diaLocal(new Date());
        const pasos = (id, paso, cuales, quien) => {
            const s = estados.get(id), limite = limiteDeSupervisor(s);
            return s.repetir.filter(cuales).map(ev => ({ paso, sup: paso === 'practica' ? id : String(empId), ev, emp: paso === 'practica' ? id : undefined, vencido: limite < hoy,
                detalle: `${quien(ev.puntaje)} ${window.UMBRAL_CERTIFICACION}%: todo supervisor debe estar certificado como líder. Fecha límite: ${diaDe(limite)}.` }));
        };
        return (yo ? pasos(String(empId), 'examen', x => x.mode !== 'boss', n => `Sacaste ${n}% y necesitas`) : [])
            .concat(suyos.flatMap(id => pasos(id, 'practica', x => x.mode === 'boss', n => `Sacó ${n}% y necesita`)));
    };
    const pendientesDeDesarrollo = async (empId, estados) => {
        const salida = await pendientesDeSupervisores(empId), yo = ficha(empId) || {};
        encuestasContadas = (await encuestasDeLider()).length;
        if (haceRanking(empId)) {
            const p = await planDe(empId, estados);
            if (!p.sobra && !p.fila) { const c = porCercania(empId, p.estados)[0]; salida.push({ paso: 'desarrollar', sup: String(empId), detalle: `Nadie de tu grupo está certificado. El más cercano es ${c.e.name}: ${loQueFalta(c.s)}.` }); }
            if (p.fila) {
                const s = p.estados.get(p.fila.empleado_id);
                if (p.vencido) salida.push({ paso: 'desarrollo_vencido', sup: String(empId), detalle: `${nombre(p.fila.empleado_id)}: ${loQueFalta(s)}. Venció el ${diaDe(p.fila.fecha)}.` });
                s.repetir.filter(x => x.mode === 'boss').forEach(x => salida.push({ paso: 'practica', sup: String(empId), ev: x, emp: p.fila.empleado_id, vencido: p.vencido, detalle: `Sacó ${x.puntaje}% y necesita ${window.UMBRAL_CERTIFICACION}% para certificarse como líder. Fecha compromiso: ${diaDe(p.fila.fecha)}.` }));
            }
        }
        if (yo.supId && suGente(yo.supId).some(e => String(e.id) === String(empId))) {
            const { data, error } = await sb.from('lideres_desarrollo').select('supervisor_id').eq('empleado_id', String(empId)).eq('supervisor_id', String(yo.supId));
            if (error) throw error;
            const p = data.length ? await planDe(yo.supId) : {};
            if (p.fila) p.estados.get(String(empId)).repetir.filter(x => x.mode !== 'boss').forEach(x => salida.push({ paso: 'examen', sup: String(yo.supId), ev: x, vencido: p.vencido,
                detalle: `Sacaste ${x.puntaje}% y necesitas ${window.UMBRAL_CERTIFICACION}% para certificarte como líder de trabajo. Fecha compromiso: ${diaDe(p.fila.fecha)}.` }));
        }
        return salida;
    };

    window.lideresPendientes = async (empId) => {
        try {
            await asegurarPlantilla();
            const salida = [], suyos = (window.todosLosEmpleadosData || []).filter(e => String(e.supId) === String(empId) && window.empleadoActivo(e) && haceRanking(e.id));
            let estados = null;
            if (haceRanking(empId)) {
                const k = await rankingDe(empId);
                estados = k.estados;
                if (k.porque) salida.push({ paso: 'validar', sup: String(empId), porque: k.porque });
            }
            if (suyos.length) {
                const { data, error } = await sb.from('lideres_grupo').select('*').in('supervisor_id', suyos.map(e => String(e.id))).is('firma_jefe', null);
                if (error) throw error;
                // Una firma que ya no es de los de hoy la repone antes el supervisor.
                const est = data.length ? await window.estadosDeLider(data.flatMap(d => suGente(d.supervisor_id).map(e => e.id))) : null;
                data.filter(d => armar(d.supervisor_id, d, est).vigente).forEach(d => salida.push({ paso: 'aprobar', sup: d.supervisor_id }));
            }
            return salida.concat(await pendientesDeDesarrollo(empId, estados).catch(e => { console.warn('Desarrollo de líderes:', e.message || e); return []; }));
        } catch (e) { console.warn('Ranking de líderes:', e.message || e); return []; }
    };
    window.tarjetaDeLideres = ({ paso, sup, porque, detalle: texto, ev, emp, vencido }) => {
        const [titulo, chapa, detalle, boton] = paso === 'validar' ? ['Valida a los líderes de tu grupo', 'Líderes de trabajo', `${porque} Revísalo y firma.`, 'Revisar']
            : paso === 'desarrollar' ? ['Desarrolla a un líder de trabajo', 'Sin líder certificado', texto, 'Elegir']
            : paso === 'desarrollo_vencido' ? ['Tu grupo sigue sin líder de trabajo', 'Compromiso vencido', texto, 'Ver']
            : paso === 'practica' ? [`Evalúa a ${nombre(emp)}: ${ev.title}`, vencido ? 'Líder · vencido' : 'Desarrollo de líder', texto, 'Evaluar']
            : paso === 'examen' ? [`Repite: ${ev.title}`, vencido ? 'Líder · vencido' : 'Desarrollo de líder', texto, 'Repetir']
            : [nombre(sup), 'Líderes de trabajo por aprobar', 'Revisa a quiénes designó y firma.', 'Revisar'];
        // Los nombres se buscan al tocar: uno con apóstrofo partiría el atributo.
        const color = vencido || paso === 'desarrollo_vencido' ? '#b91c1c' : '#b45309';
        const accion = ev ? `window.abrirPasoDeDesarrollo(${Number(ev.id)}, '${esc(emp || '')}')` : /^desarroll/.test(paso) ? 'window.abrirDesarrolloDeLider()' : `window.abrirRankingDeLideres('${esc(sup)}')`;
        return `
        <div class="incident-card" style="border-left: 5px solid ${color};">
            <div class="card-header" style="align-items: flex-start;">
                <div class="card-info" onclick="${accion}" style="cursor:pointer; flex:1;">
                    <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${esc(titulo)}</h3>
                    <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;"><span class="badge-type" style="background-color:${color}">${chapa}</span></div>
                    <div style="font-size:0.85rem; color:#475569; line-height:1.4;">${esc(detalle)}</div>
                </div>
                <div class="card-actions" style="align-self: center;"><button class="btn-firmar" onclick="${accion}" style="color:white; background:${color}; border:none;">${boton}</button></div>
            </div>
        </div>`;
    };

    // ---------- La hoja ----------
    const estadoEnHoja = (p) => p.designado ? 'Líder designado' : p.certificado ? 'No designado' : 'En formación';
    // La de hoy, siempre: lo único guardado son las firmas, y sólo salen si siguen valiendo.
    window.hojaDeLideres = async (sup, k) => {
        k = k || await rankingDe(sup);
        const d = { supervisor_id: String(sup), lista: k.lista, ...(k.vigente ? { firma: k.d.firma, firma_jefe: k.d.firma_jefe } : {}) }, hay = d.lista.some(p => p.certificado);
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
        [['Supervisor', nombre(d.supervisor_id), 'Al día', fecha(new Date())], ['Departamento', f.department || f.dept || '', 'Integrantes', String(d.lista.length)]].forEach(([a, b, k, v]) => {
            celda(X, y, 90, 26, a, { b: 1, fondo: '#eef2f7' }); celda(X + 90, y, W - 270, 26, b);
            celda(X + W - 180, y, 80, 26, k, { b: 1, fondo: '#eef2f7' }); celda(X + W - 100, y, 100, 26, v);
            y += 26;
        });
        const suyo = (await window.estadosDeLider([d.supervisor_id]).catch(() => new Map())).get(String(d.supervisor_id));
        if (suyo) {
            celda(X, y, 90, 26, 'Certificación', { b: 1, fondo: '#eef2f7' });
            celda(X + 90, y, W - 90, 26, certificacionDe(suyo) + (suyo.certificado ? '' : ` · fecha límite ${diaDe(limiteDeSupervisor(suyo))}`), { b: 1, color: suyo.certificado ? '#166534' : '#92400e' });
            y += 26;
        }
        y += 14;
        const COL = [['No.', 34], ['Nombre', 0], ['Estado', 112], ['Práctica', 58], ['Teoría', 58], ['Vence', 76]];
        COL[1][1] = W - COL.reduce((s, x) => s + x[1], 0);
        const renglon = (vals, h, o) => { let x = X; vals.forEach((v, i) => { celda(x, y, COL[i][1], h, v, { a: i === 1 ? 'left' : 'center', ...(typeof o === 'function' ? o(i) : o) }); x += COL[i][1]; }); y += h; };
        renglon(COL.map(k => k[0]), 26, { b: 1, a: 'center', fondo: '#dbe4ef' });
        const FIRMAS = 96, NOTAS = 176, alto = Math.min(32, (ALTO - 24 - FIRMAS - NOTAS - y) / Math.max(1, d.lista.length));
        d.lista.forEach((p, i) => renglon([i + 1, p.nombre, estadoEnHoja(p), pct(p.practica), pct(p.teoria), p.vence ? fecha(p.vence) : '—'], alto,
            (k) => ({ fondo: p.designado ? '#e8f5e9' : null, b: p.designado && k < 3, color: k === 2 ? (p.designado ? '#166534' : p.certificado ? '#1e40af' : '#92400e') : '#222' })));
        y += 16;
        letra(11.5);
        [`Certificado: ${window.UMBRAL_CERTIFICACION}% o más en cada examen de «Líder 5 Reglas» y en la evaluación práctica, con vigencia de 12 meses.`,
            'El supervisor asigna al líder de cada trabajo. Si no está en el taller, toma el mando el líder designado presente con el número más bajo.',
            'Se ordena solo con los resultados: primero los certificados, por su práctica y después por los exámenes. Quien está en formación no dirige trabajos.',
            ...d.lista.filter(p => p.motivo).map(p => `No designado: ${p.nombre}. Motivo: ${p.motivo}`)].forEach(t => {
            c.fillStyle = '#333';
            partir(t, W - 14).forEach((r, i) => { if (!i) c.fillText('•', X, y + 9); c.fillText(r, X + 12, y + 9); y += 14.5; });
        });
        // Sin nadie certificado, a quién se está desarrollando: el plan, no sólo el hueco.
        const plan = await planDe(d.supervisor_id, k.estados).catch(() => ({}));
        if (plan.fila) {
            const s = plan.estados.get(plan.fila.empleado_id), h = Math.min(74, ALTO - 24 - FIRMAS - y - 8);
            if (h >= 40) celda(X, y + 2, W, h, `En desarrollo como líder: ${nombre(plan.fila.empleado_id)}\nFecha compromiso: ${diaDe(plan.fila.fecha)}${plan.vencido ? ' (vencida)' : ''}${plan.fila.veces > 1 ? ` · compromiso número ${plan.fila.veces}` : ''}\nLe falta: ${s.falta.join(', ')}`, { px: 11.5, fondo: '#fff7ed', color: '#7c2d12' });
        }
        y = ALTO - 24 - FIRMAS;
        [['Supervisor', d.supervisor_id, d.firma], ['Aprobó: jefe inmediato', (d.firma_jefe || {}).por, d.firma_jefe]].forEach(([rol, id, s], i) => {
            const w = W / 2, x = X + w * i, Q = 62;
            celda(x, y, w, 22, rol, { b: 1, a: 'center', fondo: '#eef2f7' });
            c.strokeRect(x, y + 22, w, FIRMAS - 22);
            if (!s) { letra(12); c.textAlign = 'center'; c.fillStyle = hay ? '#b91c1c' : '#64748b'; c.fillText(hay ? 'Pendiente de firma' : 'Sin líderes que validar todavía', x + w / 2, y + 64); c.textAlign = 'left'; return; }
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
    let abierto = null;   // { sup, k: el ranking de hoy, lista (al validar), url, ocupado }
    const pintarEdicion = () => {
        const a = abierto, c = el('cuerpo-modal-lideres'), arriba = c.scrollTop, son = a.lista.filter(p => p.certificado);
        el('btn-guardar-lideres').hidden = false;
        el('sub-modal-lideres').innerText = 'Revisa y firma';
        c.innerHTML = `
            <div class="riesgo-aviso">${a.k.porque ? esc(a.k.porque) + ' ' : ''}El orden sale solo con los resultados y todos los certificados quedan como líderes. Si alguno no debe serlo, quítalo y di por qué.</div>
            <div class="lista-ios">${son.map((p, i) => `<div class="fila-ios lideres-fila">
                <span class="lideres-numero${p.designado ? ' designado' : ''}">${i + 1}</span>
                <span class="fila-ios-texto"><span class="fila-ios-titulo mejora-punto">${esc(p.nombre)}</span>
                    <span class="fila-ios-detalle fila-ios-detalle--envuelve">Práctica ${pct(p.practica)} · Teoría ${pct(p.teoria)}<br>Certificado hasta el ${fecha(p.vence)}</span>
                    <label class="lideres-designar"><input type="checkbox" ${p.designado ? 'checked' : ''} onchange="window.designarLider('${esc(p.id)}', this.checked)"> Líder designado</label>
                    ${p.designado ? '' : `<textarea rows="2" maxlength="120" class="lideres-motivo" placeholder="Por qué no debe ser líder" aria-label="Por qué ${esc(p.nombre)} no debe ser líder" oninput="window.motivoDeLider('${esc(p.id)}', this.value)">${esc(p.motivo)}</textarea>`}</span></div>`).join('')}</div>
            <button type="button" id="btn-firmar-lideres" class="riesgo-boton" onclick="window.guardarLideres()">Firmar con mi PIN</button>
            <div class="observacion-nota">Después lo aprueba tu jefe inmediato.</div>`;
        c.scrollTop = arriba;
    };
    const deLaLista = (id) => abierto && !abierto.ocupado && abierto.lista && abierto.lista.find(p => p.id === id);
    window.designarLider = (id, si) => { const p = deLaLista(id); if (!p) return; p.designado = si; if (si) p.motivo = ''; pintarEdicion(); };
    window.motivoDeLider = (id, t) => { const p = deLaLista(id); if (p) p.motivo = t; };
    const pintarVista = async () => {
        const a = abierto, { k } = a, u = String(usuario().id), url = URL.createObjectURL(await window.hojaDeLideres(a.sup, k));
        if (a !== abierto) { URL.revokeObjectURL(url); return; }
        if (a.url) URL.revokeObjectURL(a.url);
        a.url = url;
        a.lista = null;
        el('btn-guardar-lideres').hidden = true;
        el('sub-modal-lideres').innerText = estadoDelRanking(k, 'Falta la firma del supervisor', 'Falta que lo apruebe su jefe inmediato');
        const esMio = u === a.sup, esJefe = String((ficha(a.sup) || {}).supId) === u, hay = k.lista.some(p => p.certificado);
        el('cuerpo-modal-lideres').innerHTML = `
            <button type="button" class="observacion-miniatura" onclick="window.abrirVisorImagenes([this.firstElementChild.src])" aria-label="Ver la hoja en grande"><img src="${url}" alt="Ranking de líderes de trabajo"></button>
            ${esJefe && k.vigente && !k.d.firma_jefe ? '<button type="button" id="btn-aprobar-lideres" class="riesgo-boton" onclick="window.aprobarLideres()">Aprobar y firmar</button><div class="observacion-nota">Si algo no está bien, pídele que lo cambie antes de firmar.</div>' : ''}
            ${esMio && !hay ? '<button type="button" class="riesgo-boton" onclick="window.cerrarLideres(); window.abrirDesarrolloDeLider()">Desarrollar a un líder</button>' : ''}
            ${esMio && hay ? `<button type="button" class="eval-accion-secundaria" onclick="window.editarLideres()">${k.vigente ? 'Cambiar a los designados' : 'Revisar y firmar'}</button>${k.vigente ? '<div class="observacion-nota">Al cambiarlos se vuelve a firmar.</div>' : ''}` : ''}`;
    };
    const estadoDelRanking = (k, sinFirma, sinJefe) => !k.lista.some(p => p.certificado) ? 'Nadie certificado todavía' : !k.vigente ? sinFirma : k.d.firma_jefe ? 'Aprobado' : sinJefe;
    window.editarLideres = () => { if (!abierto || abierto.ocupado) return; abierto.lista = abierto.k.lista.map(p => ({ ...p })); pintarEdicion(); el('cuerpo-modal-lideres').scrollTop = 0; };
    window.abrirRankingDeLideres = async (sup) => {
        const u = usuario();
        if (!u) return;
        document.body.style.cursor = 'wait';
        try {
            await asegurarPlantilla();
            sup = String(sup || u.id);
            const k = await rankingDe(sup);
            montar('modal-lideres', 1000002, 'Ranking de líderes', `<button id="btn-guardar-lideres" type="button" onclick="window.guardarLideres()" class="ios-boton-icono" title="Firmar" aria-label="Firmar">${PALOMITA}</button>`, 'window.cerrarLideres()');
            abierto = { sup, k, lista: null, url: null, ocupado: false };
            if (sup === String(u.id) && k.porque) window.editarLideres(); else await pintarVista();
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
        a.k = { ...armar(a.sup, d, a.k.estados), estados: a.k.estados };
        await pintarVista();
        refrescar();
    };
    window.guardarLideres = () => {
        const a = abierto;
        if (!a || a.ocupado || !a.lista) return;
        if (!a.lista.some(p => p.designado)) { alert('Deja al menos a un líder designado.'); return; }
        a.lista.forEach(p => { p.motivo = p.motivo.trim(); });
        const mudo = a.lista.find(p => p.certificado && !p.designado && !p.motivo);
        if (mudo) { alert(`Escribe por qué ${mudo.nombre} no debe ser líder.`); return; }
        return firmar(a.sup, (firma) => sb.from('lideres_grupo').upsert({ supervisor_id: a.sup, lista: a.lista, firma, firma_jefe: null, actualizado_en: new Date().toISOString() }, { onConflict: 'supervisor_id' }).select('*'));
    };
    // Si lo cambió mientras se veía, esa firma no es de lo que hay ahora.
    window.aprobarLideres = () => firmar(String(usuario().id), (firma, a) =>
        sb.from('lideres_grupo').update({ firma_jefe: firma }).eq('supervisor_id', a.sup).eq('actualizado_en', a.k.d.actualizado_en).is('firma_jefe', null).select('*'));

    // ---------- A quién desarrolla ----------
    window.abrirPasoDeDesarrollo = async (evId, emp) => {
        const ev = (await encuestasDeLider()).find(e => Number(e.id) === evId);
        if (!ev) return alert('Esa encuesta ya no está activa.');
        if (emp) window.confirmarEvaluacionSub(String(ev.id), ev.title, emp, nombre(emp), 'boss');
        else window.responderDirecto(String(ev.id), ev.title);
    };
    let desarrollo = null;   // { sup, fila, ocupado }
    window.abrirDesarrolloDeLider = async () => {
        const u = usuario();
        if (!u) return;
        document.body.style.cursor = 'wait';
        try {
            await asegurarPlantilla();
            const sup = String(u.id), p = await planDe(sup);
            if (p.sobra) { alert('Tu grupo ya tiene a alguien certificado como líder.'); return refrescar(); }
            encuestasContadas = (await encuestasDeLider()).length;
            montar('modal-desarrollo-lider', 1000002, 'Desarrollar a un líder', `<button id="btn-guardar-desarrollo" type="button" onclick="window.guardarDesarrolloDeLider()" class="ios-boton-icono" title="Guardar" aria-label="Guardar">${PALOMITA}</button>`, 'window.cerrarDesarrolloDeLider()');
            desarrollo = { sup, fila: p.fila, ocupado: false };
            const gente = porCercania(sup, p.estados), elegido = p.fila ? p.fila.empleado_id : String(gente[0].e.id);
            el('sub-modal-desarrollo-lider').innerText = p.vencido ? 'El compromiso venció' : p.fila ? `Compromiso: ${diaDe(p.fila.fecha)}` : 'Elige a quién y para cuándo';
            el('cuerpo-modal-desarrollo-lider').innerHTML = `
                <div class="riesgo-aviso">Nadie de tu grupo está certificado. A quien elijas le salen como pendiente los exámenes que le faltan; si es la práctica, te sale a ti. Van del más cercano al más lejano.</div>
                <div class="hoja-grupo"><div class="form-group"><label>Fecha compromiso<input type="date" id="desarrollo-fecha" class="curso-fecha-campo" min="${enDias(0)}" max="${enDias(DIAS_DESARROLLO)}" value="${p.fila && !p.vencido ? esc(p.fila.fecha) : enDias(DIAS_DESARROLLO)}"></label></div>
                    <div class="observacion-nota" style="text-align:left;">Como máximo, ${DIAS_DESARROLLO} días.</div></div>
                <div class="lista-ios">${gente.map(({ e, s }) => `<label class="fila-ios desarrollo-fila">
                    <input type="radio" name="desarrollo-quien" value="${esc(e.id)}" ${String(e.id) === elegido ? 'checked' : ''}>
                    <span class="fila-ios-texto"><span class="fila-ios-titulo mejora-punto">${esc(e.name)}</span>
                        <span class="fila-ios-detalle fila-ios-detalle--envuelve">Práctica ${pct(s.practica)} · Teoría ${pct(s.teoria)}<br>${esc(loQueFalta(s).replace(/^l/, 'L'))}</span></span></label>`).join('')}</div>`;
            el('modal-desarrollo-lider').style.display = 'flex';
        } catch (e) { alert('No se pudo abrir: ' + (e.message || e)); } finally { document.body.style.cursor = 'default'; }
    };
    window.cerrarDesarrolloDeLider = () => { if (desarrollo && desarrollo.ocupado) return; desarrollo = null; el('modal-desarrollo-lider').style.display = 'none'; };
    window.guardarDesarrolloDeLider = async () => {
        const a = desarrollo;
        if (!a || a.ocupado) return;
        const quien = document.querySelector('input[name="desarrollo-quien"]:checked'), dia = el('desarrollo-fecha').value;
        // `min` y `max` no los respeta la rueda de iOS.
        if (!quien || !dia) return alert('Elige a la persona y la fecha.');
        if (dia < enDias(0) || dia > enDias(DIAS_DESARROLLO)) return alert(`La fecha va de hoy al ${diaDe(enDias(DIAS_DESARROLLO))}.`);
        const misma = a.fila && a.fila.empleado_id === quien.value;
        a.ocupado = true;
        el('btn-guardar-desarrollo').disabled = true;
        let bien = false;
        try {
            contar(await sb.from('lideres_desarrollo').upsert({ supervisor_id: a.sup, empleado_id: quien.value, fecha: dia, veces: !misma ? 1 : a.fila.veces + (dia !== a.fila.fecha ? 1 : 0), creado_en: new Date().toISOString() }, { onConflict: 'supervisor_id' }).select('*'));
            bien = true;
        } catch (e) { alert('No se pudo guardar: ' + (e.message || e)); } finally { a.ocupado = false; el('btn-guardar-desarrollo').disabled = false; }
        if (!bien) return;
        window.cerrarDesarrolloDeLider();
        refrescar();
    };

    // ---------- En la hoja de la encuesta y en la carpeta ----------
    window.bloqueDeLideres = async (ev, imparte) => {
        const u = usuario();
        if (!u || !esDeLider(ev)) return '';
        try {
            await asegurarPlantilla();
            let html = '';
            if (haceRanking(u.id)) html += `<div class="pase-tarjeta"><div class="pase-rotulo">Ranking de líderes</div>
                <div class="pase-nota">Quiénes son los líderes de trabajo de tu grupo y en qué orden toman el mando. Se hace solo con los resultados.</div>
                <button type="button" class="eval-accion-secundaria" onclick="window.abrirRankingDeLideres()">Ver mi ranking</button></div>`;
            if (imparte) {
                const { data, error } = await sb.from('lideres_grupo').select('*').limit(1000);
                if (error) throw error;
                const por = new Map(data.map(d => [d.supervisor_id, d]));
                const sups = window.todosLosEmpleadosData.filter(e => window.empleadoActivo(e) && haceRanking(e.id));
                const suyos = await window.estadosDeLider(sups.flatMap(e => suGente(e.id).map(x => x.id)));
                const filas = sups.map(e => { const k = armar(String(e.id), por.get(String(e.id)) || null, suyos), n = k.lista.filter(p => p.certificado).length;
                    return { ...e, n, listo: k.vigente && !!k.d.firma_jefe, puesto: n ? `${n} de ${k.lista.length} certificados · ${estadoDelRanking(k, 'falta su firma', 'falta la de su jefe')}` : `0 de ${k.lista.length} certificados` }; });
                const con = filas.filter(x => x.n);
                html += `<div class="pase-tarjeta"><div class="pase-rotulo">Supervisores con líderes en su grupo</div><div class="pase-cifra"><span class="pase-cifra-numero">${con.length}</span><span class="pase-cifra-total">de ${filas.length}</span></div>
                    ${window.listaDePaseDeLista('Validados', con.filter(x => x.listo), 'asistio')}${window.listaDePaseDeLista('Faltan firmas', con.filter(x => !x.listo), 'falto')}${window.listaDePaseDeLista('Sin nadie certificado', filas.filter(x => !x.n), 'falto')}</div>`;
                const todos = window.todosLosEmpleadosData.filter(esSupervisor), est = await window.estadosDeLider(todos.map(e => e.id));
                const cert = (si) => todos.filter(e => est.get(String(e.id)).certificado === si).map(e => ({ ...e, puesto: `${e.dept || ''} · ${si ? 'hasta el ' + fecha(est.get(String(e.id)).vence) : certificacionDe(est.get(String(e.id))).split(': ')[1]}` }));
                html += `<div class="pase-tarjeta"><div class="pase-rotulo">Supervisores certificados como líder</div><div class="pase-cifra"><span class="pase-cifra-numero">${cert(true).length}</span><span class="pase-cifra-total">de ${todos.length}</span></div>
                    ${window.listaDePaseDeLista('Certificados', cert(true), 'asistio')}${window.listaDePaseDeLista('Sin certificar', cert(false), 'falto')}</div>`;
            }
            return html;
        } catch (e) { console.warn('Ranking de líderes:', e.message || e); return ''; }
    };
    window.documentosDeLideres = async (empId) => {
        try {
            await asegurarPlantilla();
            if (!haceRanking(empId)) return [];
            const k = await rankingDe(empId), evs = await encuestasDeLider(), id = 'ranking-lideres';
            return [{ r: { id, evaluation_id: id, submitted_at: new Date().toISOString() }, ev: { id, title: 'Ranking de líderes de trabajo', category: (evs[0] || {}).category || 'Líder 5 Reglas' },
                pie: estadoDelRanking(k, 'Falta tu firma', 'Falta la firma de tu jefe'), dibujar: async () => [await window.hojaDeLideres(empId, k)] }];
        } catch (e) { console.warn('Ranking de líderes:', e.message || e); return []; }
    };
})();
