// --- LA HOJA DE REFLEXIÓN ---
//
// Una hoja en papel por supervisor general: cómo va su grupo, qué tiene
// atrasado y un recuadro para él y para cada supervisor y staff suyo con
// pendientes, donde escriben su reflexión a mano y firman. La pide el asistente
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

// `grupos`: [{ general, integrantes, personas, atraso, bajas }]. Tamaño carta,
// en milímetros.
window.pdfDeHojasDeReflexion = async (grupos) => {
    await window.cargarLibreria(window.LIBRERIA_PDF);
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'letter' });
    const ANCHO = doc.internal.pageSize.getWidth(), ALTO = doc.internal.pageSize.getHeight();
    const M = 15, UTIL = ANCHO - M * 2, FONDO = ALTO - 16, RENGLON = 8;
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
    const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
    const desglose = (x) => [
        x.sin_contestar && `${x.sin_contestar} sin contestar`,
        x.por_firmar && `${x.por_firmar} por firmar`,
        x.por_calificar && `${x.por_calificar} por calificar`
    ].filter(Boolean).join(', ');
    const fecha = new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });

    grupos.forEach((g, i) => {
        if (i) doc.addPage();
        const primera = doc.getNumberOfPages();
        const jefe = g.general;

        escribir('Hoja de reflexión', M, 22, { talla: 20, fuerte: true });
        escribir(fecha, ANCHO - M, 22, { color: GRIS, derecha: true });
        escribir(`Grupo de ${jefe.nombre}`, M, 30, { talla: 13, fuerte: true, ancho: UTIL });
        escribir([jefe.puesto, jefe.departamento, cuenta(g.personas, 'persona', 'personas')].filter(Boolean).join(' · '), M, 35.5, { color: GRIS, ancho: UTIL });

        doc.setFillColor(242, 242, 247);
        doc.roundedRect(M, 40, UTIL, 19, 3, 3, 'F');
        const mitad = M + UTIL / 2;
        escribir('Resultado del grupo', M + 5, 46, { talla: 8.5, color: GRIS });
        const largo = escribir(jefe.resultado === null ? 'Sin resultados' : jefe.resultado + '%', M + 5, 54.5, { talla: 17, fuerte: true });
        if (jefe.resultado !== null) escribir(`meta ${META}%`, M + 8 + largo, 54.5, { talla: 9, color: GRIS });
        escribir('Pendientes del grupo', mitad, 46, { talla: 8.5, color: GRIS });
        const largo2 = escribir(String(jefe.pendientes), mitad, 54.5, { talla: 17, fuerte: true });
        escribir(desglose(jefe), mitad + largo2 + 3, 54.5, { talla: 9, color: GRIS, ancho: UTIL / 2 - largo2 - 7 });

        let y = 67;
        const lista = (titulo, filas, rotuloDeMas) => {
            if (!filas.length) return;
            escribir(titulo, M, y, { fuerte: true });
            y += 5.5;
            filas.slice(0, 5).forEach(([a, b]) => {
                escribir(a, M, y, { talla: 9.5, ancho: UTIL - 45 });
                escribir(b, ANCHO - M, y, { talla: 9.5, derecha: true });
                raya(M, ANCHO - M, y + 1.7, [229, 229, 234]);
                y += 5.6;
            });
            if (filas.length > 5) { escribir(`y ${filas.length - 5} ${rotuloDeMas}`, M, y, { talla: 9, color: GRIS }); y += 5.6; }
            y += 2.5;
        };
        lista('Encuestas sin contestar', g.atraso.map(x => [x.encuesta, cuenta(x.faltan, 'persona', 'personas')]), 'encuestas más');
        lista(`Clasificaciones abajo de ${META}%`, g.bajas.map(x => [x.clasificacion, x.resultado + '%']), 'clasificaciones más');

        const instrucciones = () => {
            escribir('Reflexión de cada responsable', M, y, { talla: 12, fuerte: true });
            escribir('¿Por qué tenemos este atraso? ¿Qué voy a hacer para resolverlo y para cuándo? Cada cifra incluye a la gente a su cargo.', M, y + 5, { talla: 9, color: GRIS, ancho: UTIL });
            y += 9;
        };
        const gente = [jefe, ...g.integrantes];
        // El título, los renglones y la firma de un recuadro. Con tres renglones
        // se sabe cuántas páginas hacen falta; el sitio que sobra en ellas se
        // reparte en más renglones para escribir.
        const alto = (n) => 12 + n * RENGLON + 13;
        y += 3;
        const paginasCon = (n) => {
            let p = 1, z = y + 9;
            if (z + alto(n) > FONDO) { p++; z = 29; }
            gente.forEach(() => { if (z + alto(n) > FONDO) { p++; z = 16; } z += alto(n) + 3; });
            return p;
        };
        let renglones = 3;
        while (renglones < 7 && paginasCon(renglones + 1) === paginasCon(3)) renglones++;

        // Sin sitio para el primer recuadro, el título se va con él.
        if (y + 9 + alto(renglones) > FONDO) { doc.addPage(); y = 20; }
        instrucciones();
        gente.forEach(x => {
            const h = alto(renglones);
            if (y + h > FONDO) { doc.addPage(); y = 16; }
            doc.setDrawColor(...LINEA); doc.setLineWidth(0.3);
            doc.roundedRect(M, y, UTIL, h, 3, 3, 'S');
            const estado = [x.resultado === null ? null : x.resultado + '%', x.pendientes ? cuenta(x.pendientes, 'pendiente', 'pendientes') : 'al día'].filter(Boolean).join(' · ');
            const w = escribir(estado, ANCHO - M - 4, y + 6, { fuerte: true, derecha: true });
            escribir(x.nombre, M + 4, y + 6, { talla: 11, fuerte: true, ancho: UTIL - w - 14 });
            const detalle = desglose(x);
            const w2 = detalle ? escribir(detalle, ANCHO - M - 4, y + 10.5, { talla: 8.5, color: GRIS, derecha: true }) : 0;
            escribir(x.puesto, M + 4, y + 10.5, { talla: 8.5, color: GRIS, ancho: UTIL - w2 - 14 });
            for (let n = 1; n <= renglones; n++) raya(M + 4, ANCHO - M - 4, y + 11 + n * RENGLON);
            const pie = y + h - 3.5;
            escribir('Firma', M + 4, pie, { talla: 9, color: GRIS });
            raya(M + 15, M + 115, pie + 0.5, NEGRO);
            escribir('Fecha', M + 122, pie, { talla: 9, color: GRIS });
            raya(M + 133, ANCHO - M - 4, pie + 0.5, NEGRO);
            y += h + 3;
        });

        const ultima = doc.getNumberOfPages();
        for (let n = primera; n <= ultima; n++) {
            doc.setPage(n);
            escribir(`Grupo de ${jefe.nombre}`, M, ALTO - 9, { talla: 8, color: GRIS, ancho: UTIL - 40 });
            escribir(`Página ${n - primera + 1} de ${ultima - primera + 1}`, ANCHO - M, ALTO - 9, { talla: 8, color: GRIS, derecha: true });
        }
    });
    return { blob: doc.output('blob'), paginas: doc.getNumberOfPages() };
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
