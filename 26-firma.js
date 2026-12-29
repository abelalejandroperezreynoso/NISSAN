// ==========================================================================
// LA FIRMA ELECTRÓNICA
// ==========================================================================
// Una pregunta de firma se firma con el PIN: no se guarda ningún dibujo, que es
// un dato personal que se puede copiar. Lo que queda en la respuesta es quién,
// cuándo —con la hora de la base— y un código que la base apunta en su propio
// registro (`acceso_firmar`, en `sql/firma-electronica.sql`).
//
// Lo que se ve en su lugar es un **sello con un QR**. Es un QR de verdad, el más
// chico que lee la cámara de un teléfono (21 × 21), y dice el código de la firma y
// el número de empleado. No lleva a ninguna página ni prueba nada por sí solo: lo
// que respalda la firma es ese código en el registro de la base.
//
//     window.datosDeFirma(valor, respuesta)   // { nombre, numero, cuando, codigo, conPin } o null
//     window.dibujarQrDeFirma(c, x, y, lado, persona, codigo)
//     window.selloDeFirmaHtml(datos)          // el sello para una pantalla
//     await window.pedirFirma({ id, nombre, evaluacion })   // el valor a guardar, o null
//
// Las firmas de antes se pasaron a este formato con `firma: 'registrada'`
// (`sql/migrar-firmas-anteriores.sql`): tienen su código, pero **no se dice que
// llevan PIN**, que no lo llevaron. Una que todavía sea la dirección de una imagen
// —la de un teléfono sin actualizar— se enseña igual, con su folio.
(function () {
    const esc = (t) => window.sanitizeForHTML ? window.sanitizeForHTML(t) : String(t ?? '');
    const fichaDe = (id) => (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(id));

    window.datosDeFirma = (valor, r) => {
        if (!valor) return null;
        const nueva = typeof valor === 'object' && !!valor.codigo;
        if (!nueva && typeof valor !== 'string') return null;
        const conPin = nueva && valor.firma === 'pin';
        const numero = String((nueva && valor.por) || (r && r.employee_id) || '');
        const emp = fichaDe(numero);
        const f = new Date((nueva && valor.en) || (r && r.submitted_at));
        const dia = isNaN(f) ? '' : f.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
        return {
            conPin, numero,
            nombre: (emp && emp.name) || (nueva && valor.nombre) || '',
            // La hora sólo de las nuevas: la de las migradas no es la de la firma.
            cuando: conPin && dia ? `${dia}, ${f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` : dia,
            codigo: nueva ? valor.codigo : (r && r.id ? `Folio ${r.id}` : ''),
            titulo: conPin ? 'Firma electrónica' : 'Firma registrada'
        };
    };

    // ----- El QR ----------------------------------------------------------------
    // Versión 1, corrección M, alfanumérico: hasta 20 caracteres. Se hace aquí y no
    // con una librería porque es sólo este caso y la hoja se dibuja sin red.
    const ALFA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
    const LADO_QR = 21, DATOS = 16, CORRECCION = 10;
    const EXP = [], LOG = [];
    for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
    const por = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
    let generador = [1];
    for (let i = 0; i < CORRECCION; i++) {
        const g = new Array(generador.length + 1).fill(0);
        generador.forEach((v, k) => { g[k] ^= v; g[k + 1] ^= por(v, EXP[i]); });
        generador = g;
    }

    const bytesDeQr = (texto) => {
        let bits = '0010' + texto.length.toString(2).padStart(9, '0');
        for (let i = 0; i < texto.length; i += 2) {
            const a = ALFA.indexOf(texto[i]), b = i + 1 < texto.length ? ALFA.indexOf(texto[i + 1]) : -1;
            bits += b < 0 ? a.toString(2).padStart(6, '0') : (a * 45 + b).toString(2).padStart(11, '0');
        }
        bits += '0'.repeat(Math.min(4, DATOS * 8 - bits.length));
        bits += '0'.repeat((8 - bits.length % 8) % 8);
        const d = bits.match(/.{8}/g).map(b => parseInt(b, 2));
        for (let k = 0; d.length < DATOS; k++) d.push(k % 2 ? 0x11 : 0xEC);
        const resto = [...d, ...new Array(CORRECCION).fill(0)];
        for (let i = 0; i < DATOS; i++) {
            const m = resto[i];
            generador.forEach((g, k) => { resto[i + k] ^= por(g, m); });
        }
        return [...d, ...resto.slice(DATOS)];
    };

    const MASCARAS = [
        (f, c) => (f + c) % 2, (f) => f % 2, (f, c) => c % 3, (f, c) => (f + c) % 3,
        (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2, (f, c) => (f * c) % 2 + (f * c) % 3,
        (f, c) => ((f * c) % 2 + (f * c) % 3) % 2, (f, c) => ((f + c) % 2 + (f * c) % 3) % 2
    ];

    const armarQr = (bytes, mascara) => {
        const N = LADO_QR, m = Array.from({ length: N }, () => new Array(N).fill(null));
        // Las tres esquinas, con su margen, y las dos líneas de compás.
        [[0, 0], [0, N - 7], [N - 7, 0]].forEach(([f0, c0]) => {
            for (let f = -1; f < 8; f++) for (let c = -1; c < 8; c++) {
                if (!m[f0 + f] || m[f0 + f][c0 + c] === undefined) continue;
                const d = Math.max(Math.abs(f - 3), Math.abs(c - 3));
                m[f0 + f][c0 + c] = d === 3 || d <= 1 ? 1 : 0;
            }
        });
        for (let i = 8; i < N - 8; i++) m[6][i] = m[i][6] = i % 2 ? 0 : 1;
        // El formato: la corrección M es 00, y detrás la máscara.
        let resto = mascara << 10;
        for (let i = 14; i >= 10; i--) if (resto >> i & 1) resto ^= 0x537 << (i - 10);
        const formato = ((mascara << 10) | resto) ^ 0x5412, bit = (i) => formato >> i & 1;
        for (let i = 0; i < 15; i++) {
            m[i < 6 ? i : i < 8 ? i + 1 : N - 15 + i][8] = bit(i);
            m[8][i < 8 ? N - 1 - i : i < 9 ? 7 : 14 - i] = bit(i);
        }
        m[N - 8][8] = 1;
        let n = 0;
        for (let c = N - 1, sube = true; c > 0; c -= 2, sube = !sube) {
            if (c === 6) c--;
            for (let k = 0; k < N; k++) {
                const f = sube ? N - 1 - k : k;
                [c, c - 1].forEach(cc => {
                    if (m[f][cc] !== null) return;
                    m[f][cc] = (bytes[n >> 3] >> (7 - n % 8) & 1) ^ (MASCARAS[mascara](f, cc) === 0 ? 1 : 0);
                    n++;
                });
            }
        }
        return m;
    };

    // La máscara más pareja: sin manchas de 2 × 2 ni rachas largas del mismo color.
    const castigo = (m) => {
        let p = 0;
        const N = LADO_QR;
        for (let f = 0; f < N; f++) for (let c = 0; c < N; c++) {
            const v = m[f][c];
            if (f && c && v === m[f - 1][c] && v === m[f][c - 1] && v === m[f - 1][c - 1]) p += 3;
            if (c > 3 && [1, 2, 3, 4].every(k => m[f][c - k] === v)) p += 2;
            if (f > 3 && [1, 2, 3, 4].every(k => m[f - k][c] === v)) p += 2;
        }
        return p;
    };

    window.textoDelQrDeFirma = (persona, codigo) => {
        const limpio = (t) => String(t ?? '').toUpperCase().split('').filter(l => ALFA.includes(l)).join('');
        const entero = `${limpio(codigo)} ${limpio(persona)}`.trim();
        return entero.length <= 20 ? entero : limpio(codigo).slice(0, 20);
    };

    window.dibujarQrDeFirma = (c, x, y, lado, persona, codigo) => {
        const bytes = bytesDeQr(window.textoDelQrDeFirma(persona, codigo));
        const m = MASCARAS.map((_, k) => armarQr(bytes, k)).reduce((a, b) => castigo(b) < castigo(a) ? b : a);
        // Dos módulos de blanco alrededor; la hoja, que es blanca, pone el resto.
        const u = lado / (LADO_QR + 4);
        c.save();
        c.fillStyle = '#fff'; c.fillRect(x, y, lado, lado);
        c.fillStyle = '#111';
        c.beginPath();
        m.forEach((fila, f) => fila.forEach((v, k) => { if (v) c.rect(x + (k + 2) * u, y + (f + 2) * u, u, u); }));
        c.fill();
        c.restore();
    };

    window.imagenDeQrDeFirma = (persona, codigo) => {
        const l = document.createElement('canvas');
        l.width = l.height = (LADO_QR + 4) * 10;
        window.dibujarQrDeFirma(l.getContext('2d'), 0, 0, l.width, persona, codigo);
        return l.toDataURL('image/png');
    };

    window.selloDeFirmaHtml = (d) => `
        <div class="sello-firma">
            <img src="${window.imagenDeQrDeFirma(d.numero, d.codigo)}" alt="Código QR de la firma" class="sello-firma-qr">
            <div class="sello-firma-texto">
                <span class="sello-firma-titulo">${esc(d.titulo)}</span>
                <span class="sello-firma-nombre">${esc(d.nombre)}</span>
                <span>No. ${esc(d.numero)}</span>
                <span>${esc(d.cuando)}</span>
                <span class="sello-firma-codigo">${esc(d.codigo)}</span>
            </div>
        </div>`;

    // ----- La pregunta, al contestarla -----------------------------------------
    window.firmaDePreguntaHtml = (q) => `
        <label for="chk-firma-${q.id}" class="asistencia-registro firma-electronica">
            <input type="checkbox" id="chk-firma-${q.id}" class="resp-firma" data-id="${q.id}" onchange="window.pintarAsistencia(this)">
            <span class="asistencia-texto">
                <span class="asistencia-titulo">Firmar</span>
                <span class="asistencia-ayuda">Confirmas con tu PIN al enviar.</span>
            </span>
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
