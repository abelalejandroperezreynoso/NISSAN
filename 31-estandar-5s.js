// 31-estandar-5s.js — El «Estándar de Referencia de 5S» (Anexo 6 del PAI-038): por
// zona, la foto de la condición ideal, sus puntos clave y quién responde por ella en
// cada grupo. Con las mejoras (`30-mejoras-5s.js`) es el punto 12 de la auditoría.
//
//   - **Cuelga del área y no de quien lo hizo** (`area_id`): la gente cambia de área
//     seguido, y el estándar se queda para quien llegue. Es pendiente de quien
//     contesta la evaluación de 5S mientras su área no tenga ninguno.
//   - De cada responsable se guarda el área que tenía al ponerlo: si ya no es la suya
//     (o se dio de baja), se pide actualizar los responsables.
//   - No es periódico. Se actualiza cuando algo cambia, y **al año sin tocarse** se pide
//     confirmar que sigue igual (`revisado_en`). Lo actualiza el supervisor o staff de
//     esa área.
//   - **Cada quien firma con su PIN**, en el teléfono de quien lo hizo o en el suyo:
//     los otros grupos están en otro turno, así que les sale como pendiente
//     (`estandares5SPendientes`, la misma cuenta para el badge y el panel).
//   - **Cambiar la zona, la foto o los puntos borra las firmas**: se firmó otra cosa.
//   - La hoja se dibuja al verla; en la carpeta sale a quien la hizo y a quien firma.
(() => {
    const { esc, el, usuario, ficha, asegurarPlantilla, hoy, montar, visible, PALOMITA, opcionesDeGente } = window.piezas5S;
    const ROLES = [['supervisor', 'Supervisor'], ['tecnico', 'Técnico / Operador']], GRUPOS = ['A', 'B', 'C'];
    const CAMPOS = '*, area:areas(nombre), personas:estandares_5s_personas(*)';
    const conNombre = (d) => ({ ...d, nombre: [d.area && d.area.nombre, d.zona].filter(Boolean).join(' · ') || 'Sin área' });
    const areaDe = (id) => (ficha(id) || {}).area_id || null;
    const activa = (id) => { const f = ficha(id); return !!f && window.empleadoActivo(f); };
    const lineas = (t) => String(t || '').split('\n').map(x => x.replace(/^[\s•*-]+/, '').trim()).filter(Boolean);
    const quien = (d, rol, grupo) => d.personas.find(p => p.rol === rol && p.grupo === grupo);
    const mio = (d) => String(d.employee_id) === String((usuario() || {}).id);
    const firmadas = (d) => `${d.personas.filter(p => p.firma).length} de ${d.personas.length} firmas`;
    const contar = ({ data, error }) => { if (error) throw error; if (!data || !data.length) throw new Error('la base no lo guardó (sin permiso, o ya cambió).'); return data; };
    const uno = async (id) => {
        const { data, error } = await sb.from('estandares_5s').select(CAMPOS).eq('id', id).maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('ese estándar ya no existe.');
        return conNombre(data);
    };
    // Sigue en el área que tenía cuando lo pusieron de responsable.
    const sigue = (p) => activa(p.employee_id) && (!p.area_id || areaDe(p.employee_id) === p.area_id);
    const seFueron = (d) => d.personas.filter(p => ficha(p.employee_id) && !sigue(p));
    const responde = (d, empId, rol) => d.personas.some(p => String(p.employee_id) === String(empId) && (!rol || p.rol === rol) && sigue(p));
    const deSuArea = (d, empId) => !!d.area_id && d.area_id === areaDe(empId);
    // Los de su área y aquellos donde responde. El de un área que ya dejó, no.
    const suyo = (d, empId) => deSuArea(d, empId) || responde(d, empId) || (!areaDe(empId) && String(d.employee_id) === String(empId));
    const suyosDe = async (empId) => {
        const area = areaDe(empId);
        const { data, error } = await sb.from('estandares_5s').select(CAMPOS).or(`employee_id.eq.${empId}${area ? `,area_id.eq.${area}` : ''}`).order('zona');
        if (error) throw error;
        const donde = await sb.from('estandares_5s_personas').select('estandar_id').eq('employee_id', String(empId));
        if (donde.error) throw donde.error;
        const faltan = [...new Set(donde.data.map(x => x.estandar_id))].filter(id => !data.some(d => d.id === id));
        if (faltan.length) {
            const otros = await sb.from('estandares_5s').select(CAMPOS).in('id', faltan).order('zona');
            if (otros.error) throw otros.error;
            data.push(...otros.data);
        }
        return data.map(conNombre).filter(d => suyo(d, empId));
    };
    // Quien lo puede actualizar: el supervisor o staff del área.
    const loLleva = (d, empId) => responde(d, empId, 'supervisor') || (!areaDe(empId) && mio(d))
        || (deSuArea(d, empId) && /^(supervisor|staff)$/i.test(String((ficha(empId) || {}).puesto || '').trim()));
    // A quién se le pide revisarlo: a quien lo hizo, si sigue; si no, a sus
    // supervisores; y si tampoco, a cualquiera del área que lo lleve.
    const leToca = (d, empId) => activa(d.employee_id) && loLleva(d, d.employee_id) ? String(d.employee_id) === String(empId)
        : d.personas.some(p => p.rol === 'supervisor' && sigue(p)) ? responde(d, empId, 'supervisor') : loLleva(d, empId);
    const tocaRevisar = (d) => { const u = [d.elaborado_en, d.revisado_en || ''].sort().pop(); return `${Number(u.slice(0, 4)) + 1}${u.slice(4)}` <= hoy(); };

    // Lo que le falta: hacerlo, firmarlo o, al año, revisarlo. `evals` son las activas.
    window.estandares5SPendientes = async (empId, evals) => {
        try {
            await asegurarPlantilla();
            const yo = ficha(empId), l = await suyosDe(empId), salida = [];
            const evalua = yo && (evals || []).some(ev => window.esEvaluacionDe5S(ev) && window.leTocaEstaEncuesta(ev, yo, window.tieneEquipoDirecto(empId)));
            if (evalua && !l.length) salida.push({ paso: 'hacer', area: areaDe(empId) ? yo.area : '' });
            l.forEach(d => {
                if (d.personas.some(p => String(p.employee_id) === String(empId) && !p.firma && sigue(p))) salida.push({ paso: 'firmar', d });
                else if (leToca(d, empId) && (seFueron(d).length || tocaRevisar(d))) salida.push({ paso: 'revisar', d });
            });
            return salida;
        } catch (e) { console.warn('Estándar de 5S:', e.message || e); return []; }
    };
    const porQueRevisar = (d) => { const f = seFueron(d); return f.length ? `${f.map(p => p.nombre).join(', ')} ya no ${f.length === 1 ? 'está' : 'están'} en esta área. Actualiza los responsables.` : ''; };
    window.tarjetaDeEstandar5S = ({ paso, d, area }) => {
        const [titulo, chapa, detalle, boton, accion] = paso === 'hacer' ? ['Haz tu estándar de 5S', 'Estándar de 5S', `${area ? `Área: ${area}. ` : ''}La foto de cómo debe verse, sus puntos clave y sus responsables. Con uno que lo haga basta.`, 'Hacer', 'window.editarEstandar5S()']
            : paso === 'revisar' ? [d.nombre, 'Revisar estándar de 5S', porQueRevisar(d) || 'Ya pasó un año. Confirma que tu área sigue igual o actualízalo.', 'Revisar', `window.abrirEstandar5S(${Number(d.id)})`]
            : [d.nombre, 'Estándar de 5S por firmar', `Lo hizo ${(ficha(d.employee_id) || {}).name || 'tu compañero'}`, 'Ver y firmar', `window.abrirEstandar5S(${Number(d.id)})`];
        return `
        <div class="incident-card" style="border-left: 5px solid #0f766e;">
            <div class="card-header" style="align-items: flex-start;">
                <div class="card-info" onclick="${accion}" style="cursor:pointer; flex:1;">
                    <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${esc(titulo)}</h3>
                    <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;"><span class="badge-type" style="background-color:#0f766e">${chapa}</span></div>
                    <div style="font-size:0.85rem; color:#475569; line-height:1.4;">${esc(detalle)}</div>
                </div>
                <div class="card-actions" style="align-self: center;"><button class="btn-firmar" onclick="${accion}" style="color:white; background:#0f766e; border:none;">${boton}</button></div>
            </div>
        </div>`;
    };

    // ---------- La hoja, igual que el Anexo 6 ----------
    const imagen = (url) => new Promise(ok => { if (!url) { ok(null); return; } const i = new Image(); if (!url.startsWith('blob:')) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
    window.hojaDeEstandar5S = async (d, traer = imagen) => {
        const foto = await traer(d.foto), E = 2.6, ANCHO = 620, ALTO = 802, X = 22, W = ANCHO - X * 2, MEDIO = 170, GRUPO = 62;
        const l = document.createElement('canvas');
        l.width = Math.round(ANCHO * E); l.height = Math.round(ALTO * E);
        const c = l.getContext('2d');
        c.scale(E, E);
        c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO);
        const letra = (px, b) => { c.font = `${b ? 'bold ' : ''}${px}px Calibri, Carlito, Helvetica, Arial, sans-serif`; };
        const partir = (t, w) => { const o = []; let r = ''; String(t).split(/\s+/).filter(Boolean).forEach(q => { const j = r ? `${r} ${q}` : q; if (r && c.measureText(j).width > w) { o.push(r); r = q; } else r = j; }); return o.concat(r || []); };
        const texto = (t, x, y, w, h, { px = 13, b, a = 'left', color = '#222' } = {}) => {
            let r;
            for (;; px -= 0.5) { letra(px, b); r = String(t ?? '').split('\n').flatMap(p => partir(p, w - 10)); if (px <= 6 || (r.length * px * 1.2 <= h && r.every(q => c.measureText(q).width <= w - 8))) break; }
            c.fillStyle = color; c.textAlign = a;
            r.forEach((q, i) => c.fillText(q, a === 'center' ? x + w / 2 : x + 7, y + h / 2 - r.length * px * 0.6 + px * 1.2 * i + px * 0.95));
            c.textAlign = 'left';
        };
        const caja = (x, y, w, h) => { c.strokeStyle = '#555'; c.lineWidth = 0.8; c.strokeRect(x, y, w, h); };
        const celda = (x, y, w, h, t, o) => { caja(x, y, w, h); if (t) texto(t, x, y, w, h, o); };
        const subrayado = (t, x, y) => { letra(13); c.fillStyle = '#222'; c.fillText(t, x, y); c.fillRect(x, y + 2, c.measureText(t).width, 0.8); };

        let y = 22;
        c.fillStyle = '#2f5fa8'; c.fillRect(X, y, W, 36);
        texto('Estándar de Referencia de 5S', X, y, W, 36, { px: 19, b: 1, a: 'center', color: '#fff' });
        y += 36;
        const enLetra = (t) => { const f = window.fechaDeRegistro(t), mes = f.toLocaleDateString('es-MX', { month: 'long' }); return `${String(f.getDate()).padStart(2, '0')}-${mes[0].toUpperCase()}${mes.slice(1)}-${f.getFullYear()}`; };
        [['Estación / Zona / Área', d.nombre, 26, 14], ['Fecha de elaboración', `${enLetra(d.elaborado_en)}${d.revisado_en ? `   ·   Revisado: ${enLetra(d.revisado_en)}` : ''}`, 24, 13]].forEach(([t, v, h, px]) => {
            celda(X, y, MEDIO, h, t, { b: 1, a: 'center', px }); celda(X + MEDIO, y, W - MEDIO, h, v);
            y += h;
        });
        // Los renglones son más altos que en papel: llevan el sello con QR.
        const R = 42;
        ROLES.forEach(([rol, nombre]) => {
            celda(X, y, MEDIO, R * 3, `${nombre}\n(nombre y firma)`, { b: 1, a: 'center' });
            GRUPOS.forEach(g => {
                const p = quien(d, rol, g), x = X + MEDIO + GRUPO + 14;
                celda(X + MEDIO, y, GRUPO + 14, R, `Grupo ${g}`, { a: 'center' });
                caja(x, y, X + W - x, R);
                if (p) {
                    texto(p.nombre, x, y, 180, R, { px: 13 });
                    if (p.firma) {
                        window.dibujarQrDeFirma(c, x + 184, y + 1, R - 2, p.employee_id || p.firma.por, p.firma.codigo);
                        texto(`No. ${p.firma.por}\n${new Date(p.firma.en).toLocaleDateString('es-MX')}\n${p.firma.codigo}`, x + 184 + R, y, X + W - x - 184 - R, R, { px: 10 });
                    } else texto('Sin firmar', x + 184, y, 130, R, { px: 10.5, color: '#b91c1c' });
                }
                y += R;
            });
        });
        // La foto se queda con lo que dejen los puntos clave.
        letra(13);
        const puntos = lineas(d.puntos).flatMap(t => partir(t, W - 50).map((r, i) => [i === 0, r])), px = puntos.length > 9 ? 13 * 9 / puntos.length : 13;
        const altoPuntos = Math.max(96, 46 + puntos.length * px * 1.35), pie = ALTO - 22, altoFoto = pie - altoPuntos - y;
        caja(X, y, W, altoFoto);
        subrayado('Imagen / Foto de la condición ideal:', X + 9, y + 18);
        if (foto) {
            const w = W - 40, h = altoFoto - 40, e = Math.min(w / foto.naturalWidth, h / foto.naturalHeight), a = foto.naturalWidth * e, b = foto.naturalHeight * e;
            c.drawImage(foto, X + 20 + (w - a) / 2, y + 28 + (h - b) / 2, a, b);
        }
        y += altoFoto;
        caja(X, y, W, altoPuntos);
        subrayado('Puntos clave:', X + 9, y + 18);
        letra(px); c.fillStyle = '#222';
        puntos.forEach(([primera, t], i) => { const z = y + 38 + i * px * 1.35; if (primera) c.fillText('•', X + 10, z); c.fillText(t, X + 32, z); });
        return new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.92));
    };

    // ---------- Los míos ----------
    window.abrirEstandares5S = async () => {
        montar('modal-estandares-5s', 1000001, 'Estándar de 5S', `<button type="button" onclick="window.editarEstandar5S()" class="ios-boton-icono" title="Nuevo estándar" aria-label="Nuevo estándar"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"></path></svg></button>`, "document.getElementById('modal-estandares-5s').style.display='none'");
        el('cuerpo-modal-estandares-5s').innerHTML = '<div class="persona-vacio">Cargando…</div>';
        el('modal-estandares-5s').style.display = 'flex';
        try { await asegurarPlantilla(); await pintarMios(); } catch (e) {
            console.error('Estándar de 5S:', e);
            el('cuerpo-modal-estandares-5s').innerHTML = '<div class="persona-vacio">No se pudieron cargar. Revisa tu conexión y vuelve a intentarlo.</div>';
        }
    };
    const pintarMios = async () => {
        const l = await suyosDe(usuario().id);
        el('sub-modal-estandares-5s').innerText = l.length === 1 ? '1 zona' : `${l.length} zonas`;
        el('cuerpo-modal-estandares-5s').innerHTML = l.length ? `<div class="lista-ios">${l.map(d => `<button type="button" class="fila-ios" onclick="window.abrirEstandar5S(${Number(d.id)})">
            <img class="estandar-mini" src="${esc(d.foto)}" alt="">
            <span class="fila-ios-texto"><span class="fila-ios-titulo mejora-punto">${esc(d.nombre)}</span><span class="fila-ios-detalle">${firmadas(d)}</span></span>
            <span class="fila-ios-chevron" aria-hidden="true">›</span></button>`).join('')}</div>`
            : '<div class="persona-vacio">Tu área todavía no tiene ninguno. Agrégalo con el «+».</div>';
    };

    // ---------- Ver y firmar ----------
    let viendo = null;   // { d, url, ocupado }
    window.abrirEstandar5S = async (id) => {
        if (!usuario()) return;
        try {
            await asegurarPlantilla();
            const d = await uno(id), url = URL.createObjectURL(await window.hojaDeEstandar5S(d));
            if (viendo) URL.revokeObjectURL(viendo.url);
            viendo = { d, url, ocupado: false };
            montar('modal-estandar-5s', 1000002, '<span id="titulo-estandar-5s"></span>', `
                <button id="btn-borrar-estandar" type="button" onclick="window.borrarEstandar5S()" class="ios-boton-icono" style="color:#dc2626;" title="Eliminar" aria-label="Eliminar"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"></path></svg></button>`, 'window.cerrarEstandar5S()');
            const lleva = loLleva(d, usuario().id), yo = String(usuario().id);
            el('btn-borrar-estandar').hidden = !mio(d);
            el('titulo-estandar-5s').innerText = d.nombre;
            el('sub-modal-estandar-5s').innerText = firmadas(d);
            el('cuerpo-modal-estandar-5s').innerHTML = `
                <button type="button" class="observacion-miniatura" onclick="window.abrirVisorImagenes([this.firstElementChild.src])" aria-label="Ver la hoja en grande"><img src="${url}" alt="Estándar de referencia de 5S"></button>
                <div class="lista-ios">${ROLES.flatMap(([rol, t]) => GRUPOS.map(g => quien(d, rol, g)).filter(Boolean).map(p => `
                    <div class="fila-ios"><span class="fila-ios-texto"><span class="fila-ios-titulo mejora-punto">${esc(p.nombre)}</span><span class="fila-ios-detalle">${t.split(' ')[0]} · Grupo ${p.grupo}</span></span>
                    ${p.firma ? '<span class="estandar-firmado">Firmado</span>' : lleva || String(p.employee_id) === yo ? `<button type="button" class="estandar-firmar" onclick="window.firmarEstandar5S('${rol}', '${p.grupo}')">Firmar</button>` : '<span class="fila-ios-detalle">Sin firmar</span>'}</div>`)).join('')}</div>
                <div class="observacion-nota">Cada quien firma con su PIN: aquí mismo, o desde sus pendientes.</div>
                ${lleva && porQueRevisar(d) ? `<div class="riesgo-aviso">${esc(porQueRevisar(d))}</div>` : ''}
                ${lleva ? `${tocaRevisar(d) ? '<div class="riesgo-aviso">Ya pasó un año. Si tu área sigue igual, confírmalo; si cambió, actualízalo.</div><button type="button" id="btn-sigue-igual" class="eval-accion-secundaria" onclick="window.confirmarEstandar5S()">Sigue igual</button>' : ''}
                <button type="button" class="eval-accion-secundaria" onclick="window.editarEstandar5S(true)">Actualizar estándar</button>
                <div class="observacion-nota">Cuando cambie el acomodo del área, los puntos clave o un responsable.</div>` : ''}`;
            el('modal-estandar-5s').style.display = 'flex';
        } catch (e) { alert('No se pudo abrir: ' + (e.message || e)); }
    };
    window.cerrarEstandar5S = () => {
        if (!viendo || viendo.ocupado) return;
        URL.revokeObjectURL(viendo.url);
        viendo = null;
        el('modal-estandar-5s').style.display = 'none';
    };
    const refrescar = () => {
        if (visible('modal-estandares-5s')) pintarMios().catch(e => console.error('Estándar de 5S:', e));
        if (visible('modal-pendientes') && window.mostrandoPendientes) window.cargarVistaPendientes();
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.calcularPendientesBatch([usuario().id]);
    };
    window.firmarEstandar5S = async (rol, grupo) => {
        const a = viendo, p = a && quien(a.d, rol, grupo);
        if (!p || a.ocupado) return;
        a.ocupado = true;
        let bien = false;
        try {
            const firma = await window.pedirFirma({ id: p.employee_id, nombre: p.nombre, evaluacion: null });
            if (!firma) return;
            el('sub-modal-estandar-5s').innerText = 'Guardando la firma…';
            // Si lo cambiaron mientras se veía, esa firma no es de lo que hay ahora.
            if ((await uno(a.d.id)).actualizado_en !== a.d.actualizado_en) throw new Error('lo acaban de cambiar. Revísalo y vuelve a firmar.');
            contar(await sb.from('estandares_5s_personas').update({ firma }).eq('estandar_id', a.d.id).eq('employee_id', p.employee_id).is('firma', null).select('grupo'));
            bien = true;
        } catch (e) { alert('No se pudo firmar: ' + (e.message || e)); } finally { a.ocupado = false; if (!bien) el('sub-modal-estandar-5s').innerText = firmadas(a.d); }
        if (!bien) return;
        window.abrirEstandar5S(a.d.id);
        refrescar();
    };
    window.confirmarEstandar5S = async () => {
        const a = viendo;
        if (!a || a.ocupado) return;
        a.ocupado = true;
        el('btn-sigue-igual').disabled = true;
        let bien = false;
        try { contar(await sb.from('estandares_5s').update({ revisado_en: hoy() }).eq('id', a.d.id).eq('actualizado_en', a.d.actualizado_en).select('id')); bien = true; } catch (e) { alert('No se pudo guardar: ' + (e.message || e)); } finally { a.ocupado = false; el('btn-sigue-igual').disabled = false; }
        if (!bien) return;
        window.abrirEstandar5S(a.d.id);
        refrescar();
    };
    window.borrarEstandar5S = async () => {
        const a = viendo;
        if (!a || a.ocupado || !confirm(`¿Eliminar el estándar de «${a.d.nombre}» con sus firmas? No se puede deshacer.`)) return;
        try { contar(await sb.from('estandares_5s').delete().eq('id', a.d.id).select('id')); } catch (e) { alert('No se pudo eliminar: ' + (e.message || e)); return; }
        window.cerrarEstandar5S();
        refrescar();
    };

    // ---------- Hacerlo ----------
    let haciendo = null;   // { d, foto: Blob, ocupado }
    window.editarEstandar5S = async (elQueSeVe) => {
        const u = usuario();
        if (!u) return;
        await asegurarPlantilla();
        const yo = ficha(u.id) || { id: u.id, name: u.name }, d = elQueSeVe && viendo ? viendo.d : { area_id: areaDe(u.id), employee_id: String(u.id), zona: '', puntos: '', personas: [{ rol: 'supervisor', grupo: 'A', employee_id: String(yo.id), nombre: yo.name }] };
        haciendo = { d, foto: null, ocupado: false };
        montar('modal-hacer-estandar', 1000003, 'Estándar de 5S', `<button id="btn-guardar-estandar" type="button" onclick="window.guardarEstandar5S()" class="ios-boton-icono" title="Guardar" aria-label="Guardar">${PALOMITA}</button>`, 'window.cerrarEdicionEstandar5S()');
        el('sub-modal-hacer-estandar').innerText = d.id ? 'Editar' : 'Nuevo';
        el('cuerpo-modal-hacer-estandar').innerHTML = `
            ${d.personas.some(p => p.firma) ? '<div class="riesgo-aviso">Si cambias la zona, la foto o los puntos clave, todos vuelven a firmar.</div>' : ''}
            <div class="hoja-grupo">
                <div class="form-group"><label>Área</label>${d.id ? `<div id="estandar-area" class="estandar-area">${esc((d.area && d.area.nombre) || 'Sin área')}</div>`
                    : `<button type="button" id="estandar-area" class="estandar-area" onclick="window.cambiarAreaDelEstandar5S()"></button>`}</div>
                <div class="form-group"><label>Estación o zona (opcional)<input type="text" id="estandar-zona" maxlength="60" placeholder="Ej. mesa de trabajo" value="${esc(d.zona)}"></label></div>
                <div class="form-group"><label for="estandar-foto">Foto de la condición ideal</label>
                    <img id="estandar-foto-vista" class="riesgo-foto" alt="Condición ideal" ${d.foto ? `src="${esc(d.foto)}"` : 'hidden'}>
                    <label for="estandar-foto" id="estandar-foto-boton" class="despliegue-foto-boton">${d.foto ? 'Cambiar foto' : 'Tomar foto'}</label>
                    <input type="file" id="estandar-foto" accept="image/*" style="display:none;" onchange="window.elegirFotoEstandar5S(this)"></div>
                <div class="form-group"><label>Puntos clave<textarea id="estandar-puntos" rows="5" maxlength="700" placeholder="Uno por renglón. Ej.&#10;No hay artículos innecesarios&#10;Sin partes en piso">${esc(d.puntos)}</textarea></label></div>
            </div>
            ${ROLES.map(([rol, t]) => `<div class="hoja-grupo-titulo">${rol === 'tecnico' ? 'Técnico responsable de la zona' : t}</div><div class="hoja-grupo">${GRUPOS.map(g => {
                const p = quien(d, rol, g);
                return `<div class="form-group"><label>Grupo ${g}<select data-rol="${rol}" data-grupo="${g}">${opcionesDeGente(u.id, p && p.employee_id, 'Sin asignar')}</select></label></div>`;
            }).join('')}</div>`).join('')}`;
        pintarArea();
        el('modal-hacer-estandar').style.display = 'flex';
        el('cuerpo-modal-hacer-estandar').scrollTop = 0;
    };
    // El área es la de uno. Cambiarla aquí es cambiarla en todos lados.
    const pintarArea = () => { if (haciendo && !haciendo.d.id) el('estandar-area').innerHTML = `<span>${esc(haciendo.d.area_id ? ficha(usuario().id).area : 'Elegir mi área')}</span><b>${haciendo.d.area_id ? 'Cambiar' : '›'}</b>`; };
    window.cambiarAreaDelEstandar5S = () => window.pedirAreaUsuario(() => { if (haciendo && !haciendo.d.id) { haciendo.d.area_id = areaDe(usuario().id); pintarArea(); } });
    window.cerrarEdicionEstandar5S = () => { if (haciendo && haciendo.ocupado) return; haciendo = null; el('modal-hacer-estandar').style.display = 'none'; };
    window.elegirFotoEstandar5S = async (campo) => {
        const archivo = campo.files && campo.files[0], a = haciendo;
        if (!archivo || !a) return;
        el('estandar-foto-boton').innerText = 'Preparando la foto…';
        try {
            const blob = await window.optimizarImagen(archivo, { maxLado: 1200, maxBytes: 300 * 1024 });
            if (a !== haciendo) return;
            a.foto = blob;
            el('estandar-foto-vista').src = URL.createObjectURL(blob);
            el('estandar-foto-vista').hidden = false;
        } catch (e) { alert('No se pudo usar la foto: ' + (e.message || e)); }
        if (a === haciendo) el('estandar-foto-boton').innerText = el('estandar-foto-vista').hidden ? 'Tomar foto' : 'Cambiar foto';
    };
    window.guardarEstandar5S = async () => {
        const a = haciendo;
        if (!a || a.ocupado) return;
        const { d } = a, zona = el('estandar-zona').value.trim(), puntos = lineas(el('estandar-puntos').value).join('\n');
        const personas = [...document.querySelectorAll('#modal-hacer-estandar select[data-rol]')].filter(s => s.value)
            .map(s => ({ area_id: areaDe(s.value), rol: s.dataset.rol, grupo: s.dataset.grupo, employee_id: s.value, nombre: (ficha(s.value) || {}).name || (quien(d, s.dataset.rol, s.dataset.grupo) || {}).nombre || `ID ${s.value}` }));
        const esSupervisor = /^supervisor$/i.test(String((ficha(d.employee_id) || {}).puesto || '').trim());
        const falta = !d.id && !d.area_id ? 'Elige tu área.' : !a.foto && !d.foto ? 'Toma la foto de la condición ideal.' : !puntos ? 'Escribe al menos un punto clave.'
            : !personas.some(p => p.rol === 'supervisor') ? 'Elige al supervisor de al menos un grupo.'
            : esSupervisor && !personas.some(p => p.rol === 'tecnico') ? 'Elige al técnico responsable de al menos un grupo.' : '';
        if (falta) { alert(falta); return; }
        a.ocupado = true;
        const b = el('btn-guardar-estandar'), sub = el('sub-modal-hacer-estandar'), antes = sub.innerText;
        b.disabled = true;
        window.ponerIndicadorDeActividad(b, true);
        sub.innerText = 'Guardando…';
        let id = null;
        try {
            const foto = a.foto ? await window.subirFotoEvaluacion(a.foto, `estandar-${d.employee_id}`) : d.foto;
            const otro = !d.id || zona !== d.zona || puntos !== d.puntos || foto !== d.foto;
            const fila = { zona, puntos, foto, actualizado_en: new Date().toISOString(), ...(d.id ? {} : { area_id: d.area_id }), ...(otro ? { elaborado_en: hoy(), ...(d.revisado_en ? { revisado_en: null } : {}) } : {}) };
            const guardado = contar(await (d.id ? sb.from('estandares_5s').update(fila).eq('id', d.id) : sb.from('estandares_5s').insert({ ...fila, employee_id: d.employee_id })).select('id'))[0].id;
            // Quien sigue de responsable conserva su firma aunque ya sea de otra área.
            const igual = (p) => { const x = d.id && !otro && quien(d, p.rol, p.grupo); return x && String(x.employee_id) === String(p.employee_id) ? x : null; };
            const nuevas = personas.filter(p => { const x = igual(p); return !x || (x.area_id || null) !== p.area_id; }).map(p => ({ ...p, estandar_id: guardado, firma: (igual(p) || {}).firma || null }));
            const fuera = d.id ? d.personas.filter(x => !personas.some(p => p.rol === x.rol && p.grupo === x.grupo)) : [];
            try {
                if (nuevas.length) contar(await sb.from('estandares_5s_personas').upsert(nuevas, { onConflict: 'estandar_id,rol,grupo' }).select('grupo'));
                for (const x of fuera) contar(await sb.from('estandares_5s_personas').delete().eq('estandar_id', guardado).eq('rol', x.rol).eq('grupo', x.grupo).select('grupo'));
            } catch (e) {
                // Uno nuevo sin su gente no se queda a medias.
                if (!d.id) await sb.from('estandares_5s').delete().eq('id', guardado);
                throw e;
            }
            id = guardado;
        } catch (e) { alert('No se pudo guardar: ' + (e.message || e)); } finally {
            a.ocupado = false; b.disabled = false; sub.innerText = antes;
            window.ponerIndicadorDeActividad(b, false);
        }
        if (!id) return;
        window.cerrarEdicionEstandar5S();
        refrescar();
        window.abrirEstandar5S(id);
    };

    // ---------- En la hoja de la encuesta y en la carpeta ----------
    window.bloqueDeEstandar5S = async (ev, imparte) => {
        const u = usuario();
        if (!u || !window.esEvaluacionDe5S(ev)) return '';
        try {
            await asegurarPlantilla();
            const { data, error } = await sb.from('estandares_5s').select('employee_id, zona, area_id, area:areas(nombre), personas:estandares_5s_personas(employee_id, rol, area_id)').order('zona').limit(1000);
            if (error) throw error;
            const todos = data.map(conNombre), padron = window.padronDeLaEncuesta(ev), suyos = todos.filter(d => suyo(d, u.id));
            let html = '';
            if (suyos.length || padron.some(e => String(e.id) === String(u.id))) html += `<div class="pase-tarjeta"><div class="pase-rotulo">Tu estándar de 5S</div>
                <div class="pase-nota">${suyos.length ? esc(suyos.map(d => d.nombre).join(' · ')) : 'Tu área todavía no tiene. Es la foto de cómo debe verse y quién la cuida.'}</div>
                <button type="button" class="eval-accion-secundaria" onclick="${suyos.length ? 'window.abrirEstandares5S()' : 'window.editarEstandar5S()'}">${suyos.length ? 'Ver mi estándar' : 'Hacer mi estándar'}</button></div>`;
            if (imparte && padron.length) {
                const con = (e) => todos.filter(d => suyo(d, e.id));
                const si = padron.filter(e => con(e).length).map(e => ({ ...e, puesto: con(e).map(d => d.nombre).join(' · ') })), no = padron.filter(e => !con(e).length).map(e => ({ ...e, puesto: `${e.puesto} · ${areaDe(e.id) ? e.area : 'Sin área'}` }));
                html += `<div class="pase-tarjeta"><div class="pase-rotulo">Estándar de 5S por persona</div><div class="pase-cifra"><span class="pase-cifra-numero">${si.length}</span><span class="pase-cifra-total">de ${padron.length} lo tienen</span></div>
                    ${window.listaDePaseDeLista('Lo tienen', si, 'asistio')}${window.listaDePaseDeLista('Falta', no, 'falto')}</div>`;
            }
            return html;
        } catch (e) { console.warn('Estándar de 5S:', e.message || e); return ''; }
    };
    window.documentosDeEstandares5S = async (empId) => {
        try {
            await asegurarPlantilla();
            const suyos = await suyosDe(empId);
            return suyos.map(d => {
                const id = `estandar-5s-${d.id}`;
                return { r: { id, evaluation_id: id, submitted_at: `${d.elaborado_en}T12:00:00` }, ev: { id, title: `Estándar de 5S: ${d.nombre}`, category: 'Diagnosis de 5s' }, pie: firmadas(d),
                    dibujar: async (traer) => [await window.hojaDeEstandar5S(d, traer)] };
            });
        } catch (e) { console.warn('Estándar de 5S:', e.message || e); return []; }
    };
})();
