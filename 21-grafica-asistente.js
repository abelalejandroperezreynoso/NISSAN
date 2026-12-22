// --- LA GRÁFICA QUE HACE EL ASISTENTE ---
//
// Cómo ha ido mes a mes un departamento, el grupo de un jefe o la planta, en una
// imagen que sale en la conversación y se comparte por WhatsApp. Las cifras las
// saca `grafica_por_meses`, en `18-asistente.js`; aquí sólo se dibuja.
//
//   - **Es una imagen y no el SVG de las demás gráficas** (`graficaDeLinea`): se
//     manda fuera de la aplicación, donde no hay globo que tocar, así que cada
//     punto lleva su cifra escrita.
//   - **No se guarda en ningún sitio**: vive en memoria mientras dure la pantalla.

// { idDelUso: { titulo, texto, blob, url, nombre } }: las de esta pantalla.
window.graficasDelAsistente = {};

// `puntos`: los de `historialDeRevision`. Devuelve el PNG.
window.imagenDeGraficaMensual = async ({ titulo, subtitulo, puntos, nota }) => {
    const ANCHO = 860, ALTO = 690, M = 32;
    const IZQ = M + 56, DER = ANCHO - M, ARRIBA = 196, ABAJO = 540;
    const TINTA = '#1c1c1e', GRIS = '#6b7280', META = window.UMBRAL_CERTIFICACION;
    const lienzo = document.createElement('canvas');
    lienzo.width = ANCHO; lienzo.height = ALTO;
    const c = lienzo.getContext('2d');
    const letra = (talla, peso) => `${peso || 400} ${talla}px -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif`;
    const escribir = (t, x, y, { talla = 28, peso, color = TINTA, a = 'left', ancho } = {}) => {
        c.font = letra(talla, peso); c.fillStyle = color; c.textAlign = a;
        let s = String(t);
        if (ancho && c.measureText(s).width > ancho) {
            while (s && c.measureText(s + '…').width > ancho) s = s.slice(0, -1);
            s = s.trimEnd() + '…';
        }
        c.fillText(s, x, y);
    };
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, ANCHO, ALTO);

    const ultimo = puntos.filter(p => p.promedio !== null).pop();
    // Un nombre largo encoge la letra antes de recortarse.
    let talla = 46;
    while (talla > 32 && (c.font = letra(talla, 700), c.measureText(titulo).width > ANCHO - M * 2 - 180)) talla--;
    escribir(titulo, M, 68, { talla, peso: 700, ancho: ANCHO - M * 2 - 180 });
    escribir(subtitulo, M, 114, { talla: 29, color: GRIS, ancho: ANCHO - M * 2 - 180 });
    escribir(ultimo.promedio + '%', ANCHO - M, 78, { talla: 68, peso: 700, a: 'right' });
    escribir(ultimo.actual ? 'hoy' : ultimo.corta, ANCHO - M, 114, { talla: 29, color: GRIS, a: 'right' });

    const n = puntos.length;
    const x = (i) => IZQ + 36 + (DER - IZQ - 72) * (n === 1 ? 0.5 : i / (n - 1));
    const y = (v) => ABAJO - (ABAJO - ARRIBA) * v / 100;
    const raya = (v, color, trazos) => {
        c.strokeStyle = color; c.lineWidth = 2; c.setLineDash(trazos || []);
        c.beginPath(); c.moveTo(IZQ, y(v)); c.lineTo(DER, y(v)); c.stroke(); c.setLineDash([]);
    };
    [0, 50, 100].forEach(v => { raya(v, '#e5e7eb'); escribir(v, IZQ - 14, y(v) + 9, { talla: 25, color: '#9ca3af', a: 'right' }); });
    raya(META, '#16a34a', [10, 9]);
    escribir(META, IZQ - 14, y(META) + 9, { talla: 25, peso: 700, color: '#15803d', a: 'right' });

    const con = puntos.map((p, i) => ({ ...p, i })).filter(p => p.promedio !== null);
    c.strokeStyle = '#2563eb'; c.lineWidth = 6; c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    con.forEach((p, k) => c[k ? 'lineTo' : 'moveTo'](x(p.i), y(p.promedio)));
    c.stroke();

    // Con más de ocho meses las cifras van más chicas y sin el «%», que se tocarían.
    const muchos = n > 8;
    con.forEach((p, k) => {
        const px = x(p.i), py = y(p.promedio);
        c.beginPath(); c.arc(px, py, 14, 0, Math.PI * 2); c.fillStyle = '#ffffff'; c.fill();
        c.beginPath(); c.arc(px, py, 10.5, 0, Math.PI * 2); c.fillStyle = window.getColorScore(p.promedio); c.fill();
        // Del lado por el que no pasa la línea: debajo en un valle, encima en lo
        // demás; y nunca sobre los meses.
        const antes = con[k - 1], despues = con[k + 1];
        const valle = (!antes || antes.promedio > p.promedio) && (!despues || despues.promedio > p.promedio) && p.promedio > 14;
        const ty = valle ? py + 46 : py - 26;
        // En una bajada larga la línea pasa por encima a la izquierda, y en una
        // subida a la derecha: la cifra se aparta al otro lado.
        const baja = antes && despues && antes.promedio - p.promedio > 5 && p.promedio > despues.promedio;
        const sube = antes && despues && despues.promedio - p.promedio > 5 && p.promedio > antes.promedio;
        const tx = px + (baja ? 16 : sube ? -16 : 0);
        const t = muchos ? String(p.promedio) : p.promedio + '%';
        c.font = letra(muchos ? 28 : 32, 700); c.textAlign = 'center';
        c.lineWidth = 9; c.strokeStyle = '#ffffff'; c.strokeText(t, tx, ty);
        c.fillStyle = TINTA; c.fillText(t, tx, ty);
    });
    puntos.forEach((p, i) => {
        escribir(p.actual ? 'hoy' : p.corta, x(i), ABAJO + 46, { talla: muchos ? 25 : 28, peso: p.actual ? 700 : 400, color: p.promedio === null ? '#c4c9d1' : p.actual ? TINTA : GRIS, a: 'center' });
        // El año, donde empieza: en el primero y en enero.
        const f = p.referencia;
        if (f && (i === 0 || f.getMonth() === 0)) escribir(f.getFullYear(), x(i), ABAJO + 78, { talla: 22, color: '#9ca3af', a: 'center' });
    });

    c.strokeStyle = '#16a34a'; c.lineWidth = 3; c.setLineDash([10, 9]);
    c.beginPath(); c.moveTo(M, 648); c.lineTo(M + 48, 648); c.stroke(); c.setLineDash([]);
    escribir(`Meta ${META}%`, M + 60, 657, { talla: 25, color: GRIS });
    escribir(nota, ANCHO - M, 657, { talla: 23, color: GRIS, a: 'right', ancho: 590 });

    const blob = await new Promise(r => lienzo.toBlob(r, 'image/png'));
    if (!blob) throw new Error('No se pudo dibujar la gráfica.');
    return blob;
};

window.tarjetaDeGraficaDelAsistente = (id) => {
    const g = window.graficasDelAsistente[id];
    const archivo = () => new File([g.blob], g.nombre, { type: 'image/png' });
    let seComparte = false;
    try { seComparte = matchMedia('(pointer: coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [archivo()] }); } catch (e) { /* sin compartir */ }
    const n = document.createElement('div');
    n.className = 'asistente-mensaje';
    n.innerHTML = `
        <img class="asistente-grafica" src="${g.url}" width="860" height="690" alt="${window.sanitizeForHTML(g.texto)}">
        <div class="asistente-mensaje-botones">
            <button type="button" data-descargar${seComparte ? '' : ' class="es-principal"'}>Descargar</button>
            ${seComparte ? '<button type="button" class="es-principal" data-compartir>Compartir</button>' : ''}
        </div>`;
    n.querySelector('[data-descargar]').onclick = () => {
        const a = document.createElement('a');
        a.href = g.url; a.download = g.nombre;
        document.body.appendChild(a); a.click(); a.remove();
    };
    // Cerrar la hoja de compartir sin elegir también rechaza la promesa.
    if (seComparte) n.querySelector('[data-compartir]').onclick = () => { navigator.share({ files: [archivo()] }).catch(() => {}); };
    return n;
};
