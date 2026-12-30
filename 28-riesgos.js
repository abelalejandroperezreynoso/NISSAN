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
    const corto = (id) => nombre(id) && window.nombreDeAgenda ? window.nombreDeAgenda(nombre(id)) : nombre(id);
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
            // Si salió de un incidente, la fecha ya la pide su despliegue.
            return paso === 'abierto' && !r.evaluation_id && r.fecha_programada && r.fecha_programada <= hoy() ? { r, paso: 'cerrar' } : null;
        }).filter(Boolean);
    };
    const PIDE = { evaluar: ['Evalúa el riesgo', '#0f766e', 'Evaluar'], reevaluar: ['Evalúa cómo quedó', '#0f766e', 'Evaluar'], cerrar: ['Contramedida vencida', '#b91c1c', 'Actualizar'], revisar: ['Riesgo por revisar', '#7c3aed', 'Revisar'] };
    window.tarjetaDeRiesgo = ({ r, paso }) => {
        const venceHoy = paso === 'cerrar' && r.fecha_programada === hoy();
        const [texto, color, boton] = venceHoy ? ['Vence hoy', '#c2410c', 'Actualizar'] : PIDE[paso];
        const detalle = r.comentario_revision && paso === 'reevaluar' ? `Te lo devolvieron: ${r.comentario_revision}`
            : paso === 'revisar' ? `${nombre(r.supervisor_id)} · ${textoNivel(window.nivelDeRiesgo(r))} → ${textoNivel(window.nivelDeRiesgo(r, '2'))}`
            : paso === 'cerrar' ? `${r.contramedida || ''} · ${venceHoy ? 'es para hoy' : `era para el ${dia(r.fecha_programada)}`}` : r.equipo;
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
        ${s ? `<div id="riesgo-eliminado-hueco"><label class="eval-opcion"><input type="checkbox" id="riesgo-eliminado"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">El peligro se eliminó</span><span class="eval-opcion-ayuda">Ya no existe en el área. Guantes, lentes u otro equipo de protección lo reducen, no lo eliminan: ahí elige otra opción.</span></span></label></div>` : ''}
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
        const sinPosibilidad = numero('riesgo-posibilidad2') === 5;
        el('riesgo-eliminado-hueco').hidden = !sinPosibilidad || el('riesgo-campos').disabled;
        if (!sinPosibilidad) el('riesgo-eliminado').checked = false;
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
            el('riesgo-eliminado').checked = false;
            el('riesgo-foto').value = '';
            verFoto(d.foto);
            const editable = esMio && !d.revisado_en;
            el('riesgo-campos').disabled = !editable;
            el('riesgo-foto-boton').hidden = !editable;
            el('riesgo-fuente').disabled = !!(d.evaluation_id || d.observacion_id);
            el('btn-guardar-riesgo').hidden = !editable;
            // El de un incidente se quita contestando que no aplica.
            el('btn-borrar-riesgo').hidden = !editable || !r || !!r.evaluation_id;
            el('riesgo-revision').hidden = !(esJefe && r && pasoDe(r) === 'revisar');
            const aviso = d.revisado_en ? `Revisado por ${nombre(d.revisado_por)} el ${dia(d.revisado_en, true)}.`
                : esJefe && pasoDe(d) === 'revisar' && d.posibilidad2 === 5 ? 'Quedó «sin posibilidad de lesión». Sólo vale si el peligro se eliminó: si la contramedida es equipo de protección, devuélvelo para que lo evalúe.'
                : d.comentario_revision && esMio ? `Te lo devolvieron: ${d.comentario_revision}`
                : d.evaluation_id && editable && pasoDe(d) === 'evaluar' ? 'Salió de un incidente que aplica en tu área. Falta evaluarlo.'
                : d.observacion_id && editable && pasoDe(d) === 'evaluar' ? 'Salió de tu observación de la operación. Evalúalo y ponle contramedida; si no es un riesgo, elimínalo.' : '';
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
            : hecha && window.nivelDeRiesgo(despues, '2') === null ? 'Evalúa cómo quedó el riesgo después de la contramedida.'
            : hecha && despues.posibilidad2 === 5 && !el('riesgo-eliminado').checked ? '«Sin posibilidad» sólo vale si el peligro se eliminó. Confírmalo, o elige otra opción y contesta el grado y la frecuencia.' : '';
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
    // Es el formato de planta, celda por celda: su plantilla vacía —anchos, combinadas,
    // colores y fórmulas— está en `28-formato-riesgos.json` y aquí sólo se llena.
    const firmas = (supervisor) => {
        const ssv = (ficha(supervisor) || {}).supId, manager = (ficha(ssv) || {}).supId;
        return [['Manager', manager], ['SSV', ssv], ['SV', supervisor]].map(([t, id]) => [t, nombre(id)]);
    };
    // Un riesgo no deja casillas en blanco: «N/A» es lo que no aplica y «Pendiente», lo
    // que falta. Los renglones sin riesgo sí van vacíos, como en el formato.
    const NA = 'N/A', FALTA = 'Pendiente';
    const oFalta = (v) => v === null || v === undefined || v === '' ? FALTA : v;
    // Mejora y kaizen nacen en «no»: hasta que hay contramedida nadie lo ha decidido.
    const siDecidio = (r, v) => r.contramedida ? v : FALTA;
    const opcionDe = (r, k, s) => r[k + s] || (k !== 'posibilidad' && Number(r['posibilidad' + s]) === 5 ? NA : FALTA);
    const COLOR_FUENTE = ['70AD47', '4472C4', 'FFC000', 'A5A5A5', 'ED7D31', '5B9BD5', 'FBE5D6', 'FFF2CC'];
    const COLOR_NIVEL = ['', '00B050', 'FFC000', 'C55A11', 'FF0000'];
    const deBlanco = (hex) => ['4472C4', 'C55A11', '00B050', 'FF0000', '70AD47', 'ED7D31', '5B9BD5', 'A5A5A5'].includes(hex);
    window.libroDeRiesgos = async (riesgos, supervisor, mes) => {
        const res = await fetch(`28-formato-riesgos.json?v=${window.VERSION_APP}`);
        if (!res.ok) throw new Error('no se encontró la plantilla.');
        const P = await res.json(), libro = new window.ExcelJS.Workbook();
        const h = libro.addWorksheet(nombreDelMes(mes), { views: [{ state: 'frozen', ySplit: 26, showGridLines: false, zoomScale: 70 }], pageSetup: { orientation: 'landscape', paperSize: 8, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
        const LINEAS = { t: 'thin', m: 'medium', h: 'hair', d: 'dotted' };
        const vestir = (x, [fondo, negrita, talla, color, hor, ver, parte, bordes]) => {
            x.font = { name: 'Arial', size: talla || 11, bold: !!negrita, ...(color ? { color: { argb: 'FF' + color } } : {}) };
            x.alignment = { horizontal: hor || undefined, vertical: ver === 'top' ? 'top' : 'middle', wrapText: !!parte };
            if (fondo) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + fondo } };
            x.border = Object.fromEntries(['top', 'left', 'bottom', 'right'].map((k, i) => [k, LINEAS[bordes[i]] && { style: LINEAS[bordes[i]] }]).filter(b => b[1]));
        };
        Object.entries(P.anchos).forEach(([l, a]) => { if (a) h.getColumn(l).width = a; else h.getColumn(l).hidden = true; });
        Object.entries(P.altos).forEach(([n, a]) => { if (a) h.getRow(+n).height = a; });
        const RENGLONES = Math.max(20, riesgos.length), deDatos = [];
        Object.entries(P.celdas).forEach(([dir, [e, v]]) => {
            const [, l, n] = dir.match(/([A-Z]+)(\d+)/);
            if (+n > 26) { deDatos.push([l, +n - 27, P.estilos[e]]); return; }
            const x = h.getCell(dir);
            vestir(x, P.estilos[e]);
            if (v !== undefined) x.value = v;
        });
        P.combinadas.forEach(m => {
            const n = +m.match(/\d+/)[0];
            if (n < 27) h.mergeCells(m);
            else for (let i = 0; i < RENGLONES; i++) h.mergeCells(m.replace(/\d+/g, d => +d + i * 2));
        });
        // En el original son cuadros sueltos encima de la hoja: aquí, celdas.
        const cuadro = (rango, texto, talla, negrita) => { h.mergeCells(rango); const x = h.getCell(rango.split(':')[0]); x.value = texto; vestir(x, [null, negrita, talla, null, 'center', 'middle', 1, 'tttt']); };
        cuadro('B3:P6', 'Reporte de evaluación de riesgos', 26, 1);
        firmas(supervisor).forEach(([t, quien], i) => { const [a, b] = [['AW', 'AX'], ['AY', 'AZ'], ['BA', 'BB']][i]; cuadro(`${a}2:${b}3`, t, 11, 1); cuadro(`${a}4:${b}7`, quien, 10); });
        h.getCell('R2').value = `【Fecha】\n\n${nombreDelMes(mes)}`;
        const f = (x) => { const d = aFecha(x); return d ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) : null; };
        const puntos = (l, cel) => `IF(ISTEXT(${cel}),${cel},${l.reduceRight((resto, o, k) => `IF(${cel}=${k + 1},${o[2]},${resto})`, '""')})`;
        const nivel = (c) => `IF(${c}=0,"",IF(${c}<6,"Nivel 1",IF(${c}<9,"Nivel 2",IF(${c}<15,"Nivel 3","Nivel 4"))))`;
        for (let i = 0; i < RENGLONES; i++) {
            const y = 27 + i * 2, r = riesgos[i];
            const largo = r ? Math.max(...[[r.equipo, 48], [r.peligro, 38], [r.contramedida, 38], [r.temporal, 46]].map(([x, w]) => Math.ceil(String(x || '').length / w))) : 1;
            h.getRow(y).height = h.getRow(y + 1).height = Math.max(20, largo * 8);
            deDatos.forEach(([l, n, e]) => {
                const x = h.getCell(l + (y + n));
                vestir(x, e);
                x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                // Entre la opción y sus puntos, la raya punteada.
                if (['U', 'V', 'W', 'AV', 'AW', 'AX'].includes(l)) x.border = { ...x.border, [n ? 'top' : 'bottom']: { style: 'dashed' }, left: { style: 'thin' }, right: { style: 'thin' }, [n ? 'bottom' : 'top']: { style: 'thin' } };
            });
            const poner = (l, v, fondo) => {
                const x = h.getCell(l + y);
                if (v !== null && v !== undefined && v !== '') x.value = v;
                if (v instanceof Date) x.numFmt = 'd-mmm-yy';
                if (fondo) { x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + fondo } }; x.font = { ...x.font, color: { argb: deBlanco(fondo) ? 'FFFFFFFF' : 'FF000000' } }; }
            };
            poner('B', i + 1);
            [['U', 'V', 'W', 'X', 'Y', ''], ['AV', 'AW', 'AX', 'AY', 'AZ', '2']].forEach(([a, b, c, suma, niv, s]) => {
                [a, b, c].forEach((l, k) => {
                    const llave = ['posibilidad', 'grado', 'frecuencia'][k], v = r && opcionDe(r, llave, s);
                    poner(l, v);
                    h.getCell(l + (y + 1)).value = { formula: puntos(F[llave], l + y), result: !v ? '' : typeof v === 'string' ? v : F[llave][v - 1][2] };
                });
                const p = r ? window.puntosDeRiesgo(r, s) : 0, n = r ? window.nivelDeRiesgo(r, s) : 0;
                const total = `SUM(${a}${y + 1}:${c}${y + 1})`;
                poner(suma, r ? { formula: `IF(COUNTIF(${a}${y}:${c}${y},"${FALTA}")>0,"${FALTA}",${total})`, result: p === null ? FALTA : p } : { formula: total, result: 0 });
                poner(niv, r ? { formula: `IF(ISTEXT(${suma}${y}),${suma}${y},IF(${suma}${y}=0,"Sin riesgo",${nivel(suma + y)}))`, result: n === null ? FALTA : n ? `Nivel ${n}` : 'Sin riesgo' }
                    : { formula: nivel(suma + y), result: '' }, COLOR_NIVEL[n || 0]);
            });
            poner('AU', { formula: `X${y}`, result: r ? oFalta(window.puntosDeRiesgo(r)) : 0 });
            if (!r) continue;
            const hecha = !!r.cerrada_en, revisado = !!r.revisado_en;
            Object.entries({
                C: f(r.fecha), D: corto(r.detectado_por), G: oFalta(r.equipo), N: oFalta(r.peligro), S: oFalta(r.tipo_accidente), T: oFalta(r.parte_cuerpo),
                Z: oFalta(r.contramedida), AD: r.temporal || (r.contramedida ? NA : FALTA), AI: String((ficha(supervisor) || {}).dept || '').split(' ')[0],
                AJ: siDecidio(r, hecha ? NA : 'X'), AK: hecha ? 'X' : FALTA, AL: siDecidio(r, r.mejora_estandar ? 'X' : NA), AM: siDecidio(r, r.mejora_estandar ? NA : 'X'), AN: corto(supervisor),
                AO: f(r.fecha_programada) || (hecha ? NA : FALTA), AP: revisado ? corto(r.revisado_por) : FALTA, AQ: f(r.revisado_en) || FALTA,
                AT: f(r.cerrada_en) || FALTA, BA: siDecidio(r, r.mejora_estandar ? FALTA : NA), BB: f(r.cerrada_en) || FALTA
            }).forEach(([l, v]) => poner(l, v));
            poner('F', r.fuente, COLOR_FUENTE[r.fuente - 1]);
            poner('AR', siDecidio(r, r.kaizen ? 'SI' : NA), r.kaizen ? 'FFC000' : null); poner('AS', siDecidio(r, r.kaizen ? NA : 'NO'));
        }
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
                    doble: true,   // hoja doble carta acostada
                    dibujar: (imagen) => hojasDeRiesgos(suyos, todos, String(empId), mes, imagen)
                };
            });
        } catch (e) { console.error('Riesgos:', e); return []; }
    };
    // El formato de planta, con sus colores y en su orden, en una hoja doble carta
    // acostada: así caben las columnas en un solo renglón por riesgo. Los criterios de
    // llenado no van, que eso ya lo hace la aplicación; en el Excel sí.
    const hojasDeRiesgos = async (riesgos, todos, supervisor, mes, imagen) => {
        const fotos = new Map(await Promise.all(riesgos.map(async r => [r, r.foto ? await imagen(r.foto) : null])));
        const E = 3.5, ANCHO = 1224, ALTO = 792, M = 24, UTIL = ANCHO - M * 2, FONDO = ALTO - 38;
        const C = { azul: '#B4C6E7', naranja: '#F4B084', verde: '#C6E0B4', rosa: '#FF66CC', amarillo: '#FFFF00', menta: '#00FF99', fuerte: '#FF6600', nivel: '#FFCCCC', gris: '#D9D9D9' };
        const lienzos = [];
        let c, y;
        const partir = (texto, ancho) => String(texto ?? '').split('\n').flatMap(p => {
            const out = []; let linea = '';
            p.split(/\s+/).filter(Boolean).forEach(x => {
                const junta = linea ? `${linea} ${x}` : x;
                if (linea && c.measureText(junta).width > ancho) { out.push(linea); linea = x; } else linea = junta;
            });
            return out.concat(linea || []);
        });
        const letra = (talla, negrita) => { c.font = `${negrita ? 'bold ' : ''}${talla}px Helvetica, Arial, sans-serif`; };
        // El texto se encoge hasta caber: una palabra larga o una frase de más no se corta.
        const celda = (x, z, w, h, texto, { fondo, color = '#000', b, t = 7.5, a = 'center', sin } = {}) => {
            if (fondo) { c.fillStyle = fondo; c.fillRect(x, z, w, h); }
            if (!sin) { c.strokeStyle = '#000'; c.lineWidth = 0.6; c.strokeRect(x, z, w, h); }
            if (texto === null || texto === undefined || texto === '') return;
            let lineas;
            for (;; t -= 0.3) {
                letra(t, b); lineas = partir(texto, w - 4);
                if (t <= 4 || (lineas.length * t * 1.16 <= h - 2 && lineas.every(l => c.measureText(l).width <= w - 3))) break;
            }
            c.fillStyle = color; c.textAlign = a;
            const alto = t * 1.16, x0 = a === 'center' ? x + w / 2 : x + 3;
            lineas.forEach((l, i) => c.fillText(l, x0, z + h / 2 - lineas.length * alto / 2 + alto * (i + 0.8)));
            c.textAlign = 'left';
        };
        const nueva = () => {
            const l = document.createElement('canvas');
            l.width = Math.round(ANCHO * E); l.height = Math.round(ALTO * E);
            c = l.getContext('2d'); c.scale(E, E);
            c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO);
            lienzos.push(l); y = M;
        };
        const sup = ficha(supervisor) || {}, s = window.resumenDeRiesgos(todos, supervisor, mes);
        const cabeza = () => {
            celda(M, y, 420, 48, 'Reporte de evaluación de riesgos', { b: 1, t: 22 });
            celda(M + 428, y, 190, 48, `Fecha\n${nombreDelMes(mes)}\n${sup.dept || ''}`, { t: 11 });
            firmas(supervisor).forEach(([t, q], i) => { const x = ANCHO - M - 480 + i * 160; celda(x, y, 160, 16, t, { b: 1, t: 10 }); celda(x, y + 16, 160, 32, q, { t: 10.5 }); });
            y += 58;
        };
        // [encabezado, ancho, fondo, valor(r), color del texto]. Un valor en arreglo son la
        // opción y, debajo de la raya punteada, sus puntos.
        const opcion = (k, suf) => (r) => { const v = opcionDe(r, k, suf); return typeof v === 'string' ? v : [v, F[k][v - 1][2]]; };
        const deNivel = (suf) => (r) => { const n = window.nivelDeRiesgo(r, suf); return n === null ? FALTA : { t: textoNivel(n), fondo: n ? '#' + COLOR_NIVEL[n] : '', color: n === 2 || !n ? '#000' : '#fff' }; };
        const corta = (x) => dia(x) || FALTA, pts = (suf) => (r) => oFalta(window.puntosDeRiesgo(r, suf));
        const depto = String(sup.dept || '').split(' ')[0];
        // Las columnas van en grupos, con su rótulo encima como en el formato.
        const GRUPOS = [
            ['Resumen del equipo / proceso / título del trabajo / contenido del trabajo', '', '', [['Fecha de hallazgo', 38, '', r => corta(r.fecha)], ['Quién detectó', 48, '', r => corto(r.detectado_por)],
                ['Identificación de riesgos', 46, C.rosa, r => ({ t: r.fuente, fondo: '#' + COLOR_FUENTE[r.fuente - 1], color: deBlanco(COLOR_FUENTE[r.fuente - 1]) ? '#fff' : '#000' })],
                ['Equipo / Trabajo', 72, '', r => oFalta(r.equipo)], ['Identificación del peligro. Factores de riesgo', 98, C.menta, r => oFalta(r.peligro)], ['Tipo de accidente', 38, C.amarillo, r => oFalta(r.tipo_accidente)], ['Parte del cuerpo afectada', 44, C.menta, r => oFalta(r.parte_cuerpo)]]],
            ['Evaluación de riesgos (actual)', '', '', [['Posibilidad de lesión', 41, C.azul, opcion('posibilidad', '')], ['Grado de lesión', 30, C.naranja, opcion('grado', '')], ['Frecuencia o riesgo', 41, C.verde, opcion('frecuencia', '')], ['Evaluación del riesgo', 41, C.nivel, pts('')], ['Nivel del riesgo', 38, C.nivel, deNivel('')]]],
            ['Contramedidas', '', '', [['Contramedidas para la reducción del riesgo (definitiva)', 98, C.fuerte, r => oFalta(r.contramedida), '#fff'], ['Contramedidas (temporales en caso de no haber cerrado el hallazgo)', 86, C.fuerte, r => r.temporal || (r.contramedida ? NA : FALTA), '#fff']]],
            ['Contramedida técnica', '', '', [['Depart. responsable', 46, '', () => depto], ['Planeado', 36, '', r => siDecidio(r, r.cerrada_en ? NA : 'X')], ['Implemen-\ntado', 40, '', r => r.cerrada_en ? 'X' : FALTA]]],
            ['Mejora al estándar', '', '', [['Requiere', 36, '', r => siDecidio(r, r.mejora_estandar ? 'X' : NA)], ['No requiere', 36, '', r => siDecidio(r, r.mejora_estandar ? NA : 'X')]]],
            ['SV', '', '', [['Encargado', 48, '', () => corto(supervisor)]]],
            ['Fecha', '', '', [['Programada', 42, '', r => dia(r.fecha_programada) || (r.cerrada_en ? NA : FALTA)]]],
            ['Comprobar después de corrección', C.gris, '', [['Revisado por', 46, C.gris, r => r.revisado_en ? corto(r.revisado_por) : FALTA], ['Fecha', 36, C.gris, r => corta(r.revisado_en)]]],
            ['Aplica kaizen', '', '', [['Aplica', 28, '', r => r.kaizen ? { t: 'SI', fondo: '#FFC000' } : siDecidio(r, NA)], ['No aplica', 28, '', r => siDecidio(r, r.kaizen ? NA : 'NO')], ['Fecha de conclusión', 40, '', r => corta(r.cerrada_en)]]],
            ['Reducción de riesgo después de la contramedida', '', '#c00', [['Evaluación de riesgo', 41, '', pts(''), '#c00'], ['Posibilidad de lesión', 41, C.azul, opcion('posibilidad', '2')], ['Grado de lesión', 30, C.naranja, opcion('grado', '2')], ['Frecuencia riesgo', 41, C.verde, opcion('frecuencia', '2')], ['Evaluación del riesgo', 41, C.nivel, pts('2')], ['Nivel del riesgo', 38, C.nivel, deNivel('2')],
                ['Estandari-\nzación', 42, '', r => siDecidio(r, r.mejora_estandar ? FALTA : NA), '#c00'], ['Fecha conclusión', 40, '', r => corta(r.cerrada_en), '#c00']]],
            ['Evidencia', '', '', [['Foto', 58, C.gris, r => fotos.get(r) ? { foto: fotos.get(r) } : r.foto ? 'No cargó' : FALTA]]]
        ];
        const COLUMNAS = GRUPOS.flatMap(g => g[3]), ITEM = 22, k = (UTIL - ITEM) / COLUMNAS.reduce((s, q) => s + q[1], 0);
        const titulos = () => {
            celda(M, y, ITEM, 48, 'Item');
            let x = M + ITEM;
            GRUPOS.forEach(([t, fondo, color, cols]) => { const w = cols.reduce((s, q) => s + q[1], 0) * k; celda(x, y, w, 14, t, { b: 1, t: 8, fondo, color: color || '#000' }); x += w; });
            x = M + ITEM;
            COLUMNAS.forEach(([t, w, fondo, , color]) => { celda(x, y + 14, w * k, 34, t, { fondo, color, t: 8 }); x += w * k; });
            y += 48;
        };
        const renglon = (r, num, alto) => {
            celda(M, y, ITEM, alto, num);
            let x = M + ITEM;
            COLUMNAS.forEach(([, w, , valor]) => {
                const an = w * k, v = r ? valor(r) : '';
                if (Array.isArray(v)) {
                    celda(x, y, an, alto, '');
                    c.setLineDash([1.5, 1.5]); c.beginPath(); c.moveTo(x, y + alto / 2); c.lineTo(x + an, y + alto / 2); c.stroke(); c.setLineDash([]);
                    celda(x, y, an, alto / 2, v[0], { sin: 1, t: 8.5 }); celda(x, y + alto / 2, an, alto / 2, v[1], { sin: 1, t: 8.5 });
                } else if (v && v.foto) {
                    celda(x, y, an, alto, '');
                    const g = v.foto, e = Math.min((an - 3) / g.naturalWidth, (alto - 3) / g.naturalHeight), a = g.naturalWidth * e, b = g.naturalHeight * e;
                    c.drawImage(g, x + (an - a) / 2, y + (alto - b) / 2, a, b);
                } else if (v && typeof v === 'object') celda(x, y, an, alto, v.t, { fondo: v.fondo, color: v.color, b: 1, t: 8.5 });
                else celda(x, y, an, alto, v, { t: 8.5 });
                x += an;
            });
            y += alto;
        };
        const PIE = 24, ALTO_RIESGO = 46, ALTO_VACIO = 27;
        let hechos = 0;
        do {
            nueva(); cabeza(); titulos();
            while (hechos < riesgos.length && y + ALTO_RIESGO <= FONDO - PIE) renglon(riesgos[hechos], ++hechos, ALTO_RIESGO);
        } while (hechos < riesgos.length);
        // Los renglones vacíos del formato, hasta llenar la hoja.
        for (let n = hechos + 1; y + ALTO_VACIO <= FONDO - PIE; n++) renglon(null, n, ALTO_VACIO);
        return Promise.all(lienzos.map((l, n) => {
            c = l.getContext('2d');
            const pie = `Por persona: ${pct(s.tasa)} (mínimo ${window.RIESGOS_POR_PERSONA})  ·  Nivel 3 y 4 con contramedida: ${s.altosCerrados} de ${s.altos}${s.sinReportar.length ? `  ·  Sin reportar este mes: ${s.sinReportar.map(e => e.name).join('; ')}` : ''}`;
            celda(M, FONDO - PIE + 4, UTIL, PIE - 6, pie, { a: 'left', t: 9.5, sin: 1, color: '#333' });
            letra(9.5); c.fillStyle = '#555'; c.fillText(`Panel de Mantenimiento · consultado el ${dia(new Date().toISOString(), true)}`, M, ALTO - 24);
            c.textAlign = 'right'; c.fillText(`Hoja ${n + 1} de ${lienzos.length}${n + 1 < lienzos.length ? ` · continúa en la ${n + 2}` : ''}`, ANCHO - M, ALTO - 24);
            return new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.92));
        }));
    };
})();
