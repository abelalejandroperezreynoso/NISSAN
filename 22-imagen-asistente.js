// --- LA CONVERSACIÓN COMO IMAGEN ---
//
// «Copiar como imagen» del menú «…» del asistente: la conversación entera —no
// sólo lo que cabe en la pantalla— tal como se está viendo, sin el encabezado,
// sin el redactor y sin los botones, que en una imagen no sirven.
//
//   - **Se fotografía una copia, no la pantalla**: se clona lo dibujado en un
//     taller fuera de la vista, con el mismo ancho y las mismas clases, así que
//     cualquier cosa nueva que aprenda a dibujar la conversación sale también.
//   - **La pinta html2canvas**, la misma librería que convierte una
//     presentación en páginas. No sabe de `object-fit`, y por eso las fotos
//     adjuntas pasan a ser fondos.
//   - **El portapapeles se pide antes de tener la imagen**: Safari sólo lo deja
//     dentro del toque, así que se le entrega la promesa.
//   - **Una conversación muy larga sale en varias imágenes**, cortadas entre
//     bloques: Safari no admite un lienzo de más de 16 millones de píxeles y
//     encoger la letra la dejaría sin poder leerse. El portapapeles lleva una
//     sola, así que ahí —y donde no deje copiar— sale la ficha de compartir o
//     descargar.

const MAX_PIXELES_CONVERSACION = 16e6;
const MAX_LADO_CONVERSACION = 16000;

const tallerDeConversacion = () => {
    const cont = document.getElementById('asistente-mensajes');
    const taller = document.createElement('div');
    taller.className = 'asistente-pantalla asistente-taller';
    // 792 = la columna de lectura de 760 con sus márgenes: en una computadora
    // no se copia el aire de los lados.
    taller.style.width = Math.min(cont.clientWidth, 792) + 'px';
    const copia = cont.cloneNode(true);
    copia.removeAttribute('id');
    copia.querySelectorAll('.asistente-mensaje-botones, .asistente-cambio-botones, .asistente-lote').forEach(n => n.remove());
    copia.querySelectorAll('.asistente-usuario-imagenes img').forEach(img => {
        const foto = document.createElement('div');
        foto.className = 'asistente-taller-foto';
        foto.style.backgroundImage = `url("${img.src}")`;
        img.replaceWith(foto);
    });
    // html2canvas pinta la viñeta del color del renglón y no del de `::marker`:
    // el renglón se pone gris (estilos.css) y su texto va aparte.
    copia.querySelectorAll('.asistente-texto li').forEach(li => {
        const texto = document.createElement('span');
        texto.append(...li.childNodes);
        li.appendChild(texto);
    });
    taller.appendChild(copia);
    document.body.appendChild(taller);
    return taller;
};

// Dónde se puede cortar: al final de cada renglón, tarjeta o párrafo. No tras
// una pregunta, que se quedaría en otra imagen que su respuesta.
const cortesDeConversacion = (taller, alto, maximo) => {
    const arriba = taller.getBoundingClientRect().top;
    const finales = [...taller.querySelectorAll('.asistente-turno > *, .asistente-texto > *, .asistente-texto li, .asistente-tabla tr')]
        .map(n => Math.ceil(n.getBoundingClientRect().bottom - arriba + 4)).sort((a, b) => a - b);
    const tramos = [];
    let y = 0;
    while (alto - y > maximo) {
        const hasta = finales.filter(f => f > y + maximo / 2 && f <= y + maximo).pop() || y + maximo;
        tramos.push([y, hasta - y]);
        y = hasta;
    }
    tramos.push([y, alto - y]);
    return tramos;
};

// Devuelve los PNG, casi siempre uno.
window.imagenesDeConversacionAsistente = async () => {
    // La copia se toma ya, antes de esperar a la librería.
    const taller = tallerDeConversacion();
    try {
        await window.cargarLibreria(window.LIBRERIAS_CONVERSION.lienzo);
        await Promise.all([...taller.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
        const ancho = taller.offsetWidth, alto = taller.offsetHeight;
        const cabe = (escala) => Math.floor(Math.min(MAX_PIXELES_CONVERSACION / (ancho * escala * escala), MAX_LADO_CONVERSACION / escala));
        const escala = alto <= cabe(3) ? 3 : 2;
        const blobs = [];
        for (const [y, h] of cortesDeConversacion(taller, alto, cabe(escala))) {
            const lienzo = await window.html2canvas(taller, {
                scale: escala, x: 0, y, width: ancho, height: h, backgroundColor: '#f0f2f5', logging: false,
                // El resto de la aplicación no se clona: sólo haría esperar.
                ignoreElements: (n) => n.parentElement === document.body && n !== taller
            });
            const blob = await new Promise(r => lienzo.toBlob(r, 'image/png'));
            lienzo.width = lienzo.height = 0;
            if (!blob) throw new Error('No se pudo dibujar la imagen.');
            blobs.push(blob);
        }
        return blobs;
    } finally {
        taller.remove();
    }
};

window.copiarImagenAsistente = async () => {
    const a = window.asistente;
    if (a.ocupado || a.haciendoImagen || !document.querySelector('#asistente-mensajes .asistente-usuario, #asistente-mensajes .asistente-usuario-imagenes')) return;
    a.haciendoImagen = true;
    const decir = (texto) => {
        const sub = document.getElementById('subtitulo-asistente');
        if (sub && !a.ocupado) sub.textContent = texto;
    };
    window.quitarFichaDeImagen();
    clearTimeout(window.__avisoCopiaAsistente);
    decir('Preparando la imagen…');
    let final = '';
    try {
        const trabajo = window.imagenesDeConversacionAsistente();
        let copia = Promise.resolve(false);
        try {
            const una = trabajo.then(b => { if (b.length > 1) throw new Error('Son varias'); return b[0]; });
            una.catch(() => {});
            copia = navigator.clipboard.write([new ClipboardItem({ 'image/png': una })]).then(() => true, () => false);
        } catch (e) { /* sin portapapeles de imágenes: sale la ficha */ }
        const blobs = await trabajo;
        if (await copia) final = 'Imagen copiada';
        else { fichaDeImagen(blobs); final = blobs.length > 1 ? `${blobs.length} imágenes listas` : 'Imagen lista'; }
    } catch (e) {
        console.error('Imagen de la conversación:', e);
        final = 'No se pudo hacer la imagen';
    }
    a.haciendoImagen = false;
    decir(final);
    window.__avisoCopiaAsistente = setTimeout(() => {
        if (!a.ocupado && a.pantalla === 'chat') window.pintarEstadoAsistente(false);
    }, 2400);
};

window.quitarFichaDeImagen = () => {
    const f = document.getElementById('asistente-ficha-imagen');
    if (f) f.remove();
};

// Compartir necesita un toque nuevo —el del menú ya se gastó esperando el
// dibujo—, así que se ofrece en una ficha abajo.
const fichaDeImagen = (blobs) => {
    const pantalla = document.querySelector('#modal-asistente .asistente-pantalla');
    const nombre = (i) => `conversacion-asistente${blobs.length > 1 ? '-' + (i + 1) : ''}.png`;
    const archivos = blobs.map((b, i) => new File([b], nombre(i), { type: 'image/png' }));
    let seComparte = false;
    try { seComparte = !!navigator.canShare && navigator.canShare({ files: archivos }); } catch (e) { /* sin compartir */ }
    const f = document.createElement('div');
    f.id = 'asistente-ficha-imagen';
    f.className = 'asistente-mensaje asistente-ficha-imagen';
    f.innerHTML = `
        <div class="asistente-mensaje-texto"><strong>${blobs.length > 1 ? `La conversación en ${blobs.length} imágenes` : 'La conversación en imagen'}</strong></div>
        <div class="asistente-mensaje-botones">
            <button type="button" data-cerrar>Cerrar</button>
            <button type="button" data-descargar${seComparte ? '' : ' class="es-principal"'}>Descargar</button>
            ${seComparte ? '<button type="button" class="es-principal" data-compartir>Compartir</button>' : ''}
        </div>`;
    f.querySelector('[data-cerrar]').onclick = window.quitarFichaDeImagen;
    f.querySelector('[data-descargar]').onclick = async () => {
        window.quitarFichaDeImagen();
        for (const archivo of archivos) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(archivo); a.download = archivo.name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
            // Varias descargas pegadas: el navegador se queda sólo con una.
            await new Promise(r => setTimeout(r, 400));
        }
    };
    if (seComparte) f.querySelector('[data-compartir]').onclick = () => {
        navigator.share({ files: archivos }).then(window.quitarFichaDeImagen, () => {});
    };
    pantalla.appendChild(f);
};
