// --- LA HOJA DE REFLEXIÓN ---
//
// Una hoja en papel por supervisor general: cómo va su grupo, qué tiene
// atrasado y un recuadro para él y para cada supervisor y staff suyo con
// pendientes, donde escriben a mano la causa, qué van a hacer y la fecha compromiso, y firman. La pide el asistente
// (`hoja_de_reflexion`, en `18-asistente.js`), que es quien saca las cifras.
//
//   - **Es un PDF y no `window.print()`**: en la aplicación instalada en un
//     iPhone lo que imprime de forma fiable es la hoja de compartir, y ésa
//     quiere un archivo. De paso se puede mandar por WhatsApp a quien imprima.
//   - **jsPDF se pide al hacer la primera**, con `cargarLibreria` y sin `?v=`.
//   - **No se guarda en ningún sitio**: vive en memoria mientras dure la pantalla.

window.LIBRERIA_PDF = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';

// { idDelUso: { titulo, grupos, blob, nombre } }: las de esta pantalla.
window.hojasDeReflexion = {};

// Las fuentes de fábrica de un PDF sólo traen los caracteres de Windows-1252: un
// emoji en el título de una encuesta saldría como basura.
const textoDeHojaPdf = (t) => String(t ?? '').normalize('NFC').replace(/[^\u0020-\u007e\u00a1-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/g, '').replace(/\s+/g, ' ').trim();

// `grupos`: [{ general, enterado, integrantes, personas, atraso, bajas }]. Tamaño carta,
// en milímetros.
window.pdfDeHojasDeReflexion = async (grupos) => {
    await window.cargarLibreria(window.LIBRERIA_PDF);
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'letter' });
    const ANCHO = doc.internal.pageSize.getWidth(), ALTO = doc.internal.pageSize.getHeight();
    const M = 15, UTIL = ANCHO - M * 2;
    const NEGRO = [28, 28, 30], GRIS = [99, 99, 102], LINEA = [174, 174, 178];
    const META = window.UMBRAL_CERTIFICACION;

    const escribir = (t, x, y, { talla = 10, fuerte, color = NEGRO, derecha, ancho } = {}) => {
        doc.setFont('helvetica', fuerte ? 'bold' : 'normal');
        doc.setFontSize(talla);
        doc.setTextColor(...color);
        let s = textoDeHojaPdf(t);
        if (ancho && doc.getTextWidth(s) > ancho) {
            while (s && doc.getTextWidth(s + '…') > ancho) s = s.slice(0, -1);
            s = s.trimEnd() + '…';
        }
        doc.text(s, x, y, derecha ? { align: 'right' } : undefined);
        return doc.getTextWidth(s);
    };
    const raya = (x1, x2, y, color = LINEA, grosor = 0.2) => {
        doc.setDrawColor(...color); doc.setLineWidth(grosor); doc.line(x1, y, x2, y);
    };
    // La foto en su círculo o, sin ella, las iniciales. `x` e `y`, la esquina.
    const cara = (p, x, y, d) => {
        if (p.foto) return doc.addImage(p.foto, 'JPEG', x, y, d, d);
        doc.setFillColor(229, 229, 234);
        doc.circle(x + d / 2, y + d / 2, d / 2, 'F');
        const letras = textoDeHojaPdf(p.nombre).split(' ').slice(0, 2).map(t => t[0] || '').join('').toUpperCase();
        doc.setFont('helvetica', 'bold'); doc.setFontSize(d * 1.15); doc.setTextColor(...GRIS);
        doc.text(letras, x + d / 2, y + d / 2 + d * 0.145, { align: 'center' });
    };
    // La foto recortada por el centro a la proporción de su hueco, en mm.
    const recortada = (img, w, h) => {
        const c = document.createElement('canvas');
        c.width = Math.round(w * 10); c.height = Math.round(h * 10);
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const e = Math.max(c.width / iw, c.height / ih);
        c.getContext('2d').drawImage(img, (c.width - iw * e) / 2, (c.height - ih * e) / 2, iw * e, ih * e);
        return c.toDataURL('image/jpeg', 0.85);
    };
    const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
    const desglose = (x) => [
        x.sin_contestar && `${x.sin_contestar} sin contestar`,
        x.por_repetir && `${x.por_repetir} por repetir`,
        x.por_firmar && `${x.por_firmar} por firmar`,
        x.por_calificar && `${x.por_calificar} por calificar`
    ].filter(Boolean).join(', ');
    const fecha = new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });

    let evidenciasFuera = 0;
    grupos.forEach((g, i) => {
        if (i) doc.addPage();
        const primera = doc.getNumberOfPages();
        const jefe = g.general;
        // El renglón de enterado del jefe del general va al final y se le guarda sitio.
        const FONDO = ALTO - 13 - (g.enterado ? 13 : 0);

        escribir('Hoja de reflexión por bajo desempeño', M, 18, { talla: 18, fuerte: true });
        escribir(fecha, ANCHO - M, 18, { color: GRIS, derecha: true });
        escribir(`Grupo de ${jefe.nombre}`, M, 25, { talla: 12, fuerte: true, ancho: UTIL });
        escribir([jefe.puesto, jefe.departamento, cuenta(g.personas, 'persona', 'personas')].filter(Boolean).join(' · '), M, 30, { talla: 9.5, color: GRIS, ancho: UTIL });

        doc.setFillColor(242, 242, 247);
        doc.roundedRect(M, 33.5, UTIL, 16, 3, 3, 'F');
        const HUECO = 10, COLUMNA = (UTIL - HUECO) / 2, mitad = M + COLUMNA + HUECO;
        escribir('Resultado del grupo', M + 5, 38.5, { talla: 8.5, color: GRIS });
        const largo = escribir(jefe.resultado === null ? 'Sin resultados' : jefe.resultado + '%', M + 5, 46, { talla: 16, fuerte: true });
        if (jefe.resultado !== null) escribir(`meta ${META}%`, M + 8 + largo, 46, { talla: 9, color: GRIS });
        escribir('Pendientes del grupo', mitad, 38.5, { talla: 8.5, color: GRIS });
        const largo2 = escribir(String(jefe.pendientes), mitad, 46, { talla: 16, fuerte: true });
        escribir([desglose(jefe), jefe.desde].filter(Boolean).join(' · '), mitad + largo2 + 3, 46, { talla: 9, color: GRIS, ancho: COLUMNA - largo2 - 7 });

        // Las dos listas van lado a lado, y con mucha gente que firma se
        // acortan: el sitio es para lo que se escribe a mano.
        const gente = [jefe, ...g.integrantes];
        const TOPE = gente.length > 6 ? 3 : 5;
        const lista = (x, titulo, filas, rotuloDeMas) => {
            if (!filas.length) return 0;
            let z = 56;
            escribir(titulo, x, z, { talla: 9.5, fuerte: true });
            z += 5;
            filas.slice(0, filas.length === TOPE + 1 ? TOPE + 1 : TOPE).forEach(([a, b]) => {
                const w = escribir(b, x + COLUMNA, z, { talla: 9, derecha: true });
                escribir(a, x, z, { talla: 9, ancho: COLUMNA - w - 4 });
                raya(x, x + COLUMNA, z + 1.4, [229, 229, 234]);
                z += 4.9;
            });
            if (filas.length > TOPE + 1) { escribir(`y ${filas.length - TOPE} ${rotuloDeMas}`, x, z, { talla: 8.5, color: GRIS }); z += 4.9; }
            return z;
        };
        const encuestas = g.atraso.map(x => [x.encuesta, cuenta(x.faltan, 'persona', 'personas') + (x.repiten ? (x.repiten === x.faltan ? ' · repetir' : ` · ${x.repiten} ${x.repiten === 1 ? 'repite' : 'repiten'}`) : '')]);
        const bajas = g.bajas.map(x => [x.clasificacion, x.resultado + '%']);
        let y = Math.max(56,
            lista(M, 'Encuestas pendientes', encuestas, 'encuestas más'),
            lista(encuestas.length ? mitad : M, `Clasificaciones abajo de ${META}%`, bajas, 'clasificaciones más')) + 4;
        escribir('Reflexión de cada responsable', M, y, { talla: 11, fuerte: true });
        escribir('Escribe por qué pasó, qué vas a hacer para resolverlo y para cuándo. Cada cifra incluye a la gente a su cargo.', M, y + 4.5, { talla: 8.5, color: GRIS, ancho: UTIL });
        y += 7;

        // **Una sola página por grupo**: lo que queda se reparte entre los que
        // firman. La firma va a la derecha y no debajo, que es lo que deja sitio
        // para escribir. Sólo con más gente de la que cabe legible —unas once
        // personas— se pasa a otra: nunca se deja a nadie fuera.
        const SEPARACION = 2.5, ALTO_MINIMO = 13, ANCHO_FIRMA = 58;
        const h = Math.max(ALTO_MINIMO, Math.min(62, (FONDO - y + SEPARACION) / gente.length - SEPARACION));
        // La razón va en su renglón, debajo del nombre; con mucha gente no cabe y
        // se pone al lado, en el sitio del puesto.
        const conRenglon = h >= 21;
        const tope = conRenglon ? 9.5 : 5;
        const renglones = Math.max(h >= 18 ? 2 : 1, Math.floor((h - tope - 3) / 6));
        const paso = (h - tope - 3) / renglones;
        const xFirma = ANCHO - M - ANCHO_FIRMA;
        gente.forEach(x => {
            if (y + h > FONDO + 0.1) { doc.addPage(); y = 16; }
            doc.setDrawColor(...LINEA); doc.setLineWidth(0.3);
            doc.roundedRect(M, y, UTIL, h, 2.5, 2.5, 'S');
            const estado = [x.resultado === null ? null : x.resultado + '%', desglose(x) || 'al día'].filter(Boolean).join(' · ');
            const w = escribir(estado, ANCHO - M - 4, y + 5, { talla: 9, fuerte: true, derecha: true });
            const d = conRenglon ? 9 : 5.6, xNombre = M + 4 + d + 2.5, corrido = xNombre - M - 4;
            cara(x, M + 4, y + (conRenglon ? 1.6 : 1), d);
            const w2 = escribir(x.nombre, xNombre, y + 5, { talla: 10, fuerte: true, ancho: UTIL - w - 14 - corrido });
            const libre = UTIL - w - w2 - 18 - corrido;
            const razon = x.razon ? 'Razón principal: ' + x.razon : '';
            if (conRenglon && razon) {
                // Se encoge un poco antes de recortarse: lo último es desde cuándo.
                let talla = 9;
                doc.setFont('helvetica', 'normal');
                while (talla > 7.5 && doc.setFontSize(talla).getTextWidth(razon) > UTIL - 8 - corrido) talla -= 0.25;
                escribir(razon, xNombre, y + 9.5, { talla, ancho: UTIL - 8 - corrido });
            }
            if (libre > 12) escribir(conRenglon ? x.puesto : ((x.razon || '').startsWith('Falta de seguimiento') ? x.razon.split(':')[0] : x.razon || x.puesto), xNombre + 3 + w2, y + 5, { talla: 8.5, color: !conRenglon && x.razon ? NEGRO : GRIS, ancho: libre });
            const fin = y + tope + renglones * paso;
            // Las miniaturas de lo que hay que repetir: encima de la firma si
            // cabe y, si no, al final de los renglones, que se acortan. Por
            // debajo de 9 mm no se distingue nada y no se ponen.
            const fotos = (x.evidencias || []).slice(0, 4), PIE = 3.5;
            let hastaDonde = xFirma - 5;
            if (fotos.length) {
                const arriba = y + tope + 2;
                const encima = fin - 11 - arriba - PIE;
                const enColumna = encima >= 13;
                const ancho = enColumna ? ANCHO_FIRMA - 4 : 54;
                // En la columna llenan justo el ancho de la firma, de orilla a orilla.
                const cadaUna = (ancho - 2 * (fotos.length - 1)) / fotos.length;
                const alto = enColumna ? encima : Math.min(fin - arriba - PIE, cadaUna);
                const lado = enColumna ? cadaUna : alto;
                if (conRenglon && Math.min(lado, alto) >= 9) {
                    const x0 = enColumna ? xFirma : xFirma - 5 - (lado + 2) * fotos.length + 2;
                    if (!enColumna) hastaDonde = x0 - 3;
                    fotos.forEach((f, n) => {
                        const xf = x0 + n * (lado + 2);
                        doc.addImage(recortada(f.imagen, lado, alto), 'JPEG', xf, arriba, lado, alto);
                        escribir(f.propia ? `Lo que mandó · ${f.resultado}` : `${f.resultado} · ${f.persona}`, xf, arriba + alto + 2.8, { talla: 7, color: GRIS, ancho: lado });
                    });
                    evidenciasFuera += x.evidencias.length - fotos.length;
                } else evidenciasFuera += x.evidencias.length;
            }
            // Causa, acción y fecha, cada una con su rótulo al principio de su
            // renglón: en uno solo se quedaban sin escribir la causa o la fecha.
            // Sin fotos, los renglones que quedan por encima de la firma van a
            // todo lo ancho.
            const X = M + 4, CAUSA = 'Causa', ACCION = 'Qué voy a hacer', FECHA = 'Fecha compromiso';
            const renglon = (n, partes) => {
                const z = y + tope + n * paso;
                const hasta = !fotos.length && z <= fin - 11 ? ANCHO - M - 4 : hastaDonde;
                let x1 = X;
                partes.forEach(([rotulo, parte]) => {
                    const x2 = parte === 1 ? hasta : x1 + (hasta - X) * parte;
                    const w = rotulo ? escribir(rotulo, x1, z - 0.6, { talla: 8, fuerte: true, color: GRIS }) + 1.5 : 0;
                    raya(x1 + w, x2, z);
                    x1 = x2 + 3;
                });
            };
            if (renglones === 1) renglon(1, [[CAUSA, 0.33], [ACCION, 0.36], ['Fecha', 1]]);
            else if (renglones === 2) { renglon(1, [[CAUSA, 1]]); renglon(2, [[ACCION, 0.62], ['Fecha', 1]]); }
            else {
                const deCausa = Math.max(1, Math.floor((renglones - 1) * 0.45));
                for (let n = 1; n < renglones; n++) renglon(n, [[n === 1 ? CAUSA : n === deCausa + 1 ? ACCION : '', 1]]);
                renglon(renglones, [[FECHA, 0.65]]);
            }
            escribir('Firma', xFirma, fin, { talla: 8.5, color: GRIS });
            raya(xFirma + 11, ANCHO - M - 4, fin + 0.3, NEGRO);
            y += h + SEPARACION;
        });
        if (g.enterado) {
            const z = y + 8.5;
            const w = escribir('Enterado', M + 4, z, { talla: 8.5, color: GRIS });
            cara(g.enterado, M + 7 + w, z - 5, 7.5);
            const w2 = escribir(g.enterado.nombre, M + 17 + w, z, { talla: 10, fuerte: true, ancho: 66 });
            escribir(g.enterado.puesto, M + 20 + w + w2, z, { talla: 8.5, color: GRIS, ancho: Math.max(8, 100 - w - w2) });
            const xf = ANCHO - M - ANCHO_FIRMA;
            escribir('Firma', xf, z, { talla: 8.5, color: GRIS });
            raya(xf + 11, ANCHO - M - 4, z + 0.3, NEGRO);
        }

        const ultima = doc.getNumberOfPages();
        for (let n = primera; ultima > primera && n <= ultima; n++) {
            doc.setPage(n);
            escribir(`Grupo de ${jefe.nombre} · página ${n - primera + 1} de ${ultima - primera + 1}`, M, ALTO - 7, { talla: 8, color: GRIS, ancho: UTIL });
        }
    });
    return { blob: doc.output('blob'), paginas: doc.getNumberOfPages(), evidenciasFuera };
};

const archivoDeHoja = (h) => new File([h.blob], h.nombre, { type: 'application/pdf' });
// La hoja de compartir es la que imprime en un teléfono; en una computadora se
// abre el PDF, que trae su propio botón de imprimir.
const seComparteLaHoja = (h) => {
    try { return matchMedia('(pointer: coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [archivoDeHoja(h)] }); }
    catch (e) { return false; }
};

window.tarjetaDeHojaDeReflexion = (id) => {
    const h = window.hojasDeReflexion[id];
    const esc = window.sanitizeForHTML;
    const n = document.createElement('div');
    n.className = 'asistente-mensaje';
    n.innerHTML = `
        <div class="asistente-mensaje-rotulo">PDF para imprimir · ${h.paginas} ${h.paginas === 1 ? 'página' : 'páginas'}</div>
        <div class="asistente-mensaje-texto"><strong>${esc(h.titulo)}</strong>${h.grupos.map(g => `\n• ${esc(g)}`).join('')}</div>
        <div class="asistente-mensaje-botones">
            <button type="button" data-descargar>Descargar</button>
            <button type="button" class="es-principal" data-imprimir>${seComparteLaHoja(h) ? 'Imprimir o enviar' : 'Abrir e imprimir'}</button>
        </div>`;
    n.querySelector('[data-descargar]').onclick = () => {
        const a = document.createElement('a');
        a.href = h.url = h.url || URL.createObjectURL(h.blob);
        a.download = h.nombre;
        document.body.appendChild(a); a.click(); a.remove();
    };
    n.querySelector('[data-imprimir]').onclick = () => {
        // Cerrar la hoja de compartir sin elegir también rechaza la promesa.
        if (seComparteLaHoja(h)) { navigator.share({ files: [archivoDeHoja(h)] }).catch(() => {}); return; }
        h.url = h.url || URL.createObjectURL(h.blob);
        window.open(h.url, '_blank');
    };
    return n;
};
