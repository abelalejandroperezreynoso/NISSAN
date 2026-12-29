// 28-riesgos.js — La evaluación de riesgos: el punto 1 de la auditoría de las 5
// Reglas, que cada supervisor llevaba en un Excel. La tabla es `riesgos`.
//
//   - **Captura el supervisor** (`haceDespliegue`) y **revisa su jefe inmediato**.
//   - **Se alimenta de los incidentes**: contestar «Sí aplica» crea su riesgo con la
//     fuente ⑦ (`sincronizarRiesgoDelIncidente`). El equipo, la contramedida, la
//     fecha y la foto viven en las dos tablas y se escriben siempre en las dos.
//   - Los puntos y el nivel **los calcula la aplicación**, con las fórmulas del
//     formato: hasta 5 es nivel 1; hasta 8, 2; hasta 14, 3; de 15 en adelante, 4.
//   - Después de la contramedida se vuelve a evaluar, y no se propone nada: en el
//     Excel los treinta y tres riesgos salían con la misma evaluación copiada.
//   - Revisado, ya no se edita; el jefe lo puede devolver con un comentario.
//   - Badge y panel cuentan con la misma función: `riesgosPendientes`.
(() => {
    const F = window.FORMATO_DE_RIESGOS = {
        fuentes: ['KY', 'Observación del trabajo', 'Patrulla de seguridad', '5S', 'SES-FPES', 'Safety Walk', 'Incidentes', 'Otros'],
        tipos: ['Golpe', 'Quedar atrapado (prensado)', 'Quedar atrapado en máquina giratoria', 'Resbalar, tropezar, caída', 'Corte', 'Sustancias químicas', 'Quemadura por temperatura alta o baja', 'Electrocución', 'Peligros al tacto', 'Otros'],
        partes: ['Cabeza', 'Ojos', 'Cara', 'Cuello', 'Hombros', 'Brazos', 'Manos', 'Espalda', 'Tronco', 'Piernas', 'Rodillas', 'Pies', 'Sistema respiratorio', 'Cuerpo completo', 'No aplica'],
        posibilidad: [['Extremadamente alta', 'incluso con mucha atención provocará lesiones', 6], ['Alta', 'con sólo la atención habitual provocará lesiones', 4], ['Alguna posibilidad', 'sin prestar atención provocará lesiones', 2], ['Casi ninguna', 'ni sin prestar atención provocará lesiones', 1], ['Sin posibilidad', 'sin factor de riesgo', 0]],
        grado: [['Fatal', 'mortal o incapacidad permanente grave', 10], ['Serio', 'tiempo perdido o incapacidad permanente', 6], ['Menor', 'servicio restringido o ligero', 3], ['Muy leve', 'lesión registrable', 1]],
        frecuencia: [['Frecuentemente', 'más de una vez por intervención', 4], ['Algunas veces', 'más de una vez en 5 intervenciones', 2], ['Raramente', 'cualquier otro caso', 1]]
    };
    // Lo mínimo del nivel 1 de la auditoría.
    window.RIESGOS_POR_PERSONA = 0.2;
    const COLOR = ['#64748b', '#15803d', '#b45309', '#c2410c', '#b91c1c'];
    const esc = (t) => window.sanitizeForHTML(String(t ?? ''));
    const el = (id) => document.getElementById(id);
    const usuario = () => { try { return JSON.parse(localStorage.getItem('usuarioLogueado') || 'null'); } catch (e) { return null; } };
    const gente = () => window.todosLosEmpleadosData || [];
    const ficha = (id) => gente().find(e => String(e.id) === String(id));
    const nombre = (id) => (ficha(id) || {}).name || (id ? `ID ${id}` : '');
    const suGente = (id) => gente().filter(e => String(e.supId) === String(id) && window.empleadoActivo(e));
    const supervisoresDe = (id) => suGente(id).filter(e => window.haceDespliegue(e.id));
    const asegurarPlantilla = async () => { if (!gente().length && window.cargarDatosEmpleados) await window.cargarDatosEmpleados(); };
    const hoy = () => window.diaLocal(new Date());
    const aFecha = (f) => String(f || '').includes('T') ? new Date(f) : window.fechaDeRegistro(f);
    const dia = (f, largo) => { const d = aFecha(f); return d && !isNaN(d) ? d.toLocaleDateString('es-MX', { day: 'numeric', month: largo ? 'long' : 'short', year: 'numeric' }) : ''; };
    const nombreDelMes = (mes) => { const t = aFecha(`${mes}-01`).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }).replace(' de ', ' '); return t[0].toUpperCase() + t.slice(1); };
    const mesMas = (mes, n) => { const [a, m] = mes.split('-').map(Number); return window.diaLocal(new Date(a, m - 1 + n, 1)).slice(0, 7); };

    // ---------- Las cuentas ----------
    // `s` es '' para antes de la contramedida y '2' para después. null sin evaluar.
    const partes = (r, s) => ['posibilidad', 'grado', 'frecuencia'].map(k => r[k + s] ? F[k][r[k + s] - 1][2] : null);
    window.puntosDeRiesgo = (r, s = '') => {
        // Sin posibilidad de lesión no se evalúa lo demás.
        if (Number(r['posibilidad' + s]) === 5) return 0;
        const p = partes(r, s);
        return p.includes(null) ? null : p[0] + p[1] + p[2];
    };
    window.nivelDeRiesgo = (r, s = '') => {
        const p = window.puntosDeRiesgo(r, s);
        return p === null ? null : p === 0 ? 0 : p < 6 ? 1 : p < 9 ? 2 : p < 15 ? 3 : 4;
    };
    const textoNivel = (n) => n === null ? 'Sin evaluar' : n === 0 ? 'Sin riesgo' : `Nivel ${n}`;
    const pasoDe = (r) => r.revisado_en ? 'revisado' : window.nivelDeRiesgo(r) === null ? 'evaluar'
        : !r.cerrada_en ? 'abierto' : window.nivelDeRiesgo(r, '2') === null ? 'reevaluar' : 'revisar';
    const ESTADO = { evaluar: 'Falta evaluarlo', abierto: 'Contramedida pendiente', reevaluar: 'Falta evaluar después', revisar: 'En revisión', revisado: 'Revisado' };

    // Cómo va un grupo en un mes, con lo que pide el punto 1.
    window.resumenDeRiesgos = (riesgos, supervisorId, mes) => {
        const grupo = [ficha(supervisorId), ...suGente(supervisorId)].filter(Boolean);
        const del = riesgos.filter(r => String(r.supervisor_id) === String(supervisorId));
        const mios = del.filter(r => r.fecha.startsWith(mes));
        const desde = mesMas(mes, -2);
        const tres = del.filter(r => r.fecha.slice(0, 7) >= desde && r.fecha.slice(0, 7) <= mes);
        const altos = del.filter(r => r.fecha.slice(0, 7) <= mes && window.nivelDeRiesgo(r) >= 3);
        return {
            cuantos: mios.length, personas: grupo.length, tasa: grupo.length ? mios.length / grupo.length : 0,
            tasa3: grupo.length ? tres.length / 3 / grupo.length : 0,
            altos: altos.length, altosCerrados: altos.filter(r => r.cerrada_en).length,
            sinReportar: grupo.filter(e => !mios.some(r => String(r.detectado_por) === String(e.id)))
        };
    };

    // ---------- Los pendientes ----------
    window.riesgosPendientes = async (empId) => {
        const mio = window.haceDespliegue(empId), sups = supervisoresDe(empId).map(e => String(e.id));
        if (!mio && !sups.length) return [];
        const { data, error } = await sb.from('riesgos').select('*').is('revisado_en', null)
            .in('supervisor_id', [...(mio ? [String(empId)] : []), ...sups]).order('fecha').limit(500);
        if (error) { console.warn('Riesgos:', error.message); return []; }
        return data.map(r => {
            const paso = pasoDe(r);
            if (String(r.supervisor_id) !== String(empId)) return paso === 'revisar' ? { r, paso } : null;
            if (paso === 'evaluar' || paso === 'reevaluar') return { r, paso };
            // Si salió de un incidente, la fecha vencida ya la pide su despliegue.
            return paso === 'abierto' && !r.evaluation_id && r.fecha_programada && r.fecha_programada < hoy() ? { r, paso: 'cerrar' } : null;
        }).filter(Boolean);
    };
    const PIDE = { evaluar: ['Evalúa el riesgo', '#0f766e', 'Evaluar'], reevaluar: ['Evalúa cómo quedó', '#0f766e', 'Evaluar'], cerrar: ['Contramedida vencida', '#b91c1c', 'Actualizar'], revisar: ['Riesgo por revisar', '#7c3aed', 'Revisar'] };
    window.tarjetaDeRiesgo = ({ r, paso }) => {
        const [texto, color, boton] = PIDE[paso];
        const detalle = r.comentario_revision && paso === 'reevaluar' ? `Te lo devolvieron: ${r.comentario_revision}`
            : paso === 'revisar' ? `${nombre(r.supervisor_id)} · ${textoNivel(window.nivelDeRiesgo(r))} → ${textoNivel(window.nivelDeRiesgo(r, '2'))}`
            : paso === 'cerrar' ? `${r.contramedida || ''} · era para el ${dia(r.fecha_programada)}` : r.equipo;
        return `
            <div class="incident-card" style="border-left: 5px solid ${color};">
                <div class="card-header" style="align-items: flex-start;">
                    <div class="card-info" onclick="window.abrirRiesgo(${r.id})" style="cursor:pointer; flex:1;">
                        <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${esc(r.peligro)}</h3>
                        <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;"><span class="badge-type" style="background-color:${color}">${texto}</span></div>
                        <div style="font-size:0.85rem; color:#475569; line-height:1.4;">${esc(detalle)}</div>
                    </div>
                    <div class="card-actions" style="align-self: center;"><button class="btn-firmar" onclick="window.abrirRiesgo(${r.id})" style="color:white; background:${color}; border:none;">${boton}</button></div>
                </div>
            </div>`;
    };

    // ---------- El enlace con los incidentes ----------
    // Devuelve el riesgo, o null si el incidente no aplica.
    window.sincronizarRiesgoDelIncidente = async (fila, ev) => {
        const suyo = () => sb.from('riesgos').select('*').eq('evaluation_id', fila.evaluation_id).eq('supervisor_id', fila.employee_id).maybeSingle();
        const { data: ya, error } = await suyo();
        if (error) throw error;
        if (!fila.aplica) {
            if (ya) { const { error: e } = await sb.from('riesgos').delete().eq('id', ya.id).select('id'); if (e) throw e; }
            return null;
        }
        const datos = { equipo: fila.equipo, contramedida: fila.contramedida, fecha_programada: fila.fecha_compromiso, cerrada_en: fila.cerrada_en, foto: fila.foto, actualizado_en: new Date().toISOString() };
        if (ya) {
            // Lo ya revisado que cambia se vuelve a revisar, y reabierto se vuelve a evaluar.
            const cambio = ['equipo', 'contramedida', 'foto'].some(k => (ya[k] || '') !== (datos[k] || '')) || !!ya.cerrada_en !== !!datos.cerrada_en;
            if (cambio) Object.assign(datos, { revisado_por: null, revisado_en: null });
            if (!datos.cerrada_en) Object.assign(datos, { posibilidad2: null, grado2: null, frecuencia2: null });
        } else Object.assign(datos, {
            supervisor_id: fila.employee_id, detectado_por: fila.employee_id, evaluation_id: fila.evaluation_id, fecha: hoy(), fuente: 7,
            peligro: String(ev.title || '').replace(/\s*\([^)]*\)\s*$/, '')
        });
        const { data, error: e } = await (ya ? sb.from('riesgos').update(datos).eq('id', ya.id) : sb.from('riesgos').insert(datos)).select('*');
        if (e) throw e;
        if (!data.length) throw new Error('la base no lo guardó (sin permiso).');
        return data[0];
    };

    // ---------- La lista ----------
    const PALOMITA = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    const hoja = (id, z, titulo, botones, cuerpo) => {
        if (el(id)) return;
        const d = document.createElement('div');
        d.id = id; d.className = 'hoja-overlay'; d.style.zIndex = z;
        d.innerHTML = `
        <div class="hoja-contenido" style="max-width:560px; overflow:hidden; padding:12px 0 0;">
            <div class="hoja-encabezado-lista">
                <div style="min-width:0;"><h3 class="hoja-titulo">${titulo}</h3><div class="hoja-subtitulo" id="sub-${id}"></div></div>
                <div class="hoja-acciones">${botones}</div>
            </div>
            <div class="hoja-cuerpo-formulario" id="cuerpo-${id}">${cuerpo}</div>
        </div>`;
        document.body.appendChild(d);
    };
    let lista = null;   // { mes, supervisor, riesgos }

    window.pintarBotonDeRiesgos = () => {
        const u = usuario(), b = el('btn-riesgos');
        if (b) b.style.display = u && (window.haceDespliegue(u.id) || supervisoresDe(u.id).length) ? 'flex' : 'none';
    };
    window.abrirRiesgos = async () => {
        const u = usuario();
        if (!u) return;
        hoja('modal-riesgos', 2000, 'Evaluación de riesgos', `
            <button id="btn-excel-riesgos" type="button" onclick="window.descargarRiesgosExcel()" class="ios-boton-icono" title="Descargar en Excel" aria-label="Descargar en Excel"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"></path></svg></button>
            <button id="btn-nuevo-riesgo" type="button" onclick="window.abrirRiesgo()" class="ios-boton-icono" title="Registrar un riesgo" aria-label="Registrar un riesgo"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"></path></svg></button>
            <button type="button" onclick="document.getElementById('modal-riesgos').style.display='none'" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button>`, '');
        el('modal-riesgos').style.display = 'flex';
        el('cuerpo-modal-riesgos').innerHTML = '<div class="persona-vacio">Cargando…</div>';
        try {
            await asegurarPlantilla();
            const mio = window.haceDespliegue(u.id), sups = supervisoresDe(u.id);
            lista = { mes: hoy().slice(0, 7), sups: [...(mio ? [ficha(u.id)] : []), ...sups].sort((a, b) => String(a.name).localeCompare(String(b.name), 'es')), mio, riesgos: [] };
            lista.supervisor = mio ? String(u.id) : String((lista.sups[0] || {}).id || '');
            el('btn-nuevo-riesgo').hidden = !mio;
            await cargarLista();
        } catch (e) {
            console.error('Riesgos:', e);
            el('cuerpo-modal-riesgos').innerHTML = '<div class="persona-vacio">No se pudieron cargar los riesgos. Revisa tu conexión y vuelve a intentarlo.</div>';
        }
    };
    const traer = async (supervisores) => {
        const todos = [];
        for (let desde = 0; supervisores.length; desde += 1000) {
            const { data, error } = await sb.from('riesgos').select('*').in('supervisor_id', supervisores).order('fecha').order('id').range(desde, desde + 999);
            if (error) throw error;
            todos.push(...data);
            if (data.length < 1000) break;
        }
        return todos;
    };
    const cargarLista = async () => { lista.riesgos = await traer(lista.sups.map(e => String(e.id))); pintarLista(); };
    window.moverMesDeRiesgos = (n) => { const m = mesMas(lista.mes, n); if (m <= hoy().slice(0, 7)) { lista.mes = m; pintarLista(); } };
    window.elegirSupervisorDeRiesgos = (id) => { lista.supervisor = id; pintarLista(); };

    const pct = (n) => String(Math.round(n * 10) / 10);
    const pintarLista = () => {
        const { mes, supervisor, riesgos, sups } = lista;
        const suyos = riesgos.filter(r => String(r.supervisor_id) === supervisor && r.fecha.startsWith(mes)).reverse();
        const s = window.resumenDeRiesgos(riesgos, supervisor, mes);
        const flecha = (d, n, apagada) => `<button type="button" class="ios-boton-icono" onclick="window.moverMesDeRiesgos(${n})" ${apagada ? 'disabled' : ''} aria-label="${n < 0 ? 'Mes anterior' : 'Mes siguiente'}"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>`;
        el('sub-modal-riesgos').innerText = lista.mio && supervisor === String(usuario().id) ? 'Tu grupo' : nombre(supervisor);
        el('cuerpo-modal-riesgos').innerHTML = `
            ${sups.length > 1 ? `<select class="riesgos-supervisor" aria-label="Supervisor" onchange="window.elegirSupervisorDeRiesgos(this.value)">${sups.map(e => `<option value="${esc(e.id)}" ${String(e.id) === supervisor ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select>` : ''}
            <div class="riesgos-mes">${flecha('M15 5l-7 7 7 7', -1)}<b>${nombreDelMes(mes)}</b>${flecha('M9 5l7 7-7 7', 1, mes >= hoy().slice(0, 7))}</div>
            <div class="pase-tarjeta" style="margin-top:0;">
                <div class="riesgos-cifras">
                    <div><b>${s.cuantos}</b><span>${s.cuantos === 1 ? 'riesgo' : 'riesgos'}</span></div>
                    <div><b style="color:${s.tasa >= window.RIESGOS_POR_PERSONA ? '#15803d' : '#b91c1c'}">${pct(s.tasa)}</b><span>por persona</span></div>
                    <div><b>${s.altosCerrados}/${s.altos}</b><span>nivel 3 y 4 con contramedida</span></div>
                </div>
                <div class="pase-nota">Mínimo ${window.RIESGOS_POR_PERSONA} por persona al mes. Últimos 3 meses: ${pct(s.tasa3)}.</div>
                ${window.listaDePaseDeLista('Sin reportar este mes', s.sinReportar, 'falto')}
            </div>
            ${suyos.length ? `<div class="lista-ios">${suyos.map(r => {
                const n = window.nivelDeRiesgo(r), n2 = window.nivelDeRiesgo(r, '2');
                return `<button type="button" class="fila-ios" onclick="window.abrirRiesgo(${r.id})">
                    <span class="riesgo-nivel" style="background:${COLOR[n || 0]}">${n === null ? '?' : n}</span>
                    <span class="fila-ios-texto"><span class="fila-ios-titulo">${esc(r.peligro)}</span>
                    <span class="fila-ios-detalle fila-ios-detalle--envuelve">${esc(r.equipo)} · ${esc(F.fuentes[r.fuente - 1])}<br><b>${ESTADO[pasoDe(r)]}</b>${n2 === null ? '' : ` · quedó en ${textoNivel(n2).toLowerCase()}`}</span></span>
                    <span class="fila-ios-chevron" aria-hidden="true">›</span></button>`;
            }).join('')}</div>` : `<div class="persona-vacio">Sin riesgos registrados este mes.${lista.mio ? ' Agrega uno con el «+».' : ''}</div>`}`;
        el('btn-excel-riesgos').disabled = !suyos.length;
    };

    // ---------- El formulario ----------
    let abierto = null;   // { r, foto: Blob, esMio, esJefe, ocupado }
    const opciones = (l, vacia) => `<option value="">${vacia}</option>` + l.map((x, i) => `<option value="${i + 1}">${esc(Array.isArray(x) ? `${x[0]}: ${x[1]}` : x)}</option>`).join('');
    const campo = (rotulo, html) => `<div class="form-group"><label>${rotulo}${html}</label></div>`;
    const tresPreguntas = (s) => `
        ${campo('Posibilidad de lesión', `<select id="riesgo-posibilidad${s}" onchange="window.pintarRiesgo()">${opciones(F.posibilidad, 'Elige…')}</select><span class="riesgo-ayuda" id="riesgo-ayuda-posibilidad${s}"></span>`)}
        <div id="riesgo-resto${s}">
        ${campo('Grado de lesión', `<select id="riesgo-grado${s}" onchange="window.pintarRiesgo()">${opciones(F.grado, 'Elige…')}</select><span class="riesgo-ayuda" id="riesgo-ayuda-grado${s}"></span>`)}
        ${campo('Frecuencia del riesgo', `<select id="riesgo-frecuencia${s}" onchange="window.pintarRiesgo()">${opciones(F.frecuencia, 'Elige…')}</select><span class="riesgo-ayuda" id="riesgo-ayuda-frecuencia${s}"></span>`)}
        </div>
        <div class="riesgo-resultado" id="riesgo-resultado${s}"></div>`;
    const montar = () => hoja('modal-riesgo', 1000002, '<span id="titulo-riesgo"></span>', `
        <button id="btn-borrar-riesgo" type="button" onclick="window.borrarRiesgo()" class="ios-boton-icono" style="color:#dc2626;" title="Eliminar" aria-label="Eliminar"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"></path></svg></button>
        <button id="btn-guardar-riesgo" type="button" onclick="window.guardarRiesgo()" class="ios-boton-icono" title="Guardar" aria-label="Guardar">${PALOMITA}</button>
        <button type="button" onclick="window.cerrarRiesgo()" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button>`, `
        <div id="riesgo-aviso" class="riesgo-aviso" hidden></div>
        <fieldset id="riesgo-campos">
            <div class="hoja-grupo-titulo">Hallazgo</div>
            <div class="hoja-grupo">
                ${campo('Peligro', '<textarea id="riesgo-peligro" rows="2" placeholder="Qué puede pasar y por qué"></textarea>')}
                ${campo('Equipo o trabajo', '<input type="text" id="riesgo-equipo" placeholder="Ej. carga de cigüeñal">')}
                ${campo('Cómo se identificó', `<select id="riesgo-fuente">${opciones(F.fuentes, 'Elige…')}</select>`)}
                ${campo('Quién lo detectó', '<select id="riesgo-detecto"></select>')}
                ${campo('Fecha del hallazgo', '<input type="date" id="riesgo-fecha" class="curso-fecha-campo">')}
            </div>
            <div class="hoja-grupo-titulo">Evaluación</div>
            <div class="hoja-grupo">
                ${campo('Tipo de accidente', `<select id="riesgo-tipo">${opciones(F.tipos, 'Elige…')}</select>`)}
                ${campo('Parte del cuerpo', `<select id="riesgo-parte"><option value="">Elige…</option>${F.partes.map(p => `<option>${p}</option>`).join('')}</select>`)}
                ${tresPreguntas('')}
            </div>
            <div class="hoja-grupo-titulo">Contramedida</div>
            <div class="hoja-grupo">
                ${campo('Contramedida definitiva', '<textarea id="riesgo-contramedida" rows="2" placeholder="Qué elimina o reduce el riesgo"></textarea>')}
                ${campo('Contramedida temporal (opcional)', '<input type="text" id="riesgo-temporal" placeholder="Mientras se cierra el hallazgo">')}
                ${campo('Fecha programada', '<input type="date" id="riesgo-programada" class="curso-fecha-campo">')}
                <label class="eval-opcion"><input type="checkbox" id="riesgo-estandar"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">Requiere mejora al estándar</span><span class="eval-opcion-ayuda">Hay que cambiar la HOE o el procedimiento.</span></span></label>
                <label class="eval-opcion"><input type="checkbox" id="riesgo-kaizen"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">Aplica kaizen</span><span class="eval-opcion-ayuda">La contramedida es una mejora.</span></span></label>
                <label class="eval-opcion"><input type="checkbox" id="riesgo-hecha" onchange="window.pintarRiesgo()"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">Ya se realizó la contramedida</span><span class="eval-opcion-ayuda">Agrega la foto y evalúa cómo quedó el riesgo.</span></span></label>
            </div>
            <div id="riesgo-despues">
                <div class="hoja-grupo-titulo">Después de la contramedida</div>
                <div class="hoja-grupo">
                    <img id="riesgo-foto-vista" class="riesgo-foto" alt="Foto de la contramedida" hidden>
                    <label for="riesgo-foto" id="riesgo-foto-boton" class="despliegue-foto-boton">Tomar foto</label>
                    <input type="file" id="riesgo-foto" accept="image/*" style="display:none;" onchange="window.elegirFotoRiesgo(this)">
                    <div style="height:14px;"></div>
                    ${tresPreguntas('2')}
                </div>
            </div>
        </fieldset>
        <div id="riesgo-revision">
            <div class="hoja-grupo-titulo">Tu revisión</div>
            <div class="hoja-grupo">
                <button type="button" class="riesgo-boton" onclick="window.revisarRiesgo(true)">Revisado: quedó corregido</button>
                <textarea id="riesgo-comentario" rows="2" placeholder="Si lo devuelves, qué falta"></textarea>
                <button type="button" class="riesgo-boton riesgo-boton--devolver" onclick="window.revisarRiesgo(false)">Devolver al supervisor</button>
            </div>
        </div>`);

    const numero = (id) => Number(el(id).value) || null;
    const leido = (s) => ({ ['posibilidad' + s]: numero('riesgo-posibilidad' + s), ['grado' + s]: numero('riesgo-posibilidad' + s) === 5 ? null : numero('riesgo-grado' + s), ['frecuencia' + s]: numero('riesgo-posibilidad' + s) === 5 ? null : numero('riesgo-frecuencia' + s) });
    window.pintarRiesgo = () => {
        ['', '2'].forEach(s => {
            const r = leido(s), n = window.nivelDeRiesgo(r, s), p = window.puntosDeRiesgo(r, s), c = el('riesgo-resultado' + s);
            ['posibilidad', 'grado', 'frecuencia'].forEach(k => { const v = r[k + s]; el(`riesgo-ayuda-${k}${s}`).innerText = v ? F[k][v - 1][1].replace(/^./, x => x.toUpperCase()) + '.' : ''; });
            el('riesgo-resto' + s).hidden = r['posibilidad' + s] === 5;
            c.hidden = n === null;
            c.style.color = COLOR[n || 0];
            c.innerHTML = n === null ? '' : `<b>${textoNivel(n)}</b> · ${p} ${p === 1 ? 'punto' : 'puntos'}${p ? ` (${partes(r, s).join(' + ')})` : ''}`;
        });
        el('riesgo-despues').hidden = !el('riesgo-hecha').checked;
        el('riesgo-foto-boton').innerText = el('riesgo-foto-vista').hidden ? 'Tomar foto' : 'Cambiar foto';
    };
    const verFoto = (src) => { const i = el('riesgo-foto-vista'); i.hidden = !src; if (src) i.src = src; else i.removeAttribute('src'); };

    window.abrirRiesgo = async (id) => {
        const u = usuario();
        if (!u) return;
        try {
            await asegurarPlantilla();
            let r = null;
            if (id) {
                const { data, error } = await sb.from('riesgos').select('*').eq('id', id).maybeSingle();
                if (error) throw error;
                if (!data) throw new Error('ese riesgo ya no existe.');
                r = data;
            } else if (!window.haceDespliegue(u.id)) return;
            montar();
            const dueño = r ? String(r.supervisor_id) : String(u.id), esMio = dueño === String(u.id);
            const esJefe = !esMio && String((ficha(dueño) || {}).supId) === String(u.id);
            abierto = { r, foto: null, esMio, esJefe, dueño, ocupado: false };
            const d = r || { fecha: hoy(), detectado_por: u.id };
            const poner = (campoId, v) => { el(campoId).value = v ?? ''; };
            // Quien lo detectó pudo salir ya del grupo: se queda en la lista.
            const grupo = [ficha(dueño), ...suGente(dueño)].filter(Boolean);
            if (d.detectado_por && !grupo.some(e => String(e.id) === String(d.detectado_por))) grupo.push({ id: d.detectado_por, name: nombre(d.detectado_por) });
            el('riesgo-detecto').innerHTML = grupo.map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
            poner('riesgo-peligro', d.peligro); poner('riesgo-equipo', d.equipo); poner('riesgo-fuente', d.fuente); poner('riesgo-detecto', d.detectado_por);
            poner('riesgo-fecha', d.fecha); poner('riesgo-tipo', d.tipo_accidente); poner('riesgo-parte', d.parte_cuerpo);
            poner('riesgo-contramedida', d.contramedida); poner('riesgo-temporal', d.temporal); poner('riesgo-programada', d.fecha_programada); poner('riesgo-comentario', '');
            ['posibilidad', 'grado', 'frecuencia'].forEach(k => ['', '2'].forEach(s => poner(`riesgo-${k}${s}`, d[k + s])));
            el('riesgo-estandar').checked = !!d.mejora_estandar; el('riesgo-kaizen').checked = !!d.kaizen; el('riesgo-hecha').checked = !!d.cerrada_en;
            el('riesgo-foto').value = '';
            verFoto(d.foto);
            const editable = esMio && !d.revisado_en;
            el('riesgo-campos').disabled = !editable;
            el('riesgo-foto-boton').hidden = !editable;
            el('riesgo-fuente').disabled = !!d.evaluation_id;
            el('btn-guardar-riesgo').hidden = !editable;
            // El de un incidente se quita contestando que no aplica.
            el('btn-borrar-riesgo').hidden = !editable || !r || !!r.evaluation_id;
            el('riesgo-revision').hidden = !(esJefe && r && pasoDe(r) === 'revisar');
            const aviso = d.revisado_en ? `Revisado por ${nombre(d.revisado_por)} el ${dia(d.revisado_en, true)}.`
                : d.comentario_revision && esMio ? `Te lo devolvieron: ${d.comentario_revision}`
                : d.evaluation_id && editable && pasoDe(d) === 'evaluar' ? 'Salió de un incidente que aplica en tu área. Falta evaluarlo.' : '';
            el('riesgo-aviso').hidden = !aviso;
            el('riesgo-aviso').innerText = aviso;
            el('titulo-riesgo').innerText = r ? 'Riesgo' : 'Nuevo riesgo';
            el('sub-modal-riesgo').innerText = esMio ? (r ? ESTADO[pasoDe(r)] : 'Evaluación de riesgos') : nombre(dueño);
            window.pintarRiesgo();
            el('modal-riesgo').style.display = 'flex';
            el('cuerpo-modal-riesgo').scrollTop = 0;
        } catch (e) { alert('No se pudo abrir: ' + (e.message || e)); }
    };
    window.cerrarRiesgo = () => { if (abierto && abierto.ocupado) return; abierto = null; el('modal-riesgo').style.display = 'none'; };

    window.elegirFotoRiesgo = async (c) => {
        const archivo = c.files && c.files[0], a = abierto;
        if (!archivo || !a) return;
        el('riesgo-foto-boton').innerText = 'Preparando la foto…';
        try {
            const blob = await window.optimizarImagen(archivo, { maxLado: 1000, maxBytes: 300 * 1024 });
            if (a !== abierto) return;
            a.foto = blob;
            verFoto(URL.createObjectURL(blob));
        } catch (e) { alert('No se pudo usar la foto: ' + (e.message || e)); }
        if (a === abierto) window.pintarRiesgo();
    };

    // Una escritura con la hoja apagada; al terminar bien, la cierra y refresca lo
    // de detrás.
    const escribir = async (queVa, trabajo) => {
        const a = abierto, antes = el('sub-modal-riesgo').innerText, botones = [...el('modal-riesgo').querySelectorAll('button')];
        if (!a || a.ocupado) return;
        const apagados = botones.filter(b => !b.disabled);
        a.ocupado = true;
        apagados.forEach(b => { b.disabled = true; });
        window.ponerIndicadorDeActividad(el('btn-guardar-riesgo'), true);
        el('sub-modal-riesgo').innerText = queVa;
        let bien = false;
        try { await trabajo(a); bien = true; } catch (e) { alert('No se pudo guardar: ' + (e.message || e)); } finally {
            a.ocupado = false;
            apagados.forEach(b => { b.disabled = false; });
            window.ponerIndicadorDeActividad(el('btn-guardar-riesgo'), false);
            el('sub-modal-riesgo').innerText = antes;
        }
        if (!bien) return;
        window.cerrarRiesgo();
        const visible = (id) => { const h = el(id); return h && h.style.display !== 'none'; };
        if (visible('modal-riesgos') && lista) cargarLista().catch(e => console.error('Riesgos:', e));
        if (visible('modal-pendientes') && window.mostrandoPendientes) window.cargarVistaPendientes();
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.calcularPendientesBatch([usuario().id]);
    };
    const contar = ({ data, error }) => { if (error) throw error; if (!data || !data.length) throw new Error('la base no lo guardó (sin permiso, o ya lo revisaron).'); return data; };

    window.guardarRiesgo = () => {
        const a = abierto;
        if (!a || !a.esMio || a.ocupado) return;
        const t = (id) => el(id).value.trim(), hecha = el('riesgo-hecha').checked;
        const antes = leido(''), despues = hecha ? leido('2') : { posibilidad2: null, grado2: null, frecuencia2: null };
        const falta = !t('riesgo-peligro') ? 'Escribe el peligro.' : !t('riesgo-equipo') ? 'Escribe el equipo o trabajo.'
            : !numero('riesgo-fuente') ? 'Elige cómo se identificó.' : !t('riesgo-fecha') ? 'Pon la fecha del hallazgo.'
            : t('riesgo-fecha') > hoy() ? 'La fecha del hallazgo no puede ser futura.'
            : !numero('riesgo-tipo') ? 'Elige el tipo de accidente.' : !t('riesgo-parte') ? 'Elige la parte del cuerpo.'
            : window.nivelDeRiesgo(antes) === null ? 'Contesta posibilidad, grado y frecuencia.'
            : !t('riesgo-contramedida') ? 'Escribe la contramedida definitiva.'
            : !hecha && !t('riesgo-programada') ? 'Pon la fecha programada.'
            : hecha && !a.foto && !(a.r && a.r.foto) ? 'Agrega la foto de la contramedida.'
            : hecha && window.nivelDeRiesgo(despues, '2') === null ? 'Evalúa cómo quedó el riesgo después de la contramedida.' : '';
        if (falta) { alert(falta); return; }
        return escribir('Guardando…', async () => {
            const foto = !hecha ? null : a.foto ? await window.subirFotoEvaluacion(a.foto, `riesgo-${a.dueño}`) : a.r.foto;
            const fila = {
                detectado_por: t('riesgo-detecto'), fecha: t('riesgo-fecha'), fuente: numero('riesgo-fuente'), equipo: t('riesgo-equipo'), peligro: t('riesgo-peligro'),
                tipo_accidente: numero('riesgo-tipo'), parte_cuerpo: t('riesgo-parte'), ...antes, ...despues,
                contramedida: t('riesgo-contramedida'), temporal: t('riesgo-temporal') || null, fecha_programada: t('riesgo-programada') || null,
                mejora_estandar: el('riesgo-estandar').checked, kaizen: el('riesgo-kaizen').checked,
                cerrada_en: hecha ? ((a.r && a.r.cerrada_en) || new Date().toISOString()) : null, foto, comentario_revision: null, actualizado_en: new Date().toISOString()
            };
            contar(await (a.r ? sb.from('riesgos').update(fila).eq('id', a.r.id).is('revisado_en', null)
                : sb.from('riesgos').insert({ ...fila, supervisor_id: a.dueño })).select('id'));
            if (!a.r || !a.r.evaluation_id) return;
            const { data, error } = await sb.from('despliegue_horizontal').update({
                equipo: fila.equipo, contramedida: fila.contramedida, fecha_compromiso: fila.fecha_programada, cerrada_en: fila.cerrada_en, foto, actualizado_en: fila.actualizado_en
            }).eq('evaluation_id', a.r.evaluation_id).eq('employee_id', a.dueño).select('*');
            if (error) throw error;
            if (data[0]) window.dispatchEvent(new CustomEvent('despliegue-guardado', { detail: data[0] }));
        });
    };
    window.revisarRiesgo = (bien) => {
        const a = abierto, comentario = el('riesgo-comentario').value.trim();
        if (!a || !a.esJefe) return;
        if (!bien && !comentario) { alert('Escribe qué falta para que lo corrija.'); return; }
        return escribir('Guardando tu revisión…', async () => contar(await sb.from('riesgos').update(bien
            ? { revisado_por: String(usuario().id), revisado_en: new Date().toISOString(), comentario_revision: null }
            : { posibilidad2: null, grado2: null, frecuencia2: null, comentario_revision: comentario }).eq('id', a.r.id).is('revisado_en', null).select('id')));
    };
    window.borrarRiesgo = () => {
        const a = abierto;
        if (!a || !a.r || !a.esMio || !confirm('¿Eliminar este riesgo? No se puede deshacer.')) return;
        return escribir('Eliminando…', async () => contar(await sb.from('riesgos').delete().eq('id', a.r.id).is('revisado_en', null).select('id')));
    };

    // ---------- El Excel, con las columnas del formato ----------
    window.LIBRERIA_EXCEL_ESTILOS = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
    window.descargarRiesgosExcel = async () => {
        const b = el('btn-excel-riesgos'), { mes, supervisor } = lista;
        const suyos = lista.riesgos.filter(r => String(r.supervisor_id) === supervisor && r.fecha.startsWith(mes));
        b.disabled = true;
        window.ponerIndicadorDeActividad(b, true);
        try {
            await window.cargarLibreria(window.LIBRERIA_EXCEL_ESTILOS);
            const blob = await window.libroDeRiesgos(suyos, supervisor, mes);
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `Evaluacion de riesgos ${mes} ${nombre(supervisor)}.xlsx`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w .-]/g, '');
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        } catch (e) { alert('No se pudo descargar: ' + (e.message || e)); } finally { b.disabled = false; window.ponerIndicadorDeActividad(b, false); }
    };
    window.libroDeRiesgos = async (riesgos, supervisor, mes) => {
        const libro = new window.ExcelJS.Workbook();
        const h = libro.addWorksheet(nombreDelMes(mes), { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { orientation: 'landscape', paperSize: 1, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
        const f = (x) => { const d = aFecha(x); return d ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) : ''; };
        // [encabezado, ancho, valor]. Las de la evaluación llevan abajo sus puntos.
        const cols = [
            ['Item', 6, (r, i) => i + 1], ['Fecha de hallazgo', 12, r => f(r.fecha)], ['Quién detectó', 18, r => nombre(r.detectado_por)], ['Periodo de implementación', 13, () => ''],
            ['Identificación de riesgos', 13, r => r.fuente], ['Equipo / Trabajo', 26, r => r.equipo], ['Identificación del peligro. Factores de riesgo', 34, r => r.peligro],
            ['Tipo de accidente', 10, r => r.tipo_accidente], ['Parte del cuerpo afectada', 14, r => r.parte_cuerpo],
            ['Posibilidad de lesión', 11, 'posibilidad'], ['Grado de lesión', 9, 'grado'], ['Frecuencia o riesgo', 11, 'frecuencia'], ['Evaluación del riesgo', 11, 'suma'], ['Nivel del riesgo', 10, 'nivel'],
            ['Contramedidas para la reducción del riesgo (definitiva)', 34, r => r.contramedida], ['Contramedidas temporales', 26, r => r.temporal || 'No aplica'],
            ['Depart. responsable', 13, () => (ficha(supervisor) || {}).dept || ''], ['Planeado', 10, r => r.cerrada_en ? '' : 'X'], ['Implementado', 13, r => r.cerrada_en ? 'X' : ''],
            ['Mejora al estándar: requiere', 12, r => r.mejora_estandar ? 'X' : ''], ['Mejora al estándar: no requiere', 12, r => r.mejora_estandar ? '' : 'X'],
            ['SV encargado', 18, () => nombre(supervisor)], ['Fecha programada', 12, r => f(r.fecha_programada)], ['Revisado por', 18, r => r.revisado_en ? nombre(r.revisado_por) : ''], ['Fecha de revisión', 12, r => f(r.revisado_en)],
            ['Kaizen: aplica', 9, r => r.kaizen ? 'SI' : ''], ['Kaizen: no aplica', 9, r => r.kaizen ? '' : 'NO'], ['Fecha de conclusión', 12, r => f(r.cerrada_en)],
            ['Posibilidad de lesión (después)', 12, 'posibilidad2'], ['Grado de lesión (después)', 12, 'grado2'], ['Frecuencia (después)', 12, 'frecuencia2'], ['Evaluación (después)', 12, 'suma2'], ['Nivel (después)', 10, 'nivel2'],
            ['Estandarización', 14, r => r.mejora_estandar ? '' : 'N/A']
        ];
        const letra = (i) => h.getColumn(i + 1).letter, en = (v) => letra(cols.findIndex(c => c[2] === v));
        cols.forEach((c, i) => { h.getColumn(i + 1).width = c[1]; });
        const borde = { style: 'thin', color: { argb: 'FF999999' } }, marco = { top: borde, left: borde, bottom: borde, right: borde };
        const relleno = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
        h.getCell('A1').value = 'Evaluación de riesgos'; h.getCell('A1').font = { bold: true, size: 16 };
        const s = window.resumenDeRiesgos(riesgos, supervisor, mes);
        h.getCell('A2').value = `${nombre(supervisor)} · ${(ficha(supervisor) || {}).dept || ''} · ${nombreDelMes(mes)} · ${s.cuantos} riesgos, ${pct(s.tasa)} por persona`;
        h.getCell('A3').value = 'El registro de nivel 3 o superior debe almacenarse durante 3 años.'; h.getCell('A3').font = { italic: true, size: 9 };
        cols.forEach((c, i) => {
            const x = h.getCell(4, i + 1), nota = i > 27 && i < 33 ? 'FFD9EAD3' : i > 8 && i < 14 ? 'FFFFF2CC' : 'FFD9E2F3';
            x.value = c[0]; x.font = { bold: true, size: 9 }; x.border = marco; x.fill = relleno(nota);
            x.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
        });
        h.getRow(4).height = 62;
        const NIVEL = { 1: 'FFC6EFCE', 2: 'FFFFEB9C', 3: 'FFF8CBAD', 4: 'FFFF9999' };
        riesgos.forEach((r, i) => {
            const y = 5 + i * 2;
            cols.forEach(([, , v], n) => {
                const x = h.getCell(y, n + 1), abajo = h.getCell(y + 1, n + 1);
                const s2 = typeof v === 'string' && v.endsWith('2') ? '2' : '', base = typeof v === 'string' ? v.replace('2', '') : '';
                if (['posibilidad', 'grado', 'frecuencia'].includes(base)) {
                    x.value = r[v] || '';
                    const l = F[base], cel = `${letra(n)}${y}`;
                    abajo.value = { formula: l.reduceRight((resto, o, k) => `IF(${cel}=${k + 1},${o[2]},${resto})`, '""'), result: r[v] ? l[r[v] - 1][2] : '' };
                } else {
                    h.mergeCells(y, n + 1, y + 1, n + 1);
                    if (base === 'suma') x.value = { formula: `SUM(${en('posibilidad' + s2)}${y + 1}:${en('frecuencia' + s2)}${y + 1})`, result: window.puntosDeRiesgo(r, s2) || 0 };
                    else if (base === 'nivel') {
                        const c = `${en('suma' + s2)}${y}`, nv = window.nivelDeRiesgo(r, s2);
                        x.value = { formula: `IF(${c}=0,"",IF(${c}<6,"Nivel 1",IF(${c}<9,"Nivel 2",IF(${c}<15,"Nivel 3","Nivel 4"))))`, result: nv ? `Nivel ${nv}` : '' };
                        if (NIVEL[nv]) x.fill = relleno(NIVEL[nv]);
                    } else { const val = v(r, i); x.value = val; if (val instanceof Date) x.numFmt = 'dd/mm/yyyy'; }
                }
                [x, abajo].forEach(k => { k.border = marco; k.font = { size: 10 }; k.alignment = { wrapText: true, vertical: 'middle', horizontal: [5, 6, 14, 15].includes(n) ? 'left' : 'center' }; });
            });
            const largo = Math.max(...[r.peligro, r.contramedida].map(t => String(t || '').length / 32), ...[r.equipo, r.temporal].map(t => String(t || '').length / 24), 2);
            h.getRow(y).height = h.getRow(y + 1).height = Math.max(18, Math.ceil(largo) * 7.5);
        });
        const c = libro.addWorksheet('Criterios');
        c.getColumn(1).width = 6; c.getColumn(2).width = 34; c.getColumn(3).width = 52; c.getColumn(4).width = 9;
        const bloque = (t, l) => { const x = c.addRow([t]); x.font = { bold: true }; l.forEach((o, k) => c.addRow(Array.isArray(o) ? [k + 1, o[0], o[1], o[2]] : [k + 1, o])); c.addRow([]); };
        bloque('a. Posibilidad de lesión (puntos)', F.posibilidad); bloque('b. Grado de lesión (puntos)', F.grado); bloque('c. Frecuencia del riesgo (puntos)', F.frecuencia);
        bloque('Nivel de riesgo = a + b + c', [['Nivel 1', 'hasta 5 puntos', ''], ['Nivel 2', '6 a 8 puntos', ''], ['Nivel 3', '9 a 14 puntos', ''], ['Nivel 4', '15 puntos o más', '']]);
        bloque('Identificación de riesgos', F.fuentes); bloque('Tipo de accidente', F.tipos);
        return new Blob([await libro.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    };

    // ---------- En la carpeta: una hoja por mes ----------
    window.documentosDeRiesgos = async (empId) => {
        try {
            await asegurarPlantilla();
            if (!window.haceDespliegue(empId)) return [];
            const todos = await traer([String(empId)]);
            const meses = [...new Set(todos.map(r => r.fecha.slice(0, 7)))].sort().reverse();
            return meses.map(mes => {
                const suyos = todos.filter(r => r.fecha.startsWith(mes)), id = `riesgos-${mes}`;
                const cerrados = suyos.filter(r => r.cerrada_en).length;
                return {
                    r: { id, evaluation_id: id, submitted_at: `${suyos[suyos.length - 1].fecha}T12:00:00` },
                    ev: { id, title: nombreDelMes(mes), category: 'Evaluación de riesgos' },
                    pie: `${suyos.length} ${suyos.length === 1 ? 'riesgo' : 'riesgos'} · ${cerrados} con contramedida`,
                    dibujar: (imagen) => hojasDeRiesgos(suyos, todos, String(empId), mes, imagen)
                };
            });
        } catch (e) { console.error('Riesgos:', e); return []; }
    };
    const hojasDeRiesgos = async (riesgos, todos, supervisor, mes, imagen) => {
        const fotos = await Promise.all(riesgos.map(r => r.foto ? imagen(r.foto) : null));
        const E = 2.7, ANCHO = 620, ALTO = 802, M = 40, UTIL = ANCHO - M * 2, FONDO = ALTO - 62, COL = 352;
        const NEGRO = '#111', GRIS = '#555', LINEA = '#999';
        const lienzos = [];
        let c, y;
        const nueva = () => {
            const l = document.createElement('canvas');
            l.width = Math.round(ANCHO * E); l.height = Math.round(ALTO * E);
            c = l.getContext('2d'); c.scale(E, E);
            c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO);
            lienzos.push(l); y = M;
        };
        const letra = (talla, estilo = '', color = NEGRO) => { c.font = `${estilo} ${talla}px Helvetica, Arial, sans-serif`; c.fillStyle = color; };
        const partir = (texto, ancho) => {
            const out = []; let linea = '';
            String(texto ?? '').split(/\s+/).filter(Boolean).forEach(p => {
                const junta = linea ? `${linea} ${p}` : p;
                if (linea && c.measureText(junta).width > ancho) { out.push(linea); linea = p; } else linea = junta;
            });
            return out.concat(linea || []);
        };
        const raya = (z, color = LINEA, g = 1) => { c.strokeStyle = color; c.lineWidth = g; c.beginPath(); c.moveTo(M, z); c.lineTo(ANCHO - M, z); c.stroke(); };
        const sup = ficha(supervisor) || {}, s = window.resumenDeRiesgos(todos, supervisor, mes);
        nueva();
        letra(11, 'bold', GRIS); c.fillText('EVALUACIÓN DE RIESGOS', M, y + 2);
        letra(23, 'bold'); c.fillText(nombreDelMes(mes), M, y + 32); y += 42; raya(y, NEGRO, 1.5);
        letra(15, 'bold'); c.fillText(sup.name || '', M, y + 20);
        letra(12, '', GRIS); c.fillText(`No. ${supervisor} · ${[sup.puesto, sup.dept].filter(Boolean).join(', ')}`, M, y + 37); y += 48;
        [['Riesgos del mes', String(s.cuantos)], [`Por persona (mínimo ${window.RIESGOS_POR_PERSONA})`, pct(s.tasa)], ['Nivel 3 y 4 con contramedida', `${s.altosCerrados} de ${s.altos}`]].forEach(([t, v], n) => {
            letra(10, '', GRIS); c.fillText(t, M + n * UTIL / 3, y + 9); letra(16, 'bold'); c.fillText(v, M + n * UTIL / 3, y + 28);
        });
        y += 38; raya(y); y += 4;

        riesgos.forEach((r, i) => {
            const paso = pasoDe(r);
            // Se mide antes de dibujar: un riesgo no se parte entre dos hojas.
            const textos = [
                [`${i + 1}.  ${dia(r.fecha)} · ${F.fuentes[r.fuente - 1]} · Detectó: ${nombre(r.detectado_por)}`, 10, '', GRIS],
                [r.peligro, 14, 'bold'], [`${r.equipo}${r.tipo_accidente ? ` · ${F.tipos[r.tipo_accidente - 1]}` : ''}${r.parte_cuerpo ? ` · ${r.parte_cuerpo}` : ''}`, 11.5, '', GRIS],
                [`Contramedida: ${r.contramedida || 'sin definir'}`, 12.5], ...(r.temporal ? [[`Temporal: ${r.temporal}`, 11.5, '', GRIS]] : []),
                [r.cerrada_en ? `Realizada el ${dia(r.cerrada_en, true)}` : `Pendiente${r.fecha_programada ? `, para el ${dia(r.fecha_programada, true)}` : ''}`, 11.5, 'bold', r.cerrada_en ? '#15803d' : '#b45309'],
                [paso === 'revisado' ? `Revisó: ${nombre(r.revisado_por)}, ${dia(r.revisado_en)}` : paso === 'revisar' ? 'Pendiente de revisión' : '', 11, '', GRIS]
            ].filter(x => x[0]).map(([t, talla, estilo, color]) => { letra(talla, estilo); return { lineas: partir(t, COL), talla, estilo, color }; });
            const alto = textos.reduce((a, t) => a + t.lineas.length * t.talla * 1.3 + 2, 0);
            const g = fotos[i], k = g ? Math.min(168 / g.naturalWidth, 96 / g.naturalHeight, 1.6) : 0, hf = g ? g.naturalHeight * k + 8 : 0;
            const caja = Math.max(alto, 50 + hf) + 18;
            if (y + caja > FONDO) nueva();
            let z = y + 8;
            textos.forEach(t => { letra(t.talla, t.estilo, t.color); t.lineas.forEach(l => { z += t.talla * 1.3; c.fillText(l, M, z - t.talla * 0.3); }); z += 2; });
            const x0 = ANCHO - M - 168;
            [['Antes', ''], ['Después', '2']].forEach(([t, suf], n) => {
                const nv = window.nivelDeRiesgo(r, suf), p = window.puntosDeRiesgo(r, suf), x = x0 + n * 86;
                c.fillStyle = nv === null ? '#e5e7eb' : COLOR[nv]; c.fillRect(x, y + 11, 82, 40);
                c.textAlign = 'center';
                letra(9, '', nv === null ? GRIS : '#fff'); c.fillText(t, x + 41, y + 21);
                letra(13, 'bold', nv === null ? GRIS : '#fff'); c.fillText(nv === null ? '—' : textoNivel(nv), x + 41, y + 35);
                if (p) { letra(8.5, '', '#fff'); c.fillText(`${partes(r, suf).join(' + ')} = ${p}`, x + 41, y + 46); }
                c.textAlign = 'left';
            });
            if (g) c.drawImage(g, ANCHO - M - g.naturalWidth * k, y + 59, g.naturalWidth * k, g.naturalHeight * k);
            y += caja; raya(y, '#ccc');
        });
        if (s.sinReportar.length) {
            letra(11);
            const l = partir(`Sin reportar este mes: ${s.sinReportar.map(e => e.name).join('; ')}`, UTIL);
            if (y + l.length * 14 + 12 > FONDO) nueva();
            letra(11, '', GRIS); y += 8; l.forEach(t => { y += 14; c.fillText(t, M, y); });
        }
        return Promise.all(lienzos.map((l, n) => {
            y = ALTO - 50; c = l.getContext('2d'); raya(y);
            letra(11, '', GRIS); c.fillText(`Panel de Mantenimiento · consultado el ${dia(new Date().toISOString(), true)}`, M, ALTO - 34);
            c.textAlign = 'right'; c.fillText(`Hoja ${n + 1} de ${lienzos.length}${n + 1 < lienzos.length ? ` · continúa en la ${n + 2}` : ''}`, ANCHO - M, ALTO - 34);
            return new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.9));
        }));
    };
})();
