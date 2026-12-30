// La observación de la operación (punto 10 de la auditoría de las 5 Reglas). Se
// llena aquí el «Formato Observación de Trabajo», que se dibuja igual que el de
// papel; hasta diciembre de 2026 se mandaba su foto. Cada «Requiere mejorar» pasa a
// la evaluación de riesgos (`sql/riesgos-de-observacion.sql`).
//
//     window.pideFormatoDeObservacion(pregunta)
//     window.abrirObservacion(idPregunta)          // el formulario
//     window.observacionesListas                   // { idPregunta: hoja }, lo que recoge el envío
//     await window.lienzoDeObservacion(hoja, k)    // el formato, en un <canvas>
//     await window.observacionesPorFirmar(empId)   // las que esperan al SSV
//
// La respuesta lleva **la imagen de la hoja** en su pregunta, como si fuera la foto
// —así todas las pantallas la enseñan sin saber nada—, y los datos aparte, bajo
// `__observacion`. Cuando el SSV firma se cambian los dos.
(function () {
    window.LLAVE_OBSERVACION = '__observacion';
    window.observacionesListas = {};

    const el = (id) => document.getElementById(id);
    const esc = (t) => window.sanitizeForHTML(String(t ?? ''));
    const hoy = () => window.diaLocal(new Date());
    const plano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const ficha = (id) => (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(id));
    const usuario = () => { try { return JSON.parse(localStorage.getItem('usuarioLogueado')); } catch (e) { return null; } };
    const dia = (f) => String(f || '').split('-').reverse().join('/');
    const MAX_TECNICOS = 10;
    const SOLITARIO = 'Trabajo en solitario', PRIMERA = 'Primera observación en la aplicación';

    window.pideFormatoDeObservacion = (q) => window.esPreguntaDeFoto(q) && /hoja de observacion/.test(plano(q.question_text));

    const REVISA = ['Habilidad/Experiencia', 'Certificación necesaria', 'Solicitud, notificación necesaria', 'Incidente pasado/RIPERO', 'Documentación necesaria', 'Otros'];
    const LEJANA = [
        ['Ambiente de trabajo', '5S en área de trabajo, seguridad de pasillos de circulación (peatonal/montacargas), colocación de materiales y productos en el entorno, intensidad iluminación, temperatura'],
        ['Seguridad en Área de Trabajo', 'Quedar atrapado, prensado, caer, caída de objetos, cortarse, interferencia con los alrededores del área de trabajo (arriba, abajo, cerca), delimitación del área de trabajo, protección contra incendios'],
        ['Apagar Fuente de Energía', 'Bloqueo (aplicar LOTO), liberación de presión residual, posición de bloqueos, dispositivos de seguridad no desactivados durante la prueba/ajuste, estar listo para presionar Paro de Emergencia'],
        ['Acciones del Líder de Trabajo', 'Posición de pie del líder del trabajo, instrucciones de trabajo en el momento adecuado y uso de señales.'],
        ['Roles de trabajo / Comportamientos', 'Asignación de trabajo, aprovechar tiempo de intervención (espera, trabajo repetitivo, sin sentido), llamar la atención entre los trabajadores, repetir las instrucciones del líder del trabajo']
    ];
    const CERCANA = [
        ['Equipo de Protección Personal', 'EPP adecuado para la actividad, Uso Correcto de EPP, ropa adecuada, EPP en buen estado'],
        ['Implementación de KY y Contramedidas', 'Se realizó KY y se aplicaron contramedidas, contenido de KY, expresiones concretas, implementación del "Punto de Cambio", Aplicar KY de Paso (detener la actividad en cada paso y realizar KY)'],
        ['Posturas para realizar el trabajo', 'Ninguna postura de trabajo irrazonable, mano sin utilizar, distancia entre la persona y los riesgos/peligros'],
        ['Procedimiento de Trabajo', 'Procedimientos razonables (seguros y efectivos), observar acorde al procedimiento descrito en HOE y Manual, KY planificados'],
        ['Uso de Herramientas/Equipos Auxiliares', 'Uso correcto y adecuado de herramientas y equipos auxiliares, posturas correctas durante el uso'],
        ['Supervisión del Trabajo', 'Instrucciones de trabajo precisas, específicas y concretas, Llamar la atención a compañeros del grupo de trabajo en cada punto/momento clave'],
        ['Confirmación del Trabajo', 'Líder de Trabajo confirma puntos clave durante la intervención de los miembros del Grupo de Trabajo, Validación de funcionamiento una vez concluida la actividad, Confirmación de limpieza del lugar de trabajo, Confirmación de la calidad del Producto']
    ];
    const RESUMEN = [['kaizen', 'Propuesta de Kaizen del Observador'], ['comLider', 'Comentarios de Líder de Trabajo'], ['comTecnicos', 'Comentarios de los Técnicos'], ['kaizenFinal', 'Propuesta de Kaizen basada en discusión']];

    // ---------- La hoja, celda por celda ----------
    // Las columnas B a AM miden lo mismo y los altos son los del Excel de planta.
    const U = 33, ALTOS = { 4: 15, 14: 15, 19: 37.25, 20: 37.25, 28: 16.5, 31: 26.15, 32: 26.15, 48: 14.15, 55: 15, 57: 27, 58: 27, 59: 27 };
    const altoDe = (r) => (ALTOS[r] || (r >= 17 && r <= 42 && r !== 27 ? 24 : 18)) * 4 / 3;
    const MARGEN = 38;
    const Y = { 2: MARGEN };
    for (let r = 2; r <= 59; r++) Y[r + 1] = Y[r] + altoDe(r);
    const ANCHO = MARGEN * 2 + U * 38, ALTO = Y[60] + MARGEN;
    const columna = (l) => [...l].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0);
    const cajaDe = (ref) => {
        const [a, b = a] = ref.split(':'), [, c1, r1] = a.match(/([A-Z]+)(\d+)/), [, c2, r2] = b.match(/([A-Z]+)(\d+)/);
        return { x: MARGEN + (columna(c1) - 2) * U, y: Y[r1], w: (columna(c2) - columna(c1) + 1) * U, h: Y[+r2 + 1] - Y[r1] };
    };
    const AZUL = '#DAE3F3';
    window.lienzoDeObservacion = async (d, k = 1.5) => {
        const l = document.createElement('canvas'), tecnicos = d.tecnicos || [], apretados = tecnicos.length > 4;
        // Con más de cuatro técnicos el renglón de las firmas crece: van de dos en dos.
        const extra = apretados ? Math.max(0, Math.ceil(tecnicos.length / 2) * 60 - cajaDe('R57:Y59').h) : 0;
        const caja = (ref) => { const x = cajaDe(ref); return /59$/.test(ref) ? { ...x, h: x.h + extra } : x; };
        l.width = Math.round(ANCHO * k); l.height = Math.round((ALTO + extra) * k);
        const c = l.getContext('2d');
        c.scale(k, k);
        c.fillStyle = '#fff'; c.fillRect(0, 0, ANCHO, ALTO + extra);
        const letra = (px, negrita) => { c.font = `${negrita ? 'bold ' : ''}${px}px Arial, Helvetica, sans-serif`; };
        // El texto se parte en renglones y, si no cabe, encoge. `tramos` es
        // [[texto, negrita, proporción], …]: en los puntos el nombre va más grande.
        const escribir = (tramos, { x, y, w, h }, { px = 14.7, hor = 'center', ver = 'center', color = '#000' } = {}) => {
            const ancho = w - 8, alto = h - 4;
            let renglones, talla = px, total;
            for (;; talla -= 0.5) {
                renglones = [[]];
                let usado = 0;
                tramos.forEach(([t, negrita, parte = 1]) => String(t || '').split('\n').forEach((trozo, n) => {
                    if (n) { renglones.push([]); usado = 0; }
                    letra(talla * parte, negrita);
                    trozo.split(/\s+/).filter(Boolean).forEach(p => {
                        // Una palabra más ancha que la celda se parte.
                        const partes = [];
                        let resto = p;
                        while (c.measureText(resto).width > ancho && resto.length > 1) {
                            let m = resto.length - 1;
                            while (m > 1 && c.measureText(resto.slice(0, m)).width > ancho) m--;
                            partes.push(resto.slice(0, m)); resto = resto.slice(m);
                        }
                        [...partes, resto].forEach(q => {
                            const mide = c.measureText(q + ' ').width;
                            if (usado && usado + c.measureText(q).width > ancho) { renglones.push([]); usado = 0; }
                            renglones[renglones.length - 1].push({ t: q, negrita, px: talla * parte, x: usado, mide: c.measureText(q).width });
                            usado += mide;
                        });
                    });
                }));
                total = renglones.reduce((s, r) => s + Math.max(talla * 0.8, ...r.map(p => p.px)) * 1.14, 0);
                if (total <= alto || talla <= 5) break;
            }
            let yy = y + 2 + (ver === 'center' ? Math.max(0, (alto - total) / 2) : 0);
            c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
            renglones.forEach(r => {
                const mayor = Math.max(talla * 0.8, ...r.map(p => p.px)), fin = r.length ? r[r.length - 1].x + r[r.length - 1].mide : 0;
                const x0 = x + 4 + (hor === 'center' ? (ancho - fin) / 2 : 0);
                r.forEach(p => { letra(p.px, p.negrita); c.fillText(p.t, x0 + p.x, yy + mayor * 0.92); });
                yy += mayor * 1.14;
            });
        };
        const celda = (ref, texto, { fondo, grueso, punteada, ...o } = {}) => {
            const b = caja(ref);
            if (fondo) { c.fillStyle = AZUL; c.fillRect(b.x, b.y, b.w, b.h); }
            c.strokeStyle = '#000'; c.lineWidth = grueso ? 1.8 : 1;
            c.strokeRect(b.x, b.y, b.w, b.h);
            if (texto) escribir(Array.isArray(texto) ? texto : [[texto, o.negrita]], b, o);
            return b;
        };
        const titulo = (ref, t) => celda(ref, t, { fondo: true, negrita: true, px: 16, grueso: true });
        const cabeza = (ref, t, px) => celda(ref, t, { fondo: true, px });
        const paloma = (x, y, s) => {
            c.save(); c.strokeStyle = '#1e3a8a'; c.lineWidth = s * 0.17; c.lineCap = c.lineJoin = 'round';
            c.beginPath(); c.moveTo(x, y + s * 0.55); c.lineTo(x + s * 0.35, y + s * 0.9); c.lineTo(x + s, y + s * 0.1); c.stroke(); c.restore();
        };
        const corto = (p) => p ? (window.nombreDeAgenda ? window.nombreDeAgenda(p.nombre) : p.nombre) : '';
        const f = d.firmas || {};

        // Encabezado
        celda('B2:AG4', 'Formato Observación de Trabajo', { fondo: true, negrita: true, px: 26.7 });
        cabeza('AH2:AJ2', 'SSV', 12); cabeza('AK2:AM2', 'SV');
        celda('AH3:AJ4', d.ssv ? corto(d.ssv) : '', { px: 13 });
        celda('AK3:AM4', f[d.observador.id] ? corto(d.observador) : '', { px: 13 });
        cabeza('B5:E5', 'Fecha:'); celda('F5:K5', dia(d.fecha));
        cabeza('L5:O5', 'Líder de Trabajo:', 13.3); celda('P5:V5', d.solitario ? SOLITARIO : d.lider ? d.lider.nombre : '');
        cabeza('W5:Z7', 'Actividad de Mantenimiento:');
        const pl = celda('AA5:AM5', '');
        letra(14.7);
        const antes = '(Planeado', medio = ' / No planeado', wa = c.measureText(antes).width, wm = c.measureText(medio).width, wf = c.measureText(')').width;
        let px0 = pl.x + (pl.w - wa - wm - wf - 22) / 2;
        const py = pl.y + 17;
        c.fillStyle = '#000'; c.textAlign = 'left'; c.fillText(antes, px0, py); px0 += wa;
        if (d.planeado === true) { paloma(px0 + 4, py - 13, 13); px0 += 22; }
        c.fillText(medio, px0, py); px0 += wm;
        if (d.planeado === false) { paloma(px0 + 4, py - 13, 13); px0 += 22; }
        c.fillText(')', px0, py);
        cabeza('B6:E7', 'Observador:'); celda('F6:K7', d.observador.nombre);
        cabeza('L6:O7', 'Grupo de Trabajo:'); celda('P6:V7', tecnicos.map(t => tecnicos.length > 2 ? corto(t) : t.nombre).join(', '));
        celda('AA6:AM7', d.actividad);

        // 1. Preparación
        titulo('B8:AM8', '1. Preparación de la Observación de Trabajo');
        cabeza('B9:E14', 'Punto a revisar antes de la observación');
        cabeza('F9:G9', 'Revisión', 13.3); cabeza('H9:M9', 'Punto a confirmar'); cabeza('N9:O9', 'Revisión', 13.3); cabeza('P9:U9', 'Punto a confirmar');
        cabeza('V9:AF9', 'Resultado (comentario de puntos revisados)'); cabeza('AG9:AM9', 'Puntos de enfoque');
        REVISA.forEach((t, i) => {
            const r = 10 + i % 3, [a, b] = i < 3 ? ['F', 'H'] : ['N', 'P'], x = celda(`${a}${r}:${i < 3 ? 'G' : 'O'}${r}`, '');
            if ((d.revisa || []).includes(i)) paloma(x.x + x.w / 2 - 8, x.y + 4, 16);
            celda(`${b}${r}:${i < 3 ? 'M' : 'U'}${r}`, t, { px: 13.3 });
        });
        cabeza('F13:J14', 'Sugerencia de la última observación', 13.3); celda('K13:U14', d.sugerencia);
        celda('V10:AF14', d.resultado, { hor: 'left', ver: 'top' }); celda('AG10:AM14', d.enfoque);

        // 2 y 3. Los puntos observados
        const puntos = (lista, valores, r0) => lista.forEach(([nombre, detalle], i) => {
            const a = r0 + i * 2, b = a + 1, v = (valores || [])[i] || {};
            cabeza(`B${a}:B${b}`, String(i + 1));
            celda(`C${a}:S${b}`, [[`${nombre}:`, true, 1.4], [detalle]], { hor: 'left', px: 12 });
            [['b', 'Bueno', a, 13.3], ['m', 'Requiere mejorar', b, 10.7]].forEach(([clave, t, r, px]) => {
                const x = celda(`T${r}:U${r}`, ''), elegida = v.r === clave;
                escribir([[t, elegida]], elegida ? { ...x, x: x.x + 13, w: x.w - 13 } : x, { px: elegida ? Math.min(px, 12) : px });
                if (elegida) paloma(x.x + 3, x.y + x.h / 2 - 7, 13);
            });
            celda(`V${a}:V${b}`, String(i + 1));
            celda(`W${a}:AM${b}`, v.r === 'n' ? [['N/A', true], [v.t]] : v.t, { hor: 'left' });
        });
        titulo('B15:AM15', '2. Observación lejana');
        cabeza('B16', 'No.', 12); cabeza('C16:U16', 'Puntos de Observación'); cabeza('V16', 'No.', 12); cabeza('W16:AM16', 'Puntos buenos / Oportunidades de mejora');
        puntos(LEJANA, d.lejana, 17);
        titulo('B27:AM27', '3. Observación cercana');
        cabeza('B28', 'No.', 12); cabeza('C28:U28', 'Puntos de Observación'); cabeza('V28', 'No.', 12); cabeza('W28:AM28', 'Puntos buenos / Oportunidades de mejora');
        puntos(CERCANA, d.cercana, 29);

        // 4. Resumen y firmas
        titulo('B43:AM43', '4. Resumen y Mejora, Concientización de la Observación');
        [['B', 'J'], ['K', 'T'], ['U', 'AC'], ['AD', 'AM']].forEach(([a, b], i) => { cabeza(`${a}44:${b}44`, RESUMEN[i][1], 13.3); celda(`${a}45:${b}48`, d.solitario && RESUMEN[i][0] === 'comLider' ? SOLITARIO : d[RESUMEN[i][0]]); });
        cabeza('B49:D55', 'Espacio Libre'); celda('E49:AM55', d.libre);
        cabeza('B56:I56', 'Firma del Observador'); cabeza('J56:Q56', 'Firma del Líder de Trabajo'); cabeza('R56:Y56', 'Firma de Técnicos'); cabeza('Z56:AM56', 'Comentario y firma de SSV');
        const cuando = (v) => new Date(v.en).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
        // El sello de siempre: QR, nombre, fecha y código. Con varios en la celda,
        // el texto va debajo.
        const firmar = (p, v, b, solo) => {
            if (!p || !v) return;
            const lado = solo ? b.h - 8 : Math.min(b.w - 4, b.h * 0.6);
            window.dibujarQrDeFirma(c, solo ? b.x + 4 : b.x + (b.w - lado) / 2, b.y + (solo ? 4 : 1), lado, p.id, v.codigo);
            const texto = [[solo && !(apretados && b.h < 70) ? p.nombre : corto(p), true], [`\nNo. ${p.id}\n${cuando(v)}\n${v.codigo}`]];
            escribir(texto, solo ? { x: b.x + lado + 2, y: b.y, w: b.w - lado - 4, h: b.h } : { x: b.x, y: b.y + lado, w: b.w, h: b.h - lado }, { px: solo ? 12.5 : 9, hor: solo ? 'left' : 'center' });
        };
        // Los otros sellos no crecen con el renglón.
        const una = (x) => ({ ...x, h: x.h - extra });
        firmar(d.observador, f[d.observador.id], una(celda('B57:I59', '')), true);
        firmar(d.lider, d.lider && f[d.lider.id], una(celda('J57:Q59', d.solitario ? SOLITARIO : '')), true);
        const t = celda('R57:Y59', ''), n = tecnicos.length;
        tecnicos.forEach((p, i) => {
            if (!apretados) { firmar(p, f[p.id], { ...t, x: t.x + i * t.w / n, w: t.w / n }, n === 1); return; }
            const alto = t.h / Math.ceil(n / 2);
            firmar(p, f[p.id], { x: t.x + (i % 2) * t.w / 2, y: t.y + Math.floor(i / 2) * alto, w: t.w / 2, h: alto }, true);
        });
        const s = celda('Z57:AM59', '');
        if (d.ssv) {
            firmar(d.ssv, d.ssv.firma, { ...una(s), w: 230 }, true);
            escribir([[d.ssv.comentario]], { ...una(s), x: s.x + 230, w: s.w - 230 }, { px: 13.3, hor: 'left' });
        }
        const todo = caja('B2:AM59');
        c.strokeStyle = '#000'; c.lineWidth = 2.4; c.strokeRect(todo.x, todo.y, todo.w, todo.h);
        return l;
    };
    const imagenDe = async (d) => {
        const l = await window.lienzoDeObservacion(d, 1.4);
        const blob = await window.comprimirDibujo(l, { maxLado: 2400, maxBytes: 420 * 1024 });
        l.width = l.height = 0;
        return blob;
    };
    window.hojaDeObservacion = async (d) => {
        const l = await window.lienzoDeObservacion(d, 1.6);
        return new Promise((ok, no) => l.toBlob(b => { l.width = l.height = 0; b ? ok(b) : no(new Error('sin imagen')); }, 'image/jpeg', 0.9));
    };

    // ---------- El formulario ----------
    let abierta = null;   // { qid, evaluacion, d, grupo, anteriores, ocupada }
    const llave = (id) => `borradorObservacion:${id}`;
    const guardarBorrador = () => { try { localStorage.setItem(llave(abierta.d.observador.id), JSON.stringify(abierta.d)); } catch (e) { /* sin sitio: se sigue sin borrador */ } };
    window.olvidarBorradorDeObservacion = (id) => { try { localStorage.removeItem(llave(id)); } catch (e) { /* nada */ } };

    window.controlesDeObservacion = (q) => `
        <button type="button" class="observacion-llenar" onclick="window.abrirObservacion('${q.id}')">
            <b>Llenar el formato</b><span>Con firma del líder y de los técnicos</span>
        </button>
        <img id="previo-observacion-${q.id}" class="observacion-previa" alt="Hoja de observación firmada" hidden>`;
    window.avisoDeHallazgos = (h) => {
        const n = h ? [...h.lejana, ...h.cercana].filter(v => v.r === 'm').length : 0;
        return !n ? '' : n === 1 ? '\n\nEl punto por mejorar pasó a tu evaluación de riesgos.' : `\n\nLos ${n} puntos por mejorar pasaron a tu evaluación de riesgos.`;
    };

    const boton = (id, clic, etiqueta, dibujo, extra = '') => `<button type="button" id="${id}" onclick="${clic}" class="ios-boton-icono ${extra}" title="${etiqueta}" aria-label="${etiqueta}">${dibujo}</button>`;
    const TRAZO = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"></path></svg>`;
    const OJO = TRAZO('M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z');
    const montarHoja = (id, titulo, botones) => {
        if (el(id)) return;
        document.body.insertAdjacentHTML('beforeend', `
        <div id="${id}" class="hoja-overlay" style="z-index:1000000; display:none;">
            <div class="hoja-contenido" style="max-width:560px; overflow:hidden; padding:12px 0 0;">
                <div class="hoja-encabezado-lista">
                    <div style="min-width:0;"><h3 class="hoja-titulo">${titulo}</h3><div class="hoja-subtitulo" id="sub-${id}"></div></div>
                    <div class="hoja-acciones">${botones}</div>
                </div>
                <div class="hoja-cuerpo-formulario" id="cuerpo-${id}"></div>
            </div>
        </div>`);
    };
    const area = (k, t, ayuda = '') => `<div class="form-group"><label>${t}<textarea rows="3" maxlength="400" data-k="${k}" placeholder="${ayuda}">${esc(abierta.d[k])}</textarea></label></div>`;
    const grupo = (t, html) => `<div class="hoja-grupo-titulo">${t}</div><div class="hoja-grupo">${html}</div>`;
    const deFuera = (id) => !abierta.grupo.some(e => String(e.id) === String(id));
    // `lideres`: sólo los certificados, con los designados por delante y en su orden. El
    // propio supervisor también puede serlo, si lo está: firma una vez por los dos papeles.
    const opcionesDeGente = (vacia, elegido, lideres) => {
        const { grupo: g, d, anteriores } = abierta, depto = (ficha(d.observador.id) || {});
        const mismos = (window.todosLosEmpleadosData || []).filter(e => window.empleadoActivo(e) && String(e.id) !== String(d.observador.id) && deFuera(e.id)
            && (e.department || e.dept) === (depto.department || depto.dept));
        const ultima = (id) => { const a = anteriores.find(x => participa(x.hoja, id)); return a ? ` · observado ${dia(a.hoja.fecha).slice(0, 5)}` : ''; };
        const op = (e) => `<option value="${esc(e.id)}" ${String(e.id) === String(elegido) ? 'selected' : ''}>${esc(e.name)}${ultima(e.id)}</option>`;
        const lista = (l) => [...l].sort((a, b) => String(a.name).localeCompare(b.name)).map(op).join('');
        if (lideres) {
            const son = (l) => l.filter(e => (lideres.estados.get(String(e.id)) || {}).certificado), des = lideres.designados.map(x => son(g).find(e => String(e.id) === x)).filter(Boolean);
            const bloque = (t, l, html) => l.length ? `<optgroup label="${t}">${html}</optgroup>` : '';
            const otros = son(g).filter(e => !des.includes(e) && !lideres.quitados.includes(String(e.id))), depa = son(mismos), yo = son([ficha(d.observador.id)].filter(Boolean));
            return `<option value="">${vacia}</option>${bloque('Tus líderes designados', des, des.map(op).join(''))}${bloque('Tu grupo, certificados', otros, lista(otros))}${bloque('Tú', yo, yo.map(op).join(''))}${bloque('Tu departamento, certificados', depa, lista(depa))}`;
        }
        return `<option value="">${vacia}</option><optgroup label="Tu grupo">${lista(g)}</optgroup>${mismos.length ? `<optgroup label="Tu departamento">${lista(mismos)}</optgroup>` : ''}`;
    };
    const participa = (h, id) => [h.lider, ...(h.tecnicos || [])].some(p => p && String(p.id) === String(id));
    const pintarGente = () => {
        const { d } = abierta;
        el('observacion-lider').innerHTML = opcionesDeGente('Elige…', d.lider && d.lider.id, abierta.lideres || { estados: new Map(), designados: [], quitados: [] })
            .replace('</option>', `</option><option value="solitario" ${d.solitario ? 'selected' : ''}>${SOLITARIO}</option>`);
        document.querySelector('#modal-observacion [data-k="comLider"]').closest('.form-group').hidden = !!d.solitario;
        el('observacion-tecnico').innerHTML = opcionesDeGente(d.tecnicos.length ? 'Agregar otro…' : 'Agregar…');
        el('observacion-tecnico').hidden = d.tecnicos.length >= (d.solitario ? 1 : MAX_TECNICOS);
        el('observacion-tecnicos').innerHTML = d.tecnicos.map((t, i) => `<span class="observacion-ficha">${esc(t.nombre)}<button type="button" data-quitar="${i}" aria-label="Quitar a ${esc(t.nombre)}">✕</button></span>`).join('');
    };
    const pintarPunto = (caja) => {
        const v = abierta.d[caja.dataset.lista][+caja.dataset.i];
        caja.querySelectorAll('[data-r]').forEach(b => { b.classList.toggle('elegido', b.dataset.r === v.r); b.setAttribute('aria-pressed', b.dataset.r === v.r); });
        caja.querySelector('.observacion-a-riesgos').hidden = v.r !== 'm';
        caja.querySelector('textarea').placeholder = v.r === 'm' ? 'Qué hay que mejorar' : v.r === 'n' ? 'Por qué no aplica' : v.r === 'b' ? 'Qué viste que está bien' : 'Puntos buenos u oportunidades de mejora';
    };
    const puntosHtml = (lista, clave) => lista.map(([n, t], i) => `
        <div class="observacion-punto" data-lista="${clave}" data-i="${i}">
            <div class="observacion-punto-nombre">${i + 1}. ${esc(n)}</div>
            <div class="observacion-punto-detalle">${esc(t)}</div>
            <div class="observacion-eleccion"><button type="button" data-r="b">Bueno</button><button type="button" data-r="m">Requiere mejorar</button><button type="button" data-r="n">N/A</button></div>
            <textarea rows="3" maxlength="300">${esc(abierta.d[clave][i].t)}</textarea>
            <div class="observacion-a-riesgos">Pasa a tu evaluación de riesgos.</div>
        </div>`).join('');
    const pintar = () => {
        const { d } = abierta;
        el('cuerpo-modal-observacion').innerHTML = `
            ${grupo('Datos', `
                <div class="form-group"><label>Actividad de mantenimiento<textarea rows="2" maxlength="160" data-k="actividad" placeholder="Qué trabajo y en qué equipo">${esc(d.actividad)}</textarea></label></div>
                <div class="observacion-eleccion" id="observacion-planeado"><button type="button" data-plan="1">Planeado</button><button type="button" data-plan="0">No planeado</button></div>
                <div class="form-group"><label>Fecha<input type="date" class="curso-fecha-campo" data-k="fecha" max="${hoy()}" value="${esc(d.fecha)}"></label></div>
                <div class="form-group"><label>Líder de trabajo<select id="observacion-lider"></select></label><div class="observacion-lider-nota">${abierta.lideres ? 'Sólo salen los certificados: 80% o más en los exámenes de «Líder 5 Reglas» y en la práctica. Tú también, si lo estás.' : 'No se pudo comprobar quién está certificado. Revisa tu conexión y vuelve a abrir el formato.'}</div></div>
                <div class="form-group"><label for="observacion-tecnico">Grupo de trabajo</label><div id="observacion-tecnicos"></div><select id="observacion-tecnico"></select></div>`)}
            ${grupo('1. Preparación', `
                <div class="observacion-rotulo">Qué revisaste antes</div>
                <div class="observacion-revisa">${REVISA.map((t, i) => `<button type="button" data-revisa="${i}">${t}</button>`).join('')}</div>
                ${area('resultado', 'Resultado', 'Comentario de los puntos revisados')}
                ${area('sugerencia', 'Sugerencia de la última observación')}
                ${area('enfoque', 'Puntos de enfoque', 'Ej. Seguridad')}`)}
            ${grupo('2. Observación lejana', puntosHtml(LEJANA, 'lejana'))}
            ${grupo('3. Observación cercana', puntosHtml(CERCANA, 'cercana'))}
            ${grupo('4. Resumen y mejora', RESUMEN.map(([k, t]) => area(k, t)).join('') + area('libre', 'Espacio libre', 'Ej. tarea, responsable y fecha compromiso'))}
            <button type="button" class="riesgo-boton" id="btn-firmar-observacion" onclick="window.terminarObservacion()">Firmar y enviar</button>
            <div class="observacion-nota">Firman aquí mismo, cada quien con su PIN: tú, el líder y los técnicos; en un trabajo en solitario, tú y el técnico. Después le llega a tu SSV para su comentario y firma.</div>`;
        pintarGente();
        document.querySelectorAll('#modal-observacion .observacion-punto').forEach(pintarPunto);
        pintarBotones();
    };
    const pintarBotones = () => {
        const { d } = abierta;
        document.querySelectorAll('#modal-observacion [data-plan]').forEach(b => b.classList.toggle('elegido', d.planeado === (b.dataset.plan === '1')));
        document.querySelectorAll('#modal-observacion [data-revisa]').forEach(b => b.classList.toggle('elegido', d.revisa.includes(+b.dataset.revisa)));
    };
    // Una firma vale por lo que se firmó: si algo cambia después, se vuelve a pedir.
    const cambio = () => {
        if (Object.keys(abierta.d.firmas).length) { abierta.d.firmas = {}; }
        guardarBorrador();
    };
    const persona = (id) => { const e = ficha(id); return e ? { id: String(e.id), nombre: e.name } : null; };
    // La sugerencia anterior es la de la última hoja donde salió esa persona.
    const proponerSugerencia = (id) => {
        const a = abierta.anteriores.find(x => participa(x.hoja, id)), s = a && (a.hoja.kaizenFinal || a.hoja.kaizen);
        if ((!s && a) || (abierta.d.sugerencia && abierta.d.sugerencia !== PRIMERA)) return;
        abierta.d.sugerencia = s || PRIMERA;
        document.querySelector('#modal-observacion [data-k="sugerencia"]').value = abierta.d.sugerencia;
    };
    const engancharFormulario = (raiz) => {
        raiz.addEventListener('input', (e) => {
            if (!abierta) return;
            const t = e.target, punto = t.closest('.observacion-punto');
            if (t.dataset.k) abierta.d[t.dataset.k] = t.value;
            else if (punto && t.tagName === 'TEXTAREA') abierta.d[punto.dataset.lista][+punto.dataset.i].t = t.value;
            else return;
            cambio();
        });
        raiz.addEventListener('change', (e) => {
            if (!abierta) return;
            const { d } = abierta, t = e.target;
            if (t.id === 'observacion-lider') {
                d.solitario = t.value === 'solitario';
                d.lider = persona(t.value);
                d.tecnicos = d.tecnicos.filter(x => !d.lider || x.id !== d.lider.id).slice(0, d.solitario ? 1 : MAX_TECNICOS);
            }
            else if (t.id === 'observacion-tecnico') { const p = persona(t.value); if (p && !participa(d, p.id)) d.tecnicos.push(p); }
            else return;
            if (persona(t.value)) proponerSugerencia(t.value);
            pintarGente(); cambio();
        });
        raiz.addEventListener('click', (e) => {
            const b = e.target.closest('button'), { d } = abierta || {};
            if (!b || !d) return;
            const x = b.dataset, punto = b.closest('.observacion-punto');
            if (x.r) { d[punto.dataset.lista][+punto.dataset.i].r = x.r; punto.classList.remove('falta'); pintarPunto(punto); }
            else if (x.plan) { d.planeado = x.plan === '1'; pintarBotones(); }
            else if (x.revisa) { const i = +x.revisa; d.revisa = d.revisa.includes(i) ? d.revisa.filter(n => n !== i) : [...d.revisa, i]; pintarBotones(); }
            else if (x.quitar) { d.tecnicos.splice(+x.quitar, 1); pintarGente(); }
            else return;
            cambio();
        });
    };

    window.abrirObservacion = async (qid) => {
        if (window.enVistaPreviaDeEncuesta) { alert('En la vista previa no se llena el formato.'); return; }
        const id = window.quienFirma();
        document.body.style.cursor = 'wait';
        try {
            if (!(window.todosLosEmpleadosData || []).length) await window.cargarDatosEmpleados();
            const yo = persona(id) || { id, nombre: (usuario() || {}).name || '' };
            let anteriores = [];
            try {
                const { data, error } = await sb.from('evaluation_responses').select(`id, hoja:answers_json->${window.LLAVE_OBSERVACION}`)
                    .eq('employee_id', id).neq('review_status', 'Falsa').not(`answers_json->${window.LLAVE_OBSERVACION}`, 'is', null)
                    .order('submitted_at', { ascending: false }).limit(40);
                if (error) throw error;
                anteriores = data.filter(x => x.hoja);
            } catch (e) { console.warn('Observaciones anteriores:', e); }
            let d = null;
            try { d = JSON.parse(localStorage.getItem(llave(id))); } catch (e) { /* sin borrador */ }
            const vacios = (l) => l.map(() => ({ r: '', t: '' }));
            d = { fecha: hoy(), actividad: '', planeado: null, lider: null, solitario: false, tecnicos: [], revisa: [], resultado: '', sugerencia: '', enfoque: '',
                lejana: vacios(LEJANA), cercana: vacios(CERCANA), kaizen: '', comLider: '', comTecnicos: '', kaizenFinal: '', libre: '', firmas: {}, ...(d || {}), observador: yo };
            abierta = { qid: String(qid), evaluacion: window.evalIdRespondiendo, d, anteriores, ocupada: false,
                grupo: window.todosLosEmpleadosData.filter(e => window.empleadoActivo(e) && String(e.supId) === id) };
            // Quién puede ser líder: los certificados de su grupo y su departamento.
            abierta.lideres = null;
            try {
                const miFicha = ficha(id) || {}, depa = window.todosLosEmpleadosData.filter(e => window.empleadoActivo(e) && (String(e.supId) === id || (e.department || e.dept) === (miFicha.department || miFicha.dept)));
                const [estados, suyos] = await Promise.all([window.estadosDeLider(depa.map(e => e.id)), window.lideresDesignados(id).catch(() => ({ designados: [], quitados: [] }))]);
                abierta.lideres = { estados, ...suyos };
                // El borrador pudo guardar a uno que no lo está.
                if (d.lider && (!(estados.get(String(d.lider.id)) || {}).certificado || suyos.quitados.includes(String(d.lider.id)))) { d.lider = null; d.firmas = {}; }
            } catch (e) { console.warn('Líderes certificados:', e.message || e); }
            if (!el('modal-observacion')) {
                montarHoja('modal-observacion', 'Observación de Trabajo', boton('btn-ver-observacion', 'window.verObservacion()', 'Ver cómo queda la hoja', OJO)
                    + '<button type="button" onclick="window.cerrarObservacion()" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button>');
                engancharFormulario(el('modal-observacion'));
            }
            el('sub-modal-observacion').innerText = 'Se guarda sola en este teléfono';
            pintar();
            el('modal-observacion').style.display = 'flex';
            el('cuerpo-modal-observacion').scrollTop = 0;
        } catch (e) { alert('No se pudo abrir el formato: ' + (e.message || e)); } finally { document.body.style.cursor = 'default'; }
    };
    window.cerrarObservacion = () => { if (abierta && abierta.ocupada) return; abierta = null; el('modal-observacion').style.display = 'none'; };

    // La hoja, en el visor de siempre.
    const verHoja = async (d) => {
        try {
            const url = URL.createObjectURL(await window.hojaDeObservacion(d));
            window.abrirVisorImagenes([url]);
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (e) { alert('No se pudo dibujar la hoja: ' + (e.message || e)); }
    };
    window.verObservacion = () => abierta && verHoja(abierta.d);

    window.terminarObservacion = async () => {
        const a = abierta;
        if (!a || a.ocupada) return;
        const { d } = a, sinElegir = [...document.querySelectorAll('#modal-observacion .observacion-punto')].filter(p => {
            const v = d[p.dataset.lista][+p.dataset.i], falta = !v.r || !v.t.trim();
            p.classList.toggle('falta', falta);
            return falta;
        });
        const vacio = (k) => !String(d[k] || '').trim(), campo = (k) => `[data-k="${k}"]`;
        // [¿falta?, qué se dice, a dónde se lleva la pantalla], en el orden de la hoja.
        const falta = [
            [vacio('actividad'), 'Escribe la actividad de mantenimiento.', campo('actividad')],
            [d.planeado === null, 'Di si el trabajo era planeado o no.', '#observacion-planeado'],
            [!d.fecha || d.fecha > hoy(), 'Pon la fecha de la observación.', campo('fecha')],
            [d.lider && !(a.lideres && (a.lideres.estados.get(String(d.lider.id)) || {}).certificado), 'El líder de trabajo tiene que estar certificado. Elige a otro.', '#observacion-lider'],
            [!d.lider && !d.solitario, 'Elige al líder de trabajo, o «Trabajo en solitario».', '#observacion-lider'],
            [!d.tecnicos.length, d.solitario ? 'Elige al técnico que hizo el trabajo.' : 'Agrega al menos un técnico al grupo de trabajo.', '#observacion-tecnico'],
            [!d.revisa.length, 'Marca al menos un punto de lo que revisaste antes.', '.observacion-revisa'],
            [vacio('resultado'), 'Escribe el resultado de los puntos revisados.', campo('resultado')],
            [vacio('sugerencia'), 'Escribe la sugerencia de la última observación.', campo('sugerencia')],
            [vacio('enfoque'), 'Escribe los puntos de enfoque.', campo('enfoque')],
            [sinElegir.length, 'Faltan puntos: marca «Bueno», «Requiere mejorar» o «N/A» en todos y escribe el comentario de cada uno.', '.observacion-punto.falta'],
            ...RESUMEN.map(([k, t]) => [vacio(k) && !(k === 'comLider' && d.solitario), `Falta «${t}».`, campo(k)])
        ].find(x => x[0]);
        if (falta) {
            alert(falta[1]);
            document.querySelector(`#modal-observacion ${falta[2]}`).scrollIntoView({ block: 'center' });
            return;
        }
        a.ocupada = true;
        const b = el('btn-firmar-observacion'), sub = el('sub-modal-observacion');
        b.disabled = true;
        try {
            for (const p of [d.observador, d.lider, ...d.tecnicos].filter(Boolean)) {
                if (d.firmas[p.id]) continue;
                sub.innerText = `Firma de ${p.nombre}`;
                const f = await window.pedirFirma({ id: p.id, nombre: p.nombre, evaluacion: a.evaluacion });
                if (!f) return;
                d.firmas[p.id] = f;
                guardarBorrador();
            }
            sub.innerText = 'Preparando la hoja…';
            const blob = await imagenDe(d), { qid } = a;
            window.fotosPreguntaListas[qid] = blob;
            window.observacionesListas[qid] = { ...d, pregunta: qid };
            const vista = el(`previo-observacion-${qid}`);
            if (vista) { vista.src = URL.createObjectURL(blob); vista.hidden = false; }
            a.ocupada = false;
            window.cerrarObservacion();
            window.enviarRespuestasEval();
        } catch (e) { alert('No se pudo terminar: ' + (e.message || e)); } finally {
            a.ocupada = false; b.disabled = false;
            if (abierta) sub.innerText = 'Se guarda sola en este teléfono';
        }
    };

    // ---------- El SSV ----------
    window.observacionesPorFirmar = async (empId) => {
        const suyos = (window.todosLosEmpleadosData || []).filter(e => String(e.supId) === String(empId) && window.haceDespliegue(e.id)).map(e => String(e.id));
        if (!suyos.length) return [];
        const { data, error } = await sb.from('evaluation_responses').select(`id, employee_id, submitted_at, hoja:answers_json->${window.LLAVE_OBSERVACION}`)
            .in('employee_id', suyos).neq('review_status', 'Falsa')
            .not(`answers_json->${window.LLAVE_OBSERVACION}`, 'is', null).is(`answers_json->${window.LLAVE_OBSERVACION}->ssv`, null)
            .order('submitted_at').limit(200);
        if (error) { console.warn('Observaciones:', error.message); return []; }
        return data.filter(x => x.hoja);
    };
    window.tarjetaDeObservacion = (o) => {
        const h = o.hoja, mejoras = [...h.lejana, ...h.cercana].filter(v => v.r === 'm').length;
        return `
            <div class="incident-card" style="border-left: 5px solid #7c3aed;">
                <div class="card-header" style="align-items: flex-start;">
                    <div class="card-info" onclick="window.abrirFirmaDeObservacion(${Number(o.id)})" style="cursor:pointer; flex:1;">
                        <h3 class="card-title" style="margin-bottom:6px; font-size:1.05rem;">${esc(h.actividad)}</h3>
                        <div class="card-meta" style="display:flex; flex-wrap:wrap; gap:6px; margin:0 0 6px;"><span class="badge-type" style="background-color:#7c3aed">Observación por firmar</span></div>
                        <div style="font-size:0.85rem; color:#475569; line-height:1.4;">${esc(h.observador.nombre)} · ${esc(dia(h.fecha))}${mejoras ? ` · ${mejoras} por mejorar` : ''}</div>
                    </div>
                    <div class="card-actions" style="align-self: center;"><button class="btn-firmar" onclick="window.abrirFirmaDeObservacion(${Number(o.id)})" style="color:white; background:#7c3aed; border:none;">Firmar</button></div>
                </div>
            </div>`;
    };
    let porFirmar = null;   // { r, pregunta, ocupada, url }
    const leer = async (id) => {
        const { data, error } = await sb.from('evaluation_responses').select('id, evaluation_id, employee_id, answers_json').eq('id', id).maybeSingle();
        if (error) throw error;
        if (!data || !(data.answers_json || {})[window.LLAVE_OBSERVACION]) throw new Error('esa observación ya no existe.');
        return data;
    };
    window.abrirFirmaDeObservacion = async (id) => {
        try {
            const r = await leer(id), h = r.answers_json[window.LLAVE_OBSERVACION];
            if (h.ssv) { alert('Esta observación ya está firmada.'); return; }
            const url = URL.createObjectURL(await window.hojaDeObservacion(h));
            porFirmar = { r, url, ocupada: false };
            montarHoja('modal-observacion-ssv', 'Observación de Trabajo', '<button type="button" onclick="window.cerrarFirmaDeObservacion()" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button>');
            el('sub-modal-observacion-ssv').innerText = h.observador.nombre;
            el('cuerpo-modal-observacion-ssv').innerHTML = `
                <button type="button" class="observacion-miniatura" onclick="window.verObservacionPorFirmar()" aria-label="Ver la hoja en grande"><img src="${url}" alt="Hoja de observación"></button>
                <div class="hoja-grupo-titulo">Tu comentario</div>
                <div class="hoja-grupo"><textarea id="observacion-comentario" rows="3" maxlength="240" placeholder="Qué le dices al supervisor de su observación"></textarea>
                <button type="button" class="riesgo-boton" id="btn-firma-ssv" onclick="window.firmarObservacion()">Firmar</button></div>`;
            el('modal-observacion-ssv').style.display = 'flex';
            el('cuerpo-modal-observacion-ssv').scrollTop = 0;
        } catch (e) { alert('No se pudo abrir: ' + (e.message || e)); }
    };
    window.verObservacionPorFirmar = () => porFirmar && window.abrirVisorImagenes([porFirmar.url]);
    window.cerrarFirmaDeObservacion = () => {
        if (!porFirmar || porFirmar.ocupada) return;
        URL.revokeObjectURL(porFirmar.url);
        porFirmar = null;
        el('modal-observacion-ssv').style.display = 'none';
    };
    window.firmarObservacion = async () => {
        const a = porFirmar, u = usuario(), comentario = el('observacion-comentario').value.trim();
        if (!a || a.ocupada || !u) return;
        if (!comentario) { alert('Escribe tu comentario.'); return; }
        const b = el('btn-firma-ssv');
        a.ocupada = true; b.disabled = true;
        let bien = false;
        try {
            if (String((ficha(a.r.employee_id) || {}).supId) !== String(u.id)) throw new Error('sólo la firma el jefe inmediato del supervisor.');
            const yo = persona(u.id) || { id: String(u.id), nombre: u.name };
            const firma = await window.pedirFirma({ id: yo.id, nombre: yo.nombre, evaluacion: a.r.evaluation_id });
            if (!firma) return;
            b.innerText = 'Guardando…';
            // Se parte de lo que hay ahora, que pudo calificarse mientras tanto.
            const r = await leer(a.r.id), resp = { ...r.answers_json }, pregunta = resp[window.LLAVE_OBSERVACION].pregunta;
            const h = { ...resp[window.LLAVE_OBSERVACION], ssv: { ...yo, comentario, firma } };
            resp[window.LLAVE_OBSERVACION] = h;
            resp[pregunta] = await window.subirFotoEvaluacion(await imagenDe(h), `preg-${pregunta}-${r.employee_id}`);
            const { data, error } = await sb.from('evaluation_responses').update({ answers_json: resp }).eq('id', r.id)
                .is(`answers_json->${window.LLAVE_OBSERVACION}->ssv`, null).select('id');
            if (error) throw error;
            if (!data || !data.length) throw new Error('la base no lo guardó (sin permiso, o ya estaba firmada).');
            bien = true;
        } catch (e) { alert('No se pudo firmar: ' + (e.message || e)); } finally { a.ocupada = false; b.disabled = false; b.innerText = 'Firmar'; }
        if (!bien) return;
        window.cerrarFirmaDeObservacion();
        if (window.mostrandoPendientes && el('modal-pendientes') && el('modal-pendientes').style.display !== 'none') window.cargarVistaPendientes();
        if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
        window.calcularPendientesBatch([u.id]);
    };
})();
