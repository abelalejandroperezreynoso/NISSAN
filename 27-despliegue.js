// 27-despliegue.js — El despliegue horizontal de un incidente: qué hizo cada
// supervisor con él en su área. Es el punto 3 de la auditoría de las 5 Reglas.
//
// La firma de enterado cubre difundir (niveles 1 y 2). Lo que falta —revisar si
// aplica, poner la contramedida y seguirla, niveles 3 a 5— se apunta aquí, una
// fila por incidente y supervisor en `despliegue_horizontal`.
//
//   - **Es de quien tiene puesto de Supervisor y gente directa a su cargo**
//     (`haceDespliegue`): es a quien audita el formato.
//   - **Se pide de los incidentes desde `INICIO_DESPLIEGUE`** en adelante: los de
//     antes no lo llevan en ningún lado. El pendiente sale al firmar, y vuelve si
//     pasa la fecha de la contramedida sin cerrarla. También se responde tocando
//     la hoja del incidente en la carpeta.
//   - Lo cuentan igual el badge y el panel de pendientes: `desplieguesPendientes`.
//   - En la carpeta va en la misma hoja de su firma: la dibuja `25-carpeta.js`.
//   - Sin la tabla no se pide ni se enseña nada.
(() => {
    window.INICIO_DESPLIEGUE = new Date('2026-12-28T06:00:00Z');
    // ¿Se le pide a este incidente? A los de antes, ni en la hoja ni en la carpeta.
    window.pideDespliegue = (ev) => {
        const d = window.inicioDeEncuesta(ev);
        return !!d && window.esClasificacionDeIncidentes(ev.category) && d >= window.INICIO_DESPLIEGUE;
    };
    const esc = (t) => window.sanitizeForHTML(String(t ?? ''));
    const el = (id) => document.getElementById(id);
    const usuario = () => { try { return JSON.parse(localStorage.getItem('usuarioLogueado') || 'null'); } catch (e) { return null; } };
    const gente = () => window.todosLosEmpleadosData || [];
    const dia = (f) => {
        // Un instante completo se lee en hora local; un día suelto, tal cual.
        const d = String(f || '').includes('T') ? new Date(f) : window.fechaDeRegistro(f);
        return d && !isNaN(d) ? d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    };
    const asegurarPlantilla = async () => { if (!gente().length && window.cargarDatosEmpleados) await window.cargarDatosEmpleados(); };

    window.haceDespliegue = (empId) => {
        const emp = gente().find(e => String(e.id) === String(empId));
        return !!emp && String(emp.puesto || '').trim().toUpperCase() === 'SUPERVISOR'
            && gente().some(e => String(e.supId) === String(empId) && window.empleadoActivo(e));
    };
    window.ORIGEN_DEL_INCIDENTE = { mantenimiento: 'Mantenimiento', otro: 'Otro departamento' };
    window.camposConOrigen = (campos) => window.camposConColumna(campos, 'evaluations', 'incidente_de');

    // { idEncuesta: fila } de una persona, o null si no se sabe.
    window.desplieguesDe = async (empId) => {
        const { data, error } = await sb.from('despliegue_horizontal').select('*').eq('employee_id', String(empId));
        if (error) { console.warn('Despliegue:', error.message); return null; }
        return Object.fromEntries((data || []).map(f => [String(f.evaluation_id), f]));
    };

    // [{ ev, paso }]: `decidir` si no ha dicho si aplica, `cerrar` desde el día
    // de la fecha de la contramedida.
    window.desplieguesPendientes = (empId, encuestas, respuestas, filas) => {
        if (!filas || !window.haceDespliegue(empId)) return [];
        const hoy = window.diaLocal(new Date());
        const firmadas = new Set((respuestas || []).filter(r => r.review_status !== 'Falsa').map(r => String(r.evaluation_id)));
        return (encuestas || []).map(ev => {
            if (!window.esClasificacionDeIncidentes(ev.category) || !firmadas.has(String(ev.id))) return null;
            const f = filas[String(ev.id)];
            if (!f) return window.pideDespliegue(ev) ? { ev, paso: 'decidir' } : null;
            return f.aplica && !f.cerrada_en && f.fecha_compromiso && f.fecha_compromiso <= hoy ? { ev, paso: 'cerrar', fila: f } : null;
        }).filter(Boolean);
    };
    // Lo mismo, trayéndose las filas: para el badge y el panel.
    window.consultarDesplieguesPendientes = async (empId, encuestas, respuestas) => {
        if (!window.haceDespliegue(empId) || !(encuestas || []).some(ev => window.esClasificacionDeIncidentes(ev.category))) return [];
        try { return window.desplieguesPendientes(empId, encuestas, respuestas, await window.desplieguesDe(empId)); }
        catch (e) { console.warn('Despliegue:', e); return []; }
    };

    window.tarjetaDeDespliegue = (item) => {
        const cerrar = item.paso === 'cerrar', venceHoy = cerrar && item.fila.fecha_compromiso === window.diaLocal(new Date());
        return `
            <div class="incident-card" style="border-left: 5px solid #0f766e;">
                <div class="card-header" style="align-items: flex-start;">
                    <div class="card-info" onclick="window.abrirDespliegue('${esc(item.real_eval_id)}')" style="cursor:pointer; flex:1;">
                        <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${esc(item.title)}</h3>
                        <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;">
                            <span class="badge-type" style="background-color:${venceHoy ? '#c2410c' : cerrar ? '#b91c1c' : '#0f766e'}">${venceHoy ? 'Vence hoy' : cerrar ? 'Contramedida vencida' : '¿Aplica en tu área?'}</span>
                        </div>
                        <div style="font-size:0.85rem; color:#475569; line-height:1.4;">${cerrar
                            ? `${esc(item.fila.contramedida)} · ${venceHoy ? 'es para hoy' : `era para el ${dia(item.fila.fecha_compromiso)}`}`
                            : 'Di si puede pasar con tu grupo y qué contramedida pones.'}</div>
                    </div>
                    <div class="card-actions" style="align-self: center;">
                        <button class="btn-firmar" onclick="window.abrirDespliegue('${esc(item.real_eval_id)}')" style="color:white; background:#0f766e; border:none;">${cerrar ? 'Actualizar' : 'Responder'}</button>
                    </div>
                </div>
            </div>`;
    };

    // ---------- Quién firmó del grupo ----------
    // Con sus respuestas ya traídas, de la más vieja a la más nueva: cuenta la primera.
    const armarGrupo = (ev, suyos, respuestas) => {
        const cuando = new Map();
        respuestas.forEach(r => { if (String(r.evaluation_id) === String(ev.id) && !cuando.has(String(r.employee_id))) cuando.set(String(r.employee_id), r); });
        const orden = (a, b) => String(a.name).localeCompare(String(b.name), 'es');
        return {
            firmaron: suyos.filter(e => cuando.has(String(e.id))).sort(orden).map(e => {
                const r = cuando.get(String(e.id));
                const valor = Object.values(r.answers_json || {}).find(v => v && v.codigo);
                return { ...e, firmo: r.submitted_at, firma: valor ? window.datosDeFirma(valor, r) : null };
            }),
            faltan: suyos.filter(e => !cuando.has(String(e.id)) && window.leTocaEstaEncuesta(ev, e, window.tieneEquipoDirecto(e.id))).sort(orden)
        };
    };
    const respuestasDelGrupo = async (suyos, idsEncuestas) => {
        const todas = [];
        for (let desde = 0; suyos.length && idsEncuestas.length; desde += 1000) {
            const { data, error } = await sb.from('evaluation_responses').select('id, evaluation_id, employee_id, submitted_at, answers_json')
                .in('evaluation_id', idsEncuestas).neq('review_status', 'Falsa').in('employee_id', suyos.map(e => String(e.id)))
                .order('submitted_at', { ascending: true }).order('id').range(desde, desde + 999);
            if (error) throw error;
            todas.push(...data);
            if (data.length < 1000) break;
        }
        return todas;
    };
    const suGente = (id) => gente().filter(e => String(e.supId) === String(id) && window.empleadoActivo(e));
    window.grupoDelIncidente = async (ev, supervisorId) => {
        const suyos = suGente(supervisorId);
        return armarGrupo(ev, suyos, await respuestasDelGrupo(suyos, [ev.id]));
    };
    // { idEncuesta: { firmaron, faltan, fila } } de todos los incidentes de un
    // supervisor, para su carpeta. {} si no lo es o no se pudo.
    window.desplieguesDeLaCarpeta = async (encuestas, supervisorId) => {
        try {
            await asegurarPlantilla();
            const evs = encuestas.filter(ev => window.esClasificacionDeIncidentes(ev.category));
            if (!evs.length || !window.haceDespliegue(supervisorId)) return {};
            const suyos = suGente(supervisorId);
            const [filas, respuestas] = await Promise.all([window.desplieguesDe(supervisorId), respuestasDelGrupo(suyos, evs.map(ev => ev.id))]);
            if (!filas) return {};
            return Object.fromEntries(evs.map(ev => [String(ev.id), { ...armarGrupo(ev, suyos, respuestas), fila: filas[String(ev.id)] || null }]));
        } catch (e) { console.error('Despliegue:', e); return {}; }
    };
    // Lo que dice la hoja en el montón. Lo que no se ha respondido sólo lo dice la
    // hoja entera: a los incidentes de antes no se les pide.
    window.resumenDeDespliegue = (d) => {
        const f = d.fila;
        return `${d.firmaron.length} de ${d.firmaron.length + d.faltan.length} firmaron${!f ? '' : !f.aplica ? ' · no aplica' : f.cerrada_en ? ' · contramedida realizada' : ' · contramedida pendiente'}`;
    };

    const estadoDe = (f) => !f ? 'Sin responder si aplica en el área'
        : !f.aplica ? `No aplica: ${f.motivo || ''}`
        : f.cerrada_en ? `Contramedida realizada el ${dia(f.cerrada_en)}`
        : `Contramedida para el ${dia(f.fecha_compromiso)}`;

    // El recuadro de la hoja de un incidente: al supervisor, su grupo; a quien la
    // imparte, cómo van todos los supervisores.
    window.bloqueDeDespliegue = async (ev, imparte) => {
        if (!ev || !window.esClasificacionDeIncidentes(ev.category)) return '';
        const yo = usuario();
        try {
            await asegurarPlantilla();
            const mio = yo && window.haceDespliegue(yo.id);
            if (!mio && !imparte) return '';
            const { data, error } = await sb.from('despliegue_horizontal').select('*').eq('evaluation_id', String(ev.id));
            if (error) return '';
            let html = '';
            if (mio) {
                const g = await window.grupoDelIncidente(ev, yo.id);
                const f = data.find(x => String(x.employee_id) === String(yo.id));
                const total = g.firmaron.length + g.faltan.length;
                html += `
                <div class="pase-tarjeta">
                    <div class="pase-rotulo">Despliegue en tu grupo</div>
                    ${total ? `<div class="pase-cifra"><span class="pase-cifra-numero">${g.firmaron.length}</span><span class="pase-cifra-total">de ${total} firmaron</span></div>` : ''}
                    ${window.listaDePaseDeLista('Firmaron', g.firmaron.map(e => ({ ...e, puesto: `Firmó el ${dia(e.firmo)}` })), 'asistio')}
                    ${window.listaDePaseDeLista('Faltan', g.faltan, 'falto')}
                    ${!f && !window.pideDespliegue(ev) ? '' : `<div class="despliegue-estado">${esc(estadoDe(f))}${f && f.aplica ? `<br><b>${esc(f.contramedida)}</b>` : ''}</div>
                    <button type="button" class="eval-accion-secundaria" onclick="window.abrirDespliegue('${esc(ev.id)}')">${f ? 'Cambiar la respuesta' : '¿Aplica en tu área?'}</button>`}
                </div>`;
            }
            if (imparte && (data.length || window.pideDespliegue(ev))) {
                const filas = new Map(data.map(f => [String(f.employee_id), f]));
                const sups = gente().filter(e => window.empleadoActivo(e) && window.haceDespliegue(e.id))
                    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'es'))
                    .map(e => ({ ...e, f: filas.get(String(e.id)) }))
                    .map(e => ({ ...e, puesto: e.f && e.f.aplica ? `${estadoDe(e.f)} · ${e.f.contramedida}` : e.f ? e.f.motivo : e.dept }));
                const si = sups.filter(e => e.f && e.f.aplica), no = sups.filter(e => e.f && !e.f.aplica), sin = sups.filter(e => !e.f);
                if (sups.length) html += `
                <div class="pase-tarjeta">
                    <div class="pase-rotulo">Despliegue por supervisor</div>
                    <div class="pase-nota">${window.ORIGEN_DEL_INCIDENTE[ev.incidente_de] ? `Incidente de: ${window.ORIGEN_DEL_INCIDENTE[ev.incidente_de]}` : 'Falta marcar de quién fue el incidente: se pone al editar la encuesta'}</div>
                    <div class="pase-cifra"><span class="pase-cifra-numero">${si.length + no.length}</span><span class="pase-cifra-total">de ${sups.length} respondieron</span></div>
                    ${window.listaDePaseDeLista('Tienen contramedida', si, 'asistio')}
                    ${window.listaDePaseDeLista('No les aplica', no, 'asistio')}
                    ${window.listaDePaseDeLista('Sin responder', sin, 'falto')}
                </div>`;
            }
            return html;
        } catch (e) { console.error('Despliegue:', e); return ''; }
    };

    // ---------- La hoja donde se responde ----------
    let abierto = null;   // { ev, fila, foto: Blob, guardando }
    const montar = () => {
        if (el('modal-despliegue')) return;
        const d = document.createElement('div');
        d.id = 'modal-despliegue';
        d.className = 'hoja-overlay';
        d.style.zIndex = '1000001';
        d.innerHTML = `
        <div class="hoja-contenido" style="max-width:500px; overflow:hidden; padding:12px 0 0;">
            <div class="hoja-encabezado-lista">
                <div style="min-width:0;"><h3 class="hoja-titulo">¿Aplica en tu área?</h3><div class="hoja-subtitulo" id="sub-despliegue"></div></div>
                <div class="hoja-acciones">
                    <button id="btn-guardar-despliegue" type="button" onclick="window.guardarDespliegue()" class="ios-boton-icono" title="Guardar" aria-label="Guardar"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
                    <button type="button" onclick="window.cerrarDespliegue()" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button>
                </div>
            </div>
            <div class="hoja-cuerpo-formulario">
                <div class="hoja-grupo despliegue-opciones">
                    <label class="eval-opcion"><input type="radio" name="despliegue-aplica" value="si" onchange="window.pintarDespliegue()"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">Sí aplica</span><span class="eval-opcion-ayuda">Hay un equipo o trabajo parecido donde podría pasar.</span></span></label>
                    <label class="eval-opcion"><input type="radio" name="despliegue-aplica" value="no" onchange="window.pintarDespliegue()"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">No aplica</span><span class="eval-opcion-ayuda">Se revisó y no hay nada parecido.</span></span></label>
                </div>
                <div class="hoja-grupo" id="despliegue-no" hidden>
                    <div class="form-group"><label for="despliegue-motivo">¿Por qué no aplica?</label><textarea id="despliegue-motivo" rows="3" placeholder="Qué se revisó y por qué no puede pasar aquí"></textarea></div>
                </div>
                <div class="hoja-grupo" id="despliegue-si" hidden>
                    <div class="form-group"><label for="despliegue-equipo">Equipo o trabajo parecido</label><input type="text" id="despliegue-equipo" placeholder="Ej. prensa de pernos, línea E3"></div>
                    <div class="form-group"><label for="despliegue-contramedida">Contramedida</label><textarea id="despliegue-contramedida" rows="3" placeholder="Qué se cambió o se va a cambiar"></textarea></div>
                    <div class="form-group"><label for="despliegue-fecha">Fecha compromiso</label><input type="date" id="despliegue-fecha" class="curso-fecha-campo"></div>
                    <label class="eval-opcion"><input type="checkbox" id="despliegue-hecha" onchange="window.pintarDespliegue()"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">Ya se realizó la contramedida</span><span class="eval-opcion-ayuda">Márcala cuando esté hecha y agrega la foto. Si aún no, deja la fecha compromiso.</span></span></label>
                    <div id="despliegue-foto-caja">
                        <img id="despliegue-foto-vista" alt="Foto de la contramedida" hidden>
                        <label for="despliegue-foto" id="despliegue-foto-boton" class="despliegue-foto-boton">Tomar foto</label>
                        <input type="file" id="despliegue-foto" accept="image/*" style="display:none;" onchange="window.elegirFotoDespliegue(this)">
                    </div>
                </div>
            </div>
        </div>`;
        document.body.appendChild(d);
    };
    const elegido = () => (document.querySelector('input[name="despliegue-aplica"]:checked') || {}).value || '';

    window.pintarDespliegue = () => {
        const v = elegido();
        el('despliegue-si').hidden = v !== 'si';
        el('despliegue-no').hidden = v !== 'no';
        el('despliegue-foto-caja').hidden = !el('despliegue-hecha').checked;
        el('despliegue-foto-boton').innerText = el('despliegue-foto-vista').hidden ? 'Tomar foto' : 'Cambiar foto';
    };
    const verFoto = (src) => { const i = el('despliegue-foto-vista'); i.hidden = !src; if (src) i.src = src; else i.removeAttribute('src'); };

    window.abrirDespliegue = async (evalId) => {
        const yo = usuario();
        if (!yo) return;
        try {
            await asegurarPlantilla();
            const [ev, filas] = await Promise.all([window.encuestaDeLaRespuesta(evalId), window.desplieguesDe(yo.id)]);
            if (!ev || !filas) throw new Error('revisa tu conexión y vuelve a intentarlo.');
            montar();
            const f = filas[String(evalId)] || null;
            abierto = { ev, fila: f, foto: null, guardando: false };
            document.querySelectorAll('input[name="despliegue-aplica"]').forEach(r => { r.checked = !!f && (r.value === 'si') === f.aplica; });
            el('despliegue-motivo').value = (f && f.motivo) || '';
            el('despliegue-equipo').value = (f && f.equipo) || '';
            el('despliegue-contramedida').value = (f && f.contramedida) || '';
            el('despliegue-fecha').value = (f && f.fecha_compromiso) || '';
            el('despliegue-hecha').checked = !!(f && f.cerrada_en);
            el('despliegue-foto').value = '';
            verFoto(f && f.foto);
            el('sub-despliegue').innerText = ev.title;
            el('modal-despliegue').style.display = 'flex';
            window.pintarDespliegue();
        } catch (e) { alert('No se pudo abrir: ' + (e.message || e)); }
    };
    window.cerrarDespliegue = () => { if (abierto && abierto.guardando) return; abierto = null; el('modal-despliegue').style.display = 'none'; };

    window.elegirFotoDespliegue = async (campo) => {
        const archivo = campo.files && campo.files[0], a = abierto;
        if (!archivo || !a) return;
        el('despliegue-foto-boton').innerText = 'Preparando la foto…';
        try {
            const blob = await window.optimizarImagen(archivo, { maxLado: 1000, maxBytes: 300 * 1024 });
            if (a !== abierto) return;
            a.foto = blob;
            verFoto(URL.createObjectURL(blob));
        } catch (e) { alert('No se pudo usar la foto: ' + (e.message || e)); }
        if (a === abierto) window.pintarDespliegue();
    };

    window.guardarDespliegue = async () => {
        const yo = usuario(), a = abierto;
        if (!yo || !a || a.guardando) return;
        const t = (id) => el(id).value.trim(), v = elegido(), aplica = v === 'si', hecha = aplica && el('despliegue-hecha').checked;
        const falta = !v ? 'Di si aplica o no en tu área.'
            : !aplica ? (t('despliegue-motivo') ? '' : 'Escribe por qué no aplica.')
            : !t('despliegue-equipo') ? 'Escribe el equipo o trabajo parecido.'
            : !t('despliegue-contramedida') ? 'Escribe la contramedida.'
            : !hecha && !t('despliegue-fecha') ? 'Pon la fecha compromiso.'
            : hecha && !a.foto && !(a.fila && a.fila.foto) ? 'Agrega la foto de la contramedida.' : '';
        if (falta) { alert(falta); return; }
        if (a.fila && a.fila.aplica && !aplica && !confirm('Al decir que no aplica se quita también de tu evaluación de riesgos. ¿Seguir?')) return;

        a.guardando = true;
        const btn = el('btn-guardar-despliegue');
        btn.disabled = true;
        window.ponerIndicadorDeActividad(btn, true);
        el('sub-despliegue').innerText = 'Guardando…';
        let guardada = null, riesgo = null;
        try {
            let foto = (a.fila && a.fila.foto) || null;
            if (hecha && a.foto) foto = await window.subirFotoEvaluacion(a.foto, `despliegue-${a.ev.id}-${yo.id}`);
            const fila = {
                evaluation_id: String(a.ev.id), employee_id: String(yo.id), aplica,
                motivo: aplica ? null : t('despliegue-motivo'),
                equipo: aplica ? t('despliegue-equipo') : null,
                contramedida: aplica ? t('despliegue-contramedida') : null,
                fecha_compromiso: aplica ? (t('despliegue-fecha') || null) : null,
                cerrada_en: hecha ? ((a.fila && a.fila.cerrada_en) || new Date().toISOString()) : null,
                foto: hecha ? foto : null,
                actualizado_en: new Date().toISOString()
            };
            const { data, error } = await sb.from('despliegue_horizontal').upsert(fila, { onConflict: 'evaluation_id,employee_id' }).select('evaluation_id');
            if (error) throw error;
            if (!data || !data.length) throw new Error('la base no lo guardó (sin permiso).');
            guardada = fila;
            // Lo que aplica en su área es un riesgo de su evaluación.
            try { riesgo = await window.sincronizarRiesgoDelIncidente(fila, a.ev); }
            catch (e) { console.error('Riesgo:', e); alert('Se guardó tu respuesta, pero no se pudo pasar a la evaluación de riesgos: ' + (e.message || e)); }
        } catch (e) {
            alert('No se pudo guardar: ' + (e.message || e));
        } finally {
            a.guardando = false;
            btn.disabled = false;
            window.ponerIndicadorDeActividad(btn, false);
            el('sub-despliegue').innerText = a.ev.title;
        }
        if (!guardada) return;
        window.cerrarDespliegue();
        window.dispatchEvent(new CustomEvent('despliegue-guardado', { detail: guardada }));
        // Lo de detrás cuenta otra cosa ahora.
        const visible = (id) => { const h = el(id); return h && h.style.display !== 'none'; };
        if (visible('modal-pendientes') && window.mostrandoPendientes) window.cargarVistaPendientes();
        if (visible('modal-evaluaciones-flotante')) window.abrirHistorialEvaluacion(a.ev.id, a.ev.title, true);
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.calcularPendientesBatch([yo.id]);
        // Recién creado, o reabierto: lo que falta es evaluarlo.
        if (riesgo && (window.nivelDeRiesgo(riesgo) === null || (riesgo.cerrada_en && window.nivelDeRiesgo(riesgo, '2') === null))) window.abrirRiesgo(riesgo.id);
    };
})();
