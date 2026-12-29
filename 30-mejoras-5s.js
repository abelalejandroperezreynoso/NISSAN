// 30-mejoras-5s.js — El plan de mejora de 5S (punto 12 de la auditoría de las 5
// Reglas): cada punto que sale mal en la evaluación de 5S abre una mejora, con su
// contramedida, responsable y fecha, y se cierra con la foto del después.
//
//   - **La abre la base** (`sql/mejoras-5s.sql`), en el mismo paso que guarda la
//     evaluación. Si el punto vuelve a salir mal con la suya abierta no se abre
//     otra: `veces` cuenta en cuántos meses ha salido.
//   - Sustituye al mínimo de 80%, que obligaba a repetir la evaluación y lo que se
//     cambiaba era la respuesta y no el área.
//   - Lo cuentan igual el badge y el panel: `mejoras5SPendientes`, una tarjeta por
//     lo que falta planear y otra por lo vencido.
//   - En la carpeta, `documentosDeMejoras5S`: una hoja con todo el plan.
//   - Sin la tabla no se pide ni se enseña nada.
(() => {
    const VERDE = '#15803d', ROJO = '#b91c1c', NARANJA = '#c2410c';
    const esc = (t) => window.sanitizeForHTML(String(t ?? ''));
    const el = (id) => document.getElementById(id);
    const usuario = () => { try { return JSON.parse(localStorage.getItem('usuarioLogueado') || 'null'); } catch (e) { return null; } };
    const gente = () => window.todosLosEmpleadosData || [];
    const ficha = (id) => gente().find(e => String(e.id) === String(id));
    const nombre = (id) => (ficha(id) || {}).name || (id ? `ID ${id}` : '');
    const asegurarPlantilla = async () => { if (!gente().length && window.cargarDatosEmpleados) await window.cargarDatosEmpleados(); };
    const hoy = () => window.diaLocal(new Date());
    const dia = (f) => {
        const d = String(f || '').includes('T') ? new Date(f) : window.fechaDeRegistro(f);
        return d && !isNaN(d) ? d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    };
    window.esEvaluacionDe5S = (ev) => /\b5 ?s\b/i.test((ev || {}).category || '');

    const cuantas = (n, que) => `${n} ${que}${n === 1 ? '' : 's'}`;
    const vencida = (m) => !m.cerrada_en && !!m.accion && m.fecha_compromiso <= hoy();
    const estadoDe = (m) => m.cerrada_en ? [`Terminada el ${dia(m.cerrada_en)}`, VERDE]
        : !m.accion ? ['Sin plan', NARANJA]
        : m.fecha_compromiso === hoy() ? ['Vence hoy', NARANJA]
        : vencida(m) ? [`Venció el ${dia(m.fecha_compromiso)}`, ROJO] : [`Para el ${dia(m.fecha_compromiso)}`, '#475569'];
    const repetida = (m) => m.veces > 1 ? `Ha salido mal en ${m.veces} meses` : '';

    // Las suyas, de la más vieja a la más nueva.
    const traer = async (empId, soloAbiertas) => {
        let q = sb.from('mejoras_5s').select('*').eq('employee_id', String(empId));
        if (soloAbiertas) q = q.is('cerrada_en', null);
        const { data, error } = await q.order('detectado_en').order('id').limit(1000);
        if (error) throw error;
        return data;
    };

    // [{ paso: 'planear' | 'cerrar', mejoras }]: una tarjeta por cada cosa.
    window.mejoras5SPendientes = async (empId) => {
        try {
            const m = await traer(empId, true);
            return [{ paso: 'cerrar', mejoras: m.filter(vencida) }, { paso: 'planear', mejoras: m.filter(x => !x.accion) }].filter(x => x.mejoras.length);
        } catch (e) { console.warn('Mejoras de 5S:', e.message || e); return []; }
    };
    window.tarjetaDeMejoras5S = ({ paso, mejoras }) => {
        const n = mejoras.length, cerrar = paso === 'cerrar', color = cerrar ? ROJO : '#0f766e';
        const abrir = n === 1 ? `window.abrirMejora5S(${Number(mejoras[0].id)})` : 'window.abrirMejoras5S()';
        return `
            <div class="incident-card" style="border-left: 5px solid ${color};">
                <div class="card-header" style="align-items: flex-start;">
                    <div class="card-info" onclick="${abrir}" style="cursor:pointer; flex:1;">
                        <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${n === 1 ? esc(mejoras[0].punto) : `${n} mejoras de 5S`}</h3>
                        <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;"><span class="badge-type" style="background-color:${color}">${cerrar ? (mejoras.every(m => m.fecha_compromiso === hoy()) ? 'Vence hoy' : 'Mejora de 5S vencida') : 'Mejora de 5S por planear'}</span></div>
                        <div style="font-size:0.85rem; color:#475569; line-height:1.4;">${cerrar ? 'Súbele la foto de cómo quedó, o cambia la fecha.' : 'Di qué se va a hacer, quién y para cuándo.'}</div>
                    </div>
                    <div class="card-actions" style="align-self: center;"><button class="btn-firmar" onclick="${abrir}" style="color:white; background:${color}; border:none;">${cerrar ? 'Actualizar' : 'Planear'}</button></div>
                </div>
            </div>`;
    };
    // Lo que se dice al enviar la evaluación.
    window.avisoDeMejoras5S = (ev, notas) => {
        const n = window.esEvaluacionDe5S(ev) ? Object.values(notas || {}).filter(v => v && v.type === 'numeric_score' && v.percentage < 100).length : 0;
        return !n ? '' : `\n\n${n === 1 ? 'El punto que salió mal quedó' : `Los ${n} puntos que salieron mal quedaron`} en tu plan de mejora de 5S. Di qué se va a hacer, quién y para cuándo.`;
    };

    // ---------- La lista ----------
    const PALOMITA = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    const montar = (id, z, titulo, botones, cerrar) => {
        if (el(id)) return;
        const d = document.createElement('div');
        d.id = id; d.className = 'hoja-overlay'; d.style.zIndex = z;
        d.innerHTML = `
        <div class="hoja-contenido" style="max-width:560px; overflow:hidden; padding:12px 0 0;">
            <div class="hoja-encabezado-lista">
                <div style="min-width:0;"><h3 class="hoja-titulo">${titulo}</h3><div class="hoja-subtitulo" id="sub-${id}"></div></div>
                <div class="hoja-acciones">${botones}<button type="button" onclick="${cerrar}" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button></div>
            </div>
            <div class="hoja-cuerpo-formulario" id="cuerpo-${id}"></div>
        </div>`;
        document.body.appendChild(d);
    };
    const visible = (id) => { const h = el(id); return !!h && h.style.display !== 'none'; };
    const fila = (m) => {
        const [t, color] = estadoDe(m);
        return `<button type="button" class="fila-ios" onclick="window.abrirMejora5S(${Number(m.id)})">
            <span class="fila-ios-texto"><span class="fila-ios-titulo mejora-punto">${esc(m.punto)}</span>
            <span class="fila-ios-detalle fila-ios-detalle--envuelve"><b style="color:${color}">${esc(t)}</b>${repetida(m) ? ` · ${repetida(m)}` : ''}${m.accion ? `<br>${esc(m.accion)} · ${esc(nombre(m.responsable_id))}` : ''}</span></span>
            <span class="fila-ios-chevron" aria-hidden="true">›</span></button>`;
    };
    const pintarLista = async () => {
        const m = await traer(usuario().id);
        const abiertas = m.filter(x => !x.cerrada_en), hechas = m.filter(x => x.cerrada_en).reverse();
        const grupo = (t, l) => l.length ? `<div class="hoja-grupo-titulo">${t}</div><div class="lista-ios">${l.map(fila).join('')}</div>` : '';
        el('sub-modal-mejoras-5s').innerText = `${cuantas(abiertas.length, 'abierta')} · ${cuantas(hechas.length, 'terminada')}`;
        el('cuerpo-modal-mejoras-5s').innerHTML = grupo('Vencidas', abiertas.filter(vencida)) + grupo('Por planear', abiertas.filter(x => !x.accion))
            + grupo('En proceso', abiertas.filter(x => x.accion && !vencida(x))) + grupo('Terminadas', hechas)
            || '<div class="persona-vacio">Sin mejoras. Se abren solas con cada punto que salga mal en tu evaluación de 5S.</div>';
    };
    window.abrirMejoras5S = async () => {
        if (!usuario()) return;
        montar('modal-mejoras-5s', 1000001, 'Mejoras de 5S', '', "document.getElementById('modal-mejoras-5s').style.display='none'");
        el('sub-modal-mejoras-5s').innerText = '';
        el('cuerpo-modal-mejoras-5s').innerHTML = '<div class="persona-vacio">Cargando…</div>';
        el('modal-mejoras-5s').style.display = 'flex';
        try { await asegurarPlantilla(); await pintarLista(); } catch (e) {
            console.error('Mejoras de 5S:', e);
            el('cuerpo-modal-mejoras-5s').innerHTML = '<div class="persona-vacio">No se pudieron cargar. Revisa tu conexión y vuelve a intentarlo.</div>';
        }
    };

    // ---------- Una mejora ----------
    let abierta = null;   // { m, foto: Blob, ocupada }
    const opcionesDeGente = (dueño, elegido, vacia) => {
        dueño = String(dueño); elegido = String(elegido || '');
        const yo = ficha(dueño) || {}, activo = (e) => window.empleadoActivo(e) && String(e.id) !== dueño;
        const suyos = gente().filter(e => activo(e) && String(e.supId) === dueño);
        const otros = gente().filter(e => activo(e) && !suyos.includes(e) && e.dept && e.dept === yo.dept);
        const op = (id, t) => `<option value="${esc(id)}" ${String(id) === elegido ? 'selected' : ''}>${esc(t)}</option>`;
        const lista = (t, l) => l.length ? `<optgroup label="${t}">${l.sort((a, b) => String(a.name).localeCompare(String(b.name), 'es')).map(e => op(e.id, e.name)).join('')}</optgroup>` : '';
        const esta = !elegido || elegido === dueño || suyos.concat(otros).some(e => String(e.id) === elegido);
        return `<option value="">${vacia}</option>${op(dueño, 'Yo')}${esta ? '' : op(elegido, nombre(elegido))}${lista('Tu grupo', suyos)}${lista('Tu departamento', otros)}`;
    };
    window.abrirMejora5S = async (id) => {
        const u = usuario();
        if (!u) return;
        try {
            await asegurarPlantilla();
            const { data: m, error } = await sb.from('mejoras_5s').select('*').eq('id', id).maybeSingle();
            if (error) throw error;
            if (!m) throw new Error('esa mejora ya no existe.');
            abierta = { m, foto: null, ocupada: false };
            montar('modal-mejora-5s', 1000002, 'Mejora de 5S', `<button id="btn-guardar-mejora" type="button" onclick="window.guardarMejora5S()" class="ios-boton-icono" title="Guardar" aria-label="Guardar">${PALOMITA}</button>`, 'window.cerrarMejora5S()');
            const editable = !m.cerrada_en && String(m.employee_id) === String(u.id), foto = (t, url) => url ? `<figure class="mejora-foto"><img src="${esc(url)}" alt="${t}" onclick="window.abrirVisorImagenes([this.src])"><figcaption>${t}</figcaption></figure>` : '';
            el('btn-guardar-mejora').hidden = !editable;
            el('sub-modal-mejora-5s').innerText = m.area || 'Sin área';
            el('cuerpo-modal-mejora-5s').innerHTML = `
                <div class="hoja-grupo">
                    <div class="mejora-titulo">${esc(m.punto)}</div>
                    ${m.hallazgo ? `<div class="mejora-hallazgo">${esc(m.hallazgo)}</div>` : ''}
                    <div class="mejora-dato">Detectado el ${dia(m.detectado_en)}${repetida(m) ? ` · <b style="color:${ROJO}">${repetida(m)}</b>` : ''}</div>
                    <div class="mejora-fotos">${foto('Antes', m.foto_antes)}${m.cerrada_en ? foto('Después', m.foto_despues) : ''}</div>
                </div>
                ${!editable ? `<div class="hoja-grupo"><div class="mejora-titulo">${esc(m.accion || 'Sin plan todavía')}</div><div class="mejora-dato">${m.accion ? `${esc(nombre(m.responsable_id))} · ` : ''}${esc(estadoDe(m)[0])}</div></div>` : `
                <div class="hoja-grupo">
                    <div class="form-group"><label>Qué se va a hacer<textarea id="mejora-accion" rows="3" maxlength="300" placeholder="Ej. poner etiqueta de máximo y mínimo a cada contenedor">${esc(m.accion)}</textarea></label></div>
                    <div class="form-group"><label>Responsable<select id="mejora-responsable">${opcionesDeGente(m.employee_id, m.responsable_id, 'Elige…')}</select></label></div>
                    <div class="form-group"><label>Fecha compromiso<input type="date" id="mejora-fecha" class="curso-fecha-campo" value="${esc(m.fecha_compromiso)}"></label></div>
                    <label class="eval-opcion"><input type="checkbox" id="mejora-hecha" onchange="window.pintarMejora5S()"><span class="eval-opcion-texto"><span class="eval-opcion-titulo">Ya quedó</span><span class="eval-opcion-ayuda">Márcala cuando esté hecha y toma la foto de cómo quedó.</span></span></label>
                    <div id="mejora-foto-caja">
                        <img id="mejora-foto-vista" class="riesgo-foto" alt="Cómo quedó" hidden>
                        <label for="mejora-foto" id="mejora-foto-boton" class="despliegue-foto-boton">Tomar foto</label>
                        <input type="file" id="mejora-foto" accept="image/*" style="display:none;" onchange="window.elegirFotoMejora5S(this)">
                    </div>
                </div>`}`;
            el('modal-mejora-5s').style.display = 'flex';
            el('cuerpo-modal-mejora-5s').scrollTop = 0;
            if (editable) window.pintarMejora5S();
        } catch (e) { alert('No se pudo abrir: ' + (e.message || e)); }
    };
    window.cerrarMejora5S = () => { if (abierta && abierta.ocupada) return; abierta = null; el('modal-mejora-5s').style.display = 'none'; };
    window.pintarMejora5S = () => {
        el('mejora-foto-caja').hidden = !el('mejora-hecha').checked;
        el('mejora-foto-boton').innerText = el('mejora-foto-vista').hidden ? 'Tomar foto' : 'Cambiar foto';
    };
    window.elegirFotoMejora5S = async (campo) => {
        const archivo = campo.files && campo.files[0], a = abierta;
        if (!archivo || !a) return;
        el('mejora-foto-boton').innerText = 'Preparando la foto…';
        try {
            const blob = await window.optimizarImagen(archivo, { maxLado: 1000, maxBytes: 300 * 1024 });
            if (a !== abierta) return;
            a.foto = blob;
            el('mejora-foto-vista').src = URL.createObjectURL(blob);
            el('mejora-foto-vista').hidden = false;
        } catch (e) { alert('No se pudo usar la foto: ' + (e.message || e)); }
        if (a === abierta) window.pintarMejora5S();
    };
    window.guardarMejora5S = async () => {
        const a = abierta;
        if (!a || a.ocupada) return;
        const t = (id) => el(id).value.trim(), hecha = el('mejora-hecha').checked;
        const falta = !t('mejora-accion') ? 'Escribe qué se va a hacer.' : !t('mejora-responsable') ? 'Elige al responsable.'
            : !hecha && !t('mejora-fecha') ? 'Pon la fecha compromiso.'
            : !hecha && t('mejora-fecha') < hoy() ? 'La fecha compromiso ya pasó. Pon una nueva, o marca «Ya quedó».'
            : hecha && !a.foto ? 'Toma la foto de cómo quedó.' : '';
        if (falta) { alert(falta); return; }
        a.ocupada = true;
        const b = el('btn-guardar-mejora'), sub = el('sub-modal-mejora-5s'), antes = sub.innerText;
        b.disabled = true;
        window.ponerIndicadorDeActividad(b, true);
        sub.innerText = 'Guardando…';
        let bien = false;
        try {
            const ahora = new Date().toISOString();
            const { data, error } = await sb.from('mejoras_5s').update({
                accion: t('mejora-accion'), responsable_id: t('mejora-responsable'), fecha_compromiso: t('mejora-fecha') || (hecha ? hoy() : null), actualizado_en: ahora,
                ...(hecha ? { cerrada_en: ahora, foto_despues: await window.subirFotoEvaluacion(a.foto, `mejora-${a.m.id}`) } : {})
            }).eq('id', a.m.id).is('cerrada_en', null).select('id');
            if (error) throw error;
            if (!data || !data.length) throw new Error('la base no lo guardó (sin permiso, o ya estaba terminada).');
            bien = true;
        } catch (e) { alert('No se pudo guardar: ' + (e.message || e)); } finally {
            a.ocupada = false; b.disabled = false; sub.innerText = antes;
            window.ponerIndicadorDeActividad(b, false);
        }
        if (!bien) return;
        window.cerrarMejora5S();
        if (visible('modal-mejoras-5s')) pintarLista().catch(e => console.error('Mejoras de 5S:', e));
        if (visible('modal-pendientes') && window.mostrandoPendientes) window.cargarVistaPendientes();
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.calcularPendientesBatch([usuario().id]);
    };

    // Lo que comparte con el estándar (`31-estandar-5s.js`).
    window.piezas5S = { esc, el, usuario, ficha, asegurarPlantilla, hoy, montar, visible, PALOMITA, opcionesDeGente };

    // El recuadro de la hoja de la encuesta: a quien la contesta, las suyas; a
    // quien la imparte, además, cómo va cada quien.
    window.bloqueDeMejoras5S = async (ev, imparte) => {
        const u = usuario();
        if (!u || !window.esEvaluacionDe5S(ev)) return '';
        try {
            const mias = await traer(u.id);
            let html = '';
            const cifra = (l) => `<div class="pase-cifra"><span class="pase-cifra-numero">${l.filter(m => m.cerrada_en).length}</span><span class="pase-cifra-total">de ${l.length} terminadas</span></div>`;
            if (mias.length) html += `<div class="pase-tarjeta"><div class="pase-rotulo">Tu plan de mejora</div>${cifra(mias)}
                <button type="button" class="eval-accion-secundaria" onclick="window.abrirMejoras5S()">Ver mis mejoras</button></div>`;
            if (imparte) {
                await asegurarPlantilla();
                const { data, error } = await sb.from('mejoras_5s').select('employee_id, accion, fecha_compromiso, cerrada_en').order('id', { ascending: false }).limit(1000);
                if (error) throw error;
                const por = new Map();
                data.forEach(m => por.set(m.employee_id, [...(por.get(m.employee_id) || []), m]));
                const abiertas = [...por].map(([id, l]) => ({ ...(ficha(id) || { id, name: nombre(id) }), l: l.filter(m => !m.cerrada_en) })).filter(e => e.l.length).sort((a, b) => b.l.length - a.l.length)
                    .map(e => { const v = e.l.filter(vencida).length, s = e.l.filter(m => !m.accion).length; return { ...e, puesto: `${cuantas(e.l.length, 'abierta')}${v ? ` · ${cuantas(v, 'vencida')}` : ''}${s ? ` · ${s} sin plan` : ''}` }; });
                if (data.length) html += `<div class="pase-tarjeta"><div class="pase-rotulo">Mejoras de todos</div>${cifra(data)}${window.listaDePaseDeLista('Con mejoras abiertas', abiertas, 'falto')}</div>`;
            }
            return html;
        } catch (e) { console.warn('Mejoras de 5S:', e.message || e); return ''; }
    };

    // ---------- En la carpeta ----------
    // Con las evaluaciones de 5S: las abiertas y las terminadas en los últimos meses.
    const MESES_EN_LA_HOJA = 6;
    window.documentosDeMejoras5S = async (empId) => {
        try {
            const desde = new Date(); desde.setMonth(desde.getMonth() - MESES_EN_LA_HOJA);
            const m = (await traer(empId)).filter(x => !x.cerrada_en || new Date(x.cerrada_en) >= desde);
            if (!m.length) return [];
            await asegurarPlantilla();
            const { data: ev } = await sb.from('evaluations').select('category').eq('id', m[m.length - 1].evaluation_id).maybeSingle();
            const id = 'mejoras-5s', ultima = m.map(x => x.actualizado_en).sort().pop();
            return [{
                r: { id, evaluation_id: id, submitted_at: ultima },
                ev: { id, title: 'Plan de mejora de 5S', category: (ev && ev.category) || 'Diagnosis de 5s' },
                pie: `${m.filter(x => x.cerrada_en).length} de ${m.length} terminadas`,
                dibujar: (imagen) => hojasDelPlan([...m.filter(x => !x.cerrada_en), ...m.filter(x => x.cerrada_en).reverse()], String(empId), imagen)
            }];
        } catch (e) { console.warn('Mejoras de 5S:', e.message || e); return []; }
    };
    const hojasDelPlan = async (mejoras, empId, imagen) => {
        const fotos = new Map(await Promise.all(mejoras.map(async m => [m, await Promise.all([m.foto_antes, m.foto_despues].map(u => u ? imagen(u) : null))])));
        const E = 2.7, ANCHO = 620, ALTO = 802, M = 32, UTIL = ANCHO - M * 2, ALTO_FILA = 118, FONDO = ALTO - 40, FOTO = 118;
        const emp = ficha(empId) || {}, lienzos = [];
        let c, y;
        // El texto se parte y se encoge hasta caber en su caja.
        const texto = (t, x, z, w, h, { px = 10.5, b, color = '#111', medio } = {}) => {
            let l;
            for (;; px -= 0.5) {
                c.font = `${b ? 'bold ' : ''}${px}px Helvetica, Arial, sans-serif`;
                l = String(t ?? '').split('\n').flatMap(p => { const o = []; let r = ''; p.split(/\s+/).filter(Boolean).forEach(q => { const j = r ? `${r} ${q}` : q; if (r && c.measureText(j).width > w) { o.push(r); r = q; } else r = j; }); return o.concat(r || []); });
                if (px <= 6 || (l.length * px * 1.25 <= h && l.every(q => c.measureText(q).width <= w))) break;
            }
            c.fillStyle = color;
            const y0 = z + (medio ? (h - l.length * px * 1.25) / 2 : 0);
            l.forEach((q, i) => c.fillText(q, x, y0 + px * 1.25 * i + px));
        };
        const nueva = () => {
            const l = document.createElement('canvas');
            l.width = Math.round(ANCHO * E); l.height = Math.round(ALTO * E);
            c = l.getContext('2d'); c.scale(E, E);
            c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO);
            lienzos.push(l);
            texto('Plan de mejora de 5S', M, M, 360, 24, { px: 19, b: 1 });
            texto(`${mejoras.filter(m => m.cerrada_en).length} de ${mejoras.length} terminadas`, ANCHO - M - 150, M + 5, 150, 16, { px: 13, b: 1, color: VERDE });
            texto(`${emp.name || nombre(empId)} · No. ${empId}${emp.puesto ? ` · ${emp.puesto}` : ''}${emp.dept ? ` · ${emp.dept}` : ''}`, M, M + 28, UTIL, 14, { px: 10.5, color: '#555' });
            y = M + 52;
            c.fillStyle = '#eef2f7'; c.fillRect(M, y, UTIL, 18);
            [['Antes', M + 4], ['Después', M + FOTO + 4], ['Mejora', M + FOTO * 2 + 8]].forEach(([t, x]) => texto(t, x, y + 3, 150, 14, { px: 10, b: 1, color: '#333' }));
            y += 18;
        };
        const poner = (g, x, vacio) => {
            const w = FOTO - 8, h = ALTO_FILA - 10;
            c.fillStyle = '#f3f4f6'; c.fillRect(x + 4, y + 5, w, h);
            if (!g) { c.textAlign = 'center'; texto(vacio, x + 4 + w / 2, y + 5, w - 10, h, { px: 9.5, color: '#888', medio: 1 }); c.textAlign = 'left'; return; }
            const e = Math.min(w / g.naturalWidth, h / g.naturalHeight), a = g.naturalWidth * e, b = g.naturalHeight * e;
            c.drawImage(g, x + 4 + (w - a) / 2, y + 5 + (h - b) / 2, a, b);
        };
        nueva();
        mejoras.forEach(m => {
            if (y + ALTO_FILA > FONDO) nueva();
            const [antes, despues] = fotos.get(m), x = M + FOTO * 2 + 8, w = UTIL - FOTO * 2 - 12, [estado, color] = estadoDe(m);
            poner(antes, M, 'Sin foto'); poner(despues, M + FOTO, 'Pendiente');
            texto(m.punto, x, y + 5, w, 27, { px: 11, b: 1 });
            texto([m.hallazgo, m.area].filter(Boolean).join(' · '), x, y + 33, w, 23, { px: 9.5, color: '#555' });
            texto(m.accion || 'Sin plan todavía', x, y + 57, w, 27, { px: 10.5 });
            texto(m.accion ? `Responsable: ${nombre(m.responsable_id)}` : '', x, y + 85, w, 12, { px: 9.5, color: '#333' });
            texto(`${estado} · detectado el ${dia(m.detectado_en)}${repetida(m) ? ` · ${repetida(m).toLowerCase()}` : ''}`, x, y + 98, w, 13, { px: 9.5, b: 1, color });
            y += ALTO_FILA;
            c.strokeStyle = '#d1d5db'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(M, y); c.lineTo(ANCHO - M, y); c.stroke();
        });
        return Promise.all(lienzos.map((l, n) => {
            c = l.getContext('2d');
            texto(`Panel de Mantenimiento · consultado el ${dia(new Date().toISOString())}`, M, ALTO - 28, 360, 12, { px: 9, color: '#555' });
            c.textAlign = 'right'; texto(`Hoja ${n + 1} de ${lienzos.length}`, ANCHO - M, ALTO - 28, 100, 12, { px: 9, color: '#555' });
            return new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.92));
        }));
    };
})();
