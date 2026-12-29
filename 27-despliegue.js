// 27-despliegue.js — El despliegue horizontal de un incidente: qué hizo cada
// supervisor con él en su área. Es el punto 3 de la auditoría de las 5 Reglas.
//
// La firma de enterado cubre difundir (niveles 1 y 2). Lo que falta —revisar si
// aplica, poner la contramedida y seguirla, niveles 3 a 5— se apunta aquí, una
// fila por incidente y supervisor en `despliegue_horizontal`.
//
//   - **Es de quien tiene puesto de Supervisor y gente directa a su cargo**
//     (`haceDespliegue`): es a quien audita el formato.
//   - **El pendiente sale al firmar** y sólo de los incidentes desde
//     `INICIO_DESPLIEGUE`: los de antes se pueden llenar desde su hoja, pero
//     pedir ochenta de golpe no los llenaría nadie. Vuelve a salir si pasa la
//     fecha de la contramedida sin cerrarla.
//   - Lo cuentan igual el badge y el panel de pendientes: `desplieguesPendientes`.
//   - Sin la tabla no se pide ni se enseña nada.
(() => {
    window.INICIO_DESPLIEGUE = new Date(2026, 11, 28);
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

    // [{ ev, paso }]: `decidir` si no ha dicho si aplica, `cerrar` si se le pasó la
    // fecha de la contramedida.
    window.desplieguesPendientes = (empId, encuestas, respuestas, filas) => {
        if (!filas || !window.haceDespliegue(empId)) return [];
        const hoy = window.diaLocal(new Date());
        const firmadas = new Set((respuestas || []).filter(r => r.review_status !== 'Falsa').map(r => String(r.evaluation_id)));
        return (encuestas || []).map(ev => {
            if (!window.esClasificacionDeIncidentes(ev.category) || !firmadas.has(String(ev.id))) return null;
            const f = filas[String(ev.id)];
            if (!f) return window.inicioDeEncuesta(ev) && new Date(window.inicioDeEncuesta(ev)) >= window.INICIO_DESPLIEGUE ? { ev, paso: 'decidir' } : null;
            return f.aplica && !f.cerrada_en && f.fecha_compromiso && f.fecha_compromiso < hoy ? { ev, paso: 'cerrar', fila: f } : null;
        }).filter(Boolean);
    };
    // Lo mismo, trayéndose las filas: para el badge y el panel.
    window.consultarDesplieguesPendientes = async (empId, encuestas, respuestas) => {
        if (!window.haceDespliegue(empId) || !(encuestas || []).some(ev => window.esClasificacionDeIncidentes(ev.category))) return [];
        try { return window.desplieguesPendientes(empId, encuestas, respuestas, await window.desplieguesDe(empId)); }
        catch (e) { console.warn('Despliegue:', e); return []; }
    };

    window.tarjetaDeDespliegue = (item) => {
        const cerrar = item.paso === 'cerrar';
        return `
            <div class="incident-card" style="border-left: 5px solid #0f766e;">
                <div class="card-header" style="align-items: flex-start;">
                    <div class="card-info" onclick="window.abrirDespliegue('${esc(item.real_eval_id)}')" style="cursor:pointer; flex:1;">
                        <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${esc(item.title)}</h3>
                        <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;">
                            <span class="badge-type" style="background-color:${cerrar ? '#b91c1c' : '#0f766e'}">${cerrar ? 'Contramedida vencida' : '¿Aplica en tu área?'}</span>
                        </div>
                        <div style="font-size:0.85rem; color:#475569; line-height:1.4;">${cerrar
                            ? `${esc(item.fila.contramedida)} · era para el ${dia(item.fila.fecha_compromiso)}`
                            : 'Di si puede pasar con tu grupo y qué contramedida pones.'}</div>
                    </div>
                    <div class="card-actions" style="align-self: center;">
                        <button class="btn-firmar" onclick="window.abrirDespliegue('${esc(item.real_eval_id)}')" style="color:white; background:#0f766e; border:none;">${cerrar ? 'Actualizar' : 'Responder'}</button>
                    </div>
                </div>
            </div>`;
    };

    // ---------- Quién firmó del grupo ----------
    window.grupoDelIncidente = async (ev, supervisorId) => {
        const suyos = gente().filter(e => String(e.supId) === String(supervisorId) && window.empleadoActivo(e));
        if (!suyos.length) return { firmaron: [], faltan: [] };
        const { data, error } = await sb.from('evaluation_responses').select('employee_id, submitted_at')
            .eq('evaluation_id', ev.id).neq('review_status', 'Falsa').in('employee_id', suyos.map(e => String(e.id)))
            .order('submitted_at', { ascending: true });
        if (error) throw error;
        const cuando = new Map();
        (data || []).forEach(r => { if (!cuando.has(String(r.employee_id))) cuando.set(String(r.employee_id), r.submitted_at); });
        const orden = (a, b) => String(a.name).localeCompare(String(b.name), 'es');
        return {
            firmaron: suyos.filter(e => cuando.has(String(e.id))).sort(orden).map(e => ({ ...e, firmo: cuando.get(String(e.id)) })),
            faltan: suyos.filter(e => !cuando.has(String(e.id)) && window.leTocaEstaEncuesta(ev, e, window.tieneEquipoDirecto(e.id))).sort(orden)
        };
    };

    const estadoDe = (f) => !f ? 'Sin responder si aplica en el área'
        : !f.aplica ? `No aplica: ${f.motivo || ''}`
        : f.cerrada_en ? `Contramedida puesta el ${dia(f.cerrada_en)}`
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
                    <div class="despliegue-estado">${esc(estadoDe(f))}${f && f.aplica ? `<br><b>${esc(f.contramedida)}</b>` : ''}</div>
                    <button type="button" class="eval-accion-secundaria" onclick="window.abrirDespliegue('${esc(ev.id)}')">${f ? 'Cambiar la respuesta' : '¿Aplica en tu área?'}</button>
                </div>`;
            }
            if (imparte) {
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
                    ${window.listaDePaseDeLista('Pusieron contramedida', si, 'asistio')}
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
                    <label class="eval-opcion"><input type="checkbox" id="despliegue-hecha" onchange="window.pintarDespliegue()"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">Ya está puesta</span><span class="eval-opcion-ayuda">Se guarda con la foto de cómo quedó.</span></span></label>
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

        a.guardando = true;
        const btn = el('btn-guardar-despliegue');
        btn.disabled = true;
        window.ponerIndicadorDeActividad(btn, true);
        el('sub-despliegue').innerText = 'Guardando…';
        let bien = false;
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
            bien = true;
        } catch (e) {
            alert('No se pudo guardar: ' + (e.message || e));
        } finally {
            a.guardando = false;
            btn.disabled = false;
            window.ponerIndicadorDeActividad(btn, false);
            el('sub-despliegue').innerText = a.ev.title;
        }
        if (!bien) return;
        window.cerrarDespliegue();
        // Lo de detrás cuenta otra cosa ahora.
        const visible = (id) => { const h = el(id); return h && h.style.display !== 'none'; };
        if (visible('modal-pendientes') && window.mostrandoPendientes) window.cargarVistaPendientes();
        if (visible('modal-evaluaciones-flotante')) window.abrirHistorialEvaluacion(a.ev.id, a.ev.title, true);
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.calcularPendientesBatch([yo.id]);
    };

    // ---------- La hoja de la carpeta ----------
    // Va detrás de su firma de enterado: quién del grupo firmó y cuándo, y qué se
    // hizo en el área. Devuelve los blobs, o [] si no es supervisor.
    window.hojasDeDespliegue = async (evalId, supervisorId, dibujante) => {
        await asegurarPlantilla();
        if (!window.haceDespliegue(supervisorId)) return [];
        const [ev, filas] = await Promise.all([window.encuestaDeLaRespuesta(evalId), window.desplieguesDe(supervisorId)]);
        if (!ev || !filas || !window.esClasificacionDeIncidentes(ev.category)) return [];
        const [g, f] = [await window.grupoDelIncidente(ev, supervisorId), filas[String(evalId)]];
        const foto = f && f.foto ? await dibujante.imagen(f.foto) : null;
        const sup = gente().find(e => String(e.id) === String(supervisorId));

        const E = 2.7, ANCHO = 620, ALTO = 802, M = 40, UTIL = ANCHO - M * 2, FONDO = ALTO - 62;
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
        const partir = (texto, ancho) => {
            const out = []; let linea = '';
            String(texto ?? '').split(/\s+/).filter(Boolean).forEach(p => {
                const junta = linea ? `${linea} ${p}` : p;
                if (linea && c.measureText(junta).width > ancho) { out.push(linea); linea = p; } else linea = junta;
            });
            return out.concat(linea || []);
        };
        const parrafo = (texto, talla = 14, estilo = '', color = NEGRO, x = M, ancho = UTIL) => {
            const letra = () => { c.font = `${estilo} ${talla}px Helvetica, Arial, sans-serif`; c.fillStyle = color; };
            letra();
            partir(texto, ancho).forEach(l => {
                if (y + talla * 1.35 > FONDO) { nueva(); letra(); }
                y += talla * 1.35; c.fillText(l, x, y - talla * 0.35);
            });
        };
        const raya = (color = LINEA, grosor = 1) => { c.strokeStyle = color; c.lineWidth = grosor; c.beginPath(); c.moveTo(M, y); c.lineTo(ANCHO - M, y); c.stroke(); };
        const seccion = (t) => { if (y > FONDO - 90) nueva(); y += 16; parrafo(t, 15, 'bold'); y += 4; raya(); y += 5; };
        const dato = (r, v) => { if (y > FONDO - 40) nueva(); parrafo(r, 10.5, '', GRIS); parrafo(v || '—', 14); y += 5; };

        nueva();
        parrafo('DESPLIEGUE HORIZONTAL', 11, 'bold', GRIS);
        parrafo(ev.title, 21, 'bold');
        y += 5; raya(NEGRO, 1.5); y += 6;
        parrafo(`Grupo de ${sup.name}`, 15, 'bold');
        parrafo([sup.dept, window.ORIGEN_DEL_INCIDENTE[ev.incidente_de] && `Incidente de: ${window.ORIGEN_DEL_INCIDENTE[ev.incidente_de]}`].filter(Boolean).join(' · '), 12, '', GRIS);

        const total = g.firmaron.length + g.faltan.length;
        seccion(`Difusión: firmaron ${g.firmaron.length} de ${total}`);
        g.firmaron.map(e => [e, dia(e.firmo)]).concat(g.faltan.map(e => [e, 'Falta'])).forEach(([e, t]) => {
            if (y + 22 > FONDO) nueva();
            y += 19;
            c.font = '13px Helvetica, Arial, sans-serif'; c.fillStyle = NEGRO; c.fillText(partir(`${e.name}`, UTIL - 190)[0] || '', M, y);
            c.fillStyle = GRIS; c.textAlign = 'right'; c.fillText(`No. ${e.id}`, ANCHO - M - 100, y);
            c.fillStyle = t === 'Falta' ? '#b91c1c' : NEGRO; c.fillText(t, ANCHO - M, y); c.textAlign = 'left';
        });

        y += 4;
        seccion('Aplicación en el área');
        if (!f) parrafo('Todavía no se responde si aplica en el área.', 14, '', GRIS);
        else if (!f.aplica) dato('No aplica, porque', f.motivo);
        else {
            dato('Equipo o trabajo parecido', f.equipo);
            dato('Contramedida', f.contramedida);
            dato('Estado', f.cerrada_en ? `Puesta el ${dia(f.cerrada_en)}` : `Para el ${dia(f.fecha_compromiso)}`);
            if (foto) {
                const alto = Math.min(320, Math.max(FONDO - y - 8, 0) > 150 ? FONDO - y - 8 : 320);
                const e = Math.min(UTIL / foto.naturalWidth, alto / foto.naturalHeight, 1.6), w = foto.naturalWidth * e, h = foto.naturalHeight * e;
                if (y + h + 6 > FONDO) nueva();
                c.drawImage(foto, M + (UTIL - w) / 2, y + 6, w, h);
                y += h + 12;
            }
        }
        return dibujante.cerrar(lienzos, 'Despliegue horizontal');
    };
})();
