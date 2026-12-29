// ==========================================================================
// LA FIRMA ELECTRÓNICA
// ==========================================================================
// Una pregunta de firma se firma con el PIN: no se guarda ningún dibujo, que es
// un dato personal que se puede copiar. Lo que queda en la respuesta es quién,
// cuándo —con la hora de la base— y un código que la base apunta en su propio
// registro (`acceso_firmar`, en `sql/firma-electronica.sql`).
//
// Lo que se ve en su lugar es un **sello**: un patrón de líneas como el de los
// billetes. Las curvas salen del número de empleado, así que es siempre el mismo
// para la misma persona; el aro de fuera sale del código, así que cada firma
// lleva el suyo. No es un secreto ni prueba nada por sí solo: es una cara
// reconocible para la firma. Lo que la respalda es el código.
//
//     window.datosDeFirma(valor, respuesta)   // { nombre, numero, cuando, codigo, conPin } o null
//     window.dibujarPatronDeFirma(c, x, y, lado, persona, codigo)
//     window.selloDeFirmaHtml(datos)          // el sello para una pantalla
//     await window.pedirFirma({ id, nombre, evaluacion })   // el valor a guardar, o null
//
// Las firmas de antes son la dirección de una imagen. Se enseñan también con su
// sello y **sin decir que llevan PIN**, que no lo llevaron.
(function () {
    const esc = (t) => window.sanitizeForHTML ? window.sanitizeForHTML(t) : String(t ?? '');
    const fichaDe = (id) => (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(id));

    window.datosDeFirma = (valor, r) => {
        if (!valor) return null;
        const conPin = typeof valor === 'object' && !!valor.codigo;
        if (!conPin && typeof valor !== 'string') return null;
        const numero = String((conPin && valor.por) || (r && r.employee_id) || '');
        const emp = fichaDe(numero);
        const f = new Date((conPin && valor.en) || (r && r.submitted_at));
        const dia = isNaN(f) ? '' : f.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
        return {
            conPin, numero,
            nombre: (emp && emp.name) || (conPin && valor.nombre) || '',
            // La hora sólo de las nuevas: la de las migradas no es la de la firma.
            cuando: conPin && dia ? `${dia}, ${f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` : dia,
            codigo: conPin ? valor.codigo : (r && r.id ? `Folio ${r.id}` : ''),
            titulo: conPin ? 'Firma electrónica' : 'Firma registrada'
        };
    };

    // Números repetibles a partir de un texto: lo mismo entra, lo mismo sale.
    const azarDe = (texto) => {
        let h = 2166136261;
        for (const ch of String(texto)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
        return () => {
            h = (h + 0x6D2B79F5) | 0;
            let t = Math.imul(h ^ (h >>> 15), 1 | h);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    };

    const TINTAS = ['#1e3a8a', '#1d4ed8', '#0f766e', '#4c1d95', '#0c4a6e', '#334155'];

    window.dibujarPatronDeFirma = (c, x, y, lado, persona, codigo) => {
        const azar = azarDe(`persona:${persona}`);
        const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
        const R = lado / 2, cx = x + R, cy = y + R;
        c.save();
        c.lineJoin = 'round';
        c.strokeStyle = c.fillStyle = TINTAS[entre(0, TINTAS.length - 1)];
        // Tres coronas de ondas entrelazadas, de fuera adentro. Cada una son varias
        // copias de la misma onda, corridas un poco: es lo que teje la malla.
        const puntas = entre(5, 11), giro = azar() * Math.PI;
        [[0.60, 0.20, puntas, 9], [0.36, 0.15 + azar() * 0.06, entre(3, 8), 7], [0.14, 0.09 + azar() * 0.04, entre(3, 6), 5]].forEach(([medio, onda, n, copias], capa) => {
            const rizo = entre(2, 4), peso = 0.15 + azar() * 0.3;
            c.lineWidth = lado * (capa ? 0.0050 : 0.0042);
            for (let k = 0; k < copias; k++) {
                const fase = giro + (k / copias) * (Math.PI * 2);
                c.beginPath();
                for (let i = 0; i <= 360; i++) {
                    const a = (i / 360) * Math.PI * 2;
                    const r = R * (medio + onda * ((1 - peso) * Math.sin(n * a + fase) + peso * Math.sin(n * rizo * a - fase)));
                    const px = cx + r * Math.cos(a), py = cy + r * Math.sin(a);
                    i ? c.lineTo(px, py) : c.moveTo(px, py);
                }
                c.stroke();
            }
        });
        // El aro del código: 48 rayas, largas o cortas.
        const deLaFirma = azarDe(`firma:${codigo}`);
        c.lineWidth = lado * 0.011;
        for (let i = 0; i < 48; i++) {
            const a = (i / 48) * Math.PI * 2 - Math.PI / 2, dentro = R * (deLaFirma() < 0.5 ? 0.86 : 0.92);
            c.beginPath();
            c.moveTo(cx + dentro * Math.cos(a), cy + dentro * Math.sin(a));
            c.lineTo(cx + R * 0.985 * Math.cos(a), cy + R * 0.985 * Math.sin(a));
            c.stroke();
        }
        c.restore();
    };

    window.imagenDePatronDeFirma = (persona, codigo, lado = 240) => {
        const l = document.createElement('canvas');
        l.width = l.height = lado;
        window.dibujarPatronDeFirma(l.getContext('2d'), 0, 0, lado, persona, codigo);
        return l.toDataURL('image/png');
    };

    window.selloDeFirmaHtml = (d) => `
        <div class="sello-firma">
            <img src="${window.imagenDePatronDeFirma(d.numero, d.codigo)}" alt="" class="sello-firma-patron">
            <div class="sello-firma-texto">
                <span class="sello-firma-titulo">${esc(d.titulo)}</span>
                <span class="sello-firma-nombre">${esc(d.nombre)}</span>
                <span>No. ${esc(d.numero)}</span>
                <span>${esc(d.cuando)}</span>
                <span class="sello-firma-codigo">${esc(d.codigo)}</span>
            </div>
        </div>`;

    // ----- La pregunta, al contestarla -----------------------------------------
    window.firmaDePreguntaHtml = (q, quien) => `
        <label for="chk-firma-${q.id}" class="asistencia-registro firma-electronica">
            <input type="checkbox" id="chk-firma-${q.id}" class="resp-firma" data-id="${q.id}" onchange="window.pintarAsistencia(this)">
            <span class="asistencia-texto">
                <span class="asistencia-titulo">Firmar</span>
                <span class="asistencia-ayuda">Confirmas con tu PIN al enviar.</span>
            </span>
            ${quien ? `<img src="${window.imagenDePatronDeFirma(quien, '')}" alt="" class="firma-electronica-patron">` : ''}
        </label>`;

    // ----- Pedir el PIN ---------------------------------------------------------
    let alTerminar = null, datos = null, creando = false, ocupada = false;
    const $ = (id) => document.getElementById(id);

    const montar = () => {
        if ($('modal-firma')) return;
        const d = document.createElement('div');
        // Por encima de la hoja de contestar, que va en 999999.
        d.innerHTML = `
        <div id="modal-firma" class="hoja-overlay" style="z-index:1000001; display:none;">
            <div class="hoja-contenido" style="max-width:420px; overflow-y:auto; padding:12px 20px 24px;">
                <div class="hoja-encabezado">
                    <div style="min-width:0;">
                        <h3 class="hoja-titulo" id="firma-titulo"></h3>
                        <div class="hoja-subtitulo" id="firma-subtitulo"></div>
                    </div>
                    <button type="button" onclick="window.cerrarFirma()" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button>
                </div>
                <img id="firma-patron" class="firma-hoja-patron" alt="">
                <p id="firma-explica" class="firma-hoja-texto"></p>
                <div id="firma-correo-campo" class="form-group" hidden>
                    <label for="inp-firma-correo">Correo de la empresa (si tienes)</label>
                    <input type="email" id="inp-firma-correo" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="email" placeholder="nombre@nissan.com.mx">
                </div>
                <input type="password" id="inp-firma-pin" data-cajas-pin inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="PIN">
                <div id="firma-error" class="firma-hoja-error" role="alert"></div>
                <button type="button" id="btn-firma" class="firma-hoja-boton" onclick="window.confirmarFirma()"></button>
            </div>
        </div>`;
        document.body.appendChild(d.firstElementChild);
        window.montarCajasDePin($('modal-firma'));
        $('inp-firma-pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); window.confirmarFirma(); } });
    };

    const pintar = () => {
        $('firma-titulo').innerText = creando ? 'Crea tu PIN' : 'Firma con tu PIN';
        $('firma-subtitulo').innerText = datos.nombre || '';
        $('firma-explica').innerText = creando
            ? 'Todavía no tienes PIN. Elige 4 números: con ellos firmas ahora y entras a la aplicación.'
            : 'Al firmar confirmas que leíste y entendiste. Queda registrado tu nombre, la fecha y la hora.';
        $('firma-correo-campo').hidden = !creando;
        $('btn-firma').innerText = creando ? 'Crear PIN y firmar' : 'Firmar';
    };
    const error = (texto) => {
        $('firma-error').innerText = texto || '';
        const cajas = $('inp-firma-pin').closest('.pin-cajas');
        if (cajas) { cajas.classList.remove('con-error'); if (texto) { void cajas.offsetWidth; cajas.classList.add('con-error'); } }
    };
    const terminar = (valor) => {
        const seguir = alTerminar;
        alTerminar = null; datos = null;
        const h = $('modal-firma');
        if (h) h.style.display = 'none';
        if ($('inp-firma-pin')) $('inp-firma-pin').value = '';
        if (seguir) seguir(valor);
    };
    const textoDe = (r) => r.motivo === 'incorrecto'
        ? 'PIN incorrecto.' + (r.restantes <= 3 ? ` Te ${r.restantes === 1 ? 'queda 1 intento' : `quedan ${r.restantes} intentos`} antes de que se bloquee.` : '')
        : window.textoDeAcceso(r);

    // Mientras se está firmando no se cierra: la firma podría quedar apuntada y
    // la encuesta sin enviar.
    window.cerrarFirma = () => { if (!ocupada) terminar(null); };

    window.pedirFirma = async ({ id, nombre, evaluacion }) => {
        // Con el PIN vacío la base sólo dice en qué estado está esa persona.
        const r = await window.llamarAcceso('acceso_firmar', { p_numero: String(id), p_pin: '', p_evaluacion: Number(evaluacion) || null });
        if (r.motivo !== 'falta_pin' && r.motivo !== 'sin_pin') throw new Error(textoDe(r));
        montar();
        creando = r.motivo === 'sin_pin';
        datos = { id: String(id), nombre, evaluacion: Number(evaluacion) || null };
        pintar();
        $('firma-patron').src = window.imagenDePatronDeFirma(datos.id, '');
        $('inp-firma-pin').value = '';
        $('inp-firma-correo').value = '';
        error('');
        $('modal-firma').style.display = 'flex';
        requestAnimationFrame(() => setTimeout(() => $('inp-firma-pin').focus(), 60));
        return new Promise(ok => { alTerminar = ok; });
    };

    window.confirmarFirma = async () => {
        if (!datos || ocupada) return;
        const pin = $('inp-firma-pin').value.trim(), d = datos;
        if (!/^\d{4}$/.test(pin)) { error('Escribe los 4 números de tu PIN.'); return; }
        const correo = creando ? $('inp-firma-correo').value.trim().toLowerCase() : '';
        if (correo && !/^[^@\s]+@nissan\.com(\.mx)?$/.test(correo)) { error(window.textoDeAcceso({ motivo: 'correo' })); return; }
        ocupada = true;
        $('btn-firma').disabled = true;
        $('btn-firma').innerText = 'Firmando…';
        error('');
        try {
            if (creando) {
                const a = await window.llamarAcceso('acceso_activar', { p_numero: d.id, p_nombre: '', p_pin: pin, p_correo: correo });
                if (!a.ok && a.motivo !== 'ya_tiene_pin') { error(textoDe(a)); return; }
                creando = false;
                // La sesión que abre el alta se queda sólo si este teléfono es suyo.
                let suya = false;
                try { suya = String(JSON.parse(localStorage.getItem('usuarioLogueado')).id) === d.id; } catch (e) { /* sin sesión */ }
                if (a.ok && a.token) {
                    if (suya && !window.tokenDeSesion()) {
                        localStorage.setItem('tokenSesion', a.token);
                        localStorage.setItem('tokenSesionDe', d.id);
                    } else window.llamarAcceso('acceso_cerrar_sesion', { p_token: a.token });
                }
            }
            const r = await window.llamarAcceso('acceso_firmar', { p_numero: d.id, p_pin: pin, p_evaluacion: d.evaluacion });
            if (!r.ok) { $('inp-firma-pin').value = ''; error(textoDe(r)); return; }
            terminar({ firma: 'pin', codigo: r.codigo, en: r.en, por: d.id, nombre: d.nombre });
        } finally {
            ocupada = false;
            $('btn-firma').disabled = false;
            if (datos) { const m = $('firma-error').innerText; pintar(); $('firma-error').innerText = m; }
        }
    };
})();
