// ==========================================
// 1-config.js (V3 FINAL: CONTROL GLOBAL + MONITOR)
// ==========================================

// --- CREDENCIALES SUPABASE ---
const SUPABASE_URL = 'https://gyoyubhftsbihzpivzrf.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5b3l1YmhmdHNiaWh6cGl2enJmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgzMTIxODEsImV4cCI6MjA4Mzg4ODE4MX0.bccD9hulGvQo1A367regqLUronJYQPLdnQ9KnIII5XU';

// Inicializamos el cliente
// Cada petición lleva el token de la sesión en `x-sesion`: la clave de arriba la ve
// cualquiera, así que lo que abre las tablas es esto (`sql/cierre-de-la-base.sql`).
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    global: {
        fetch: (url, opciones = {}) => {
            const encabezados = new Headers(opciones.headers);
            const token = window.tokenDeSesion && window.tokenDeSesion();
            if (token) encabezados.set('x-sesion', token);
            return window.fetch(url, { ...opciones, headers: encabezados });
        }
    }
});

// --- VARIABLES GLOBALES DEL SISTEMA ---
window.PASSWORD_ADMIN = "ensamble";

// --- VERSIÓN DE LA APLICACIÓN ---
// Se sube a mano en cada cambio que tenga que llegar a los teléfonos, y tiene
// que coincidir con la de `version.json` (`./subir-version.sh` cambia las dos
// y las etiquetas `?v=` de las tres pantallas de una vez). Es lo único que
// permite que un dispositivo con el JavaScript viejo cargado se entere de que
// hay una versión nueva; ver el bloque «Comprobación de versión» al final de
// este archivo.
window.VERSION_APP = '2026-12-30-11';

// --- CONFIGURACIÓN DE CONSUMO DE DATOS (GLOBAL) ---
// Valor inicial (se actualiza automáticamente al conectar con la BD)
window.MODO_AHORRO_DATOS = false;

// Función para descargar la orden del Administrador desde la Nube
window.cargarConfiguracionGlobal = async () => {
    try {
        const { data, error } = await sb
            .from('system_config')
            .select('value')
            .eq('key', 'ahorro_datos')
            .single();
            
        if (data) {
            window.MODO_AHORRO_DATOS = data.value;
            console.log("☁️ Configuración sincronizada. Ahorro Activo:", window.MODO_AHORRO_DATOS);
            
            // Si el botón de admin ya existe en la pantalla, actualizamos su color
            const btn = document.getElementById('btn-toggle-ahorro');
            if(btn && window.actualizarBotonAhorroVisual) {
                window.actualizarBotonAhorroVisual(btn);
            }
        }
    } catch (e) {
        console.warn("No se pudo cargar config global (usando default):", e.message);
    }
};

// Ejecutamos la carga inmediatamente
window.cargarConfiguracionGlobal();

// Función Global para interceptar URLs de imágenes
window.procesarUrlImagen = (urlOriginal) => {
    if (!urlOriginal) return 'assets/no-image.png'; // Imagen local por defecto
    
    if (window.MODO_AHORRO_DATOS) {
        // Retorna un pixel transparente para NO gastar ancho de banda
        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    }
    
    return urlOriginal;
};

// =========================================================
// --- TEXTO DE UN BOTÓN QUE CAMBIA DESDE EL CÓDIGO ---
// =========================================================
//
// `btn.innerText = 'Guardando…'` borra todo lo que hubiera dentro del botón:
// el `<svg>` de un icono, un `<span>` con el emoji, cualquier marcado. Por eso
// los botones que anuncian su estado —el del modo ahorro, el de respaldar—
// tenían que ser de texto pelado, y la primera vez que alguien les metiera un
// icono se lo llevaba el primer toque.
//
// Con esto el botón puede llevar dentro lo que quiera: la escritura va al
// `<span data-texto>` si existe, y sólo cae sobre el botón entero cuando no lo
// hay, que es como se comportaba antes. Devuelve siempre el texto que había,
// para poder restaurarlo al terminar:
//
//     const anterior = window.textoBoton(btn, '⏳…');
//     …
//     window.textoBoton(btn, anterior);
//
// Sin segundo argumento sólo lee. Se usa `textContent` y no `innerText`
// porque leer `innerText` obliga al navegador a recalcular el diseño.
window.textoBoton = (btn, nuevoTexto) => {
    if (!btn) return '';
    const destino = btn.querySelector('[data-texto]') || btn;
    const anterior = destino.textContent.trim();
    if (nuevoTexto !== undefined) destino.textContent = nuevoTexto;
    return anterior;
};

// =========================================================
// --- LAS BAJAS, LAS FECHAS Y LOS PUESTOS EXENTOS ---
// =========================================================
// Vienen de las firmas del sistema viejo de incidentes, que se retiró. Los
// puestos exentos de firmar los mira hoy «Elige a tu jefe inmediato»: son la
// punta de la cadena de mando.

window.PUESTOS_EXENTOS_DE_FIRMAR = ["JR. MANAGER", "SR MANAGER", "JR MANAGER", "SR. MANAGER"];

window.esPuestoExentoDeFirmar = (puesto) =>
    window.PUESTOS_EXENTOS_DE_FIRMAR.includes(String(puesto === null || puesto === undefined ? "" : puesto).trim().toUpperCase());

// Un empleado dado de baja no puede firmar: no cuenta como pendiente ni engorda
// el denominador del avance. Vale cualquiera de las dos formas del campo
// —`isActive` en las cachés del navegador, `is_active` tal como viene de la
// base— y ante la duda se le da por activo, que es como estaban las cosas antes
// de que la columna existiera.
window.empleadoActivo = (emp) => {
    if (!emp) return true;
    return emp.isActive !== false && emp.is_active !== false;
};

// Las fechas de los registros llegan como 'YYYY-MM-DD' y hay que armarlas a
// mano: `new Date('2026-01-31')` se lee en UTC y la zona horaria la corre un
// día hacia atrás.
window.fechaDeRegistro = (texto) => {
    if (texto instanceof Date) return texto;
    const partes = String(texto === null || texto === undefined ? "" : texto).split('T')[0].split('-');
    if (partes.length !== 3 || !partes[0] || !partes[1] || !partes[2]) return null;
    return new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
};

// La fecha de alta sí viene como timestamp completo; se recorta a medianoche
// para poder compararla con la del registro.
window.fechaDeAltaEmpleado = (emp) => {
    const alta = (emp && emp.date) ? new Date(emp.date) : new Date(0);
    alta.setHours(0, 0, 0, 0);
    return alta;
};

// =========================================================
// --- ENCUESTAS INACTIVAS ---
// =========================================================
// Una encuesta inactiva sigue en la base con todas sus respuestas, pero deja
// de existir para el usuario: no aparece en la lista de encuestas, no genera
// pendientes ni la cuentan como atrasada, y queda fuera de las estadísticas.
// Sólo la ve —y la puede volver a encender— quien esté en modo administrador.
//
// La columna `active` ya venía en la tabla y todas las consultas que arman
// pendientes filtran por ella (`2b-core-dashboard.js`, `7-pendientes.js`,
// `6-calendario.js`), así que apagarla basta para que dejen de contar. Lo que
// faltaba era poder apagarla desde la aplicación y no dar por activa a la que
// no lo dice.
//
// Si el campo no viene en la consulta se da por activa, que es como estaban
// las cosas cuando nadie lo apagaba.
window.encuestaActiva = (ev) => {
    if (!ev) return false;
    if (ev.active === undefined || ev.active === null) return true;
    return ev.active !== false && String(ev.active).toLowerCase() !== 'false';
};

// =========================================================
// --- CERTIFICACIÓN POR CLASIFICACIÓN ---
// =========================================================
// Certificar es dar fe de que las respuestas de alguien son verídicas, así que
// una certificación es siempre **de una persona y de un periodo**. Sin el
// periodo, el sello de enero seguiría valiendo en diciembre.
//
// Una clasificación puede mezclar frecuencias —una encuesta mensual y una anual
// bajo el mismo rótulo—, así que no hay un periodo de la clasificación: cada
// encuesta se mira en **su** periodo vigente, el mismo con el que
// `7-pendientes.js` decide qué te toca contestar. Las de una sola vez (`once`)
// no tienen periodo que cerrar y cuentan «alguna vez».
//
// La regla vive aquí porque la usan el panel del usuario
// (`4-evaluaciones-base.js`) y las pantallas del administrador
// (`4-evaluaciones-admin.js`): ninguna vuelve a escribir la comparación de
// estados ni la de fechas.

// Escapa un texto que va a meterse en el marcado. Vivía en
// `4b-evaluaciones-stats.js`, pero lo usan también las pantallas del
// administrador, que se cargan antes que ese archivo: un ayudante de escapado
// no puede depender del orden de carga, así que vive aquí, en el primero.
window.sanitizeForHTML = (str) => {
    if (str === null || str === undefined) return '';
    return String(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
};

// A quién le toca contestar una encuesta. Estaba escrito dentro del filtro de
// la lista de `4-evaluaciones-base.js`, atado al usuario de la sesión. La
// pantalla que certifica por clasificación tiene que preguntar lo mismo de
// otras personas, y si cada una escribiera su versión el administrador podría
// certificar un juego de encuestas distinto del que ve el interesado.
//
// `tieneEquipo` es si esa persona tiene subordinados directos: las encuestas de
// modo `boss` sólo le tocan a quien tenga a quién evaluar.
//
// Ojo: esta regla **no** mira `target_departments`, que sí usa la pantalla de
// estadísticas para contar asignadas. Es una discrepancia que ya existía; se
// respeta tal cual porque es la que decide lo que la gente ve en su panel, y
// cambiarla movería las encuestas de sitio a todo el mundo.
window.esCandidataDeEncuesta = (ev, empleado, tieneEquipo) => {
    if (!ev || !empleado) return false;
    if (ev.mode === 'boss' && !tieneEquipo) return false;

    const comoLista = (valor) => {
        let v = valor;
        if (typeof v === 'string') {
            try { v = JSON.parse(v); } catch (e) { v = ['ALL']; }
        }
        return Array.isArray(v) ? v : ['ALL'];
    };

    // Dirigida a personas concretas: manda sobre todo lo demás.
    const concretos = window.destinatariosConcretos(ev);
    if (concretos) return concretos.includes(String(empleado.id));

    // Una lista vacía o con 'ALL' no acota nada; si acota, hay que estar en ella.
    const acota = (valor, valorDelEmpleado, siFalta) => {
        const lista = comoLista(valor);
        if (lista.length === 0 || lista.includes('ALL')) return true;
        const mio = String(valorDelEmpleado === null || valorDelEmpleado === undefined ? '' : valorDelEmpleado)
            .trim().toUpperCase() || siFalta;
        return lista.map(t => String(t).toUpperCase().trim()).includes(mio);
    };

    // Aquí estaba `if (ev.is_obligatory !== false) return true;`, que salía
    // antes de mirar el puesto: una encuesta obligatoria dirigida a ciertos
    // puestos se le contaba a todo el mundo, y por eso el avance de una
    // clasificación decía «6 de 7» a quien sólo tenía seis. Obligatoria
    // significa que no se puede dejar sin contestar —así lo dice la casilla del
    // formulario, «Si se desactiva, será opcional»—, no que sea para todos, y
    // el resto de la aplicación (dashboard, pendientes, estadísticas) siempre
    // respetó el puesto. Ésta era la única regla que no.
    if (!acota(ev.target_positions, empleado.puesto, 'SIN PUESTO')) return false;
    if (window.esAnteriorASuAlta(ev, empleado)) return false;

    // El departamento se mira igual, que es lo que ya hacían el dashboard y los
    // pendientes; esta regla era también la única que lo ignoraba.
    const deptoDelEmpleado = empleado.dept !== undefined ? empleado.dept
        : (empleado.department !== undefined ? empleado.department : empleado.departamento);
    if (!acota(ev.target_departments, deptoDelEmpleado, 'SIN DEPARTAMENTO')) return false;

    return true;
};

// Un incidente se firma de enterado cuando pasa: a quien se dio de alta en la
// plataforma después no se le pide. Es la regla de firmas del sistema
// viejo, que se perdió al pasar los incidentes a encuestas. Se mira por la
// clasificación —toda la que empiece por «Incidente»— y con la fecha del
// evento (`fechaDeEncuesta`: la del título, y sin ella desde cuándo aplica).
// Nombrada a mano en los destinatarios sí le toca, que alguien lo decidió.
//
// `quien` es la ficha o su id. Sin plantilla, o sin fecha, no se excluye a
// nadie: es preferible pedirla de más.
window.esClasificacionDeIncidentes = (nombre) =>
    window.normalizarClasificacion(nombre).startsWith('INCIDENTE');
window.esAnteriorASuAlta = (ev, quien) => {
    if (!ev || !quien || !window.esClasificacionDeIncidentes(ev.category)) return false;
    if (window.destinatariosConcretos(ev)) return false;
    const id = String(typeof quien === 'object' ? quien.id : quien);
    const ficha = (typeof quien === 'object' && quien.date) ? quien
        : (window.todosLosEmpleadosData || []).find(e => String(e.id) === id);
    const fecha = window.fechaDeEncuesta(ev);
    if (!ficha || !ficha.date || !fecha) return false;
    return +window.fechaDeAltaEmpleado(ficha) > fecha;
};

// Desde cuándo le toca a esta persona una encuesta: su alta y, si la encuesta
// le llegó con un cambio de puesto o de departamento, ese cambio. Lo apunta un
// disparador en `employees.cambio_de_asignacion` (`sql/cambio-de-asignacion.sql`)
// con lo que tenía antes, y con eso se pregunta si la encuesta ya le tocaba: si
// sí, el cambio no le cambió nada y manda el alta. Sólo se guarda el último
// cambio. Sin la columna, el alta a secas, que es lo de antes.
window.desdeCuandoLeToca = (ev, emp) => {
    if (!emp) return null;
    const alta = window.fechaDeAltaEmpleado(emp);
    const cambio = emp.cambioAsignacion;
    const fecha = cambio && cambio.fecha ? new Date(cambio.fecha) : null;
    if (!fecha || isNaN(fecha) || fecha <= alta) return alta;
    // El equipo no cambia con el puesto, así que no es lo que se pregunta. Sin
    // departamento va «General», que es como lo deja la plantilla de memoria.
    const antes = Object.assign({}, emp, {
        puesto: String(cambio.puesto || '').trim(),
        dept: String(cambio.departamento || '').trim() || 'General'
    });
    return window.esCandidataDeEncuesta(ev, antes, true) ? alta : fecha;
};

// ==========================================
// «¿TE APLICA ESTA ENCUESTA?»
// ==========================================
// A quién le toca una encuesta lo deciden hasta aquí tres cosas —el puesto, el
// departamento y la lista de nombres—, y hay encuestas donde ninguna de las
// tres lo sabe: quién trabaja en alturas, quién maneja montacargas, quién opera
// la prensa. Esa lista no la tiene el catálogo y sí la tiene cada persona, así
// que había que preguntárselo por fuera y escribirla a mano, encuesta por
// encuesta y cada vez que alguien cambia de trabajo.
//
// Con la casilla puesta, la encuesta se dirige como siempre y **eso pasa a ser
// la lista de candidatos**: a cada uno le sale la pregunta en sus pendientes y
// su respuesta decide. El «sí» lo asigna; el «no» le quita el pendiente y la
// encuesta deja de contar como suya —ni en su panel, ni en el padrón, ni en las
// estadísticas—.
//
//   window.esCandidataDeEncuesta   a quién se le podría preguntar (la regla de siempre)
//   window.leTocaEstaEncuesta      a quién le toca de verdad (ya con lo que contestó)
//
// El script es `sql/pregunta-si-aplica.sql` y se corre a mano. Sin él todo se
// comporta como antes: la encuesta le toca a todos sus candidatos.
// **El modo jefe se queda fuera**, y es la única pantalla donde la casilla no
// hace nada: ahí quien contesta es el jefe sobre cada uno de sus colaboradores,
// así que «¿te aplica?» no tiene a quién preguntarle —ni al jefe, que la
// contesta de otros, ni al evaluado, que no la contesta—. Marcarla en una
// encuesta de modo jefe no rompe nada; simplemente no pregunta.
window.preguntaSiAplica = (ev) =>
    !!ev && ev.pregunta_si_aplica === true && (ev.mode || 'self') !== 'boss';

window.hayColumnaAplica = () => window.hayColumna('evaluations', 'pregunta_si_aplica');

window.camposConAplica = (campos) =>
    window.camposConColumna(campos, 'evaluations', 'pregunta_si_aplica');

// Lo que contestó cada quien, por `encuesta|empleado`. Es null mientras nadie
// lo haya pedido, que es lo que distingue «no se sabe» de «nadie ha decidido».
window.DECISIONES_DE_APLICA = null;
let promesaDecisionesAplica = null;

// Se pide **una sola vez por sesión** —la promesa, no el resultado—, como las
// ventanas de asistencia y los revisores de una clasificación, porque quien
// pregunta lo hace sin poder esperar: `leTocaEstaEncuesta` es síncrona y la
// llaman el badge del panel, los pendientes, el padrón y las estadísticas.
window.cargarDecisionesDeAplica = (recargar) => {
    if (recargar) { promesaDecisionesAplica = null; window.DECISIONES_DE_APLICA = null; }
    if (promesaDecisionesAplica) return promesaDecisionesAplica;

    promesaDecisionesAplica = sb.from('evaluaciones_aplica')
        .select('evaluation_id, employee_id, aplica')
        .then(({ data, error }) => {
            if (error) {
                // Sin la tabla —el script no se ha corrido— o sin red, el mapa
                // se queda en null y todo se comporta como antes. Es preferible
                // enseñarle la encuesta a alguien a quien quizá no le aplique
                // que esconderle la suya a la plantilla entera porque una
                // consulta no respondió.
                window.DECISIONES_DE_APLICA = null;
                return false;
            }
            const mapa = {};
            (data || []).forEach(f => {
                mapa[`${String(f.evaluation_id)}|${String(f.employee_id)}`] = f.aplica === true;
            });
            window.DECISIONES_DE_APLICA = mapa;
            return true;
        })
        .catch(() => { window.DECISIONES_DE_APLICA = null; return false; });

    return promesaDecisionesAplica;
};

// Lo que contestó esa persona de esa encuesta. Tiene **cuatro** respuestas y
// las cuatro hacen falta:
//
//   true       dijo que sí: queda asignado.
//   false      dijo que no: la encuesta deja de ser suya.
//   null       todavía no lo ha dicho: ése es su pendiente.
//   undefined  no se sabe, que la caché no está cargada.
window.decisionDeAplica = (evaluationId, empleadoId) => {
    const mapa = window.DECISIONES_DE_APLICA;
    if (!mapa) return undefined;
    const valor = mapa[`${String(evaluationId)}|${String(empleadoId)}`];
    return valor === undefined ? null : valor;
};

// En qué punto está esa persona con esa encuesta, que es lo que miran las dos
// pantallas que deciden pendientes con su propia copia del filtro de
// destinatarios —el panel de pendientes y el badge— para no repetir la cadena
// de casos:
//
//   'adelante'  la encuesta le toca y se comporta como cualquier otra.
//   'preguntar' hay que preguntarle si le aplica: ése es el pendiente.
//   'fuera'     dijo que no: no hay nada que pedirle.
//
// Sin la caché cargada devuelve siempre 'adelante', que es lo de antes.
window.pasoDeAplica = (ev, empleadoId) => {
    if (!window.preguntaSiAplica(ev)) return 'adelante';
    const decision = window.decisionDeAplica(ev.id, empleadoId);
    if (decision === undefined) return 'adelante';
    if (decision === true) return 'adelante';
    return decision === false ? 'fuera' : 'preguntar';
};

// ¿Se le exige contestarla a esta persona? Lo normal lo dice `is_obligatory`:
// una encuesta opcional no se le pide a nadie, y por eso no sale en pendientes
// ni cuenta en el badge. Pero quien contestó «sí, me aplica» se asignó la
// encuesta él mismo, y ahí esconderla después es dejar la pregunta sin
// consecuencia: se pregunta, se contesta que sí y no pasa nada. Ese «sí» es más
// explícito que el valor por defecto de la casilla, así que manda.
//
// Los otros dos casos los resuelve antes `pasoDeAplica`: quien no ha decidido
// tiene de pendiente la pregunta y quien dijo que no no tiene nada.
window.seExigeLaEncuesta = (ev, empleadoId) => {
    if (!ev) return false;
    if (ev.is_obligatory !== false && String(ev.is_obligatory) !== 'false') return true;
    return window.preguntaSiAplica(ev) &&
           window.decisionDeAplica(ev.id, empleadoId) === true;
};

// Si a esta persona hay que preguntarle. Es candidata, la encuesta pregunta y
// todavía no ha contestado.
window.leTocaDecidirSiAplica = (ev, empleado, tieneEquipo) =>
    !!empleado && window.preguntaSiAplica(ev) &&
    window.esCandidataDeEncuesta(ev, empleado, tieneEquipo) &&
    window.decisionDeAplica(ev.id, empleado.id) === null;

// Si dijo que no le aplica. Lo mira la lista de encuestas, que la sigue
// enseñando: sin eso, un toque en «No me aplica» la haría desaparecer para
// siempre sin manera de volver atrás.
window.descartoLaEncuesta = (ev, empleado, tieneEquipo) =>
    !!empleado && window.preguntaSiAplica(ev) &&
    window.esCandidataDeEncuesta(ev, empleado, tieneEquipo) &&
    window.decisionDeAplica(ev.id, empleado.id) === false;

// Guarda lo que contestó. **Cuenta las filas del `.select()`**: aquí escribe
// alguien que no es administrador y una política de RLS que lo rechace no da
// error, sólo afecta a cero filas, así que sin contarlas la pantalla diría que
// quedó asignado mientras su pendiente vuelve en la siguiente recarga.
window.guardarDecisionDeAplica = async (evaluationId, empleadoId, aplica) => {
    const fila = {
        evaluation_id: String(evaluationId),
        employee_id: String(empleadoId),
        aplica: !!aplica,
        decidido_en: new Date().toISOString()
    };
    const { data, error } = await sb.from('evaluaciones_aplica')
        .upsert(fila, { onConflict: 'evaluation_id,employee_id' })
        .select();
    if (error) throw error;
    if (!data || data.length === 0) {
        throw new Error('La base no guardó la respuesta. Falta correr sql/pregunta-si-aplica.sql o revisar sus políticas.');
    }

    // La caché se corrige en el acto: la pantalla no tiene que recargar y el
    // resto de la aplicación —el badge, la lista, el padrón— ya lee lo nuevo.
    if (window.DECISIONES_DE_APLICA) {
        window.DECISIONES_DE_APLICA[`${String(evaluationId)}|${String(empleadoId)}`] = !!aplica;
    }
    return true;
};

// A quién le toca la encuesta de verdad: a quien es candidato y, si la encuesta
// pregunta, dijo que sí. Quien no ha contestado todavía **no** está asignado
// —lo suyo es la pregunta, no la encuesta—, así que no entra en el padrón ni
// arrastra un pendiente de algo que quizá ni le aplique.
window.leTocaEstaEncuesta = (ev, empleado, tieneEquipo) => {
    if (!window.esCandidataDeEncuesta(ev, empleado, tieneEquipo)) return false;
    return window.pasoDeAplica(ev, empleado.id) === 'adelante';
};

// Si esa persona tiene subordinados directos, que es lo que decide si le tocan
// las encuestas de modo `boss`.
window.tieneEquipoDirecto = (empleadoId) =>
    (window.todosLosEmpleadosData || []).some(e => String(e.supId) === String(empleadoId));

// A quién va dirigida una encuesta **por nombre**: la lista de ids concretos, o
// `null` cuando no acota por personas —vacía, con 'ALL', o sin traer siquiera la
// columna— y manda entonces el puesto y el departamento. Lo lee
// `leTocaEstaEncuesta` y lo lee el pase de lista para saber si puede agregar a
// alguien sin cambiarle el sentido a la encuesta.
window.destinatariosConcretos = (ev) => {
    let v = ev ? ev.target_employees : null;
    if (typeof v === 'string') {
        try { v = JSON.parse(v); } catch (e) { return null; }
    }
    if (!Array.isArray(v) || v.length === 0) return null;
    const ids = v.map(x => String(x).trim());
    return ids.some(x => x.toUpperCase() === 'ALL') ? null : ids;
};

// El apunte de quién dirigió la encuesta a alguien, con las mismas tres reglas
// que la hoja de destinatarios: no se pisa un apunte anterior —el de otro
// revisor es suyo—, nadie se asigna a sí mismo, y sólo se queda con él quien
// sea revisor de esta encuesta. Devuelve el mapa nuevo, sin tocar el de la
// encuesta.
window.conApunteDeAsignacion = (ev, empleadoId, revisorId) => {
    const mapa = { ...window.asignacionesDeEncuesta(ev) };
    const clave = String(empleadoId);
    const yo = String(revisorId == null ? '' : revisorId).trim();
    if (!mapa[clave] && yo && yo !== clave && window.revisoresDeEncuesta(ev).includes(yo)) {
        mapa[clave] = yo;
    }
    return mapa;
};

// A cuánta gente le toca una encuesta: el padrón contra el que se mide un pase
// de lista, y el denominador de cualquier «N de M» que hable de ella. Sale de
// la misma regla que decide a quién le toca —no de otra copia—, así que no
// puede discrepar de lo que cada quien ve en su panel.
//
// Sólo la gente activa: un dado de baja no cuenta en ningún lado, y dejarlo en
// el denominador clavaría el avance por debajo del 100% para siempre.
window.padronDeLaEncuesta = (ev) => {
    const gente = window.todosLosEmpleadosData || [];
    if (!ev || gente.length === 0) return [];

    // Si la consulta no se trajo a quién va dirigida, aquí no hay padrón que
    // dar. `leTocaEstaEncuesta` lee una columna `undefined` como «no acota
    // nada» —que es lo correcto para decidir un pendiente de más antes que uno
    // de menos—, pero un denominador es otra cosa: diría «4 de 455» de una
    // encuesta dirigida a doce personas, y eso se lee y se cree. Sin las
    // columnas, ningún número.
    if (ev.target_employees === undefined || ev.target_positions === undefined ||
        ev.target_departments === undefined) return [];

    // `tieneEquipoDirecto` recorre la plantilla entera, así que preguntarlo por
    // cada persona sería recorrerla al cuadrado: los que tienen equipo se sacan
    // de una sola pasada.
    const conEquipo = new Set(gente.map(e => e.supId).filter(Boolean).map(String));
    return gente.filter(emp => window.empleadoActivo(emp) &&
        window.leTocaEstaEncuesta(ev, emp, conEquipo.has(String(emp.id))));
};

// Cuánta gente tiene todavía sin contestar si una encuesta le aplica: los
// candidatos activos —la regla de destinatarios de siempre— que no han dicho
// ni sí ni no. No están en el padrón, así que no suman en ningún «de M»; esto
// es lo que dice cuántos podrían sumarse todavía. Sin la caché de decisiones,
// o en una encuesta que no pregunta, cero.
window.sinDecidirSiAplica = (ev) => {
    const gente = window.todosLosEmpleadosData || [];
    if (!ev || !gente.length || !window.DECISIONES_DE_APLICA || !window.preguntaSiAplica(ev)) return 0;
    if (ev.target_employees === undefined || ev.target_positions === undefined ||
        ev.target_departments === undefined) return 0;
    const conEquipo = new Set(gente.map(e => e.supId).filter(Boolean).map(String));
    return gente.filter(emp => window.empleadoActivo(emp) &&
        window.esCandidataDeEncuesta(ev, emp, conEquipo.has(String(emp.id))) &&
        window.decisionDeAplica(ev.id, emp.id) === null).length;
};

// ==========================================
// VACACIONES Y RELEVO
// ==========================================
// Quien se va de vacaciones carga una o dos **semanas completas** —de lunes a
// domingo— y nombra a quien lo releva. Lo que eso cambia es una sola regla:
//
//   **Un periodo de encuesta que cae entero dentro de las vacaciones no es de
//   quien se fue: es de su relevo.**
//
// Al que se fue no le cuenta —ni pendiente, ni padrón, ni promedio, ni
// certificación— y en su lista sale «Relevada». Al relevo le sale en sus
// pendientes como «Apoyo por vacaciones» y **sí le cuenta**: es una asignación
// más suya, que suma si la contesta y le baja la estadística si no.
//
// Con semanas completas eso son, en la práctica, las semanales: una quincena
// dura 15 o 16 días y dos semanas son 14, así que nunca cabe entera, y lo
// mensual o más largo se pone al corriente al volver. Pero la regla es la del
// periodo y no una lista de frecuencias: si mañana cambian las duraciones que
// se ofrecen, no hay nada más que tocar.
//
// Lo que **no** se releva: las encuestas de modo jefe —ahí quien contesta es el
// jefe sobre cada colaborador— y las revisiones, que se regularizan al volver.
//
// La respuesta del relevo es **suya** (`employee_id` es el suyo) y lleva en
// `relevo_de` a quién cubría. Esa columna es lo único que la separa de sus
// respuestas propias, y por eso ninguna respuesta de apoyo cierra un pendiente
// propio del relevo (`respuestasPropias`) aunque sea de la misma encuesta: si
// los dos son supervisores, esa semana la contesta dos veces.
//
// El script es `sql/vacaciones.sql` y se corre a mano. Sin él la caché se queda
// vacía y todo se comporta como antes.
window.VACACIONES = null;
let promesaVacaciones = null;

// Se piden **una sola vez por sesión** —la promesa, no el resultado—, como las
// decisiones de «¿te aplica?», porque quien pregunta lo hace sin poder esperar:
// `esEvaluacionPendiente`, el padrón y las estadísticas son síncronos.
window.cargarVacaciones = (recargar) => {
    if (recargar) { promesaVacaciones = null; window.VACACIONES = null; }
    if (promesaVacaciones) return promesaVacaciones;

    promesaVacaciones = sb.from('vacaciones')
        .select('id, employee_id, relevo_id, desde, semanas, creado_en')
        .then(({ data, error }) => {
            // Sin la tabla, o sin red, no hay vacaciones: todo como antes. Es
            // preferible pedirle a alguien una encuesta de más que esconderle a
            // la plantilla entera las suyas porque una consulta no respondió.
            if (error) { window.VACACIONES = null; return false; }
            window.VACACIONES = data || [];
            return true;
        })
        .catch(() => { window.VACACIONES = null; return false; });

    return promesaVacaciones;
};

// Si la tabla existe, que es lo que decide si el botón de cargar vacaciones se
// ofrece o dice qué script falta.
window.hayTablaVacaciones = () => window.hayColumna('vacaciones', 'employee_id');

window.hayColumnaApoyo = () => window.hayColumna('evaluation_responses', 'relevo_de');

// **Toda consulta de respuestas que vaya a decidir un pendiente la encadena.**
// Es la trampa de `requires_min_score` otra vez, y aquí muerde al relevo: sin
// la columna, su respuesta de apoyo llega como una respuesta suya más y le
// cierra su propio pendiente de esa misma encuesta.
window.camposConApoyo = (campos) =>
    window.camposConColumna(campos, 'evaluation_responses', 'relevo_de');

window.esRespuestaDeApoyo = (r) => !!(r && r.relevo_de);

// Las respuestas de alguien que son suyas de verdad: sin las que contestó
// cubriendo a otro.
window.respuestasPropias = (respuestas) =>
    (respuestas || []).filter(r => !window.esRespuestaDeApoyo(r));

// El lunes en que empiezan y el lunes siguiente al último domingo, que es el
// fin exclusivo —como el de un periodo—.
window.inicioDeVacaciones = (v) => window.fechaDeRegistro(v && v.desde);
window.finDeVacaciones = (v) => {
    const inicio = window.inicioDeVacaciones(v);
    if (!inicio) return null;
    const fin = new Date(inicio);
    fin.setDate(fin.getDate() + 7 * (Number(v.semanas) || 1));
    return fin;
};

// Unas vacaciones que ya terminaron no se cargan: sólo antes de tomarlas o
// mientras duran. Después sería quitarle a alguien encuestas que ya no contestó
// y pasárselas a un relevo que ya no tiene cómo contestarlas. Lo miran la hoja,
// para no ofrecerlas, y `guardarVacaciones`, que es quien decide.
window.vacacionesTerminadas = (v, ahora = new Date()) => {
    const fin = window.finDeVacaciones(v);
    return !fin || fin <= ahora;
};

window.vacacionesDe = (empleadoId) =>
    (window.VACACIONES || []).filter(v => String(v.employee_id) === String(empleadoId));

// Las vacaciones de alguien que están corriendo o que todavía no llegan, que es
// lo único que se puede revertir: las que ya pasaron son un hecho.
window.vacacionesVigentesDe = (empleadoId, ahora) => {
    const hoy = ahora || new Date();
    return window.vacacionesDe(empleadoId)
        .filter(v => { const fin = window.finDeVacaciones(v); return fin && fin > hoy; })
        .sort((a, b) => window.inicioDeVacaciones(a) - window.inicioDeVacaciones(b));
};

window.vacacionEnCurso = (empleadoId, fecha) => {
    const cuando = fecha ? new Date(fecha) : new Date();
    return window.vacacionesDe(empleadoId).find(v =>
        window.inicioDeVacaciones(v) <= cuando && cuando < window.finDeVacaciones(v)) || null;
};

// Si la encuesta se puede relevar: no las de modo jefe, y no las que no tienen
// periodo —las de «única vez» se contestan cuando se vuelva—.
const encuestaRelevable = (ev) => !!ev && (ev.mode || 'self') !== 'boss'
    && !!ev.frequency && ev.frequency !== 'once'
    && typeof window.periodoVigente === 'function';

// Si el periodo de esta encuesta que contiene `fecha` cae entero dentro de unas
// vacaciones de esta persona. Devuelve `{ vacacion, periodo }` o null.
window.periodoRelevado = (ev, empleadoId, fecha) => {
    if (!encuestaRelevable(ev) || empleadoId == null) return null;
    const propias = window.vacacionesDe(empleadoId);
    if (propias.length === 0) return null;
    const periodo = window.periodoVigente(ev.frequency, fecha ? new Date(fecha) : new Date());
    if (!periodo || !periodo.fin) return null;
    const vacacion = propias.find(v =>
        window.inicioDeVacaciones(v) <= periodo.inicio && periodo.fin <= window.finDeVacaciones(v));
    return vacacion ? { vacacion, periodo } : null;
};

// Todos los periodos relevados de una encuesta para esta persona que se tocan
// con el tramo [desde, hasta). Se recorren las vacaciones, que son pocas, y no
// los periodos del tramo, que pueden ser muchos.
window.periodosRelevadosEntre = (ev, empleadoId, desde, hasta) => {
    if (!encuestaRelevable(ev)) return [];
    const salida = [];
    window.vacacionesDe(empleadoId).forEach(v => {
        const inicioV = window.inicioDeVacaciones(v);
        const finV = window.finDeVacaciones(v);
        if (!inicioV || !finV) return;
        let cursor = new Date(inicioV);
        for (let vueltas = 0; vueltas < 20 && cursor < finV; vueltas++) {
            const periodo = window.periodoVigente(ev.frequency, cursor);
            if (!periodo || !periodo.fin) break;
            const dentro = inicioV <= periodo.inicio && periodo.fin <= finV;
            const toca = (!desde || periodo.fin > desde) && (!hasta || periodo.inicio < hasta);
            if (dentro && toca) salida.push({ vacacion: v, periodo });
            cursor = new Date(periodo.fin);
        }
    });
    return salida;
};

// Si en el tramo [desde, hasta) **todos** los periodos de la encuesta están
// relevados, que es lo que hace falta para sacarla de la cuenta de alguien en
// una pantalla que mira un tramo entero —el mes de las estadísticas—: con una
// sola semana relevada en un mes, las otras tres las tuvo para contestar.
window.encuestaRelevadaEnTramo = (ev, empleadoId, desde, hasta) => {
    if (!encuestaRelevable(ev) || !desde || !hasta) return false;
    const relevados = window.periodosRelevadosEntre(ev, empleadoId, desde, hasta);
    if (relevados.length === 0) return false;
    let cursor = new Date(desde);
    for (let vueltas = 0; vueltas < 400 && cursor < hasta; vueltas++) {
        const periodo = window.periodoVigente(ev.frequency, cursor);
        if (!periodo || !periodo.fin) return false;
        if (!relevados.some(r => r.periodo.inicio.getTime() === periodo.inicio.getTime())) return false;
        cursor = new Date(periodo.fin);
    }
    return true;
};

// Si una encuesta le toca a esta persona para que su relevo la cubra: le toca a
// ella (`leTocaEstaEncuesta`) y se le exige —las opcionales no se le exigen ni
// a ella, así que tampoco a quien la cubre—.
window.leTocaRelevarla = (ev, ausente) => !!ausente && encuestaRelevable(ev)
    && window.empleadoActivo(ausente)
    && window.leTocaEstaEncuesta(ev, ausente, window.tieneEquipoDirecto(ausente.id))
    && window.seExigeLaEncuesta(ev, ausente.id);

// Lo que cubre un relevo en el tramo [desde, hasta): una fila por encuesta,
// persona cubierta y periodo. Es su asignación extra, la que le cuenta en las
// estadísticas y la que sale en sus pendientes.
window.apoyosDelRelevo = (relevoId, encuestas, desde, hasta) => {
    const salida = [];
    if (relevoId == null) return salida;
    (window.VACACIONES || [])
        .filter(v => v.relevo_id != null && String(v.relevo_id) === String(relevoId))
        .forEach(v => {
            const ausente = (window.todosLosEmpleadosData || [])
                .find(e => String(e.id) === String(v.employee_id));
            if (!ausente) return;
            (encuestas || []).forEach(ev => {
                if (!window.encuestaActiva(ev) || !window.leTocaRelevarla(ev, ausente)) return;
                window.periodosRelevadosEntre(ev, ausente.id, desde, hasta)
                    .filter(r => r.vacacion === v)
                    .forEach(r => salida.push({ ev, ausente, vacacion: v, periodo: r.periodo }));
            });
        });
    return salida;
};

// La respuesta con la que el relevo ya cubrió ese periodo, o null.
window.respuestaDeApoyo = (apoyo, respuestasDelRelevo) =>
    (respuestasDelRelevo || []).find(r =>
        String(r.evaluation_id) === String(apoyo.ev.id) &&
        String(r.relevo_de) === String(apoyo.ausente.id) &&
        new Date(r.submitted_at) >= apoyo.periodo.inicio &&
        new Date(r.submitted_at) < apoyo.periodo.fin) || null;

// Lo que el relevo tiene pendiente **hoy**: el periodo que corre y que todavía
// no ha cubierto. Un apoyo cuyo periodo ya cerró sin contestarse no vuelve como
// pendiente —ese periodo se perdió, igual que una semanal propia que se dejó
// pasar—, pero sigue contando en sus estadísticas como lo que es: una
// asignación sin respuesta.
window.apoyosPendientes = (relevoId, encuestas, respuestasDelRelevo, ahora) => {
    const hoy = ahora || new Date();
    const manana = new Date(hoy.getTime() + 1);
    return window.apoyosDelRelevo(relevoId, encuestas, hoy, manana)
        .filter(a => a.periodo.inicio <= hoy && hoy < a.periodo.fin)
        .filter(a => !window.respuestaDeApoyo(a, respuestasDelRelevo));
};

// El nombre con el que una etiqueta dice quién cubrió: el primer trozo, como
// `nombresCortos` y el botón «Responder · Fulano», que en una etiqueta no sobra
// ancho. El completo va donde hay sitio.
window.nombreCortoDeEmpleado = (id) => {
    const emp = (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(id));
    const nombre = emp && emp.name ? String(emp.name).trim() : '';
    return nombre ? nombre.split(' ')[0] : (id != null ? `ID ${id}` : '');
};

window.guardarVacaciones = async ({ empleadoId, relevoId, desde, semanas }) => {
    if (window.vacacionesTerminadas({ desde, semanas })) {
        throw new Error('esas semanas ya terminaron. Las vacaciones se cargan antes de tomarlas o mientras duran.');
    }
    const fila = {
        employee_id: String(empleadoId),
        relevo_id: String(relevoId),
        desde,
        semanas: Number(semanas) === 2 ? 2 : 1
    };
    const { data, error } = await sb.from('vacaciones').insert(fila).select();
    if (error) throw error;
    // Una política de RLS que la rechace no da error: sólo no inserta nada.
    if (!data || data.length === 0) {
        throw new Error('La base no guardó las vacaciones. Falta correr sql/vacaciones.sql o revisar sus políticas.');
    }
    if (window.VACACIONES) window.VACACIONES.push(data[0]);
    if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
    return data[0];
};

window.revertirVacaciones = async (idVacacion) => {
    const { data, error } = await sb.from('vacaciones').delete().eq('id', idVacacion).select();
    if (error) throw error;
    if (!data || data.length === 0) {
        throw new Error('La base no borró las vacaciones. Revisa las políticas de sql/vacaciones.sql.');
    }
    if (window.VACACIONES) {
        window.VACACIONES = window.VACACIONES.filter(v => String(v.id) !== String(idVacacion));
    }
    if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
    return true;
};

// Quién es jefe inmediato de quién. `esSupervisorDirecto` de
// `4-evaluaciones-admin.js` es esto mismo dando por hecho que el revisor es el
// usuario de la sesión; el panel principal recorre a mucha gente y necesita
// preguntarlo de cualquiera.
window.esSupervisorDirectoDe = (empleadoId, supervisorId) => {
    if (!empleadoId || !supervisorId) return false;
    const emp = (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(empleadoId));
    return !!emp && String(emp.supId) === String(supervisorId);
};

// ==========================================
// FOTOGRAFÍAS: ENCOGER ANTES DE SUBIR
// ==========================================
// La cuenta de Supabase es gratuita y una foto de teléfono pesa varios MB, así
// que ninguna se sube tal cual: se reescala por su lado más largo y se comprime
// hasta caber en el tope de bytes. Vive aquí porque la usan el panel de
// refacciones y el de evaluaciones, que son documentos distintos y no comparten
// más JavaScript que este archivo.
//
//     await window.optimizarImagen(file)                       // 800px, 1 MB
//     await window.optimizarImagen(file, { maxLado: 600, maxBytes: 300 * 1024 })
//
// WebP primero, que pesa la mitad; si el navegador no lo da —iOS viejo— cae a
// JPEG. Si aun a calidad mínima no cabe, falla en vez de subir un archivo
// enorme a espaldas de quien lo mandó.
// El encogido de verdad, que no sabe de dónde salió el dibujo: lo mismo
// comprime la `<img>` de una foto que el `<canvas>` donde se acaba de pintar la
// página de un PDF o la diapositiva de una presentación. Las dos cosas se
// dibujan igual con `drawImage` y las dos dicen su ancho y su alto, así que el
// motor es uno solo y no hay dos maneras de comprimir en la aplicación.
//
// **Cada intento se dibuja desde el original**, no desde el intento anterior:
// encoger lo ya encogido acumula pérdida, y en el texto pequeño de una
// diapositiva eso se lee.
// --- EL INDICADOR DE ACTIVIDAD DE iOS ---
//
// Las ocho aspas grises que giran a saltos: lo que pone iOS en el botón que se
// acaba de pulsar mientras trabaja. Se le pone a un botón de icono **encima de
// su `<svg>`**, que se esconde y no se borra —escribirle dentro con
// `innerText` se lo llevaría—, y quitarlo devuelve el botón tal cual estaba.
// Las clases están en `estilos.css` (`.indicador-ios`, `.esta-trabajando`).
window.ponerIndicadorDeActividad = (boton, activo) => {
    if (!boton) return;
    const puesto = boton.querySelector(':scope > .indicador-ios');
    if (activo && !puesto) {
        const ind = document.createElement('span');
        ind.className = 'indicador-ios';
        ind.setAttribute('aria-hidden', 'true');
        ind.innerHTML = '<i></i>'.repeat(8);
        boton.appendChild(ind);
    } else if (!activo && puesto) {
        puesto.remove();
    }
    boton.classList.toggle('esta-trabajando', !!activo);
    boton.setAttribute('aria-busy', activo ? 'true' : 'false');
};

window.comprimirDibujo = async (fuente, opciones) => {
    const { maxLado = 800, maxBytes = 1048576 } = opciones || {};

    const anchoOriginal = fuente.width || fuente.naturalWidth;
    const altoOriginal = fuente.height || fuente.naturalHeight;
    if (!anchoOriginal || !altoOriginal) throw new Error("El formato del archivo no es soportado.");

    let escala = 1;
    if (anchoOriginal > maxLado || altoOriginal > maxLado) {
        escala = maxLado / Math.max(anchoOriginal, altoOriginal);
    }

    let ancho = anchoOriginal * escala;
    let alto = altoOriginal * escala;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let calidad = 0.7;

    const intentarCompresion = (w, h, q, formato) => new Promise(res => {
        canvas.width = Math.max(1, Math.round(w));
        canvas.height = Math.max(1, Math.round(h));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        // Blanco debajo: la página de un PDF y una diapositiva pueden venir
        // transparentes, y eso en JPEG sale negro.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(fuente, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(b => res(b), formato, q);
    });

    let formato = 'image/webp';
    let blob = await intentarCompresion(ancho, alto, calidad, formato);

    // Fallback a JPEG si el navegador no sabe hacer WebP. **Safari en iOS no
    // devuelve null: devuelve un PNG** —`toBlob` cae a PNG con cualquier tipo
    // que no conozca—, así que hay que mirar el tipo y no sólo si hubo blob.
    // Sin eso, el PNG ignora la calidad, el bucle de abajo sólo podía encoger
    // las medidas hasta caber —una página de material acababa borrosa— y se
    // guardaba con extensión .webp siendo un PNG.
    if (!blob || blob.type !== formato) {
        formato = 'image/jpeg';
        blob = await intentarCompresion(ancho, alto, calidad, formato);
    }

    if (!blob) throw new Error("Tu navegador no permitió procesar la imagen.");

    // Si no cabe, se baja calidad y medidas a la vez.
    while (blob.size > maxBytes && calidad > 0.1) {
        calidad = Math.max(0.1, calidad - 0.15);
        ancho *= 0.8;
        alto *= 0.8;
        blob = await intentarCompresion(ancho, alto, calidad, formato);
    }

    if (blob.size > maxBytes) {
        throw new Error(`No se pudo comprimir lo suficiente. Tamaño final: ${(blob.size / 1024).toFixed(0)} KB.`);
    }

    // Con qué extensión hay que guardarlo, que la decide el formato al que se
    // pudo comprimir y no quien llama.
    blob.extensionSugerida = (formato === 'image/webp') ? 'webp' : 'jpg';
    return blob;
};

window.optimizarImagen = async (file, opciones) => {
    const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = () => reject(new Error("Hubo un problema al leer el archivo en tu dispositivo."));
        reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("El formato del archivo no es soportado."));
        el.src = dataUrl;
    });

    return window.comprimirDibujo(img, opciones);
};

// La foto del área que se evaluaba. Viajaba donde los motivos, dentro de
// `answers_json` y bajo su propia llave reservada, para no obligar a correr
// otro script en la base.
//
// **Ya no se toma ninguna, y esto es sólo lectura**: lo que haya que
// fotografiar se pide hoy con una pregunta de evidencia, que sirve en
// cualquier encuesta y se ordena, se edita y se califica como las demás. La
// llave se queda porque las respuestas de antes la traen puesta y hay que
// seguir enseñando esa foto al abrirlas —es la constancia de cómo estaba el
// área ese día—, igual que `fechaDeRelanzamiento` y por lo mismo. Y porque
// `borrarAsistencia` cuenta como «algo contestado» sólo las llaves numéricas:
// las que empiezan por `__` siguen siendo las reservadas.
window.LLAVE_FOTO_AREA = '__foto_area';
window.BUCKET_FOTOS_EVAL = 'fotos-evaluaciones';
window.MAX_LADO_FOTO_EVAL = 600;

// Una pregunta de evidencia se contesta con una fotografía en vez de con
// texto: su enunciado dice qué hay que fotografiar y su respuesta es la URL de
// lo que se subió. Es un tipo de pregunta más, de modo que se ordena, se edita
// y se borra como las demás, y pedir varias evidencias es añadir varias
// preguntas.
//
// **Lo que no es es un examen.** Una foto del área es la constancia de cómo
// estaba aquel día, y eso no se acierta ni se falla: llevó un tiempo los
// botones de correcto e incorrecto que tienen las de texto —también fuera del
// modo jefe, donde nunca los tuvo— y lo que salía de ahí era un veredicto
// inventado que además entraba en el promedio de la persona. Hoy es una de las
// tres que dejan constancia y no puntúan: ver `esPreguntaDeConstancia`.
window.TIPO_PREGUNTA_FOTO = 'photo';
window.esPreguntaDeFoto = (pregunta) =>
    !!pregunta && pregunta.question_type === window.TIPO_PREGUNTA_FOTO;

// ==========================================
// LA FIRMA DE QUIEN CONTESTA
// ==========================================
// Una pregunta de firma no pregunta nada: deja constancia de que esa persona lo
// dio por recibido. Se firma con el PIN y no se guarda ningún dibujo; lo que se
// enseña es un sello. Todo eso vive en `26-firma.js`.
//
// **Y no puntúa**: ver `esPreguntaDeConstancia`.
window.TIPO_PREGUNTA_FIRMA = 'signature';
window.esPreguntaDeFirma = (pregunta) =>
    !!pregunta && pregunta.question_type === window.TIPO_PREGUNTA_FIRMA;

// Una pregunta de asistencia no se contesta: se confirma. Sirve para pasar
// lista de una junta o una capacitación —la encuesta se dirige a quien tenía
// que ir y cada quien registra que fue—, así que no hay respuesta buena ni
// mala que calificar y **se da por cumplida al enviarla**, sin que nadie tenga
// que revisarla.
//
// Dada por cumplida, pero **sin nota**: es otra de las tres que dejan
// constancia y no puntúan (ver `esPreguntaDeConstancia`). El envío le escribía
// un «correcto» automático, y eso era un 100% regalado por haber ido que se
// promediaba con lo que la encuesta sí preguntaba.
//
// El valor que se guarda es este texto y no la hora: cuándo se registró ya lo
// dice `submitted_at` de la respuesta, y así todo lo que ya imprime
// `answers_json` por su llave lo enseña legible sin tener que formatear nada.
window.TIPO_PREGUNTA_ASISTENCIA = 'attendance';
window.TEXTO_ASISTENCIA = 'Asistí';
window.esPreguntaDeAsistencia = (pregunta) =>
    !!pregunta && pregunta.question_type === window.TIPO_PREGUNTA_ASISTENCIA;

// ==========================================
// EL CURSO QUE HAY QUE HABER TOMADO ANTES
// ==========================================
// Hay encuestas que no se pueden contestar sin haber pasado antes por su
// capacitación: un examen del dojo de mantenimiento a quien no ha ido al dojo
// no mide lo que sabe, mide que nadie se lo enseñó. Esta pregunta lo comprueba
// antes de empezar y **frena la encuesta** si la respuesta es que no.
//
// El enunciado es **el nombre del curso** y no una pregunta —por eso su
// `enunciado` del catálogo lo pide así—: la pregunta la escribe la aplicación
// alrededor (`enunciadoDePregunta`), que es lo único que hace que las dos
// mitades digan lo mismo, la que se contesta y la que se califica.
//
// Es la cuarta que deja constancia y no puntúa: haber tomado el curso no se
// acierta ni se falla. Lo que se guarda es **quién lo impartió y cuándo**, que
// es lo que la convierte en constancia y no en una casilla —«sí» a secas no lo
// dice nadie después—.
//
// **El valor va corto, y `'prerequisite'` se sigue leyendo.** Se llamó así
// —doce letras— y se acortó investigando una pregunta que desaparecía al
// guardarla: parecía que no le cabía a la columna, porque el tipo más largo que
// existía es `'attendance'`, de diez. **Era falso**, y conviene saberlo: lo que
// pasaba es que el enunciado se había dejado en blanco y el guardado descartaba
// toda pregunta sin texto. `'course'` se queda —con seis letras esa duda no se
// puede volver a plantear— y el valor viejo se sigue leyendo por si alguna fila
// llegó a guardarse con él: cuesta una línea y evita que esa pregunta se quede
// sin dibujar y, peor, puntuando. La hoja de edición no lo ofrece —su
// `<select>` sólo tiene el de hoy—.
window.TIPO_PREGUNTA_CURSO = 'course';
window.TIPOS_DE_CURSO_PREVIO = ['course', 'prerequisite'];
// Lo que se le dice a quien todavía no lo tiene. Fue «Solicita la capacitación
// a tu jefe inmediato», de cuando el «no» no se guardaba y el recado lo tenía
// que llevar cada quien; hoy el pendiente le llega solo a su jefe.
window.TEXTO_SIN_CURSO = 'Tu jefe inmediato te programar\u00e1 el curso';
window.esPreguntaDeCursoPrevio = (pregunta) =>
    !!pregunta && window.TIPOS_DE_CURSO_PREVIO.includes(pregunta.question_type);

// El nombre del curso: el enunciado tal cual lo escribió quien creó la
// encuesta. Vacío se dice «el curso requerido», que la frase de abajo tiene que
// poder armarse igual.
window.cursoDeLaPregunta = (pregunta) => {
    const texto = pregunta && pregunta.question_text ? String(pregunta.question_text).trim() : '';
    return texto || 'el curso requerido';
};

// **Lo que se lee encima de los controles**, y no siempre es `question_text`.
// Casi todos los tipos preguntan lo que se escribió; el curso previo guarda el
// nombre del curso y la pregunta la arma la aplicación, así que toda pantalla
// que escriba un enunciado pasa por aquí —la de contestar, la de calificar y
// las dos listas de lo que falta al enviar— o dirían cosas distintas de la
// misma pregunta.
//
// Devuelve **texto pelado**: escaparlo es de quien lo escriba, que cada
// pantalla lo hace a su manera.
window.enunciadoDePregunta = (pregunta) => {
    if (!pregunta) return '';
    if (window.esPreguntaDeCursoPrevio(pregunta)) {
        return `Esta encuesta requiere que hayas tomado el curso de \u00ab${window.cursoDeLaPregunta(pregunta)}\u00bb. \u00bfYa se te imparti\u00f3?`;
    }
    return pregunta.question_text || '';
};

// Lo guardado bajo la llave de la pregunta: `{ tomado, instructor, fecha }`.
// **Un «no» no llega nunca a guardarse** —esa respuesta no se puede enviar—,
// así que lo que hay siempre es la constancia de quien sí lo tomó. Devuelve
// null ante cualquier otra cosa, que es lo que separa «no contestó» de «dijo
// que sí y con estos datos».
window.constanciaDeCurso = (valor) => {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
    if (valor.tomado !== true) return null;
    const instructor = valor.instructor ? String(valor.instructor).trim() : '';
    const fecha = valor.fecha ? String(valor.fecha).trim() : '';
    if (!instructor || !fecha) return null;
    return { tomado: true, instructor, fecha };
};

// «Lo impartió Juan Pérez · 04/09/2026». La fecha llega como 'YYYY-MM-DD' y se
// arma con `fechaDeRegistro`, que la lee en local: `new Date('2026-09-04')` se
// lee en UTC y la zona horaria la corre un día hacia atrás.
window.textoDeCursoTomado = (valor) => {
    const c = window.constanciaDeCurso(valor);
    if (!c) return '';
    const d = window.fechaDeRegistro(c.fecha);
    const cuando = (d && !isNaN(d.getTime())) ? d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : c.fecha;
    return `Lo imparti\u00f3 ${c.instructor} \u00b7 ${cuando}`;
};

// ==========================================
// EL CURSO QUE FALTA: EL PENDIENTE PASA AL JEFE
// ==========================================
// Quien contesta \u00abTodav\u00eda no\u00bb no tiene nada que hacer con esa encuesta: no
// depende de \u00e9l que le impartan el curso. Antes se quedaba con el pendiente en
// rojo igual; hoy ese \u00abno\u00bb se guarda y **el pendiente cambia de due\u00f1o**:
//
//   esperando   a \u00e9l no le sale; a su jefe inmediato le sale \u00abProgramar curso\u00bb.
//   programado  su jefe le puso fecha y hora, y la encuesta le vuelve a salir
//               diciendo cu\u00e1ndo es el curso \u2014antes de esa hora no le cuenta en
//               el badge: no hay nada que pueda hacer todav\u00eda\u2014.
//   tomado      contest\u00f3 la encuesta con el curso. La fila ya no decide nada.
//
// **Es por encuesta**, y **no cambia el padr\u00f3n**: quien espera el curso sigue
// contando como asignado y sin contestar en las estad\u00edsticas, que es lo que
// mide el avance de todos los asignados. Lo \u00fanico que cambia es a qui\u00e9n se le
// pide hacer algo.
//
// La tabla es `cursos_previos` y su script, `sql/curso-previo-programado.sql`.
// Sin \u00e9l todo se comporta como antes.
window.CURSOS_PREVIOS = null;        // { 'encuesta|empleado': fila }, null = no se sabe
window.ENCUESTAS_CON_CURSO = null;   // { encuesta: nombre del curso }
let promesaCursosPrevios = null;

// Se pide una vez y se guarda **la promesa**, como las dem\u00e1s cach\u00e9s: quien
// pregunta lo hace sin poder esperar. Pero aqu\u00ed escriben dos personas \u2014quien
// dice que no y su jefe, en otro tel\u00e9fono\u2014, as\u00ed que el panel de pendientes y el
// badge la rehacen (`recargar`): si no, la encuesta programada no le volver\u00eda a
// salir a nadie hasta cerrar la aplicaci\u00f3n. Mientras se rehace se sigue leyendo
// la anterior, que es preferible a que todo el mundo vea un instante lo de antes.
//
// Las preguntas de curso van en la misma vuelta: una fila de una encuesta que
// ya no pide curso \u2014se quit\u00f3 la pregunta\u2014 no puede seguir escondi\u00e9ndole el
// pendiente a nadie.
window.cargarCursosPrevios = (recargar) => {
    if (promesaCursosPrevios && !recargar) return promesaCursosPrevios;

    const filas = sb.from('cursos_previos').select('*');
    const preguntas = sb.from('evaluation_questions')
        .select('evaluation_id, question_text, question_type')
        .in('question_type', window.TIPOS_DE_CURSO_PREVIO);

    promesaCursosPrevios = Promise.all([filas, preguntas])
        .then(([rf, rp]) => {
            if (rp && !rp.error) {
                const enc = {};
                (rp.data || []).forEach(q => {
                    const clave = String(q.evaluation_id);
                    if (!enc[clave]) enc[clave] = window.cursoDeLaPregunta(q);
                });
                window.ENCUESTAS_CON_CURSO = enc;
            }
            if (!rf || rf.error) {
                // Sin la tabla \u2014el script no se ha corrido\u2014 o sin red: no se
                // sabe nada y todo se comporta como antes.
                window.CURSOS_PREVIOS = null;
                return false;
            }
            const mapa = {};
            (rf.data || []).forEach(f => {
                mapa[`${String(f.evaluation_id)}|${String(f.employee_id)}`] = f;
            });
            window.CURSOS_PREVIOS = mapa;
            return true;
        })
        .catch(() => { window.CURSOS_PREVIOS = null; return false; });

    return promesaCursosPrevios;
};

// La fila de esa persona y esa encuesta, o null. Una encuesta que ya no tiene
// pregunta de curso no la mira: la fila se queda, pero ya no decide nada.
window.filaDeCursoPrevio = (evaluationId, empleadoId) => {
    const mapa = window.CURSOS_PREVIOS;
    if (!mapa) return null;
    const enc = window.ENCUESTAS_CON_CURSO;
    if (enc && !enc[String(evaluationId)]) return null;
    return mapa[`${String(evaluationId)}|${String(empleadoId)}`] || null;
};

// El nombre del curso de una encuesta, que es el enunciado de su pregunta. Sin
// la cach\u00e9 se dice el t\u00edtulo de la encuesta, que es como se llama casi siempre.
window.cursoDeEncuesta = (evaluationId, ev) =>
    (window.ENCUESTAS_CON_CURSO || {})[String(evaluationId)] || (ev && ev.title) || 'el curso';

// En qu\u00e9 punto est\u00e1 esa persona con el curso de esa encuesta, que es lo \u00fanico
// que miran el pendiente, el badge y la tarjeta del inicio:
//
//   null                       no hay nada que esperar: la encuesta va como siempre.
//   { estado: 'esperando' }    el pendiente es de su jefe.
//   { estado: 'programado' }   tiene fecha y todav\u00eda no llega.
//
// Un curso programado cuya hora ya pas\u00f3 devuelve null: ah\u00ed ya puede contestar,
// y la encuesta es un pendiente como cualquier otro.
//
// Y **una respuesta posterior a la fila manda sobre ella**: si la contest\u00f3
// despu\u00e9s de decir que no \u2014le impartieron el curso y dijo que s\u00ed\u2014, lo que
// cuenta es la respuesta. Es lo que evita que una fila que no lleg\u00f3 a marcarse
// 'tomado' le esconda para siempre el pendiente del periodo siguiente.
window.estadoDeCursoPrevio = (evaluationId, empleadoId, respuestas, ahora) => {
    const fila = window.filaDeCursoPrevio(evaluationId, empleadoId);
    if (!fila || fila.estado === 'tomado') return null;

    const desde = new Date(fila.actualizado_en);
    if (!isNaN(desde) && (respuestas || []).some(r =>
        String(r.evaluation_id) === String(evaluationId) && new Date(r.submitted_at) > desde)) return null;

    if (fila.estado === 'esperando') return { estado: 'esperando', fila };

    const fecha = fila.fecha_programada ? new Date(fila.fecha_programada) : null;
    const cuando = ahora instanceof Date ? ahora : new Date();
    if (fila.estado === 'programado' && fecha && !isNaN(fecha) && fecha > cuando) {
        return { estado: 'programado', fila, fecha };
    }
    return null;
};

// \u00ablun 20 oct, 7:00 a.m.\u00bb: el d\u00eda de la semana va porque es lo primero que se
// busca para saber cu\u00e1ndo toca, y la hora con a.m./p.m. como el resto de la
// aplicaci\u00f3n. **A medianoche no hay hora que decir**: es como guarda el jefe
// un curso del que s\u00f3lo dice el d\u00eda, y \u00ab12:00 a.m.\u00bb se leer\u00eda como una hora
// de verdad. Ah\u00ed va \u00abmi\u00e9 15 oct\u00bb a secas.
window.textoDeFechaCurso = (fecha) => {
    const d = fecha instanceof Date ? fecha : new Date(fecha);
    if (!d || isNaN(d)) return '';
    const dias = ['dom', 'lun', 'mar', 'mi\u00e9', 'jue', 'vie', 's\u00e1b'];
    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    if (d.getHours() === 0 && d.getMinutes() === 0) return `${dias[d.getDay()]} ${d.getDate()} ${meses[d.getMonth()]}`;
    const hora = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
    return `${dias[d.getDay()]} ${d.getDate()} ${meses[d.getMonth()]}, ${hora}`;
};

// El jefe inmediato de alguien, **activo**: un jefe dado de baja no va a ver
// ning\u00fan pendiente, as\u00ed que para esto es como no tenerlo. Sin la plantilla
// cargada devuelve undefined, que no es lo mismo que no tener jefe.
window.jefeInmediatoDe = (empleadoId) => {
    const gente = window.todosLosEmpleadosData || [];
    if (gente.length === 0) return undefined;
    const emp = gente.find(e => String(e.id) === String(empleadoId));
    if (!emp) return undefined;
    const supId = String(emp.supId || '').trim();
    if (!supId) return null;
    const jefe = gente.find(e => String(e.id) === supId);
    return jefe && window.empleadoActivo(jefe) ? jefe : null;
};

// \u00bfLe falta decir qui\u00e9n es su jefe inmediato? De ese dato cuelga a qui\u00e9n le
// llega el curso que le falta, qui\u00e9n califica sus encuestas y qui\u00e9n ve sus
// pendientes, as\u00ed que quien no lo tiene \u2014o lo tiene dado de baja\u2014 lo elige \u00e9l
// mismo desde un pendiente. Los puestos exentos de firmar \u2014los gerentes\u2014 se
// quedan fuera: son la punta de la cadena y no tienen a qui\u00e9n reportar aqu\u00ed.
window.necesitaElegirJefe = (emp) => {
    if (!emp || !window.empleadoActivo(emp)) return false;
    if (window.esPuestoExentoDeFirmar(emp.puesto)) return false;
    return window.jefeInmediatoDe(emp.id) === null;
};

// Guarda que no ha tomado el curso. S\u00f3lo escribe cuando hace falta:
//
//   - sin fila, o ya 'tomado' (es otro periodo): pasa a 'esperando'.
//   - 'programado' con la hora ya pasada: pasa a 'esperando' y apunta en
//     `fecha_fallida` el curso que no tom\u00f3, para que su jefe lo vea.
//   - 'programado' con la hora por venir: no se toca. Abri\u00f3 la encuesta antes
//     del curso, y su \u00abno\u00bb es justo lo que se esperaba \u2014borrarle la fecha ser\u00eda
//     deshacer lo que program\u00f3 su jefe\u2014.
//   - 'esperando': ya est\u00e1.
//
// **Cuenta las filas del `.select()`**: aqu\u00ed escribe alguien que no es
// administrador y una pol\u00edtica de RLS que lo rechace no da error.
window.registrarSinCurso = async (evaluationId, empleadoId) => {
    const clave = `${String(evaluationId)}|${String(empleadoId)}`;
    const previa = window.CURSOS_PREVIOS ? window.CURSOS_PREVIOS[clave] : null;
    const ahora = new Date();
    if (previa && previa.estado === 'esperando') return previa;
    if (previa && previa.estado === 'programado' && previa.fecha_programada &&
        new Date(previa.fecha_programada) > ahora) return previa;

    const fallida = previa && previa.estado === 'programado' && previa.fecha_programada
        ? previa.fecha_programada
        : (previa && previa.estado !== 'tomado' ? previa.fecha_fallida || null : null);

    const fila = {
        evaluation_id: String(evaluationId),
        employee_id: String(empleadoId),
        estado: 'esperando',
        fecha_programada: null,
        instructor: null,
        programado_por: null,
        fecha_fallida: fallida,
        actualizado_en: ahora.toISOString()
    };
    const { data, error } = await sb.from('cursos_previos')
        .upsert(fila, { onConflict: 'evaluation_id,employee_id' })
        .select();
    if (error) throw error;
    if (!data || data.length === 0) {
        throw new Error('La base no guard\u00f3 la respuesta. Falta correr sql/curso-previo-programado.sql o revisar sus pol\u00edticas.');
    }
    if (window.CURSOS_PREVIOS) window.CURSOS_PREVIOS[clave] = data[0];
    if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
    return data[0];
};

// El jefe le pone fecha a una o varias personas de la misma encuesta: hoy, el
// d\u00eda a la medianoche local, que es desde cuando la encuesta les vuelve a salir.
// No hace falta que sean todas: lo normal es repartirlas en grupos de pocos en
// d\u00edas distintos, y las que no se marquen siguen esperando.
//
// La fecha puede estar en el pasado \u2014el curso ya se dio y se apunta despu\u00e9s\u2014, y
// entonces la encuesta le vuelve a salir ya como pendiente normal.
window.programarCursoPrevio = async (evaluationId, empleadoIds, fecha, instructor, programadoPor) => {
    const ids = (empleadoIds || []).map(String);
    if (ids.length === 0) return [];
    const { data, error } = await sb.from('cursos_previos')
        .update({
            estado: 'programado',
            fecha_programada: fecha.toISOString(),
            instructor: String(instructor || '').trim() || null,
            programado_por: programadoPor != null ? String(programadoPor) : null,
            actualizado_en: new Date().toISOString()
        })
        .eq('evaluation_id', String(evaluationId))
        .in('employee_id', ids)
        .select();
    if (error) throw error;
    (data || []).forEach(f => {
        if (window.CURSOS_PREVIOS) window.CURSOS_PREVIOS[`${String(f.evaluation_id)}|${String(f.employee_id)}`] = f;
    });
    if (!data || data.length < ids.length) {
        const faltan = ids.length - (data ? data.length : 0);
        throw new Error(faltan === ids.length
            ? 'La base no guard\u00f3 nada. Falta correr sql/curso-previo-programado.sql o revisar sus pol\u00edticas.'
            : `${faltan} de ${ids.length} no se guardaron. Vuelve a abrir la lista e int\u00e9ntalo otra vez.`);
    }
    if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
    return data;
};

// Al enviar la encuesta diciendo que s\u00ed lo tom\u00f3, la fila se cierra. No es
// imprescindible \u2014una respuesta posterior ya manda sobre ella\u2014 y por eso un
// fallo aqu\u00ed no detiene nada: la respuesta ya est\u00e1 guardada.
window.marcarCursoTomado = async (evaluationId, empleadoId) => {
    const clave = `${String(evaluationId)}|${String(empleadoId)}`;
    const fila = window.CURSOS_PREVIOS ? window.CURSOS_PREVIOS[clave] : null;
    if (!fila || fila.estado === 'tomado') return;
    try {
        const { data } = await sb.from('cursos_previos')
            .update({ estado: 'tomado', actualizado_en: new Date().toISOString() })
            .eq('evaluation_id', String(evaluationId))
            .eq('employee_id', String(empleadoId))
            .select();
        if (data && data[0] && window.CURSOS_PREVIOS) window.CURSOS_PREVIOS[clave] = data[0];
    } catch (e) { /* la respuesta ya manda sobre la fila */ }
};

// La persona elige qui\u00e9n es su jefe inmediato. Escribe `employees.supervisor_id`
// de su propia ficha \u2014el mismo dato de \u00abGestionar informaci\u00f3n\u00bb\u2014 y **cuenta las
// filas**: una pol\u00edtica que no deje cambiarla no da error.
//
// La cadena de mando no se puede morder la cola: quien depende de esta persona
// no puede ser su jefe, que media aplicaci\u00f3n recorre esa cadena hacia arriba.
window.elegirJefeInmediato = async (empleadoId, jefeId) => {
    const gente = window.todosLosEmpleadosData || [];
    if (String(jefeId) === String(empleadoId)) throw new Error('nadie puede ser su propio jefe.');

    const vistos = new Set();
    let actual = gente.find(e => String(e.id) === String(jefeId));
    while (actual && actual.supId && !vistos.has(String(actual.id))) {
        vistos.add(String(actual.id));
        if (String(actual.supId) === String(empleadoId)) {
            throw new Error('esa persona depende de ti, as\u00ed que no puede ser tu jefe.');
        }
        actual = gente.find(e => String(e.id) === String(actual.supId));
    }

    const { data, error } = await sb.from('employees')
        .update({ supervisor_id: String(jefeId) })
        .eq('employee_id', String(empleadoId))
        .select('employee_id');
    if (error) throw error;
    if (!data || data.length === 0) {
        throw new Error('la base no dej\u00f3 guardar el cambio. P\u00eddele al administrador que lo ponga desde \u00abGestionar informaci\u00f3n\u00bb.');
    }

    // La plantilla de memoria se corrige en el acto: de ella cuelgan el badge,
    // los pendientes de su nuevo jefe y la cadena de mando.
    const emp = gente.find(e => String(e.id) === String(empleadoId));
    const jefe = gente.find(e => String(e.id) === String(jefeId));
    if (emp) {
        emp.supId = String(jefeId);
        emp.sup = jefe ? jefe.name : emp.sup;
    }
    if (window.employeeSupMap && jefe) window.employeeSupMap[String(empleadoId)] = jefe.name;
    if (window.invalidarCacheDashboard) window.invalidarCacheDashboard();
    return true;
};

// ==========================================
// LAS QUE DEJAN CONSTANCIA Y NO PUNTÚAN
// ==========================================
// Cuatro tipos de pregunta no se aciertan ni se fallan: la **evidencia
// fotográfica**, la **firma**, el **registro de asistencia** y el **curso
// previo**. Lo que recogen es la constancia de algo —esto es lo que había,
// ésta es mi firma, yo estuve, este curso ya lo tomé—, y sobre eso no hay
// veredicto que dar: no se puede calificar mal una foto del área ni acertar
// una firma. Poner ahí «Correcto» e «Incorrecto» le pedía a
// quien revisa una decisión que no existe, y el resultado era peor que inútil:
// esa opinión entraba en el promedio y movía el puntaje de la persona.
//
// La regla, entonces, es una sola y vale para las cuatro:
//
// - **No se les escribe calificación** —no entran en `grades_json`—, así que
//   `calcularScoreRespuesta`, que promedia lo que hay ahí dentro, ni las ve.
// - **Pero cuentan como resueltas** (`autoGradedCount` al enviar), o dejarían
//   un pendiente de revisión donde no hay nada que decidir.
// - **Y la pantalla de calificar las enseña sin botones**: la insignia dice lo
//   único que hay que saber —si está o no está— y nunca «PENDIENTE», que diría
//   que alguien tiene algo que hacer con ellas.
//
// La asistencia se apuntaba antes un «correcto» automático, y era un 100%
// regalado por haber ido a la junta: en una encuesta que pasa lista y además
// pregunta algo, ese punto diluía lo que sí se calificaba. Hoy no puntúa, como
// las otras dos.
//
// La contrapartida de que no puntúen es que una encuesta hecha **sólo** de
// estas preguntas se guarda sin nada en `grades_json`, y ahí
// `calcularScoreRespuesta` devuelve 0 —que es lo mismo que devuelve al haberlo
// fallado todo—. Eso lo tapa `tieneCalificaciones`, y toda pantalla que
// enseñe o compare un puntaje tiene que preguntarlo antes: sin ese freno, una
// encuesta de asistencia se leería como un cero y no se certificaría nunca.
window.TIPOS_DE_CONSTANCIA = [
    window.TIPO_PREGUNTA_FOTO,
    window.TIPO_PREGUNTA_FIRMA,
    window.TIPO_PREGUNTA_ASISTENCIA,
    ...window.TIPOS_DE_CURSO_PREVIO
];
window.esPreguntaDeConstancia = (pregunta) =>
    !!pregunta && window.TIPOS_DE_CONSTANCIA.includes(pregunta.question_type);

// ==========================================
// LA ENCUESTA QUE NO PUNTÚA
// ==========================================
// Una encuesta hecha **sólo** de las que dejan constancia no tiene resultado, y
// eso no es lo mismo que sacar cero: una junta a la que fue toda la plantilla no
// se «reprobó». `tieneCalificaciones` tapa el caso de una respuesta suelta, pero
// no alcanza a las cifras que reparten un puntaje sobre el padrón: ahí el
// divisor es la gente a la que le toca, así que la encuesta salía al **0% con
// todo el mundo habiéndola contestado**, y de paso hundía el promedio de su
// clasificación y el de la empresa.
//
// Para saberlo hay que mirar sus preguntas, que es lo único que lo dice de
// verdad —una respuesta sin calificar también llega con `grades_json` vacío, y
// eso es otra cosa: es que nadie la ha revisado todavía—. Se piden **una sola
// vez por sesión** y se guardan en una caché, como las ventanas de asistencia y
// los revisores de una clasificación, porque quien pregunta lo hace sin poder
// esperar.
//
// **Mientras la caché no esté cargada, toda encuesta puntúa**, que es lo que
// hacía antes: equivocarse hacia el puntaje sólo enseña un 0% donde no lo hay,
// mientras que equivocarse al revés esconde el resultado de una encuesta que sí
// lo tiene.
window.MAX_PAGINAS_PREGUNTAS = 5;
window.encuestasQuePuntuan = null;   // Set de ids, o null mientras no se sepa
let promesaEncuestasQuePuntuan = null;

window.cargarEncuestasQuePuntuan = (recargar = false) => {
    if (recargar) { promesaEncuestasQuePuntuan = null; window.encuestasQuePuntuan = null; window.constanciasPorEncuesta = null; }
    if (promesaEncuestasQuePuntuan) return promesaEncuestasQuePuntuan;

    promesaEncuestasQuePuntuan = (async () => {
        try {
            const puntuan = new Set();
            const constancias = {};
            for (let pagina = 0; pagina < window.MAX_PAGINAS_PREGUNTAS; pagina++) {
                // El tipo se decide aquí con `esPreguntaDeConstancia` y no con un
                // filtro de la consulta: así hay una sola definición de qué deja
                // constancia, y una pregunta antigua con el tipo en null —que un
                // `not.in` de PostgREST dejaría fuera— cuenta como lo que es, una
                // de texto que sí se califica.
                const { data, error } = await sb.from('evaluation_questions')
                    .select('evaluation_id, question_type')
                    .order('id')
                    .range(pagina * 1000, pagina * 1000 + 999);
                if (error || !data) return null;

                data.forEach(q => {
                    const id = String(q.evaluation_id);
                    if (!window.esPreguntaDeConstancia(q)) { puntuan.add(id); return; }
                    // De paso, qué tipos de constancia lleva cada una: es lo
                    // que dicen los iconos de su fila en la presentación.
                    (constancias[id] = constancias[id] || new Set()).add(
                        window.TIPOS_DE_CURSO_PREVIO.includes(q.question_type) ? window.TIPO_PREGUNTA_CURSO : q.question_type);
                });

                // La última página. Sólo aquí se da la caché por buena.
                if (data.length < 1000) {
                    window.constanciasPorEncuesta = constancias;
                    window.encuestasQuePuntuan = puntuan;
                    return puntuan;
                }
            }
            // Se agotaron las páginas: faltan preguntas por mirar, así que hay
            // encuestas que puntúan y no están en el Set. Sin caché, que es
            // preferible a esconder su resultado.
            return null;
        } catch (e) {
            return null;
        }
    })();

    return promesaEncuestasQuePuntuan;
};

// Lo que vale entregar una encuesta que no puntúa. No es un premio: es que ahí
// **la entrega es lo único que se pide**, así que o se cumplió del todo o no se
// cumplió, y quien no la entregó cuenta como cero sobre el mismo padrón. Con
// eso la encuesta vuelve a medirse como las demás en vez de quedarse fuera de
// toda cifra, y su porcentaje es su participación.
window.PUNTAJE_POR_ENTREGAR = 100;

// Los tipos de constancia que lleva una encuesta —evidencia, firma, asistencia,
// curso previo—, en el orden de `TIPOS_DE_CONSTANCIA` y sin repetir. Sale de la
// misma consulta que `encuestasQuePuntuan`, así que sin esa caché cargada
// devuelve [] y no se dibuja ningún icono.
window.constanciasPorEncuesta = null;   // { id: Set de tipos }
// Lo que la presentación dice con iconos de una encuesta: sus constancias y,
// detrás, si pregunta antes a quién le aplica. Esa casilla vive en la fila de la
// encuesta (`pregunta_si_aplica`), así que hace falta la encuesta y no sólo su id.
window.iconosDeEncuesta = (ev) => {
    const tipos = window.constanciasDeEncuesta(ev);
    if (ev && typeof ev === 'object' && window.preguntaSiAplica(ev)) tipos.push(window.GLIFO_PREGUNTA_SI_APLICA);
    return tipos;
};

window.constanciasDeEncuesta = (ev) => {
    const id = ev && typeof ev === 'object' ? ev.id : ev;
    const tipos = (window.constanciasPorEncuesta || {})[String(id)];
    if (!tipos) return [];
    return [window.TIPO_PREGUNTA_FOTO, window.TIPO_PREGUNTA_FIRMA,
            window.TIPO_PREGUNTA_ASISTENCIA, window.TIPO_PREGUNTA_CURSO].filter(t => tipos.has(t));
};

// ¿Esta encuesta tiene alguna pregunta que se califique? Ante la duda, sí.
window.encuestaPuntua = (ev) => {
    const id = ev && typeof ev === 'object' ? ev.id : ev;
    const cache = window.encuestasQuePuntuan;
    if (!cache || id === undefined || id === null) return true;
    return cache.has(String(id));
};

// ==========================================
// LA HORA DE UN REGISTRO DE ASISTENCIA
// ==========================================
// Pasar lista sin hora no sirve de mucho: quien no fue puede registrarse al
// día siguiente. Por eso una pregunta de asistencia lleva **la fecha y la hora
// del evento**, y sólo se puede registrar dentro de la hora siguiente. Antes
// no aparece —todavía no ha pasado nada que confirmar— y después tampoco: no
// haberla contestado es la inasistencia.
//
// Viaja en la **primera posición de `options`**, que para este tipo no guardaba
// nada, así que no hay columna nueva ni script que correr. Es la misma idea que
// la guía de una escala en la cuarta posición.
//
// La fecha es opcional: sin ella la pregunta se comporta como antes —siempre
// registrable—, que es lo que deja en pie a las que ya estaban creadas.
window.PLAZA_FECHA_EVENTO = 0;
window.MINUTOS_PARA_REGISTRAR_ASISTENCIA = 60;

window.fechaDelEvento = (pregunta) => {
    if (!window.esPreguntaDeAsistencia(pregunta)) return null;
    const crudo = window.opcionesDePregunta(pregunta)[window.PLAZA_FECHA_EVENTO];
    if (!crudo || typeof crudo !== 'string') return null;
    const fecha = new Date(crudo);
    return isNaN(fecha.getTime()) ? null : fecha;
};

// Las `options` de una pregunta copiada: la asistencia pasa al día del evento
// nuevo **conservando su hora**. Arrastrar la fecha de la junta anterior dejaba
// cada asistencia guardada con un día que no era —el registro lleva la hora del
// evento— y la casilla cerrada para quien asistió. Lo demás se copia tal cual.
window.opcionesParaCopia = (pregunta, dia) => {
    const evento = window.fechaDelEvento(pregunta);
    if (!evento || !(dia instanceof Date) || isNaN(dia)) return pregunta.options;
    const ops = [...window.opcionesDePregunta(pregunta)];
    ops[window.PLAZA_FECHA_EVENTO] = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(),
        evento.getHours(), evento.getMinutes()).toISOString();
    return ops;
};

window.ventanaDeLaPregunta = (pregunta) => {
    const inicio = window.fechaDelEvento(pregunta);
    if (!inicio) return null;
    return {
        inicio,
        fin: new Date(inicio.getTime() + window.MINUTOS_PARA_REGISTRAR_ASISTENCIA * 60000)
    };
};

// Los cuatro estados en los que puede estar una pregunta de asistencia. Por
// aquí pasan el formulario —que apaga la casilla—, el envío —que no acepta un
// registro fuera de hora— y la pantalla de calificar.
window.estadoDeAsistencia = (pregunta, ahora) => {
    const ventana = window.ventanaDeLaPregunta(pregunta);
    if (!ventana) return { estado: 'sin-fecha' };

    const t = (ahora instanceof Date ? ahora : new Date()).getTime();
    if (t < ventana.inicio.getTime()) return { estado: 'antes', ...ventana };
    if (t > ventana.fin.getTime()) return { estado: 'cerrada', ...ventana };
    return { estado: 'abierta', ...ventana };
};

window.fechaYHoraLegible = (fecha) => !(fecha instanceof Date) || isNaN(fecha.getTime())
    ? ''
    : fecha.toLocaleString('es-MX', {
        day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
    });

// Sólo la hora. Sacarla partiendo el texto de `fechaYHoraLegible` por la
// coma funciona en es-MX y se rompe en cuanto el formato cambia.
window.horaLegible = (fecha) => !(fecha instanceof Date) || isNaN(fecha.getTime())
    ? ''
    : fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

// Lo que se le dice a quien la mira, según en qué momento llegue. Sin punto
// final: en español la hora ya acaba en «a.m.» y se veían dos seguidos.
window.avisoDeAsistencia = (pregunta, ahora) => {
    const est = window.estadoDeAsistencia(pregunta, ahora);
    if (est.estado === 'sin-fecha') return '';

    if (est.estado === 'antes') {
        return `Se podr\u00e1 registrar el ${window.fechaYHoraLegible(est.inicio)}, y hasta las ${window.horaLegible(est.fin)}`;
    }
    if (est.estado === 'cerrada') {
        return `El plazo cerr\u00f3 el ${window.fechaYHoraLegible(est.fin)} y ya no se puede registrar`;
    }
    return `Tienes hasta las ${window.horaLegible(est.fin)} para registrarla`;
};

// ==========================================
// EL PASE DE LISTA DE UNA PREGUNTA DE ASISTENCIA
// ==========================================
// «Asistí» se guarda una vez por persona, así que la lista de asistencia no
// está en ningún sitio: hay que armarla cruzando quién registró contra a quién
// iba dirigida la encuesta. Eso es lo que convierte un montón de respuestas
// sueltas en lo que se venía a saber —cuántos de cuántos fueron—.
//
// Cuenta **sólo la vuelta en curso**: una encuesta relanzada nombra otro evento
// —se copia y se vuelve a fechar—, así que los registros de la
// vuelta anterior son de otra junta y no de ésta.
//
// Quien registró y hoy ya no está en el padrón —se dio de baja, o le quitaron
// la encuesta después del evento— **sigue contando como presente**: fue, y
// borrarlo de la lista sería falsear el acta. Por eso el total puede ser mayor
// que el padrón de hoy, y esa gente va aparte en `ajenos`.
window.pasoDeLista = (ev, pregunta, respuestas) => {
    const vacio = { presentes: [], ausentes: [], ajenos: [], cuantos: 0, total: 0, proporcion: 0 };
    if (!window.esPreguntaDeAsistencia(pregunta)) return vacio;

    const padron = window.padronDeLaEncuesta(ev);
    const enPadron = new Map(padron.map(emp => [String(emp.id), emp]));

    // Una persona puede haber contestado más de una vez: lo que se cuenta es
    // gente, no respuestas.
    const registraron = new Set();
    window.respuestasTrasRelanzar(ev, respuestas).forEach(r => {
        const marcado = (r && r.answers_json) ? r.answers_json[pregunta.id] : null;
        if (String(marcado || '').trim() === window.TEXTO_ASISTENCIA) {
            registraron.add(String(r.employee_id));
        }
    });

    const fichaDe = (id) => (window.todosLosEmpleadosData || [])
        .find(e => String(e.id) === String(id)) || { id: String(id), name: `ID ${id}` };

    const presentes = padron.filter(emp => registraron.has(String(emp.id)));
    const ausentes = padron.filter(emp => !registraron.has(String(emp.id)));
    const ajenos = [...registraron].filter(id => !enPadron.has(id)).map(fichaDe);

    const cuantos = presentes.length + ajenos.length;
    const total = padron.length + ajenos.length;
    return { presentes, ausentes, ajenos, cuantos, total, proporcion: total > 0 ? cuantos / total : 0 };
};

// ------------------------------------------------------------------
// LA VENTANA DE UNA ENCUESTA ENTERA
// ------------------------------------------------------------------
// El pendiente es de la encuesta, no de una pregunta suelta, y las pantallas
// que lo deciden —`esEvaluacionPendiente` y el badge del panel— parten de
// `evaluations` y no traen las preguntas. Por eso las ventanas se piden una
// sola vez por sesión y se guardan aquí, como la caché de clasificaciones que
// se certifican: quien pregunta lo hace sin poder esperar.
//
// La consulta trae **sólo** las preguntas de asistencia, que son pocas.
//
// Si una encuesta tuviera varias con fechas distintas —no es para lo que está
// pensada: una encuesta de asistencia es de un evento— la ventana va de la
// primera a la última, para que ninguna se quede sin poder registrarse. Cada
// pregunta sigue exigiendo la suya al contestarla.
window.ventanasAsistencia = null;
let promesaVentanasAsistencia = null;

window.cargarVentanasDeAsistencia = (recargar = false) => {
    if (recargar) { promesaVentanasAsistencia = null; window.ventanasAsistencia = null; }
    if (promesaVentanasAsistencia) return promesaVentanasAsistencia;

    promesaVentanasAsistencia = sb.from('evaluation_questions')
        .select('evaluation_id, options, question_type')
        .eq('question_type', window.TIPO_PREGUNTA_ASISTENCIA)
        .then(({ data, error }) => {
            const mapa = {};
            if (!error && data) {
                data.forEach(q => {
                    const ventana = window.ventanaDeLaPregunta(q);
                    if (!ventana) return;
                    const clave = String(q.evaluation_id);
                    const ya = mapa[clave];
                    mapa[clave] = ya
                        ? { inicio: ya.inicio < ventana.inicio ? ya.inicio : ventana.inicio,
                            fin: ya.fin > ventana.fin ? ya.fin : ventana.fin }
                        : ventana;
                });
            }
            // Un fallo deja el mapa vacío: sin ventana todo se comporta como
            // antes, que es preferible a esconderle el pendiente a todo el
            // mundo porque una consulta no respondió.
            window.ventanasAsistencia = mapa;
            return mapa;
        })
        .catch(() => { window.ventanasAsistencia = {}; return {}; });

    return promesaVentanasAsistencia;
};

window.ventanaDeAsistencia = (evaluationId) =>
    (window.ventanasAsistencia || {})[String(evaluationId)] || null;

// ¿Hay que esconder el pendiente de esta encuesta? Sólo si tiene ventana y
// estamos fuera de ella. Mientras la caché no esté cargada no hay ventana y
// todo se comporta como antes, igual que con las clasificaciones.
window.asistenciaFueraDeHora = (evaluationId, ahora) => {
    const v = window.ventanaDeAsistencia(evaluationId);
    if (!v) return false;
    const t = (ahora instanceof Date ? ahora : new Date()).getTime();
    return t < v.inicio.getTime() || t > v.fin.getTime();
};

// Lo que admite una encuesta de modo `boss`. Esa encuesta se guarda ya
// calificada al enviarla —la contesta el jefe y su palabra es el veredicto—,
// así que sólo caben las preguntas que se puntúan solas y las que no puntúan
// nada: quedan como constancia de lo que vio mientras evaluaba. Un texto o
// unas opciones se quedarían sin calificar y sin nadie que los revisara.
//
// La asistencia se queda fuera aunque hoy tampoco puntúe, y no por la razón de
// antes —el 100% regalado, que ya no existe—: aquí quien contesta es el jefe, y
// pasarse lista a sí mismo sobre el colaborador al que evalúa no significa
// nada. Se pasa lista desde la encuesta que se dirige a quien tenía que ir.
window.TIPOS_EN_MODO_JEFE = ['range', window.TIPO_PREGUNTA_FOTO, window.TIPO_PREGUNTA_FIRMA];

// ==========================================
// LOS TIPOS DE PREGUNTA, CON SU EXPLICACIÓN
// ==========================================
// El catálogo de lo que se puede preguntar. Vive aquí y no en el marcado de
// `index.html` porque la hoja de crear encuestas lo dibuja dos veces —el
// control que dice el tipo elegido y la lista donde se elige— y dos copias
// acabarían diciendo cosas distintas.
//
// `detalle` es lo que se lee al elegir, y por eso cuenta las dos cosas que no
// se ven en el nombre: **cómo se contesta** y **quién la califica**. Elegir
// entre «Checklist» y «Recall» a ciegas es lo que hacía falta adivinar antes,
// y de ahí salían encuestas con el tipo equivocado que ya no se podían
// cambiar sin partir el historial.
//
// Un tipo nuevo se añade aquí y aparece solo en la hoja; lo que sí hay que
// tocar aparte es qué controles enseña (`toggleTipoPregunta`) y cómo se
// contesta y se califica.
window.TIPOS_DE_PREGUNTA = [
    {
        valor: 'text',
        nombre: 'Texto Abierto',
        detalle: 'Se contesta escribiendo. Puedes dejar una respuesta modelo como referencia, pero la califica quien revise.'
    },
    {
        valor: 'multiple',
        nombre: 'Opci\u00f3n M\u00faltiple',
        detalle: 'Se elige una sola opci\u00f3n. Si marcas cu\u00e1l es la correcta se califica sola; si no, se pide adem\u00e1s el porqu\u00e9 y la califica quien revise.'
    },
    {
        valor: 'checklist',
        nombre: 'Checklist',
        detalle: 'Se marcan todas las que apliquen. Marcando las correctas se califica sola, y hay que acertarlas todas sin ninguna de m\u00e1s.'
    },
    {
        valor: 'list_match',
        nombre: 'Recall (Lista de Memoria)',
        detalle: 'Sale un rengl\u00f3n en blanco por cada elemento que registres y se escriben de memoria. Quien revise da por bueno cada uno por separado.'
    },
    {
        valor: 'range',
        nombre: 'Rango Num\u00e9rico',
        detalle: 'Una escala del 0 al puntaje m\u00e1ximo de la encuesta. Se califica sola, pide explicar todo lo que baje del tope y puedes decir qu\u00e9 significa cada valor.'
    },
    {
        valor: window.TIPO_PREGUNTA_FOTO,
        nombre: 'Evidencia fotogr\u00e1fica',
        detalle: 'El enunciado dice qu\u00e9 hay que fotografiar y la respuesta es la foto, que se reduce antes de subirla. Queda como constancia y nadie tiene que calificarla. Para pedir varias, agrega otra pregunta as\u00ed.',
        enunciado: 'Qu\u00e9 hay que fotografiar\u2026'
    },
    {
        valor: window.TIPO_PREGUNTA_ASISTENCIA,
        nombre: 'Registro de asistencia',
        detalle: 'No se contesta: se confirma. Para pasar lista de una junta o una capacitaci\u00f3n; queda registrada al enviar, nadie tiene que calificarla y no cuenta para la calificaci\u00f3n.',
        enunciado: 'A qu\u00e9 se asisti\u00f3\u2026'
    },
    {
        valor: window.TIPO_PREGUNTA_FIRMA,
        nombre: 'Firma',
        detalle: 'Se firma con el PIN de quien contesta, sin dibujar nada, y queda un sello con su nombre, la fecha y la hora. Queda como constancia y no cuenta para la calificación.',
        enunciado: 'De qu\u00e9 se deja constancia al firmar\u2026'
    },
    {
        valor: window.TIPO_PREGUNTA_CURSO,
        nombre: 'Curso previo requerido',
        detalle: 'El enunciado es el nombre del curso y se pregunta si ya se imparti\u00f3. Con un \u00abs\u00ed\u00bb se piden el instructor y la fecha; con un \u00abno\u00bb la encuesta no se puede enviar y se manda a pedirle la capacitaci\u00f3n al jefe inmediato. Queda como constancia y no cuenta para la calificaci\u00f3n.',
        enunciado: 'Nombre del curso que hay que haber tomado\u2026'
    }
];

window.tipoDePregunta = (valor) =>
    window.TIPOS_DE_PREGUNTA.find(t => t.valor === valor) || null;

// El icono de cada tipo, a trazo como los SF Symbols y sobre una rejilla de 24.
// Eran emoji, y cada sistema dibuja los suyos a su manera —de colores, de
// tamaños distintos, y el cerebro del «Recall» no decía nada—; un trazo gris
// se lee igual en todos y no compite con el texto. Los usan la lista de tipos
// de la hoja de edición y las filas «Por encuesta» de la presentación, que es
// por lo que viven aquí: dos copias acabarían dibujando cosas distintas.
window.GLIFOS_DE_PREGUNTA = {
    text:       'M4 6h16 M4 10.5h16 M4 15h10 M4 19.5h6',
    multiple:   'M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0z M13.6 12a1.6 1.6 0 1 1-3.2 0a1.6 1.6 0 0 1 3.2 0z',
    checklist:  'M3 6.5l2 2 3.5-3.8 M12 7h9 M3 16.5l2 2 3.5-3.8 M12 17h9',
    list_match: 'M4.5 6h.01 M4.5 12h.01 M4.5 18h.01 M9 6h11 M9 12h11 M9 18h11',
    range:      'M5 20v-3 M10 20v-7 M15 20v-11 M20 20V4',
    photo:      'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z M15.5 13a3.5 3.5 0 1 1-7 0a3.5 3.5 0 0 1 7 0z',
    signature:  'M3 16c2.5-5 4.5-8 5.5-7.2S7 15 8.6 15.2 11.5 11 12.6 11.5 12 15 13.6 15s2.6-1.6 3.6-1.6 1.4 1 3.8 1 M3 20h18',
    attendance: 'M12 7.5a3.5 3.5 0 1 1-7 0a3.5 3.5 0 0 1 7 0z M2.5 20c0-3.6 2.7-6 6-6 1.6 0 3 .5 4 1.4 M14.5 17l2.3 2.3 4.7-4.8',
    course:     'M2 9.5 12 5l10 4.5L12 14 2 9.5z M6 11.6V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.4 M22 9.5V15'
};
window.GLIFOS_DE_PREGUNTA.prerequisite = window.GLIFOS_DE_PREGUNTA.course;
// No es un tipo de pregunta sino una forma de ser de la encuesta —la casilla
// «Pregunta si le aplica»—, pero se dibuja junto a ellos en la presentación: una
// persona con su interrogación. Su nombre lo da `NOMBRE_DE_GLIFO`.
window.GLIFO_PREGUNTA_SI_APLICA = 'aplica';
window.GLIFOS_DE_PREGUNTA.aplica = 'M11.5 7.5a3.5 3.5 0 1 1-7 0a3.5 3.5 0 0 1 7 0z M2 20c0-3.6 2.7-6 6-6 1.3 0 2.5.4 3.5 1 M15.2 10.6a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2 1-1.2 1.8v.4 M17.7 18.6h.01';
window.NOMBRE_DE_GLIFO = { aplica: 'Pregunta si le aplica' };

// El `<svg>` de un tipo, en `currentColor`: el color lo pone quien lo envuelve.
// Un tipo sin glifo —uno viejo, o uno que alguien escribió a mano— sale con el
// círculo de la opción múltiple vacío antes que con un hueco.
window.svgDeTipoDePregunta = (valor, lado = 22) => {
    const d = window.GLIFOS_DE_PREGUNTA[valor] || 'M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0z';
    return `<svg width="${lado}" height="${lado}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
                 style="display:block;"><path d="${d}"/></svg>`;
};

// Lo que el campo del enunciado pide para cada tipo. Casi todos preguntan algo
// —«Escribe la pregunta»— pero una evidencia pide qué fotografiar y una
// asistencia a qué se asistió, que no son preguntas. Sale de aquí para que la
// hoja lo cambie al cambiar de tipo y no sólo al montar la tarjeta.
window.enunciadoDeTipo = (valor) => {
    const tipo = window.tipoDePregunta(valor);
    return (tipo && tipo.enunciado) || 'Escribe la pregunta aqu\u00ed...';
};

// ==========================================
// PLAZO PARA VOLVER A CONTESTAR
// ==========================================
// Una respuesta que no llegó al mínimo no sirve de nada si nadie vuelve a
// hacerla. `retry_days` da un plazo para reponerla: mientras corre, la encuesta
// vuelve a salir en los pendientes de quien la contestó. En 0 —o sin la
// columna— no pasa nada y todo se comporta como antes.
window.diasDeReintento = (ev) => {
    const n = ev ? parseInt(ev.retry_days, 10) : 0;
    return (Number.isFinite(n) && n > 0) ? n : 0;
};

// Si la respuesta trae siquiera una pregunta calificada. `grades_json` llega
// como objeto, pero se admite el texto JSON por si alguna consulta lo pide en
// crudo.
window.tieneCalificaciones = (resp) => {
    let grades = resp ? resp.grades_json : null;
    if (typeof grades === 'string') { try { grades = JSON.parse(grades); } catch (e) { grades = null; } }
    return !!grades && typeof grades === 'object' && Object.keys(grades).length > 0;
};

// Si esta respuesta abre un plazo para repetirla. Devuelve null cuando no hay
// nada que reponer.
//
// El plazo se cuenta desde que se envió y no desde que se calificó: la base no
// guarda cuándo se calificó. Si la revisión tarda más que el plazo, el
// pendiente sale igual pero ya vencido, que es visible y accionable —lo que no
// puede pasar es que no salga—.
window.reintentoDeRespuesta = (ev, resp, fecha) => {
    const dias = window.diasDeReintento(ev);
    if (dias <= 0 || !resp) return null;

    // Sin mínimo que alcanzar no hay reprobado que reponer. Ojo: quien
    // pregunte tiene que haberse traído `requires_min_score` en su consulta,
    // o esta puerta se queda abierta —la columna que no llega se lee como
    // `undefined` y eso no es `false`—. La arma `window.camposConMinimo`.
    if (!window.exigeMinimo(ev)) return null;

    // **Y no se pide repetir lo que sólo se contesta una vez.** Las dos
    // casillas son independientes y se pueden marcar a la vez sin querer, y
    // entonces se contradicen: el pendiente diría «Repetir» y el botón se
    // negaría a abrir la encuesta, dejando a esa persona con un pendiente que
    // nadie puede quitarle. Manda la que cierra la puerta, que es la que se
    // eligió a sabiendas de lo que hace. Lo que sacó se sigue leyendo en su
    // historial y la clasificación sigue sin certificarse.
    if (window.esDeUnaSolaRespuesta(ev)) return null;

    // Sólo lo ya calificado y todavía no dado por bueno: lo que está sin
    // calificar aún no se sabe, y lo certificado ya pasó.
    if (resp.review_status !== 'Revisado') return null;

    // Una respuesta sin ninguna pregunta calificada no sacó cero: es que no
    // hay nada que puntuar, y `calcularScoreRespuesta` devuelve 0 en los dos
    // casos. Pasa con una encuesta de modo jefe hecha sólo de evidencias
    // fotográficas —que se guarda ya `'Revisado'` y no puntúan— y con
    // cualquier respuesta que alguien diera por revisada sin calificar nada:
    // sin esta puerta se les pedía repetirlas para siempre.
    if (!window.tieneCalificaciones(resp)) return null;

    const puntaje = typeof window.calcularScoreRespuesta === 'function'
        ? window.calcularScoreRespuesta(resp) : 0;
    if (puntaje >= window.UMBRAL_CERTIFICACION) return null;

    const ahora = fecha ? new Date(fecha) : new Date();

    // Y sólo mientras esa respuesta siga siendo la del periodo que corre. Una
    // mensual reprobada en agosto abre su plazo en agosto; si el plazo alcanza
    // a septiembre, lo que queda por hacer ya no es reponer aquélla sino
    // contestar la de este mes, que es la misma encuesta otra vez y ya con las
    // contramedidas puestas. Pedir la de agosto en septiembre es pedir un
    // periodo que ya cerró —y además esconder el de ahora, porque este
    // pendiente va por encima del periodo—. Al cambiar el periodo el plazo se
    // apaga solo y el pendiente vuelve a ser el del periodo, sin nada que
    // limpiar.
    //
    // Las de «única vez» no tienen periodo siguiente que lo sustituya, y
    // `periodoDeEncuesta` las resuelve como «alguna vez» —desde el origen del
    // tiempo—, así que ahí el plazo corre hasta agotarse, como hasta ahora.
    const enviada = new Date(resp.submitted_at);
    const periodo = typeof window.periodoDeEncuesta === 'function'
        ? window.periodoDeEncuesta(ev, ahora) : null;
    if (periodo && !isNaN(enviada) && enviada < periodo.inicio) return null;

    const vence = new Date(enviada.getTime() + dias * 86400000);
    const diasFaltantes = Math.ceil((vence - ahora) / 86400000);

    return { dias, puntaje, vence, diasFaltantes, vencida: diasFaltantes < 0,
             fechaRespuesta: resp.submitted_at };
};

// ==========================================
// UNA ENCUESTA QUE SE RELANZÓ
// ==========================================
// **Ya no se relanza ninguna, pero lo relanzado sigue contando como se
// relanzó.** Hubo una hoja que volvía a pedir una encuesta a todo el que la
// tuviera asignada; se quitó cuando el «+» del detalle de una clasificación
// aprendió a crear una encuesta copiando otra —con la fecha de hoy en el
// título—, que es mejor manera de repetir una junta o una auditoría: cada
// vuelta queda con su propia lista, su propio pase de lista y su propio
// historial en vez de mezclar dos eventos en una encuesta.
//
// Lo que se queda es esto, la **lectura**: `relaunched_at` sella la hora en que
// se dio la orden y toda respuesta anterior deja de cerrar el pendiente. Las
// encuestas que ya lo llevan puesto en la base lo siguen respetando; dejar de
// mirarlo cerraría de golpe los pendientes que ese relanzamiento abrió.
//
// Lo que **no** hizo nunca es tocar las respuestas anteriores: siguen en el
// historial, en las estadísticas y en lo que ya estuviera certificado. Lo
// único que perdieron es la capacidad de cerrar el pendiente.
window.fechaDeRelanzamiento = (ev) => {
    if (!ev || !ev.relaunched_at) return null;
    const f = new Date(ev.relaunched_at);
    return isNaN(f.getTime()) ? null : f;
};

// ¿Esta respuesta sigue contando después del último relanzamiento? Sin
// relanzamiento —o sin la columna, que su script se corre a mano— cuentan
// todas, que es lo de siempre. Una respuesta sin fecha de envío se deja pasar:
// ante la duda, contestada.
window.respuestaTrasRelanzar = (ev, resp) => {
    const relanzada = window.fechaDeRelanzamiento(ev);
    if (!relanzada || !resp || !resp.submitted_at) return true;
    const enviada = new Date(resp.submitted_at);
    return isNaN(enviada.getTime()) || enviada.getTime() >= relanzada.getTime();
};

window.respuestasTrasRelanzar = (ev, respuestas) =>
    (respuestas || []).filter(r => window.respuestaTrasRelanzar(ev, r));

// El nombre del área es texto libre: la respuesta guarda el que tenía el
// empleado ese día y la pantalla de estadísticas agrupa por el de su ficha. Se
// comparan siempre normalizados, o «Planta 1» y «PLANTA 1 » serían dos áreas.
window.claveDeArea = (nombre) =>
    String(nombre == null ? '' : nombre).trim().toUpperCase().replace(/\s+/g, ' ');

// Sube una foto ya encogida y devuelve su URL pública. La usan la foto del
// área y las evidencias de cada pregunta; el mensaje de error nombra el bucket
// porque el script de `sql/` se corre a mano y ése es el fallo probable.
window.subirFotoEvaluacion = async (blob, prefijo) => {
    const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const nombreArchivo = `${prefijo}-${Date.now()}.${extension}`;

    const { error } = await sb.storage
        .from(window.BUCKET_FOTOS_EVAL)
        .upload(nombreArchivo, blob, { contentType: blob.type, upsert: true });

    if (error) {
        console.error('Error al subir la fotografía:', error);
        throw new Error(`No se pudo subir la fotografía. Si el problema sigue, revisa que exista el bucket '${window.BUCKET_FOTOS_EVAL}' en Supabase.`);
    }

    const { data } = sb.storage.from(window.BUCKET_FOTOS_EVAL).getPublicUrl(nombreArchivo);
    return (data && data.publicUrl) ? data.publicUrl : '';
};

// ==========================================
// EL MATERIAL DE UNA ENCUESTA
// ==========================================
// Una encuesta que imparte una capacitación no se entiende sola: quien la
// contesta necesita antes la presentación que se dio o el procedimiento en PDF.
// Es de la encuesta entera y no de una pregunta, así que vive en su propia
// tabla —`materiales_encuesta`, script en `sql/`— y sus archivos en su bucket.
//
// **Un archivo es un documento y un documento son sus páginas**: una fila por
// página, todas con el nombre del documento del que salieron y guardadas en una
// carpeta suya dentro del bucket. De ahí sale la agrupación, sin ninguna
// columna nueva que añadir a la tabla.
//
// **Todo acaba siendo imágenes comprimidas.** No se guarda ningún PDF ni
// ninguna presentación: se convierten en el teléfono, página a página, y lo que
// sube son imágenes que han pasado por el mismo encogido que las fotos. La
// cuenta de Supabase es gratuita —1 GB para toda la aplicación— y una sola
// presentación con fotos se lleva decenas de MB; convertida, un documento de
// doce páginas no llega a 1 MB.
//
// De paso se lee mejor donde se lee: un `.pptx` en un iPhone abre otra
// aplicación —y sólo si está instalada—, mientras que unas imágenes se ven
// dentro de la encuesta, sin salir de ella.
//
// Son tres puertas y un solo camino:
//
//   - **Imágenes**, que ya son lo que se guarda: se comprimen y ya.
//   - **PDF**, que se abre con pdf.js y se pinta página por página.
//   - **PowerPoint**, que se dibuja con pptx-preview y se rasteriza diapositiva
//     por diapositiva.
//
// Las dos librerías se piden al CDN **sólo cuando hace falta** —quien nunca
// sube un PDF no las descarga— y van sin `?v=`, como todo lo de un CDN.
window.BUCKET_MATERIALES = 'materiales-evaluaciones';

// Lo que se admite leer del teléfono. No es lo que se guarda —eso son las
// imágenes de después— sino hasta dónde se le pide al navegador que lea un
// archivo sin quedarse sin memoria.
window.MAX_MB_MATERIAL = 25;

// Y lo que se guarda de cada página. 1400px por el lado largo es lo que hace
// que un texto de diapositiva se siga leyendo al ampliarlo con los dedos; con
// 400 KB de tope, un documento de doce páginas ronda 1 MB.
window.MAX_LADO_MATERIAL = 1400;
window.MAX_BYTES_MATERIAL = 400 * 1024;

// Un tope de páginas por documento, que es la otra manera de llenar el bucket
// sin darse cuenta: el manual de 300 páginas no es material de una encuesta.
window.MAX_PAGINAS_MATERIAL = 60;

// Por qué puerta entra cada extensión. `via` es lo único que decide cómo se
// convierte, así que una extensión nueva se agrega aquí y en ningún otro sitio.
window.TIPOS_DE_MATERIAL = [
    { ext: 'jpg',  icono: '🖼️', nombre: 'Imagen',        via: 'imagen' },
    { ext: 'jpeg', icono: '🖼️', nombre: 'Imagen',        via: 'imagen' },
    { ext: 'png',  icono: '🖼️', nombre: 'Imagen',        via: 'imagen' },
    { ext: 'webp', icono: '🖼️', nombre: 'Imagen',        via: 'imagen' },
    { ext: 'heic', icono: '🖼️', nombre: 'Imagen',        via: 'imagen' },
    { ext: 'pdf',  icono: '📕', nombre: 'PDF',           via: 'pdf' },
    { ext: 'pptx', icono: '📊', nombre: 'Presentación',  via: 'presentacion' },
    // Lo dibuja 17-hoja-excel.js, que sólo carga el panel principal: es el
    // único documento desde el que se sube material.
    { ext: 'xlsx', icono: '📗', nombre: 'Excel',         via: 'hoja' },
    { ext: 'xlsm', icono: '📗', nombre: 'Excel',         via: 'hoja' }
];

window.extensionDeArchivo = (nombre) => {
    const partes = String(nombre || '').split('.');
    return partes.length > 1 ? partes.pop().toLowerCase() : '';
};

window.tipoDeMaterial = (nombre) =>
    window.TIPOS_DE_MATERIAL.find(t => t.ext === window.extensionDeArchivo(nombre)) || null;

window.iconoDeMaterial = (nombre) => {
    const tipo = window.tipoDeMaterial(nombre);
    return tipo ? tipo.icono : '📎';
};

// Por qué puerta entra este archivo, o '' si no entra por ninguna.
window.puertaDeMaterial = (nombre) => {
    const tipo = window.tipoDeMaterial(nombre);
    return tipo ? tipo.via : '';
};

// El `accept` del campo. `image/*` va delante para que el teléfono ofrezca la
// cámara y el carrete además del explorador de archivos.
window.aceptaDeMaterial = () =>
    ['image/*'].concat(window.TIPOS_DE_MATERIAL.map(t => '.' + t.ext)).join(',');

// El peso, en lo que se lee de un vistazo: KB por debajo de un mega, MB por
// debajo de un giga y GB de ahí en adelante. Cero devuelve cadena vacía, que es
// lo que hace que un archivo sin tamaño conocido no diga «0 KB».
window.pesoLegible = (bytes) => {
    const n = Number(bytes);
    if (!isFinite(n) || n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

// Los buckets de la aplicación, para la pantalla que mide el consumo. Están
// aquí y no en esa pantalla porque son los mismos que usan los tres documentos,
// y porque `listBuckets()` no siempre está al alcance de la clave `anon`: la
// lista de verdad se pregunta, y ésta es la red de seguridad para que ninguno
// se quede sin contar.
//
// `borrable` dice si el bucket admite que se borre desde la aplicación, que va
// por política y no por gusto. Los dos que lo son lo son **sólo para retirar
// huérfanos**: lo que tiene dueño se quita desde donde vive —un material, desde
// su encuesta— y lo que no lo tiene no lo reclama nadie. Los otros cuatro no
// dan permiso de borrado en su script y ahí todo se queda.
// **Un bucket nuevo se agrega aquí**, o su peso no se contará.
window.BUCKETS_DE_LA_APP = [
    { id: 'materiales-evaluaciones', nombre: 'Material de encuestas', borrable: true },
    { id: 'fotos-evaluaciones', nombre: 'Fotos de evaluaciones', borrable: true },
    { id: 'fotos-refacciones', nombre: 'Fotos de refacciones', borrable: false },
    { id: 'avatars', nombre: 'Fotos de perfil', borrable: false },
    { id: 'signatures', nombre: 'Firmas', borrable: false }
];

// Contra qué se compara el total. El plan gratuito de Supabase da 1 GB de
// archivos y 500 MB de base; no hay forma de preguntárselo desde el cliente, así
// que se escribe aquí y se cambia aquí si el plan cambia.
window.CUOTA_ARCHIVOS = 1024 * 1024 * 1024;
window.CUOTA_BASE = 500 * 1024 * 1024;

// **Y lo que se baja cada mes, que es la tercera cuota y la única con reloj.**
// Los archivos y la base crecen despacio y se quedan donde estén; el tráfico
// **se reinicia** cada ciclo y se gasta solo, a razón de lo que la plantilla
// abra la aplicación. Son 5 GB en el plan gratuito.
window.CUOTA_EGRESO = 5 * 1024 * 1024 * 1024;

// **Qué día del mes se reinicia.** Supabase cuenta el tráfico por ciclo de
// facturación y lo pone a cero al empezar el siguiente, y ese corte **no es el
// día 1**: es el de alta de la organización. El de este proyecto es el **13**
// —su página de uso lo dice con todas las letras, «13 Sep 2026 - 13 Oct 2026»—,
// y no hay forma de preguntárselo desde el cliente, así que se escribe aquí y se
// cambia aquí si algún día cambia. Se acota a 28 porque un corte el 31 se
// saltaría febrero.
window.DIA_CORTE_CONSUMO = 13;

// Cuánto encogen los datos de la base al viajar comprimidos (medido: de 6 a 9
// veces). Lo apuntado antes de esta fecha iba sin comprimir y se corrige al leerlo.
window.COMPRESION_DE_DATOS = 8;
window.CONSUMO_BIEN_MEDIDO_DESDE = '2026-12-29';

// El ciclo en el que cae una fecha: de su día de corte al siguiente, con el fin
// **exclusivo**. `transcurridos` es el día del ciclo que se está viviendo —el
// primero es 1—, que es lo que divide para proyectar a qué ritmo va el mes.
window.cicloDeConsumo = (fecha) => {
    const ahora = fecha instanceof Date ? new Date(fecha) : new Date();
    const corte = Math.min(28, Math.max(1, Number(window.DIA_CORTE_CONSUMO) || 1));
    const inicio = new Date(ahora.getFullYear(), ahora.getMonth(), corte, 0, 0, 0, 0);
    if (ahora.getDate() < corte) inicio.setMonth(inicio.getMonth() - 1);
    const fin = new Date(inicio);
    fin.setMonth(fin.getMonth() + 1);
    const dia = 24 * 60 * 60 * 1000;
    return {
        inicio: inicio,
        fin: fin,
        dias: Math.round((fin - inicio) / dia),
        transcurridos: Math.min(Math.round((fin - inicio) / dia),
                                Math.floor((ahora - inicio) / dia) + 1)
    };
};

// Una fecha en `'YYYY-MM-DD'` **local**. `toISOString()` da la de UTC, que en
// este huso corre el día hacia atrás en cuanto pasa de las 18:00: lo que se
// apunta como consumo de hoy acabaría en la fila de ayer.
window.diaLocal = (fecha) => {
    const f = fecha instanceof Date ? fecha : new Date(fecha);
    if (isNaN(f.getTime())) return '';
    return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
};

// **Quién baja los datos es un aparato, no una persona.** La pregunta que esta
// medida contesta es cuánto gasta la aplicación, no quién; guardar el número de
// empleado obligaría además a meter la tabla en `RASTROS_DEL_EMPLEADO` —y a
// barrerla al eliminar a alguien— a cambio de un dato que no se vino a buscar.
// Es un identificador al azar que vive en `localStorage` y no dice nada de
// nadie; si el navegador no deja escribir ahí, se usa uno de esta carga y ese
// aparato cuenta como uno nuevo cada vez, que es preferible a no contarlo.
window.idDeDispositivo = () => {
    if (window.__idDispositivo) return window.__idDispositivo;
    let id = '';
    try { id = localStorage.getItem('idDispositivo') || ''; } catch (e) { /* sin almacén */ }
    if (!id) {
        id = 'd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
        try { localStorage.setItem('idDispositivo', id); } catch (e) { /* sin almacén */ }
    }
    window.__idDispositivo = id;
    return id;
};

// --- LAS LIBRERÍAS DE CONVERSIÓN, PEDIDAS CUANDO HACEN FALTA ---
//
// Son 1.5 MB entre las dos, así que no van en el `<head>` de las tres
// pantallas: se piden la primera vez que alguien sube un PDF o una
// presentación, y quien no suba ninguna no las descarga nunca. Van **sin
// `?v=`**, como todo lo que viene de un CDN.
//
// Se guarda la **promesa** y no el resultado, que es lo mismo que hacen las
// cachés de esta aplicación: dos archivos elegidos a la vez no piden el mismo
// script dos veces.
window.LIBRERIAS_CONVERSION = {
    // pdf.js en su versión `legacy`, que es la que trae UMD —se cuelga de
    // `window.pdfjsLib`— y aguanta los Safari viejos. De la 4 en adelante sólo
    // hay módulos ES, que aquí no se pueden cargar sin un paso de compilación.
    pdf: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.min.js',
    pdfTrabajador: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js',
    // El dibujante de presentaciones y el que convierte ese dibujo en imagen.
    presentacion: 'https://cdn.jsdelivr.net/npm/pptx-preview@1.0.7/dist/pptx-preview.umd.js',
    lienzo: 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'
};

window.__libreriasPedidas = {};

window.cargarLibreria = (url) => {
    if (window.__libreriasPedidas[url]) return window.__libreriasPedidas[url];

    window.__libreriasPedidas[url] = new Promise((resolve, reject) => {
        const et = document.createElement('script');
        et.src = url;
        et.async = true;
        et.onload = () => resolve(true);
        et.onerror = () => {
            // Un fallo no se guarda: sin red la primera vez, la segunda puede
            // funcionar, y dejar la promesa rota condenaría a la sesión entera.
            delete window.__libreriasPedidas[url];
            reject(new Error('No se pudo descargar el convertidor. Revisa la conexión e inténtalo de nuevo.'));
        };
        document.body.appendChild(et);
    });

    return window.__libreriasPedidas[url];
};

// --- DE UN ARCHIVO A SUS PÁGINAS ---
//
// La única puerta: devuelve las páginas ya comprimidas, en orden, sin haber
// subido nada. `avisar` es opcional y recibe en qué va la cosa, que en un
// documento de veinte páginas es la diferencia entre esperar y creer que se
// colgó.
window.paginasDeArchivo = async (file, avisar) => {
    const decir = (t) => { if (typeof avisar === 'function') avisar(t); };
    const via = window.puertaDeMaterial(file.name);

    if (via === 'imagen') {
        decir('Comprimiendo la imagen…');
        return [await window.optimizarImagen(file, {
            maxLado: window.MAX_LADO_MATERIAL, maxBytes: window.MAX_BYTES_MATERIAL
        })];
    }
    if (via === 'pdf') return window.paginasDePdf(file, decir);
    if (via === 'presentacion') return window.paginasDePresentacion(file, decir);
    if (via === 'hoja') {
        if (!window.paginasDeHojaDeCalculo) throw new Error('Esta pantalla no sabe convertir un Excel. Súbelo desde el panel principal, o expórtalo a PDF.');
        return window.paginasDeHojaDeCalculo(file, decir);
    }

    // `.ppt` y `.doc` son formatos binarios de hace veinte años que ninguna
    // librería del navegador lee; lo demás no es material de una encuesta.
    const ext = window.extensionDeArchivo(file.name);
    if (ext === 'ppt') throw new Error('Ese PowerPoint es del formato antiguo (.ppt). Ábrelo y guárdalo como .pptx, o expórtalo a PDF.');
    if (ext === 'xls') throw new Error('Ese Excel es del formato antiguo (.xls). Ábrelo y guárdalo como .xlsx, o expórtalo a PDF.');
    throw new Error('Sólo se pueden subir imágenes, PDF, presentaciones .pptx y libros de Excel .xlsx. Un Word se exporta a PDF y se sube así.');
};

// Un PDF, página por página. Se pinta al doble de lo que se va a guardar y el
// encogido hace el resto: rasterizar justo al tamaño final deja el texto
// pequeño sucio, y pintar más grande sólo cuesta memoria un instante.
window.paginasDePdf = async (file, decir) => {
    await window.cargarLibreria(window.LIBRERIAS_CONVERSION.pdf);
    const pdfjs = window.pdfjsLib;
    if (!pdfjs) throw new Error('El convertidor de PDF no quedó disponible. Recarga la aplicación e inténtalo de nuevo.');
    pdfjs.GlobalWorkerOptions.workerSrc = window.LIBRERIAS_CONVERSION.pdfTrabajador;

    const datos = await file.arrayBuffer();
    let documento;
    try {
        documento = await pdfjs.getDocument({ data: datos }).promise;
    } catch (e) {
        console.error(e);
        throw new Error('No se pudo abrir el PDF. Si está protegido con contraseña, quítasela y vuelve a subirlo.');
    }

    const total = Math.min(documento.numPages, window.MAX_PAGINAS_MATERIAL);
    const paginas = [];
    try {
        for (let n = 1; n <= total; n++) {
            decir(`Convirtiendo la página ${n} de ${total}…`);
            const pagina = await documento.getPage(n);
            const base = pagina.getViewport({ scale: 1 });
            const escala = (window.MAX_LADO_MATERIAL * 2) / Math.max(base.width, base.height);
            const vista = pagina.getViewport({ scale: Math.min(escala, 4) });

            const lienzo = document.createElement('canvas');
            lienzo.width = Math.round(vista.width);
            lienzo.height = Math.round(vista.height);
            const ctx = lienzo.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, lienzo.width, lienzo.height);
            await pagina.render({ canvasContext: ctx, viewport: vista }).promise;

            paginas.push(await window.comprimirDibujo(lienzo, {
                maxLado: window.MAX_LADO_MATERIAL, maxBytes: window.MAX_BYTES_MATERIAL
            }));
            // El lienzo de una página grande son varios MB: se suelta antes de
            // pintar la siguiente, o un PDF largo tumba el navegador del
            // teléfono a media conversión.
            lienzo.width = lienzo.height = 0;
            if (pagina.cleanup) pagina.cleanup();
        }
    } finally {
        if (documento.destroy) documento.destroy();
    }

    if (paginas.length === 0) throw new Error('Ese PDF no tiene ninguna página que convertir.');
    paginas.recorte = documento.numPages > total ? documento.numPages : 0;
    return paginas;
};

// Una presentación, diapositiva por diapositiva. Se dibuja en HTML fuera de la
// pantalla y se rasteriza con html2canvas.
//
// **Esto es una aproximación y hay que decirlo donde se usa**: la librería
// coloca el texto y las imágenes, pero no es PowerPoint —las fuentes de la
// empresa se sustituyen, las tablas pierden sus líneas y un gráfico o un
// SmartArt pueden salir a medias—. Por eso lo convertido se enseña antes de
// guardarlo, para que quien lo sube lo vea y decida; y por eso el aviso manda a
// exportar a PDF, que es el camino que sale exacto.
window.paginasDePresentacion = async (file, decir) => {
    decir('Abriendo la presentación…');
    await window.cargarLibreria(window.LIBRERIAS_CONVERSION.presentacion);
    await window.cargarLibreria(window.LIBRERIAS_CONVERSION.lienzo);
    if (!window.pptxPreview || !window.html2canvas) {
        throw new Error('El convertidor de presentaciones no quedó disponible. Recarga la aplicación, o exporta la presentación a PDF y súbela así.');
    }

    // Fuera de la vista pero dentro del documento: html2canvas mide lo que hay
    // en la maqueta, así que no vale `display:none`.
    const taller = document.createElement('div');
    taller.setAttribute('aria-hidden', 'true');
    taller.style.cssText = 'position:fixed; left:-20000px; top:0; width:1280px; pointer-events:none; opacity:0;';
    document.body.appendChild(taller);

    const paginas = [];
    let visor = null;
    try {
        visor = window.pptxPreview.init(taller, { width: 1280, height: 720, mode: 'list' });
        try {
            await visor.preview(await file.arrayBuffer());
        } catch (e) {
            console.error(e);
            throw new Error('No se pudo leer la presentación. Compruébala en PowerPoint, o expórtala a PDF y súbela así.');
        }

        // La librería termina de colocar sus imágenes un instante después de
        // resolver: sin esta espera, las primeras diapositivas salen sin ellas.
        await new Promise(r => setTimeout(r, 400));

        const laminas = Array.from(taller.querySelectorAll('.pptx-preview-slide-wrapper'));
        if (laminas.length === 0) throw new Error('Esa presentación no tiene ninguna diapositiva que convertir.');

        const total = Math.min(laminas.length, window.MAX_PAGINAS_MATERIAL);
        for (let i = 0; i < total; i++) {
            decir(`Convirtiendo la diapositiva ${i + 1} de ${total}…`);
            const lienzo = await window.html2canvas(laminas[i], {
                backgroundColor: '#ffffff', scale: 1.5, logging: false, useCORS: true
            });
            paginas.push(await window.comprimirDibujo(lienzo, {
                maxLado: window.MAX_LADO_MATERIAL, maxBytes: window.MAX_BYTES_MATERIAL
            }));
            lienzo.width = lienzo.height = 0;
        }
        paginas.recorte = laminas.length > total ? laminas.length : 0;
    } finally {
        try { if (visor && visor.destroy) visor.destroy(); } catch (e) { console.error(e); }
        taller.remove();
    }

    return paginas;
};

// --- DÓNDE VIVE CADA PÁGINA ---
//
// Un documento es una carpeta dentro del bucket y cada página un archivo
// numerado dentro de ella: `12/junta-de-seguridad-1757…/001.webp`. De ahí sale
// la agrupación de la pantalla —las filas de una misma carpeta son un
// documento— sin ninguna columna nueva en la tabla, que es lo que evita otro
// script que correr a mano.
//
// El número va con ceros delante para que el orden alfabético sea el orden de
// lectura, que es como llegan de la base y como se listan en el bucket.
window.carpetaDeMaterial = (evaluationId, nombre) => {
    const base = String(nombre || 'documento')
        .replace(/\.[^.]*$/, '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'documento';
    return `${evaluationId}/${base}-${Date.now()}`;
};

window.rutaDePagina = (carpeta, indice, extension) =>
    `${carpeta}/${String(indice + 1).padStart(3, '0')}.${extension || 'webp'}`;

// La carpeta de una página, que es la llave con la que se agrupan las filas de
// un documento. Lo subido antes de esto son archivos sueltos —`12/manual.pdf`,
// dos tramos— y ahí no hay carpeta que devolver: cada uno es su propio
// documento y se sigue enseñando como el enlace que era.
window.documentoDeRuta = (archivo) => {
    const tramos = String(archivo || '').split('/');
    return tramos.length >= 3 ? tramos.slice(0, -1).join('/') : '';
};

window.numeroDePagina = (archivo) => {
    const ultimo = String(archivo || '').split('/').pop() || '';
    const n = parseInt(ultimo, 10);
    return isNaN(n) ? 0 : n;
};

// --- LA PORTADA DE VARIAS ENCUESTAS DE UNA VEZ ---
//
// La hoja de una encuesta se trae su material entero (`cargarMaterialesEncuesta`)
// porque lo va a enseñar todo. El panel de pendientes necesita otra cosa: la
// **primera página** de cada una de las encuestas que tiene delante, para
// enseñarla de portada en su tarjeta. Traer el material completo de catorce
// encuestas para quedarse con catorce urls es cobrarle a todo el mundo lo que
// no va a mirar.
//
// Devuelve `{ idEncuesta: { url, cuantas, paginas } }` —la portada, cuántas
// páginas hay y las urls de todas—, y **un objeto vacío ante cualquier
// problema**: sin tabla, sin red o sin material, la tarjeta se dibuja como
// siempre y no se pierde nada.
//
// Las páginas enteras vienen de balde: la consulta ya trae todas las filas de
// esas encuestas, así que guardarlas es lo que deja abrir el visor con el
// documento completo sin volver a preguntar.
window.portadasDeEncuestas = async (ids) => {
    const limpios = Array.from(new Set((ids || []).map(String).filter(Boolean)));
    if (limpios.length === 0) return {};

    const { data, error } = await sb.from('materiales_encuesta')
        .select('evaluation_id, archivo, url, subido_en, id')
        .in('evaluation_id', limpios)
        .order('subido_en', { ascending: true });
    if (error || !Array.isArray(data)) return {};

    // Se agrupa igual que en la hoja: las páginas de una misma carpeta son un
    // documento, y sólo los convertidos tienen portada —lo subido antes de que
    // el material fueran imágenes son archivos sueltos, sin carpeta y sin
    // página que enseñar—.
    const porEncuesta = {};
    data.forEach(m => {
        const carpeta = window.documentoDeRuta(m.archivo);
        if (!carpeta || !m.url) return;               // archivo suelto: no hay portada
        const clave = String(m.evaluation_id);
        if (!porEncuesta[clave]) porEncuesta[clave] = new Map();
        const docs = porEncuesta[clave];
        if (!docs.has(carpeta)) docs.set(carpeta, []);
        docs.get(carpeta).push(m);
    });

    const portadas = {};
    Object.keys(porEncuesta).forEach(clave => {
        // Los documentos van en el orden en que se subieron —que es el de las
        // filas— y dentro cada uno por su número de página, que es lo que
        // ordena el nombre del archivo. La portada es la primera de todas.
        const todas = [];
        porEncuesta[clave].forEach(paginasDelDoc => {
            paginasDelDoc.slice()
                .sort((a, b) => (window.numeroDePagina(a.archivo) - window.numeroDePagina(b.archivo))
                                || (a.id - b.id))
                .forEach(m => todas.push(m.url));
        });
        if (todas.length > 0) {
            portadas[clave] = { url: todas[0], miniatura: window.urlDeMiniatura(todas[0]),
                                cuantas: todas.length, paginas: todas };
        }
    });
    return portadas;
};

// Con reintentos: en 4G una página de un documento de varias se cae de vez en
// cuando a mitad de subida, y perder el documento entero por una sola es lo que
// pasaba con el reporte FR1 —subían dos páginas y la tercera no—. Un archivo
// que sí llegó en un intento anterior responde «ya existe», y eso es éxito.
window.subirPaginaMaterial = async (blob, ruta) => {
    let error = null;
    for (let intento = 0; intento < 3; intento++) {
        if (intento) await new Promise(r => setTimeout(r, 1500 * intento));
        ({ error } = await sb.storage
            .from(window.BUCKET_MATERIALES)
            .upload(ruta, blob, { contentType: blob.type || 'image/webp', upsert: false }));
        if (!error) break;
        const texto = String(error.message || error.error || '') + ' ' + String(error.statusCode || '');
        if (/already exists|duplicate|409/i.test(texto)) { error = null; break; }
        console.error(`Error al subir el material (intento ${intento + 1}):`, error);
    }

    if (error) {
        const motivo = error.message ? ` (${error.message})` : '';
        throw new Error(`No se pudo subir la página${motivo}. Revisa la conexión e inténtalo de nuevo.`);
    }

    const { data } = sb.storage.from(window.BUCKET_MATERIALES).getPublicUrl(ruta);
    return { archivo: ruta, url: (data && data.publicUrl) ? data.publicUrl : '' };
};

// --- LA MINIATURA DE UN DOCUMENTO ---
//
// La portada se enseña en sitios pequeños —la tarjeta de un pendiente, la
// cabecera de la hoja, el hueco de una diapositiva— y era la página entera, de
// 1400 px: la del incidente de octubre pesaba 338 KB y la bajaron los 148 que lo
// firmaron, más cada vez que alguien abría sus pendientes. Ahora cada documento
// lleva además una miniatura de 720 px (`MAX_LADO_MINIATURA`, a lo ancho de una
// hoja en un iPhone con su doble densidad) que se sube junto a sus páginas, y
// las páginas enteras se quedan para el visor, que es donde se leen.
//
// **No tiene fila**: vive en la carpeta del documento con un nombre fijo y sin
// extensión (`<carpeta>/miniatura`), así que quien tiene la url de una página
// sabe la suya sin preguntar nada. Lo que eso exige se cumple en dos sitios:
// quitar un documento la borra con sus páginas (`quitarMaterial`) y «Consumo»
// la da por reclamada mientras su carpeta tenga filas.
//
// **Lo subido antes no la tiene, y ni hace falta.** Toda `<img>` que la use
// lleva la página entera en `data-respaldo`, y `miniaturaRota` cambia a ella
// si la miniatura no carga: lo peor que pasa es lo de antes.
window.NOMBRE_MINIATURA = 'miniatura';
window.MAX_LADO_MINIATURA = 720;
window.MAX_BYTES_MINIATURA = 80 * 1024;

window.rutaDeMiniatura = (carpeta) => `${carpeta}/${window.NOMBRE_MINIATURA}`;

// La de la página que se le pase, o '' si es un archivo suelto —sin carpeta no
// hay documento convertido ni miniatura—.
window.urlDeMiniatura = (urlPagina) => {
    const url = String(urlPagina || '');
    const marca = `/${window.BUCKET_MATERIALES}/`;
    const i = url.indexOf(marca);
    if (i < 0) return '';
    const ruta = url.slice(i + marca.length).split('?')[0];
    const carpeta = window.documentoDeRuta(decodeURIComponent(ruta));
    if (!carpeta) return '';
    return url.slice(0, i + marca.length) + ruta.split('/').slice(0, -1).join('/') + '/' + window.NOMBRE_MINIATURA;
};

// Una `<img>` de portada: la miniatura, y la página entera de respaldo. Sin
// miniatura posible —un archivo suelto— va la página a secas.
window.atributosDePortada = (urlPagina) => {
    const mini = window.urlDeMiniatura(urlPagina);
    const segura = (u) => window.sanitizeForHTML
        ? window.sanitizeForHTML(String(u)) : String(u).replace(/"/g, '&quot;');
    return mini
        ? `src="${segura(mini)}" data-respaldo="${segura(urlPagina)}"`
        : `src="${segura(urlPagina)}"`;
};

// Si la miniatura no carga se prueba la página entera, una vez. Devuelve true
// cuando cambió de fuente: quien la llame desde su `onerror` no tiene que hacer
// nada más, porque la imagen vuelve a intentarlo sola.
window.miniaturaRota = (img) => {
    const respaldo = img && img.dataset ? img.dataset.respaldo : '';
    if (!respaldo) return false;
    delete img.dataset.respaldo;
    // Una `<image>` de SVG —la diapositiva de la presentación— no tiene `src`.
    if (img instanceof SVGElement) img.setAttribute('href', respaldo);
    else img.src = respaldo;
    return true;
};

// Se hace de la primera página ya comprimida, y **un fallo no detiene nada**:
// el documento se guarda igual y sus portadas caen a la página entera.
window.subirMiniaturaMaterial = async (primeraPagina, carpeta) => {
    try {
        const blob = await window.optimizarImagen(primeraPagina,
            { maxLado: window.MAX_LADO_MINIATURA, maxBytes: window.MAX_BYTES_MINIATURA });
        const { error } = await sb.storage.from(window.BUCKET_MATERIALES)
            .upload(window.rutaDeMiniatura(carpeta), blob,
                    { contentType: blob.type || 'image/webp', upsert: false });
        if (error && !/already exists|duplicate|409/i.test(String(error.message || '') + ' ' + String(error.statusCode || ''))) {
            console.warn('No se pudo subir la miniatura del material:', error);
        }
    } catch (e) {
        console.warn('No se pudo hacer la miniatura del material:', e);
    }
};

// La foto de área de una respuesta ya guardada, o '' si no trae ninguna —que
// es el caso de todo lo que se contesta desde que se quitó ese campo—. La lee
// la pantalla de calificar, que es el único sitio que queda.
window.fotoDeArea = (respuesta) => {
    const url = respuesta && respuesta.answers_json ? respuesta.answers_json[window.LLAVE_FOTO_AREA] : null;
    return typeof url === 'string' && url ? url : '';
};

// ==========================================
// LAS OPCIONES CORRECTAS DE UNA PREGUNTA
// ==========================================
// Una pregunta de opciones puede decir cuáles dan por buena la respuesta, y
// entonces se califica sola al enviarla: es lo que convierte una encuesta en
// un examen. Sin opciones correctas marcadas todo sigue como antes —la
// califica quien revise—, que es lo que hacen las encuestas de seguridad,
// donde ninguna respuesta es «la buena».
//
// Van dentro de `correct_answer_text`, que para estos tipos no guardaba nada
// aprovechable —era el arreglo de TODAS las opciones, copiado del propio
// campo—, así que no hay columna nueva ni script que correr. Lo nuevo se
// escribe como objeto (`{"correctas": [...]}`) y lo viejo era un arreglo: por
// eso un arreglo se lee como «no se marcó ninguna» y las encuestas de antes se
// siguen calificando a mano, en vez de darse todas por correctas de golpe.
window.PREGUNTAS_CON_OPCIONES = ['multiple', 'checklist'];
window.LLAVE_OPCIONES_CORRECTAS = 'correctas';

window.opcionesCorrectas = (pregunta) => {
    if (!pregunta || !window.PREGUNTAS_CON_OPCIONES.includes(pregunta.question_type)) return [];

    let v = pregunta.correct_answer_text;
    if (typeof v === 'string') {
        if (!v.trim()) return [];
        try { v = JSON.parse(v); } catch (e) { return []; }
    }
    // Lo viejo: el arreglo con todas las opciones. No dice nada de cuál es la
    // correcta y no puede leerse como que lo son todas.
    if (!v || typeof v !== 'object' || Array.isArray(v)) return [];

    const lista = v[window.LLAVE_OPCIONES_CORRECTAS];
    return Array.isArray(lista) ? lista.map(x => String(x)) : [];
};

// Si esta pregunta se califica sola. Lo preguntan el envío —que es quien pone
// la calificación—, el formulario y la pantalla de calificar.
window.seCalificaSola = (pregunta) => window.opcionesCorrectas(pregunta).length > 0;

// Si la respuesta acierta. En una de opción múltiple basta con haber elegido
// una de las correctas —marcar varias como buenas es dar por válidas varias
// salidas—; en un checklist hay que marcar exactamente ésas, ni una de más ni
// una de menos, que es lo que se está preguntando.
window.aciertaEnOpciones = (pregunta, respuesta) => {
    const correctas = window.opcionesCorrectas(pregunta);
    if (correctas.length === 0) return false;

    if (pregunta.question_type === 'checklist') {
        const marcadas = Array.isArray(respuesta)
            ? respuesta.map(String)
            : (respuesta === null || respuesta === undefined || respuesta === '' ? [] : [String(respuesta)]);
        const juego = new Set(correctas);
        return marcadas.length === juego.size && marcadas.every(m => juego.has(m));
    }

    return correctas.includes(String(respuesta));
};

// ==========================================
// EL MOTIVO DE UNA RESPUESTA CON OPCIONES
// ==========================================
// Marcar una opción no dice por qué se marcó, y en una encuesta de seguridad
// eso es justo lo que hay que saber: «no» a secas y «no, porque la máquina
// estaba en paro» son hallazgos distintos. Los tipos de pregunta que se
// contestan eligiendo piden además el motivo, y sin él no se envía.
//
// `range` entra aunque se califique sola: un 0 en «existe un estándar de 5S»
// vale como hallazgo sólo si dice qué se encontró. Que lleve motivo no cambia
// su calificación automática —eso lo decide `autoGradedCount` al enviar—, así
// que una encuesta toda de escala se sigue guardando ya revisada.
//
// Fuera quedan `text` —que ya es texto libre— y `list_match`, que es una lista
// de elementos y no una elección.
window.PREGUNTAS_CON_MOTIVO = ['multiple', 'checklist', 'range'];

// El tope de una escala. Va aquí porque lo preguntan tres sitios —el
// formulario al dibujarla, el envío al calificarla y la regla de más abajo— y
// tres copias del parseo acabarían discrepando. Sin `options` la escala es de 5.
// `options` llega unas veces como arreglo y otras como el texto JSON que
// guardó PostgREST. Todo el que lo mire pasa por aquí.
window.opcionesDePregunta = (pregunta) => {
    let opts = pregunta ? pregunta.options : null;
    if (typeof opts === 'string') { try { opts = JSON.parse(opts); } catch (e) { opts = null; } }
    return Array.isArray(opts) ? opts : [];
};

window.maximoDeEscala = (pregunta) => {
    const opts = window.opcionesDePregunta(pregunta);
    if (opts.length >= 2) {
        const max = parseFloat(opts[1]);
        if (!isNaN(max)) return max;
    }
    return 5;
};

// Los valores que ofrece una escala, del mínimo al máximo de paso en paso.
// Se redondea a un decimal porque sumar 0.5 en coma flotante acaba dando
// 2.9999999999, y ese número no casaría con ninguna llave de la guía. Lo
// preguntan los círculos al contestar y los recuadros de la guía al crearla,
// así que vive aquí y no en cada pantalla.
window.valoresDeEscala = (min, max, paso) => {
    const desde = parseFloat(min);
    const hasta = parseFloat(max);
    const salto = parseFloat(paso);
    if (!isFinite(desde) || !isFinite(hasta) || !isFinite(salto) || salto <= 0) return [];

    const valores = [];
    // El tope de 200 es una red de seguridad: un paso diminuto guardado a mano
    // en la base colgaría el navegador en este bucle.
    for (let v = desde; v <= hasta + 1e-9 && valores.length < 200; v += salto) {
        valores.push(window.claveDeValorEscala(v));
    }
    return valores;
};

// Un valor de la escala redondeado a un decimal, que es como se nombra en la
// guía. Devuelve número; la llave de la guía es este número en texto.
window.claveDeValorEscala = (valor) => {
    const numero = parseFloat(valor);
    return isNaN(numero) ? valor : Math.round(numero * 10) / 10;
};

// Una pregunta de escala puede llevar su propia guía: qué representa cada
// valor **en esa pregunta**. Es otra cosa que las etiquetas de `range_labels`,
// que son de la encuesta entera y caben en dos palabras debajo del círculo.
//
// Viaja en la cuarta posición de `options`, que para una escala es
// `[min, max, paso, guía]`, y no en una columna nueva: así no hay otro script
// que correr a mano. Todo lo que ya lee `options` de una escala mira sólo las
// tres primeras y no se entera.
//
// Esa cuarta posición tiene dos formas, y las dos se entienden:
//
//   'texto libre'                          — como se escribía antes
//   { '0': '…', '1.5': '…', __nota: '…' }  — un recuadro por cada valor
//
// La segunda es la de hoy: la hoja de crear la encuesta dibuja un recuadro por
// cada valor que ofrece la escala —0, 0.5, 1… hasta el máximo— y quien la
// escribe no tiene que inventarse el formato ni acordarse de todos los
// valores. La primera es lo que hay guardado de antes y se sigue leyendo tal
// cual; al abrir esa pregunta para editarla se reparte en recuadros lo que
// venga escrito como «0 = …» y el resto se queda en la nota general, que es lo
// único que no es de ningún valor en concreto.
window.PLAZA_GUIA_ESCALA = 3;
window.LLAVE_NOTA_GUIA = '__nota';
// Se contesta marcando cada nivel y no con un número (`33-autoevaluacion.js`). Vale el
// número del punto en el formato de la auditoría.
window.LLAVE_POR_NIVEL = '__porNivel';
window.sePorNivel = (pregunta) => { const g = window.guiaDeEscalaCruda(pregunta); return !!g && typeof g === 'object' && !!g[window.LLAVE_POR_NIVEL]; };

window.guiaDeEscalaCruda = (pregunta) => {
    if (!pregunta || pregunta.question_type !== 'range') return null;
    const guia = window.opcionesDePregunta(pregunta)[window.PLAZA_GUIA_ESCALA];
    return (guia === undefined) ? null : guia;
};

// La nota general: lo que no habla de ningún valor en concreto. En una guía
// vieja —texto libre— es todo lo que hay.
window.guiaDeEscala = (pregunta) => {
    const guia = window.guiaDeEscalaCruda(pregunta);
    if (typeof guia === 'string') return guia.trim();
    if (guia && typeof guia === 'object' && !Array.isArray(guia)) {
        const nota = guia[window.LLAVE_NOTA_GUIA];
        return typeof nota === 'string' ? nota.trim() : '';
    }
    return '';
};

// Qué dice la guía de cada valor, con la llave normalizada a un decimal: lo
// guardado puede venir como '1' o como '1.0' y las dos son el mismo círculo.
window.guiaPorValor = (pregunta) => {
    const guia = window.guiaDeEscalaCruda(pregunta);
    const mapa = {};
    if (!guia || typeof guia !== 'object' || Array.isArray(guia)) return mapa;

    Object.keys(guia).forEach(llave => {
        if (llave === window.LLAVE_NOTA_GUIA) return;
        const valor = parseFloat(llave);
        if (isNaN(valor)) return;
        const texto = typeof guia[llave] === 'string' ? guia[llave].trim() : '';
        if (texto) mapa[String(window.claveDeValorEscala(valor))] = texto;
    });
    return mapa;
};

window.textoGuiaDeValor = (pregunta, valor) =>
    window.guiaPorValor(pregunta)[String(window.claveDeValorEscala(valor))] || '';

// El mismo desplegable en las dos pantallas donde se ve una escala: al
// contestarla y al calificarla. Sin guía no dibuja nada.
//
// Al contestar la guía es **además el control**: cada renglón lleva a la
// izquierda el círculo del valor que explica, así se elige mientras se lee en
// vez de leerlo todo, cerrar y buscar el número abajo —con explicaciones de un
// párrafo, para cuando se llega a los círculos ya no se sabe cuál era cuál—.
// Eso es lo que pide `elegible`:
//
//   { valores, nombre, id, max }
//
// `valores` son los que ofrece la escala, no sólo los explicados: un valor sin
// explicación lleva igualmente su renglón, o con la guía abierta no habría
// manera de elegirlo. `nombre` es el `name` del grupo de radios —el mismo que
// el de los círculos de abajo, así que sólo uno de los dos puede quedar
// marcado y el envío sigue leyendo uno solo—, y `max` es el tope, que es lo
// que mira `updateRangeVisual` para el rótulo del motivo.
//
// La pantalla de calificar la enseña sólo para leerla: ahí el control es otro y
// lo maneja `syncGradeWithAnswer`.
window.bloqueGuiaEscala = (pregunta, elegible) => {
    const porValor = window.guiaPorValor(pregunta);
    const nota = window.guiaDeEscala(pregunta);
    const explicados = Object.keys(porValor).sort((a, b) => parseFloat(a) - parseFloat(b));
    if (!explicados.length && !nota) return '';

    // Sin ningún valor explicado no hay nada que elegir renglón a renglón: la
    // guía es sólo la nota general y los círculos se quedan donde están.
    const eligeAqui = !!(elegible && Array.isArray(elegible.valores) && elegible.valores.length && explicados.length);
    const valores = eligeAqui ? elegible.valores.map(v => String(v)) : explicados;

    // Un valor sin descripción propia no es un hueco en la guía: es el medio
    // punto del siguiente, que se cumple sólo en parte —3.5 y 4 hablan de lo
    // mismo, y 3.5 significa que lo del 4 se cumple a medias—. Así que dice eso
    // en vez de «Sin descripción», que se leía como que a la guía le faltaba
    // algo, y va pegado al valor que explica, sin la línea que los separaría.
    const siguienteExplicado = (desde) => {
        for (let i = desde + 1; i < valores.length; i++) {
            if (porValor[valores[i]]) return valores[i];
        }
        return '';
    };

    const filas = valores.map((v, i) => {
        const valor = window.sanitizeForHTML(v);
        const texto = window.sanitizeForHTML(porValor[v] || '');

        if (!eligeAqui) {
            return `
                    <div class="guia-escala-fila">
                        <span class="guia-escala-valor">${valor}</span>
                        <span class="guia-escala-significado">${texto}</span>
                    </div>`;
        }

        // Por encima del último valor explicado no hay descripción que cumplir
        // a medias, así que ahí sí se dice que no la tiene.
        const explicaAl = texto ? '' : siguienteExplicado(i);
        const significado = texto
            || (explicaAl
                ? `<span class="guia-escala-sin-texto">Se cumple en parte lo del ${window.sanitizeForHTML(explicaAl)}</span>`
                : '<span class="guia-escala-sin-texto">Sin descripción</span>');
        return `
                    <label class="guia-escala-fila guia-escala-fila--elegible${explicaAl ? ' guia-escala-fila--parcial' : ''}">
                        <input type="radio" name="${window.sanitizeForHTML(elegible.nombre)}" value="${valor}" class="resp-range"
                               data-id="${window.sanitizeForHTML(elegible.id)}" data-max="${window.sanitizeForHTML(elegible.max)}"
                               style="display:none;" onchange="updateRangeVisual(this)">
                        <span class="range-circle guia-escala-boton">${valor}</span>
                        <span class="guia-escala-significado">${significado}</span>
                    </label>`;
    }).join('');

    const listaHtml = filas ? `<div class="guia-escala-lista">${filas}</div>` : '';
    const notaHtml = nota ? `<div class="guia-escala-texto">${window.sanitizeForHTML(nota)}</div>` : '';
    // La pista va **dentro** del mismo <span> que el rótulo: el resumen es un
    // flex con `gap`, así que cada nodo suelto cuenta como elemento y en un
    // teléfono la pista se quedaba colgada a la derecha del título partido en
    // dos renglones.
    const pista = eligeAqui ? ' <span class="hoja-plegable-nota">y elige aquí</span>' : '';

    return `
        <details class="hoja-plegable guia-escala${eligeAqui ? ' guia-escala--elegible' : ''}">
            <summary class="hoja-plegable-resumen"><span>📖 Qué significa cada valor${pista}</span></summary>
            <div class="hoja-plegable-cuerpo guia-escala-cuerpo">${listaHtml}${notaHtml}</div>
        </details>`;
};

// Lo escrito a mano en una guía vieja, repartido en recuadros: los renglones
// que empiezan por un número y un separador —«0 = no existe», «1: a medias»—
// son de ese valor y lo demás se queda en la nota. Sin esto, abrir una de esas
// preguntas para editarla dejaría el texto en un campo que ya no existe.
window.guiaDesdeTextoLibre = (texto) => {
    const valores = {};
    const sueltos = [];

    String(texto || '').split(/\r?\n/).forEach(renglon => {
        const casa = renglon.match(/^\s*(\d+(?:[.,]\d+)?)\s*[=:.–—-]\s*(.+?)\s*$/);
        if (casa) valores[String(window.claveDeValorEscala(casa[1].replace(',', '.')))] = casa[2];
        else if (renglon.trim()) sueltos.push(renglon.trim());
    });

    return { valores, nota: sueltos.join('\n') };
};

// La guía tal como se guarda, a partir de sus dos mitades. Vacía por completo
// devuelve null: en `options` no se escribe una cuarta posición que no dice
// nada.
window.guiaDeEscalaParaGuardar = (valores, nota) => {
    const guia = {};
    Object.keys(valores || {}).forEach(llave => {
        const texto = String(valores[llave] || '').trim();
        if (texto) guia[llave] = texto;
    });

    const general = String(nota || '').trim();
    if (general) guia[window.LLAVE_NOTA_GUIA] = general;

    return Object.keys(guia).length ? guia : null;
};

// Si esta pregunta lleva campo de motivo. Una que se califica sola no: ahí sí
// hay una respuesta buena y otra mala, se acierta o no se acierta, y pedir
// además el porqué de cada una convierte un examen de diez preguntas en diez
// redacciones. Es la diferencia entre examinar y levantar hallazgos.
window.llevaMotivo = (pregunta) =>
    !!pregunta &&
    window.PREGUNTAS_CON_MOTIVO.includes(pregunta.question_type) &&
    !window.seCalificaSola(pregunta);

// El tope de la escala es el «todo bien»: no hay nada que explicar. Cualquier
// valor por debajo sí, que es donde está el hallazgo. Las demás preguntas con
// opciones piden el motivo siempre: ahí ninguna respuesta es la buena.
window.pideMotivo = (pregunta, valor) => {
    if (!window.llevaMotivo(pregunta)) return false;
    if (pregunta.question_type !== 'range' || window.sePorNivel(pregunta)) return true;

    const numero = parseFloat(valor);
    if (isNaN(numero)) return true;
    return numero < window.maximoDeEscala(pregunta);
};

// Los motivos viajan dentro de `answers_json`, bajo una llave reservada: las
// demás son ids de pregunta, siempre numéricos, así que no pueden chocar. Se
// hace así y no con una columna nueva para no obligar a correr otro script en
// la base; todo lo que ya lee `answers_json` lo hace por id de pregunta y no
// se entera de ésta.
window.LLAVE_MOTIVOS = '__comentarios';

window.motivosDeRespuesta = (respuesta) => {
    const mapa = respuesta && respuesta.answers_json ? respuesta.answers_json[window.LLAVE_MOTIVOS] : null;
    return (mapa && typeof mapa === 'object' && !Array.isArray(mapa)) ? mapa : {};
};

window.motivoDePregunta = (respuesta, preguntaId) => {
    const texto = window.motivosDeRespuesta(respuesta)[String(preguntaId)];
    return typeof texto === 'string' ? texto.trim() : '';
};

// ==========================================
// QUIÉN CALIFICA UNA RESPUESTA
// ==========================================
// Por defecto la califica el jefe inmediato de quien contestó, y eso no lo
// dice ninguna tabla: la regla la sostiene el código, igual que la de quién
// firma un registro. Una encuesta puede en cambio nombrar a sus propios
// revisores en `reviewer_employees`, y entonces deja de ser cosa del jefe.
//
// La lista llega como `jsonb` o como texto, según cómo se creara la columna, y
// puede traer el 'ALL' que el resto de los selectores usa para «sin acotar»;
// aquí eso es lo mismo que no haber nombrado a nadie.
window.revisoresPropiosDeEncuesta = (ev) => {
    if (!ev) return [];
    let v = ev.reviewer_employees;
    if (typeof v === 'string') {
        try { v = JSON.parse(v); } catch (e) { return []; }
    }
    if (!Array.isArray(v)) return [];
    return v.map(x => String(x).trim()).filter(x => x !== '' && x.toUpperCase() !== 'ALL');
};

window.tieneRevisoresPropios = (ev) => window.revisoresPropiosDeEncuesta(ev).length > 0;

// Y si la encuesta no nombra a nadie, los de su clasificación. Quien imparte
// «Seguridad» la imparte entera, así que la lista se dice una sola vez y todas
// sus encuestas la heredan —también las que se creen después—, en vez de
// repetirla encuesta por encuesta y acordarse de ponerla en la siguiente.
//
// La precedencia va de lo particular a lo general y es la que ya suponía el
// resto del código: los revisores propios mandan, después los de la
// clasificación, y sin unos ni otros el jefe inmediato. Ésta es la única
// función que las junta, así que las seis cosas que cuelgan de ella —quién
// califica, quién corrige a quién va dirigida, quién relanza, la tarjeta de
// «encuestas que reviso», el badge del panel y la lista de encuestas— lo
// heredan sin enterarse.
window.revisoresDeEncuesta = (ev) => {
    const propios = window.revisoresPropiosDeEncuesta(ev);
    if (propios.length > 0) return propios;
    return window.revisoresDeClasificacion(ev && ev.category);
};

// Los revisores que se nombraron para una clasificación entera. Viven en la
// tabla `clasificaciones_revisores`, con el nombre normalizado por llave, y se
// configuran desde «Revisores por clasificación» del panel de administración.
//
// La caché se llena una sola vez por sesión —se guarda la promesa, no el
// resultado, para que dos pantallas a la vez no la pidan dos veces—, porque
// `revisoresDeEncuesta` se llama sin poder esperar desde el badge del panel y
// desde los pendientes. Mientras no esté cargada no hay revisores heredados y
// todo se comporta como antes: es lo que deja a la aplicación en pie sin la
// tabla, y equivocarse hacia el jefe inmediato es preferible a esconderle el
// pendiente a quien sí le toca.
window.REVISORES_POR_CLASIFICACION = null;   // { claveNormalizada: [ids] }
let promesaRevisoresClasif = null;

window.cargarRevisoresDeClasificaciones = (recargar) => {
    if (recargar) promesaRevisoresClasif = null;
    if (!promesaRevisoresClasif) {
        promesaRevisoresClasif = sb.from('clasificaciones_revisores')
            .select('clave, revisores')
            .then(({ data, error }) => {
                if (error) {
                    console.warn('No se pudo leer los revisores por clasificación:', error.message);
                    window.REVISORES_POR_CLASIFICACION = null;
                    return false;
                }
                const mapa = {};
                (data || []).forEach(f => {
                    let v = f.revisores;
                    if (typeof v === 'string') {
                        try { v = JSON.parse(v); } catch (e) { v = []; }
                    }
                    if (!Array.isArray(v)) return;
                    const ids = v.map(x => String(x).trim())
                        .filter(x => x !== '' && x.toUpperCase() !== 'ALL');
                    if (ids.length > 0) mapa[String(f.clave)] = ids;
                });
                window.REVISORES_POR_CLASIFICACION = mapa;
                return true;
            })
            .catch(() => { window.REVISORES_POR_CLASIFICACION = null; return false; });
    }
    return promesaRevisoresClasif;
};

// La pregunta que hacen las pantallas, y que tiene que poder contestarse sin
// esperar a nadie: se resuelve con lo que haya en la caché.
window.revisoresDeClasificacion = (clasificacion) => {
    if (!window.REVISORES_POR_CLASIFICACION) return [];
    return window.REVISORES_POR_CLASIFICACION[window.normalizarClasificacion(clasificacion)] || [];
};

window.guardarRevisoresDeClasificacion = async (clasificacion, ids) => {
    const clave = window.normalizarClasificacion(clasificacion);
    const limpios = (ids || []).map(x => String(x).trim())
        .filter(x => x !== '' && x.toUpperCase() !== 'ALL');

    const { error } = await sb.from('clasificaciones_revisores')
        .upsert({ clave: clave, nombre: String(clasificacion || '').trim(), revisores: limpios,
                  actualizado_en: new Date().toISOString() }, { onConflict: 'clave' });
    if (error) throw error;

    // La caché se corrige en el acto para que la pantalla no tenga que recargar.
    if (window.REVISORES_POR_CLASIFICACION) {
        if (limpios.length > 0) window.REVISORES_POR_CLASIFICACION[clave] = limpios;
        else delete window.REVISORES_POR_CLASIFICACION[clave];
    }
};

// La tabla es nueva y su script se corre a mano, así que puede no estar
// todavía. Se pregunta una sola vez por sesión, como con las columnas.
let promesaTablaRevisoresClasif = null;
window.hayTablaRevisoresClasificacion = () => {
    if (!promesaTablaRevisoresClasif) {
        promesaTablaRevisoresClasif = sb.from('clasificaciones_revisores').select('clave').limit(1)
            .then(({ error }) => !error)
            .catch(() => false);
    }
    return promesaTablaRevisoresClasif;
};

// Quién dirigió la encuesta a cada persona. Un revisor puede corregir a quién
// va dirigida —es el instructor que la imparte—, y al hacerlo queda apuntado
// que fue él: `assigned_by` es un objeto `{ idEmpleado: idRevisor }` dentro de
// la propia fila de la encuesta. Llega como jsonb o como texto, según cómo se
// creara la columna, igual que las tres listas de destinatarios.
window.asignacionesDeEncuesta = (ev) => {
    if (!ev) return {};
    let v = ev.assigned_by;
    if (typeof v === 'string') {
        try { v = JSON.parse(v); } catch (e) { return {}; }
    }
    return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
};

// El id que quedó apuntado, tal cual. Que siga valiendo —que esa persona siga
// siendo revisora y no sea quien contestó— lo decide quien lo use.
window.revisorQueAsigno = (ev, empleadoId) => {
    const apuntado = window.asignacionesDeEncuesta(ev)[String(empleadoId)];
    return apuntado === undefined || apuntado === null ? '' : String(apuntado).trim();
};

// Los revisores que le quedan a UNA respuesta. Nadie se califica a sí mismo,
// así que la respuesta de un revisor se la quedan los demás revisores; si no
// hay más, la lista sale vacía y la revisión vuelve a su jefe inmediato, que
// es preferible a dejarla sin nadie que pueda tocarla.
//
// Y si a esta persona la dirigió a la encuesta uno de los revisores, la
// respuesta es **suya y de nadie más**: quien la asignó es quien sabe qué
// esperaba de ella, y a los demás revisores no tiene por qué aparecerles el
// pendiente. Se cae al reparto de siempre en cuanto lo apuntado deja de valer
// —el revisor que asignó ya no lo es, o resulta ser quien contestó—, porque
// dejar la respuesta sin nadie que pueda calificarla es peor.
window.revisoresDeLaRespuesta = (ev, empleadoQueContesto) => {
    const todos = window.revisoresDeEncuesta(ev)
        .filter(id => String(id) !== String(empleadoQueContesto));

    const asigno = window.revisorQueAsigno(ev, empleadoQueContesto);
    if (asigno && todos.includes(asigno)) return [asigno];

    return todos;
};

// Lo que hay que guardar en `assigned_by`, a partir del mapa que se ha ido
// armando en la hoja. Se queda sólo con lo que sigue teniendo sentido: la
// persona tiene que seguir entre los destinatarios concretos —con «todos los
// colaboradores» no hay a quién apuntar y el mapa se vacía— y quien la asignó
// tiene que seguir siendo revisor. Sin esta poda, quitar a alguien de la lista
// dejaría su apunte colgando y volvería a mandar si se le vuelve a agregar.
window.asignacionesVigentes = (mapa, targetEmployees, revisores) => {
    const destinatarios = (Array.isArray(targetEmployees) ? targetEmployees : [])
        .map(x => String(x).trim());
    if (destinatarios.some(x => x.toUpperCase() === 'ALL')) return {};

    const revisoresOk = (revisores || []).map(x => String(x).trim());
    const limpio = {};

    Object.keys(mapa || {}).forEach(empId => {
        const asigno = String((mapa || {})[empId] || '').trim();
        if (!asigno) return;
        if (!destinatarios.includes(String(empId))) return;
        if (!revisoresOk.includes(asigno)) return;
        limpio[String(empId)] = asigno;
    });

    return limpio;
};

// La pregunta que hacen todas las pantallas: ¿le toca a esta persona calificar
// esta respuesta? El modo administrador es aparte y lo resuelve cada pantalla.
window.leTocaRevisar = (ev, empleadoQueContesto, revisorId) => {
    if (!revisorId || !empleadoQueContesto) return false;
    if (String(empleadoQueContesto) === String(revisorId)) return false;

    const propios = window.revisoresDeLaRespuesta(ev, empleadoQueContesto);
    if (propios.length > 0) return propios.includes(String(revisorId));

    return window.esSupervisorDirectoDe(empleadoQueContesto, revisorId);
};

// Los nombres de una lista de ids, para decir en pantalla a quién le toca. Un
// id que ya no esté en la plantilla se enseña tal cual en vez de desaparecer.
window.nombresDeEmpleados = (ids) => (ids || []).map(id => {
    const emp = (window.todosLosEmpleadosData || []).find(e => String(e.id) === String(id));
    return emp && emp.name ? emp.name : `ID ${id}`;
}).join(', ');

// ==========================================
// QUIÉN REVISÓ UNA RESPUESTA
// ==========================================
// Una respuesta calificada decía qué sacó y en qué estado quedó, pero no quién
// dio ese veredicto: un «Mal Revisada» acusaba a alguien sin decir a quién, y
// con varios revisores nombrados no había manera de saber cuál de ellos la
// calificó. Se apunta al guardar la revisión, en `evaluation_responses`.
//
// El script es `sql/quien-reviso.sql` y se corre a mano. Sin él no se apunta a
// nadie y la pantalla no dice quién revisó, que es lo de antes.
window.hayColumnaRevisor = () => window.hayColumna('evaluation_responses', 'reviewed_by');

// Las dos columnas viajan juntas, como la lista de revisores y su apunte: una
// firma sin fecha no dice cuándo se dio el veredicto, y una fecha sin firma no
// dice de quién es.
window.camposConRevisor = async (campos) =>
    window.camposConColumna(
        await window.camposConColumna(campos, 'evaluation_responses', 'reviewed_by'),
        'evaluation_responses', 'reviewed_at');

// Si esta respuesta se calificó ella sola. Lo dicen **sus propias notas**: el
// envío las escribe con `auto: true` cuando la pregunta se puntúa sola —una
// escala, unas opciones con su respuesta marcada— y una hecha sólo de las que
// dejan constancia llega sin ninguna nota, que es el mismo caso: ahí tampoco
// hubo nadie que decidiera nada.
//
// Hace falta para no llamar «se calificó sola» a lo que revisó una persona
// antes de que existiera la columna, que es todo lo que hay guardado hoy.
window.respuestaSeCalificoSola = (resp) => {
    let grades = resp ? resp.grades_json : null;
    if (typeof grades === 'string') { try { grades = JSON.parse(grades); } catch (e) { grades = null; } }
    if (!grades || typeof grades !== 'object') return true;
    const notas = Object.values(grades).filter(g => g && typeof g === 'object');
    return notas.every(g => g.auto === true);
};

// Quién revisó una respuesta, para decirlo en pantalla. Devuelve siempre un
// objeto con su `estado`, porque **las cuatro respuestas significan cosas
// distintas** y cada pantalla decide cuáles enseña:
//
//   'firmada'     la revisó alguien y quedó apuntado: `nombre`, `id`, `fecha`.
//   'sola'        se calificó sola; no hay revisor que apuntar.
//   'sin-apunte'  la revisó una persona antes de que se guardara quién.
//   'sin-revisar' todavía no la ha revisado nadie, y su estado ya lo dice.
//
// Un id que ya no esté en la plantilla se enseña tal cual —«ID 123»— en vez de
// desaparecer, igual que en `nombresDeEmpleados`: esa firma es el registro de
// quien dio el veredicto y vale aunque esa persona se haya dado de baja.
window.selloDeRevision = (resp) => {
    const revisada = !!resp && (resp.review_status === 'Revisado'
        || resp.review_status === 'Certificada' || resp.review_status === 'Mal Revisada');
    if (!revisada) return { estado: 'sin-revisar' };

    const quien = resp.reviewed_by === null || resp.reviewed_by === undefined
        ? '' : String(resp.reviewed_by).trim();
    if (!quien) {
        return { estado: window.respuestaSeCalificoSola(resp) ? 'sola' : 'sin-apunte' };
    }

    const emp = (window.todosLosEmpleadosData || []).find(e => String(e.id) === quien);
    const cuando = resp.reviewed_at ? new Date(resp.reviewed_at) : null;
    return {
        estado: 'firmada',
        id: quien,
        nombre: (emp && emp.name) || (window.employeeNameMap || {})[quien] || `ID ${quien}`,
        fecha: (cuando && !isNaN(cuando)) ? cuando : null
    };
};

// El sello en una línea, que es lo que escriben las pantallas. `conFecha` en
// false lo deja en el nombre a secas, para donde no cabe más —el renglón de
// una lista—.
window.textoDeRevision = (resp, conFecha = true) => {
    const sello = window.selloDeRevision(resp);
    if (sello.estado === 'sin-revisar') return '';
    if (sello.estado === 'sola') return 'Se calificó sola';
    if (sello.estado === 'sin-apunte') return 'Sin registro de quién la revisó';
    const dia = (conFecha && sello.fecha)
        ? ` · ${sello.fecha.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}`
        : '';
    return `Revisó ${sello.nombre}${dia}`;
};

// Lo que se le escribe a una respuesta al guardar su revisión. Va aquí y no en
// la pantalla porque lo escriben **dos sitios** —la hoja de calificar y el
// cierre en lote de una certificación— y dos copias acabarían apuntando cosas
// distintas. Sin la columna devuelve `{}` y no se escribe nada, que es lo de
// antes.
window.selloParaGuardar = async (revisorId) => {
    if (!(await window.hayColumnaRevisor())) return {};
    return { reviewed_by: String(revisorId), reviewed_at: new Date().toISOString() };
};

// De todas las encuestas, las que esta persona revisa por nombramiento. Es lo
// que convierte a alguien en revisor sin ser jefe de nadie.
window.encuestasQueRevisa = (encuestas, revisorId) =>
    (encuestas || []).filter(ev => window.revisoresDeEncuesta(ev).includes(String(revisorId)));

// Quien revisa una encuesta —el instructor que la imparte— puede corregir a
// quién va dirigida sin ser administrador: es quien sabe a quién le falta
// tomarla y quién ya no tiene por qué. Lo demás de la configuración —el
// cuestionario, la frecuencia, los revisores— no se le enseña, y el guardado
// de esa hoja restringida sólo escribe las tres columnas de destinatarios.
//
// Lo usan la lista de encuestas (para sacar el lápiz en la tarjeta) y la hoja
// de edición (al abrirla y al guardar), que son dos módulos distintos.
window.puedeEditarDestinatarios = (ev, empleadoId) =>
    window.revisoresDeEncuesta(ev).includes(String(empleadoId));

// **Y puede editarla entera**, no sólo a quién va dirigida. Quien imparte una
// capacitación es quien descubre que una pregunta está mal redactada, que falta
// una evidencia o que la escala no se entiende, y tener que pedírselo al
// administrador cada vez es lo que hace que no se corrija: la encuesta se sigue
// contestando mal durante meses. Es la misma razón por la que ya podía crearlas
// en su clasificación —ahí puede escribir el cuestionario entero desde cero—,
// así que negarle cambiarle una palabra a la que ya existe no protegía nada.
//
// Dos cosas **no** entran en esto y se quedan sólo para el administrador:
//
//   - **Eliminar la encuesta**, que se lleva por delante lo que contestó todo
//     el mundo y no tiene vuelta atrás. Al revisor le queda desmarcar «Activa»
//     en el grupo «Opciones», que la retira conservando lo contestado — la
//     misma salida que ya se ofrece cuando la base se niega a borrarla.
//   - **Los revisores de una clasificación entera** (el ojo del detalle), que
//     es repartir quién califica a quién en todas sus encuestas, las que
//     todavía no existen incluidas.
//
// Los revisores **de esta encuesta** sí los puede tocar, que es lo mismo que ya
// hace al crearla: son de una sola encuesta y quien la imparte sabe con quién
// la comparte.
window.puedeEditarEncuesta = (ev, empleadoId) =>
    !!window.modoAdminActivo || window.puedeEditarDestinatarios(ev, empleadoId);

// **Anular una respuesta** —y deshacer esa anulación— también es de quien
// revisa la encuesta: es quien la tiene delante al calificarla y quien ve que
// una foto no es del área o que la contestaron a ciegas. Lo demás de los
// estados (certificar, «Mal Revisada», restaurar una certificada) y borrar la
// respuesta siguen siendo del administrador. Nadie anula la suya.
window.puedeAnularRespuesta = (ev, resp, empleadoId) => {
    if (window.modoAdminActivo) return true;
    if (!ev || !resp || String(resp.employee_id) === String(empleadoId)) return false;
    return window.puedeEditarDestinatarios(ev, empleadoId);
};

// Y puede además **crear encuestas nuevas en la clasificación que revisa**, que
// es la otra mitad de lo mismo: quien imparte «Seguridad» es quien sabe qué
// falta por medir, y tener que pedírselo al administrador cada vez es lo que
// hace que no se cree. Sólo en las suyas; el administrador sigue pudiendo en
// todas.
//
// Cuenta ser revisor **de la clasificación entera** y también **de alguna de
// sus encuestas**: en los dos casos la clasificación le sale en «Encuestas que
// revisas», que es desde donde se crea. Por eso admite la lista de encuestas
// del grupo, que es lo que la pantalla tiene a mano; sin ella decide sólo con
// los revisores de la clasificación.
window.puedeCrearEnClasificacion = (clasificacion, empleadoId, encuestas) => {
    if (!empleadoId) return false;
    const yo = String(empleadoId);
    if (window.revisoresDeClasificacion(clasificacion).includes(yo)) return true;
    return (encuestas || []).some(ev => window.revisoresDeEncuesta(ev).includes(yo));
};

// La columna es nueva y el script de `sql/` se corre a mano, así que puede no
// estar todavía. Se pregunta una sola vez por sesión —y se guarda la promesa,
// no el resultado, para que dos pantallas a la vez no la pidan dos veces—; sin
// ella todo se comporta como antes y la hoja de la encuesta lo avisa.
// Los scripts de `sql/` se corren a mano, así que una columna nueva puede no
// estar todavía. Se pregunta una sola vez por columna y por sesión —y se guarda
// la promesa, no el resultado, para que dos pantallas a la vez no la pidan dos
// veces—; sin ella todo se comporta como antes.
const promesasDeColumna = {};
window.hayColumna = (tabla, columna) => {
    const clave = `${tabla}.${columna}`;
    if (!promesasDeColumna[clave]) {
        promesasDeColumna[clave] = sb.from(tabla).select(columna).limit(1)
            .then(({ error }) => !error)
            .catch(() => false);
    }
    return promesasDeColumna[clave];
};

window.hayColumnaRevisores = () => window.hayColumna('evaluations', 'reviewer_employees');

window.hayColumnaAsignador = () => window.hayColumna('evaluations', 'assigned_by');

// Para las consultas que piden columnas por nombre: pedir una que no existe no
// devuelve la fila sin ese campo, revienta la consulta entera.
window.camposConColumna = async (campos, tabla, columna) =>
    (await window.hayColumna(tabla, columna)) ? `${campos}, ${columna}` : campos;

window.camposConAsignador = (campos) =>
    window.camposConColumna(campos, 'evaluations', 'assigned_by');

// Las dos columnas viajan juntas a propósito: `leTocaRevisar` mira las dos, y
// una consulta que trajera sólo la lista de revisores repartiría el pendiente
// entre todos ellos sin enterarse de que ya tiene dueño. Toda pantalla que
// pregunte quién revisa pasa por aquí, así que ninguna puede olvidarse de la
// mitad.
window.camposConRevisores = async (campos) =>
    window.camposConAsignador(
        await window.camposConColumna(campos, 'evaluations', 'reviewer_employees'));

window.camposConReintento = (campos) =>
    window.camposConColumna(campos, 'evaluations', 'retry_days');

window.camposConMinimo = (campos) =>
    window.camposConColumna(campos, 'evaluations', 'requires_min_score');

// El instante del último relanzamiento. Toda consulta que vaya a decidir un
// pendiente tiene que traerlo: sin él, `esEvaluacionPendiente` no se entera de
// que las respuestas de antes ya no cuentan y la encuesta se queda cerrada
// para quien ya la había contestado.
window.hayColumnaRelanzamiento = () => window.hayColumna('evaluations', 'relaunched_at');

window.camposConRelanzamiento = (campos) =>
    window.camposConColumna(campos, 'evaluations', 'relaunched_at');

// ==========================================
// DESDE CUÁNDO APLICA UNA ENCUESTA
// ==========================================
// Una encuesta empieza a contar el día que se dio de alta, y eso no siempre es
// verdad. La auditoría de septiembre se crea **copiando** la de agosto, así que
// su `created_at` es de hoy aunque la auditoría lleve un año haciéndose: la
// gráfica del panel la desvanece en todos los periodos de atrás —«todavía no
// existía»— y el resumen la deja fuera, cuando lo que pasó es que se dio de
// alta tarde. Al revés pasa lo mismo: una encuesta que se prepara en septiembre
// para empezar en octubre ya se está pidiendo el día que se guarda.
//
// `vigente_desde` es esa fecha a mano y **manda sobre `created_at`** en los
// cuatro sitios donde la aplicación pregunta desde cuándo cuenta la encuesta:
//
//   - `encuestaExistiaEn`, que es lo que decide si un periodo de atrás le cobra
//     su padrón o la desvanece —la gráfica y el resumen de la tarjeta—;
//   - la racha de «N periodos sin contestar» de un pendiente nunca contestado;
//   - los días que se tardó en contestarla (`origenDelPendiente`);
//   - la fecha con la que sale su tarjeta en el panel de pendientes.
//
// Y una fecha **en el futuro** hace además lo que dice: hasta que llegue, la
// encuesta no le sale a nadie como pendiente. Es la misma idea que la ventana
// de una pregunta de asistencia —antes del evento no hay nada que confirmar—, y
// sólo puede pasar poniéndola a mano: un `created_at` nunca está por delante.
//
// Sin fecha puesta se cae en `created_at`, que es lo de siempre; sin ninguna de
// las dos, la encuesta se da por existente desde siempre, que es lo que ya
// hacía `encuestaExistiaEn` sin alta.
window.inicioDeEncuesta = (ev) => {
    if (!ev) return null;
    const puesta = ev.vigente_desde ? new Date(ev.vigente_desde) : null;
    if (puesta && !isNaN(puesta)) return puesta;
    const alta = ev.created_at ? new Date(ev.created_at) : null;
    return (alta && !isNaN(alta)) ? alta : null;
};

// Cuándo es una encuesta, para ordenarlas: la fecha que lleva el título entre
// paréntesis —la que le pone `tituloDeCopia`, que es la del evento— y, sin ella,
// desde cuándo aplica. El alta no basta: la junta del 1 de septiembre se dio de
// alta el 11 y se colaba encima de la del 8, y un incidente viejo pasado a
// encuesta hoy salía el primero de su clasificación.
window.fechaDeEncuesta = (ev) => {
    const m = String((ev && ev.title) || '').match(/\((\d{2})\/(\d{2})\/(\d{2})\)\s*$/);
    if (m) {
        const d = new Date(2000 + Number(m[3]), Number(m[2]) - 1, Number(m[1]));
        if (!isNaN(d)) return +d;
    }
    return +(window.inicioDeEncuesta(ev) || 0) || 0;
};

// Para un `.sort()` de encuestas: la más reciente primero. Dos del mismo día se
// desempatan por el alta y después por el id, que también crece con el tiempo.
window.porEncuestaMasReciente = (a, b) =>
    (window.fechaDeEncuesta(b) - window.fechaDeEncuesta(a))
    || ((Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0))
    || ((Number(b.id) || 0) - (Number(a.id) || 0));

// Lo mismo en 'YYYY-MM-DD', que es como el panel de pendientes fecha sus
// tarjetas. Sin ninguna de las dos, hoy: esa fecha es de ordenar una lista y no
// puede quedarse vacía.
window.diaDeInicioDeEncuesta = (ev) => {
    const crudo = (ev && (ev.vigente_desde || ev.created_at)) || new Date().toISOString();
    return String(crudo).split('T')[0];
};

// La columna es nueva y su script (`sql/vigencia-de-encuesta.sql`) se corre a
// mano: sin ella todo se comporta como antes —manda `created_at`— y el campo de
// la hoja se queda apagado diciendo qué falta.
window.hayColumnaVigencia = () => window.hayColumna('evaluations', 'vigente_desde');

window.camposConVigencia = (campos) =>
    window.camposConColumna(campos, 'evaluations', 'vigente_desde');

// ==========================================
// UNA SOLA RESPUESTA POR PERIODO
// ==========================================
// Hay encuestas que se contestan **una vez y ya**: una firma de enterado, un
// pase de lista, un acta. Ahí volver a contestarla no añade nada y estropea lo
// que hay —deja dos respuestas de la misma persona, y la que cuenta es la
// última, así que una segunda vuelta descuidada puede tapar la buena—. La
// aplicación, en cambio, siempre ofreció «Volver a Responder» a quien ya había
// contestado, sin manera de impedirlo.
//
// La columna es `evaluations.una_sola_respuesta` y su script se corre a mano
// (`sql/una-sola-respuesta.sql`). **Nula o `false` es lo de siempre**: se puede
// volver a contestar. Sólo hacen falta filas para las que se cierren.
window.esDeUnaSolaRespuesta = (ev) => !!ev && ev.una_sola_respuesta === true;

window.hayColumnaUnaRespuesta = () => window.hayColumna('evaluations', 'una_sola_respuesta');

window.camposConUnaRespuesta = (campos) =>
    window.camposConColumna(campos, 'evaluations', 'una_sola_respuesta');

// --- ENLACES DE UNA ENCUESTA ---
// Hay información que no puede salir de la empresa, y ésa vive en SharePoint:
// Microsoft sólo la abre desde los equipos de la empresa. Una encuesta puede
// llevar enlaces a esos documentos —o a cualquier otro sitio—, y la aplicación
// **no copia nada**: enseña el enlace y quien decide si se abre es SharePoint,
// según el aparato. Copiar ese contenido a Supabase lo dejaría al alcance de
// cualquiera con la clave `anon`.
//
// Viven en `evaluations.enlaces`, un arreglo de `{ titulo, url }`
// (`sql/enlaces-de-encuesta.sql`). Sin la columna no hay enlaces y el campo de
// la hoja de edición se esconde.
window.hayColumnaEnlaces = () => window.hayColumna('evaluations', 'enlaces');
window.camposConEnlaces = (campos) => window.camposConColumna(campos, 'evaluations', 'enlaces');

// Sólo http y https: un `javascript:` en un enlace sería código que corre al
// tocarlo.
window.urlDeEnlaceValida = (url) => {
    try {
        const u = new URL(String(url || '').trim());
        return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
    } catch (e) { return ''; }
};

window.enlacesDeEncuesta = (ev) => {
    let lista = ev ? ev.enlaces : null;
    if (typeof lista === 'string') { try { lista = JSON.parse(lista); } catch (e) { lista = null; } }
    if (!Array.isArray(lista)) return [];
    return lista.map(e => ({
        titulo: String((e && e.titulo) || '').trim(),
        url: window.urlDeEnlaceValida(e && e.url)
    })).filter(e => e.url);
};

// Lo que se lee debajo del título: SharePoint por su nombre, cualquier otro
// sitio por su dominio.
window.sitioDeEnlace = (url) => {
    try {
        const host = new URL(url).hostname.toLowerCase();
        return /sharepoint\.com$/.test(host) ? 'SharePoint' : host.replace(/^www\./, '');
    } catch (e) { return ''; }
};

const ICONO_ENLACE_ENCUESTA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/></svg>';

// La lista, o '' si no hay enlaces. Cada fila es un `<a target="_blank">`: en
// la aplicación instalada abre el navegador, que es donde vive la sesión de
// Microsoft.
window.bloqueDeEnlaces = (enlaces, conRotulo = true) => {
    const lista = (enlaces || []).filter(e => e && e.url);
    if (!lista.length) return '';
    const esc = window.sanitizeForHTML;
    const filas = lista.map(e => {
        const sitio = window.sitioDeEnlace(e.url);
        return `
        <a class="fila-ios enlace-encuesta" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">
            <span class="fila-ios-icono fila-ios-icono--tinta" style="background:#0f6cbd;">${ICONO_ENLACE_ENCUESTA}</span>
            <span class="fila-ios-texto">
                <span class="fila-ios-titulo">${esc(e.titulo || sitio || 'Enlace')}</span>
                <span class="fila-ios-detalle">${esc(sitio)}</span>
            </span>
            <span class="fila-ios-chevron" aria-hidden="true">›</span>
        </a>`;
    }).join('');
    const hayShare = lista.some(e => window.sitioDeEnlace(e.url) === 'SharePoint');
    return `
    <div class="enlaces-encuesta">
        ${conRotulo ? '<div class="hoja-grupo-titulo">Enlaces</div>' : ''}
        <div class="lista-ios">${filas}</div>
        ${hayShare ? '<div class="enlaces-encuesta-nota">Los de SharePoint se abren sólo desde un equipo de la empresa.</div>' : ''}
    </div>`;
};

// **Se cuenta por periodo y no por vida de la encuesta**, que es lo único
// coherente con el resto: una mensual con esto puesto se contesta una vez **al
// mes** y no una vez para siempre —si no, la frecuencia dejaría de significar
// nada—. Y una de «única vez» no tiene periodo siguiente: `periodoDeEncuesta`
// la resuelve como «alguna vez», así que ahí una es una y se acabó, que es
// justo el caso que se vino a resolver.
//
// Devuelve la respuesta que cierra la puerta, o null si todavía se puede
// contestar. Se le pasan las respuestas **de esa persona** ya filtradas.
window.respuestaQueYaCuenta = (ev, respuestas, fecha) => {
    if (!window.esDeUnaSolaRespuesta(ev)) return null;

    // Las de antes de un relanzamiento no cuentan, como en todo lo demás: esa
    // vuelta nombra otro evento.
    // Y una anulada tampoco: anular es decir que esa respuesta no vale, y se
    // le vuelve a pedir (`esEvaluacionPendiente`). Contándola aquí, el
    // pendiente saldría y la encuesta se negaría a abrirse.
    const suyas = window.respuestasTrasRelanzar(ev, respuestas || [])
        .filter(r => r.review_status !== 'Falsa');
    if (suyas.length === 0) return null;

    const periodo = window.periodoDeEncuesta ? window.periodoDeEncuesta(ev, fecha) : null;
    const dentro = suyas.filter(r => {
        const cuando = new Date(r.submitted_at);
        if (isNaN(cuando)) return false;
        if (!periodo) return true;
        if (periodo.inicio && cuando < periodo.inicio) return false;
        if (periodo.fin && cuando > periodo.fin) return false;
        return true;
    });
    if (dentro.length === 0) return null;

    // La más reciente: es la que se enseña y a la que lleva el resultado.
    return dentro.sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at))[0];
};

// ¿Puede esta persona contestarla ahora? Es lo que mira el botón, y lo que
// vuelve a mirar `responderDirecto` antes de abrir la hoja: un `disabled` se
// quita desde la consola y la hoja pudo quedarse abierta desde antes.
window.puedeResponderla = (ev, respuestasSuyas, fecha) =>
    !window.respuestaQueYaCuenta(ev, respuestasSuyas, fecha);

// ==========================================
// QUÉ CLASIFICACIONES SE CERTIFICAN
// ==========================================
// Certificar es de una clasificación entera y no de una encuesta suelta: se da
// fe de que lo que alguien contestó en «Seguridad» ese periodo es verídico. Y
// no toda clasificación lo necesita —una de clima laboral o de sugerencias se
// contesta y ya—, así que la decisión se toma por clasificación, en la pantalla
// de certificar.
//
// Vive en la tabla `clasificaciones_certificacion`, con el nombre normalizado
// por llave. La que no tiene fila se certifica, que es lo de siempre: aquí sólo
// hacen falta filas para las que se apaguen.
//
// La caché se llena una sola vez por sesión —se guarda la promesa, no el
// resultado, para que dos pantallas a la vez no la pidan dos veces—. Mientras
// no esté cargada todo se certifica: es lo que hacía antes y lo que deja a la
// aplicación funcionando sin la tabla.
window.CLASIFICACIONES_SIN_CERTIFICAR = null;   // Set de claves normalizadas
let promesaClasificacionesCert = null;

window.cargarCertificacionDeClasificaciones = (recargar) => {
    if (recargar) promesaClasificacionesCert = null;
    if (!promesaClasificacionesCert) {
        promesaClasificacionesCert = sb.from('clasificaciones_certificacion')
            .select('clave, requiere')
            .then(({ data, error }) => {
                if (error) {
                    console.warn('No se pudo leer qué clasificaciones se certifican:', error.message);
                    window.CLASIFICACIONES_SIN_CERTIFICAR = null;
                    return false;
                }
                window.CLASIFICACIONES_SIN_CERTIFICAR = new Set(
                    (data || []).filter(f => f.requiere === false).map(f => String(f.clave)));
                return true;
            })
            .catch(() => { window.CLASIFICACIONES_SIN_CERTIFICAR = null; return false; });
    }
    return promesaClasificacionesCert;
};

// La pregunta que hacen las pantallas, y que tiene que poder contestarse sin
// esperar a nadie: se resuelve con lo que haya en la caché.
window.clasificacionSeCertifica = (clasificacion) => {
    if (!window.CLASIFICACIONES_SIN_CERTIFICAR) return true;
    return !window.CLASIFICACIONES_SIN_CERTIFICAR.has(window.normalizarClasificacion(clasificacion));
};

window.guardarCertificacionDeClasificacion = async (clasificacion, requiere) => {
    const clave = window.normalizarClasificacion(clasificacion);
    const { error } = await sb.from('clasificaciones_certificacion')
        .upsert({ clave: clave, nombre: String(clasificacion || '').trim(), requiere: !!requiere,
                  actualizado_en: new Date().toISOString() }, { onConflict: 'clave' });
    if (error) throw error;

    // La caché se corrige en el acto para que la pantalla no tenga que recargar.
    if (window.CLASIFICACIONES_SIN_CERTIFICAR) {
        if (requiere) window.CLASIFICACIONES_SIN_CERTIFICAR.delete(clave);
        else window.CLASIFICACIONES_SIN_CERTIFICAR.add(clave);
    }
};

// ==========================================
// EL OBJETIVO DE CADA CLASIFICACIÓN
// ==========================================
// El administrador le pone a una clasificación lo que se le pide en el
// periodo, y es uno de cuatro tipos: una participación, un resultado mínimo,
// que en cada grupo de jefe inmediato llegue al mínimo al menos una persona, o
// cuántas licencias se han obtenido —una encuesta aprobada con el mínimo—.
// Vive en `clasificaciones_objetivo` (sql/objetivos-por-clasificacion.sql),
// con el nombre normalizado por llave, y se mide con `medirObjetivo`, en
// `2b-core-dashboard.js`, que es donde están las cifras de la empresa.
//
// La caché se llena una vez por sesión —la promesa, no el resultado—, porque
// quien pregunta lo hace sin poder esperar. Sin ella, o sin la tabla, ninguna
// clasificación tiene objetivo y todo sigue como antes.
window.TIPOS_DE_OBJETIVO = [
    { valor: 'participacion', nombre: 'Participación', metaPorDefecto: 100,
      detalle: 'Qué parte de la gente a la que le tocan sus encuestas las contestó en el periodo.' },
    { valor: 'resultado', nombre: 'Resultado mínimo', metaPorDefecto: 80,
      detalle: 'El resultado de la clasificación, con lo no contestado en cero: el mismo de la tarjeta.' },
    { valor: 'grupos', nombre: 'Una persona por grupo', metaPorDefecto: 80,
      detalle: 'En cada grupo de jefe inmediato, al menos una persona llega al resultado mínimo.' },
    { valor: 'licencias', nombre: 'Licencias obtenidas', metaPorDefecto: 80,
      detalle: 'Cada encuesta es una licencia, y la obtiene quien la contesta con la calificación mínima o más. Se cuenta cuántas se han obtenido, sin porcentaje.' }
];

// Una clasificación de licencias no se lee por su porcentaje: lo que dice es
// cuántas se han obtenido. Lo preguntan la presentación y la reflexión, que la
// apartan de las cifras en porcentaje —un «0%» ahí se leería como un fracaso—.
window.esClasificacionDeLicencias = (clasificacion) => {
    const obj = window.objetivoDeClasificacion ? window.objetivoDeClasificacion(clasificacion) : null;
    return !!obj && obj.tipo === 'licencias';
};
window.tipoDeObjetivo = (valor) => window.TIPOS_DE_OBJETIVO.find(t => t.valor === valor) || null;

window.OBJETIVOS_DE_CLASIFICACION = null;   // { clave: { tipo, meta } }
window.faltaTablaObjetivos = false;
let promesaObjetivosClasif = null;

window.cargarObjetivosDeClasificaciones = (recargar) => {
    if (recargar) promesaObjetivosClasif = null;
    if (!promesaObjetivosClasif) {
        promesaObjetivosClasif = sb.from('clasificaciones_objetivo')
            .select('clave, tipo, meta')
            .then(({ data, error }) => {
                if (error) {
                    window.faltaTablaObjetivos = true;
                    window.OBJETIVOS_DE_CLASIFICACION = null;
                    return false;
                }
                window.faltaTablaObjetivos = false;
                const mapa = {};
                (data || []).forEach(f => {
                    if (window.tipoDeObjetivo(f.tipo)) mapa[String(f.clave)] = { tipo: f.tipo, meta: Number(f.meta) };
                });
                window.OBJETIVOS_DE_CLASIFICACION = mapa;
                return true;
            })
            .catch(() => { promesaObjetivosClasif = null; window.OBJETIVOS_DE_CLASIFICACION = null; return false; });
    }
    return promesaObjetivosClasif;
};

// El objetivo de una clasificación, o null. Sin esperar a nadie.
window.objetivoDeClasificacion = (clasificacion) => {
    const mapa = window.OBJETIVOS_DE_CLASIFICACION;
    if (!mapa) return null;
    return mapa[window.normalizarClasificacion(clasificacion)] || null;
};

// «Participación 100%», «Resultado mínimo 80%», «Una persona ≥80% por grupo».
window.textoDeObjetivo = (obj) => {
    if (!obj) return '';
    if (obj.tipo === 'grupos') return `Una persona ≥${obj.meta}% por grupo`;
    if (obj.tipo === 'licencias') return `Licencias obtenidas con ≥${obj.meta}%`;
    const t = window.tipoDeObjetivo(obj.tipo);
    return `${t ? t.nombre : obj.tipo} ${obj.meta}%`;
};

// Con `objetivo` en null se quita. Las dos escrituras cuentan las filas del
// `.select()`: una política de RLS que las rechace no da error.
window.guardarObjetivoDeClasificacion = async (clasificacion, objetivo) => {
    const clave = window.normalizarClasificacion(clasificacion);
    if (objetivo) {
        const { data, error } = await sb.from('clasificaciones_objetivo')
            .upsert({ clave, nombre: String(clasificacion || '').trim(), tipo: objetivo.tipo,
                      meta: objetivo.meta, actualizado_en: new Date().toISOString() }, { onConflict: 'clave' })
            .select('clave');
        if (error) throw error;
        if (!data || !data.length) throw new Error('La base no guardó el objetivo: revisa las políticas de clasificaciones_objetivo.');
    } else {
        const habia = !!window.objetivoDeClasificacion(clasificacion);
        const { data, error } = await sb.from('clasificaciones_objetivo').delete().eq('clave', clave).select('clave');
        if (error) throw error;
        if (habia && (!data || !data.length)) throw new Error('La base no quitó el objetivo: revisa las políticas de clasificaciones_objetivo.');
    }
    if (!window.OBJETIVOS_DE_CLASIFICACION) window.OBJETIVOS_DE_CLASIFICACION = {};
    if (objetivo) window.OBJETIVOS_DE_CLASIFICACION[clave] = { tipo: objetivo.tipo, meta: Number(objetivo.meta) };
    else delete window.OBJETIVOS_DE_CLASIFICACION[clave];
};

// Si esta encuesta tiene un puntaje mínimo que alcanzar. Es cosa aparte de la
// certificación: una encuesta puede no certificarse y aun así exigir el 80%
// —de ahí sale el plazo para repetirla—, y al revés, certificarse con el
// puntaje que sea porque se contesta para dejar constancia y no para aprobar.
//
// Sin encuesta a mano se exige, que es lo prudente: es preferible no dar por
// buena una respuesta que dar por buena la que no se debía.
window.exigeMinimo = (ev) => !ev || ev.requires_min_score !== false;

// La clasificación es texto libre —un `input` con datalist, no un catálogo—,
// así que «Seguridad», «SEGURIDAD» y «seguridad » serían tres grupos distintos
// al guardar un acta. Se compara siempre normalizada.
window.normalizarClasificacion = (nombre) =>
    String(nombre == null ? '' : nombre).trim().toUpperCase().replace(/\s+/g, ' ') || 'GENERAL';

// Lo que puede pasarle a una clasificación. El orden importa: es el de
// severidad con que se resuelven los empates al resumir.
window.ESTADOS_CERTIFICACION = {
    VACIO: 'vacio',                 // no le toca ninguna, o no ha contestado nada
    OBSERVACIONES: 'observaciones', // hay alguna anulada o mal revisada
    PROCESO: 'proceso',             // faltan por contestar o por calificar
    LISTA: 'lista',                 // todas calificadas y por encima del umbral
    CERTIFICADA: 'certificada'      // todas las del periodo certificadas
};

// Sólo se puede certificar a partir de este puntaje. Es el mismo umbral que
// aplica `motivoNoAplicable()` respuesta por respuesta.
window.UMBRAL_CERTIFICACION = 80;

// El periodo vigente de una encuesta. `periodoVigente` vive en
// `7-pendientes.js`, que se carga después de este archivo: para cuando alguien
// llama aquí ya está puesto. Si no estuviera —o si la encuesta es de una sola
// vez— se cuenta desde siempre, que es lo que hacía la pantalla antes de que
// existieran los periodos.
window.periodoDeEncuesta = (ev, fecha) => {
    const referencia = fecha || new Date();
    const frecuencia = (ev && ev.frequency) || 'once';

    if (frecuencia === 'once' || typeof window.periodoVigente !== 'function') {
        return { inicio: new Date(0), fin: null, nombre: 'alguna vez' };
    }
    if (frecuencia === 'yearly') return window.periodoDeDoceMeses(referencia);
    return window.periodoVigente(frecuencia, referencia) ||
        { inicio: new Date(0), fin: null, nombre: 'alguna vez' };
};

// La respuesta que cuenta para una encuesta en el periodo que corre: la última
// que se entregó dentro de él. Fuera del periodo no cuenta ninguna, que es lo
// que impedía que el sello del mes pasado tapara el mes en curso.
//
// **Y nada de lo enviado después del instante que se mira.** Con `fecha` en el
// presente no quita nada —del futuro no llegan respuestas—, pero una gráfica
// pregunta por periodos de atrás y una encuesta de «única vez» **no tiene
// `fin`**: sin este tope, su punto de abril traía lo contestado en septiembre y
// los seis periodos salían iguales, o sea una línea plana en la cifra de hoy.
// Con él, cada punto trae sólo lo contestado hasta entonces y la línea sube
// según se va contestando. Es el mismo tope que `resumenDeEncuestaAdmin` ya
// ponía por su cuenta, y por lo mismo.
window.respuestaDelPeriodo = (ev, respuestas, fecha) => {
    const periodo = window.periodoDeEncuesta(ev, fecha);
    const tope = fecha ? new Date(fecha) : null;
    const delPeriodo = (respuestas || []).filter(r => {
        if (String(r.evaluation_id) !== String(ev.id)) return false;
        // La que contestó cubriendo a alguien de vacaciones no es la suya.
        if (window.esRespuestaDeApoyo(r)) return false;
        const enviada = new Date(r.submitted_at);
        if (isNaN(enviada)) return false;
        if (enviada < periodo.inicio) return false;
        if (tope && !isNaN(tope) && enviada > tope) return false;
        return periodo.fin ? enviada < periodo.fin : true;
    });

    if (delPeriodo.length === 0) return null;
    return delPeriodo.reduce((masNueva, r) =>
        new Date(r.submitted_at) > new Date(masNueva.submitted_at) ? r : masNueva);
};

// El estado de una clasificación para una persona. `encuestas` son las de esa
// clasificación que le tocan a ella —cada pantalla sabe filtrarlas—, y
// `respuestas` las suyas.
//
// Devuelve además el desglose, que es lo que la pantalla del administrador
// necesita para decidir a quién le puede dar al botón.
// Cuál de las encuestas marca el ritmo de una clasificación: la más frecuente.
// Es la que da nombre al periodo y con la que se puede viajar hacia atrás,
// porque una clasificación puede mezclar frecuencias y no hay un periodo de la
// clasificación como tal.
window.PESO_FRECUENCIA = { once: 0, biennial: 1, yearly: 2, semiannual: 3, quarterly: 4, monthly: 5, biweekly: 6, weekly: 7 };

// Cómo se llama cada frecuencia en pantalla. Vive aquí porque lo escriben el
// panel de pendientes —tres veces, una por tipo de tarjeta—, la lista de
// encuestas y el panel de detalles, y las copias ya habían discrepado: unas
// decían «Cada 2 años» y otras «Bienal», y ninguna de las del panel de
// pendientes traducía `once`, así que la tarjeta de una encuesta de única vez
// enseñaba «⏱️ once», el valor crudo de la base.
//
// Sin frecuencia, con `'once'` o con un valor que no esté en la lista se
// responde «Única vez», que es lo que significa no tener ritmo.
window.NOMBRE_FRECUENCIA = {
    weekly: 'Semanal',
    biweekly: 'Quincenal',
    monthly: 'Mensual',
    quarterly: 'Trimestral',
    semiannual: 'Semestral',
    yearly: 'Anual',
    biennial: 'Cada 2 años'
};

window.textoDeFrecuencia = (frecuencia) => window.NOMBRE_FRECUENCIA[frecuencia] || 'Única vez';

window.encuestaQueMarcaElRitmo = (encuestas) => {
    const lista = encuestas || [];
    if (lista.length === 0) return null;
    const peso = window.PESO_FRECUENCIA;
    return lista.reduce((a, b) =>
        (peso[(b.frequency || 'once')] || 0) > (peso[(a.frequency || 'once')] || 0) ? b : a);
};

// Los últimos `cuantos` periodos de una clasificación, del más reciente al más
// antiguo, para poder mirar atrás. Cada uno trae la fecha con la que hay que
// preguntarle a `estadoCertificacion`: el instante anterior al cierre, que cae
// dentro del periodo pase lo que pase.
//
// Una clasificación de una sola vez no tiene periodos que recorrer: su periodo
// es «alguna vez» y es siempre el mismo.
window.periodosDeClasificacion = (encuestas, cuantos, hasta) => {
    const ritmo = window.encuestaQueMarcaElRitmo(encuestas);
    if (!ritmo) return [];

    const frecuencia = ritmo.frequency || 'once';
    if (frecuencia === 'once' || typeof window.periodoVigente !== 'function') {
        return [{ nombre: 'alguna vez', referencia: hasta || new Date(), inicio: new Date(0), fin: null, actual: true }];
    }

    const periodos = [];
    let cursor = hasta || new Date();
    for (let i = 0; i < (cuantos || 12); i++) {
        const p = window.periodoVigente(frecuencia, cursor);
        if (!p) break;
        periodos.push({
            nombre: p.nombre,
            etiqueta: window.etiquetaDePeriodo(p, frecuencia),
            inicio: p.inicio,
            fin: p.fin,
            // Se pregunta con el último instante del periodo, no con su inicio:
            // así la fecha cae dentro aunque el periodo ya esté cerrado.
            referencia: p.fin ? new Date(p.fin.getTime() - 1) : p.inicio,
            actual: i === 0
        });
        if (!p.inicio || !(p.inicio instanceof Date)) break;
        cursor = new Date(p.inicio.getTime() - 1);
    }
    return periodos;
};

// Cómo se llama un periodo cerrado. `periodoVigente` los nombra en presente
// («este mes»), que sólo vale para el que corre; los de atrás se nombran por su
// fecha para que no digan todos lo mismo.
// Los meses en corto. Viven aquí porque los escriben dos sitios —el nombre de
// un periodo cerrado y el eje de la gráfica de una clasificación— y dos copias
// acabarían discrepando.
window.MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

window.etiquetaDePeriodo = (periodo, frecuencia) => {
    if (!periodo || !periodo.inicio) return '';
    const meses = window.MESES_CORTOS;
    const d = periodo.inicio;

    switch (frecuencia) {
        case 'weekly':
            return `semana del ${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`;
        case 'biweekly':
            return `${d.getDate() <= 15 ? '1ª' : '2ª'} quincena de ${meses[d.getMonth()]} ${d.getFullYear()}`;
        case 'monthly':
            return `${meses[d.getMonth()]} ${d.getFullYear()}`;
        case 'quarterly':
            return `T${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`;
        case 'semiannual':
            return `${Math.floor(d.getMonth() / 6) + 1}er semestre ${d.getFullYear()}`;
        case 'yearly':
            return String(d.getFullYear());
        case 'biennial':
            return `${d.getFullYear()}-${d.getFullYear() + 1}`;
        default:
            return periodo.nombre || '';
    }
};

// `empleadoId`, el cuarto, es de quién se habla, y sólo lo miran las
// vacaciones: una encuesta cuyo periodo cayó entero dentro de las suyas no se
// le exige para certificar —la cubrió su relevo—. Sin él no cambia nada.
window.estadoCertificacion = (encuestas, respuestas, fecha, empleadoId) => {
    const E = window.ESTADOS_CERTIFICACION;
    // Una clasificación que no se certifica no tiene resumen que dar: se queda
    // sin encuestas y el estado sale vacío.
    const lista = (encuestas || []).filter(window.encuestaActiva)
        .filter(ev => window.clasificacionSeCertifica(ev.category))
        .filter(ev => empleadoId == null || !window.periodoRelevado(ev, empleadoId, fecha)
            || !!window.respuestaDelPeriodo(ev, respuestas, fecha));

    const resumen = {
        estado: E.VACIO,
        total: lista.length,
        contestadas: 0,
        certificadas: 0,
        observadas: 0,
        calificadas: 0,     // calificadas y por encima del umbral, sin certificar
        bajoUmbral: 0,      // calificadas pero no alcanzan para certificar
        sinCalificar: 0,
        sinContestar: 0,
        periodo: '',
        periodoFechas: null, // { inicio, fin } — lo que sella el acta
        certificables: []   // los ids de respuesta que un lote sí podría certificar
    };

    if (lista.length === 0) return resumen;

    const periodoRitmo = window.periodoDeEncuesta(window.encuestaQueMarcaElRitmo(lista), fecha);
    resumen.periodo = periodoRitmo.nombre;
    // El acta se sella con el año natural: una ventana que corre cada día daría
    // un acta distinta cada vez.
    const ritmo = window.encuestaQueMarcaElRitmo(lista);
    const delActa = ritmo.frequency === 'yearly' ? window.periodoVigente('yearly', fecha ? new Date(fecha) : new Date()) : periodoRitmo;
    resumen.periodoFechas = { inicio: delActa.inicio, fin: delActa.fin };

    lista.forEach(ev => {
        const resp = window.respuestaDelPeriodo(ev, respuestas, fecha);

        if (!resp) { resumen.sinContestar++; return; }
        resumen.contestadas++;

        const estado = resp.review_status;
        if (estado === 'Falsa' || estado === 'Mal Revisada') { resumen.observadas++; return; }
        if (estado === 'Certificada') { resumen.certificadas++; return; }
        if (estado !== 'Revisado') { resumen.sinCalificar++; return; }

        // Una respuesta sin ninguna pregunta calificada no sacó cero: es que
        // no había nada que puntuar, y `calcularScoreRespuesta` devuelve 0 en
        // los dos casos. Es lo que pasa con una encuesta hecha sólo de las que
        // dejan constancia —pasar lista, firmar de enterado, subir la foto del
        // día—, que se guarda ya 'Revisado' con `grades_json` vacío: sin este
        // freno se iría a `bajoUmbral` y esa clasificación no se certificaría
        // nunca sin apagarle el mínimo a mano. Sin puntaje no hay mínimo que
        // exigir, igual que cuando la encuesta lo trae apagado.
        const sinPuntaje = !window.tieneCalificaciones(resp);
        const puntaje = (!sinPuntaje && typeof window.calcularScoreRespuesta === 'function')
            ? window.calcularScoreRespuesta(resp) : 0;
        if (sinPuntaje || !window.exigeMinimo(ev) || puntaje >= window.UMBRAL_CERTIFICACION) {
            resumen.calificadas++;
            resumen.certificables.push(resp.id);
        } else {
            resumen.bajoUmbral++;
        }
    });

    // Nada contestado todavía: no hay nada que certificar ni que reprochar.
    if (resumen.contestadas === 0) { resumen.estado = E.VACIO; return resumen; }

    // Una anulada o mal revisada manda sobre todo lo demás: es lo que hay que
    // resolver antes de poder dar por buena la clasificación.
    if (resumen.observadas > 0) { resumen.estado = E.OBSERVACIONES; return resumen; }

    if (resumen.certificadas === resumen.total) { resumen.estado = E.CERTIFICADA; return resumen; }

    if (resumen.certificadas + resumen.calificadas === resumen.total) { resumen.estado = E.LISTA; return resumen; }

    resumen.estado = E.PROCESO;
    return resumen;
};

// Cómo se enseña ese estado. El texto es el mismo en el panel del usuario y en
// la lista del administrador, para que no se llamen distinto en cada pantalla.
window.insigniaCertificacion = (resumen) => {
    const E = window.ESTADOS_CERTIFICACION;
    if (!resumen || resumen.estado === E.VACIO) return null;

    if (resumen.estado === E.CERTIFICADA) {
        return { texto: `⭐ CERTIFICADA · ${resumen.periodo}`, color: '#1d4ed8', fondo: '#eff6ff', borde: '#3b82f6' };
    }
    if (resumen.estado === E.OBSERVACIONES) {
        const n = resumen.observadas;
        return { texto: `⚠️ ${n} ${n === 1 ? 'respuesta observada' : 'respuestas observadas'}`, color: '#7e22ce', fondo: '#faf5ff', borde: '#a855f7' };
    }
    if (resumen.estado === E.LISTA) {
        return { texto: `✅ Lista para certificar`, color: '#166534', fondo: '#dcfce7', borde: '#22c55e' };
    }

    // Si ya está todo revisado y aun así no se puede certificar, lo que falta
    // es el umbral y hay que decirlo: «3 de 3 revisadas» en un estado que no
    // es «lista» se lee como una contradicción.
    const revisadas = resumen.certificadas + resumen.calificadas + resumen.bajoUmbral;
    if (revisadas === resumen.total && resumen.bajoUmbral > 0) {
        const n = resumen.bajoUmbral;
        return { texto: `📉 ${n} por debajo de ${window.UMBRAL_CERTIFICACION}%`, color: '#b45309', fondo: '#fef3c7', borde: '#f59e0b' };
    }

    return { texto: `⏳ ${revisadas} de ${resumen.total} revisadas`, color: '#b45309', fondo: '#fef3c7', borde: '#f59e0b' };
};

// Qué le falta a una clasificación para poder certificarse, en trozos sueltos
// para que cada pantalla los junte como quiera. La insignia dice en qué estado
// está; esto dice qué hay que resolver, que es lo que el administrador
// necesita cuando busca a alguien y no aparece entre los listos.
window.faltaParaCertificar = (resumen) => {
    const E = window.ESTADOS_CERTIFICACION;
    if (!resumen) return [];
    if (resumen.total === 0) return ['no le toca ninguna encuesta de esta clasificación'];
    if (resumen.estado === E.CERTIFICADA) return [];

    const falta = [];
    // Lo observado va primero: es lo que hay que resolver antes que nada.
    if (resumen.observadas) {
        falta.push(resumen.observadas === 1
            ? '1 anulada o mal revisada'
            : `${resumen.observadas} anuladas o mal revisadas`);
    }
    if (resumen.sinContestar) falta.push(`${resumen.sinContestar} sin contestar`);
    if (resumen.sinCalificar) falta.push(`${resumen.sinCalificar} sin calificar`);
    if (resumen.bajoUmbral) falta.push(`${resumen.bajoUmbral} por debajo del ${window.UMBRAL_CERTIFICACION}%`);
    return falta;
};

// =========================================================
// --- QUIÉN PUEDE VER Y REPARTIR TODAS LAS REFACCIONES ---
// =========================================================
// El permiso no va por puesto sino por encargo extra: en «Configurar
// permisos» se marcan los encargos que autorizan, y los tiene quien los
// lleve en su ficha. La regla vive aquí porque la usan dos pantallas —el
// panel de refacciones y el mapa de activos—, que son documentos distintos
// y no comparten más JavaScript que este archivo.
window.CLAVE_ENCARGOS_REFACCIONES = 'encargos_refacciones';

// La columna es text[], pero se acepta también una cadena separada por comas
// por si algún registro se capturó a mano desde Supabase.
window.normalizarEncargos = (valor) => {
    if (!valor) return [];
    const lista = Array.isArray(valor) ? valor : String(valor).split(',');
    return lista.map(v => String(v).trim()).filter(v => v !== '');
};

window.encargosAutorizadosRefacciones = async () => {
    try {
        const { data } = await sb.from('system_config')
            .select('texto').eq('key', window.CLAVE_ENCARGOS_REFACCIONES);
        if (data && data.length > 0 && data[0].texto) {
            return JSON.parse(data[0].texto).map(r => String(r).toUpperCase().trim());
        }
    } catch (e) {
        console.error("Error al cargar los permisos de refacciones:", e);
    }
    return [];
};

// Los encargos del usuario no se leen de localStorage: la sesión se guarda al
// iniciar y dura hasta treinta días, así que un encargo asignado después no
// aparecería ahí. Hay que preguntárselos a la base.
window.encargosDelUsuarioEnLaBase = async () => {
    let sesion = null;
    try { sesion = JSON.parse(localStorage.getItem("usuarioLogueado")); } catch (e) {}
    if (!sesion || !sesion.id) return [];

    try {
        // La sesión guarda el id numérico o el de texto según su antigüedad, así
        // que se prueban los dos campos.
        const id = String(sesion.id).trim();
        const { data, error } = await sb.from('employees')
            .select('encargos').or(`id.eq.${id},employee_id.eq.${id}`);
        // Si la columna 'encargos' todavía no existe en la base, no hay permiso
        // que conceder; se avisa por consola y se sigue.
        if (error) throw error;
        return window.normalizarEncargos((data && data[0]) ? data[0].encargos : []);
    } catch (e) {
        console.error("No se pudieron leer los encargos del usuario:", e);
        return [];
    }
};

// Con encargos ya resueltos se pasan como argumento —el panel los tiene en su
// caché de empleados—; sin ellos, se preguntan a la base.
window.tienePermisoRefacciones = async (encargosDelUsuario) => {
    const autorizados = await window.encargosAutorizadosRefacciones();
    if (autorizados.length === 0) return false;

    const mios = encargosDelUsuario === undefined
        ? await window.encargosDelUsuarioEnLaBase()
        : window.normalizarEncargos(encargosDelUsuario);

    return mios.map(e => e.toUpperCase()).some(e => autorizados.includes(e));
};

// =========================================================
// --- LA FICHA DEL EMPLEADO, QUE SE EDITA DESDE DOS SITIOS ---
// =========================================================
// El panel de refacciones tuvo la primera pantalla de personal y el panel
// principal tiene ahora la suya («Gestionar información»). Son dos documentos
// distintos que no comparten más JavaScript que este archivo, así que lo que
// no puede discrepar de una pantalla a la otra vive aquí: cómo se consulta la
// tabla, cómo se leen sus columnas de lista y qué se barre al eliminar a
// alguien. Dos copias de esto último es lo que dejaría historial sin dueño.

// La columna encargos —y lineas_ids— las añade un script de sql/ que se corre a
// mano. Pedirle a PostgREST una columna que no existe no devuelve la fila sin
// ese campo: revienta la consulta entera. Se reintenta sin la columna de la que
// se queja, así la pantalla sigue en pie mientras el script no se haya corrido.
window.COLUMNAS_OPCIONALES_EMPLEADO = ['encargos', 'lineas_ids', 'cambio_de_asignacion'];

window.consultarEmpleados = async (columnas, ordenarPor) => {
    let cols = columnas.split(',').map(c => c.trim()).filter(c => c !== '');

    for (let intento = 0; intento <= window.COLUMNAS_OPCIONALES_EMPLEADO.length; intento++) {
        const q = sb.from('employees').select(cols.join(', '));
        const res = await (ordenarPor ? q.order(ordenarPor) : q);
        if (!res.error) return res;

        const mensaje = String(res.error.message || '');
        const culpable = cols.find(c =>
            window.COLUMNAS_OPCIONALES_EMPLEADO.includes(c) && mensaje.includes(c));
        if (!culpable) return res;

        cols = cols.filter(c => c !== culpable);
    }
    return { data: null, error: { message: 'No se pudo consultar la tabla de empleados.' } };
};

// lineas_ids es bigint[], pero se acepta una cadena separada por comas por si
// alguna fila se capturó a mano desde Supabase. Es el mismo criterio que
// `normalizarEncargos`, unas líneas más arriba.
window.normalizarIdsLineas = (valor) => {
    if (!valor) return [];
    const lista = Array.isArray(valor) ? valor : String(valor).replace(/[{}]/g, '').split(',');
    return lista.map(v => String(v).trim()).filter(v => v !== '');
};

// --- ELIMINAR UN EMPLEADO Y SU HISTORIAL ---------------------------------
// Eliminar borra la ficha y **todo lo que esa persona dejó hecho**: sus firmas
// de incidentes, sus respuestas de encuestas, sus objetivos, sus hallazgos, sus
// encuestas programadas, sus solicitudes de refacciones y sus actas de
// certificación. No hay vuelta atrás y no hay papelera. Quien quiera conservar
// el historial da de baja —desmarcar «Activo»—, que es el camino normal.
//
// La base no lo hace sola: esas tablas guardan a la persona por su número
// —unas veces el `id` numérico de la fila y otras el `employee_id` de texto,
// según la antigüedad del registro— y ninguna de esas columnas es llave
// foránea, así que borrar la ficha no borra en cascada ni se queja: dejaba el
// registro apuntando a alguien que ya no existe, y un alta futura con ese mismo
// número lo heredaba.
//
// Se distingue lo suyo de lo ajeno, que no es lo mismo:
//   · `suyas`     — columnas que dicen que la fila ES suya (la solicitud que
//                   pidió, la encuesta que contestó). La fila entera se borra.
//   · `menciones` — columnas donde aparece dentro de la fila de otro (la
//                   solicitud que atendió, el hallazgo que le asignaron, el
//                   acta que firmó, sus subordinados). Ahí sólo se le desliga,
//                   poniendo la columna a null: borrar esa fila destruiría el
//                   registro de un tercero, que no es lo que se pidió.
//
// Toda tabla nueva que guarde a una persona por su número se añade a esta
// lista, o su historial sobrevivirá al borrado sin dueño que lo reclame.
//
// Las escrituras piden de vuelta una columna para contar las filas, y es `id`
// salvo que la tabla diga otra en `llave`: las de llave compuesta
// (encuesta + empleado) no tienen `id`, y pedírselo no devuelve cero filas sino
// un error que deshace el borrado entero.
window.RASTROS_DEL_EMPLEADO = [
    { tabla: 'refacciones',           suyas: ['solicitante_id'], menciones: ['atendido_por_id', 'asignado_por_id'], que: 'solicitudes de refacciones' },
    { tabla: 'incident_signatures',   suyas: ['employee_id'],                                que: 'firmas de incidentes' },
    // `reviewed_by` va en `menciones` y no en `suyas`: la respuesta es de quien
    // la contestó, así que borrar la ficha del revisor no puede llevarse por
    // delante el trabajo de un tercero —sólo se le desliga la firma—.
    { tabla: 'evaluation_responses',  suyas: ['employee_id'], menciones: ['reviewed_by'], que: 'respuestas de encuestas' },
    // Lo que contestó a «¿te aplica esta encuesta?». Es suyo y de nadie más, así
    // que la fila entera se va con la ficha; si no, un alta futura con ese mismo
    // número heredaría un «no me aplica» que nunca dijo.
    { tabla: 'evaluaciones_aplica',   suyas: ['employee_id'], llave: 'evaluation_id',        que: 'respuestas de «¿te aplica?»' },
    // El curso que dijo no haber tomado es suyo; el que programó como jefe de
    // otro sólo se le desliga, que sigue siendo el curso de ese otro.
    { tabla: 'cursos_previos',        suyas: ['employee_id'], menciones: ['programado_por'], llave: 'evaluation_id', que: 'cursos previos por programar' },
    { tabla: 'riesgos',               suyas: ['supervisor_id'], menciones: ['detectado_por', 'revisado_por'], que: 'evaluación de riesgos' },
    { tabla: 'mejoras_5s',            suyas: ['employee_id'], menciones: ['responsable_id'], que: 'mejoras de 5S' },
    { tabla: 'estandares_5s',         suyas: ['employee_id'],                                que: 'estándares de 5S' },
    { tabla: 'estandares_5s_personas', suyas: ['employee_id'], llave: 'estandar_id',         que: 'firmas de estándares de 5S' },
    { tabla: 'lideres_desarrollo',    suyas: ['supervisor_id', 'empleado_id'], llave: 'supervisor_id', que: 'desarrollo de líderes' },
    { tabla: 'lideres_grupo',         suyas: ['supervisor_id'], llave: 'supervisor_id',      que: 'ranking de líderes' },
    { tabla: 'despliegue_horizontal', suyas: ['employee_id'], llave: 'evaluation_id',        que: 'despliegues de incidentes' },
    // Sus vacaciones son suyas; las de otro en las que era el relevo sólo se
    // desligan, que siguen siendo las vacaciones de ese otro.
    { tabla: 'vacaciones',            suyas: ['employee_id'], menciones: ['relevo_id'],      que: 'vacaciones' },
    // Las respuestas que un relevo contestó cubriéndolo. Son del relevo, así
    // que sólo se les quita a quién cubrían. Va en su propia fila y no con la
    // de arriba: sin `sql/vacaciones.sql` esta columna no existe, y juntas
    // tumbaría también el conteo de sus respuestas.
    { tabla: 'evaluation_responses',  menciones: ['relevo_de'],                              que: 'respuestas de su relevo', desligadoEs: 'dejarán de decir a quién cubrían' },
    // Ser encargado de seguimiento de un departamento se va con su ficha: el
    // departamento se queda sin encargado.
    { tabla: 'encargados_seguimiento', suyas: ['employee_id'], llave: 'departamento',        que: 'departamentos a su seguimiento' },
    { tabla: 'scheduled_evaluations', suyas: ['employee_id'],                                que: 'encuestas programadas' },
    { tabla: 'objectives',            suyas: ['employee_id'],                                que: 'objetivos' },
    { tabla: 'hallazgos',             suyas: ['employee_id'], menciones: ['assigned_to'],    que: 'hallazgos' },
    // Las dos columnas de las actas sí son llaves foráneas contra employees(id),
    // así que aquí sólo vale el id numérico: el employee_id de texto es otro
    // número y podría casar con la fila de otra persona. `employee_id` lleva
    // además ON DELETE CASCADE, de modo que la base ya borraría el acta sola; se
    // barre igual para no depender de que el script se haya corrido con esa
    // cláusula. `certificado_por` no la lleva, y es lo que hace que la base se
    // niegue a borrar la ficha de quien haya certificado algo.
    { tabla: 'certificaciones_clasificacion', suyas: ['employee_id'], menciones: ['certificado_por'], soloIdNumerico: true, que: 'actas de certificación' },
    // La cadena de mando: supervisor_id guarda el employee_id de texto. No hay
    // nada que borrar, sólo subordinados que desligar.
    { tabla: 'employees',             menciones: ['supervisor_id'],                          que: 'subordinados a su cargo', desligadoEs: 'se quedarán sin supervisor' }
];

// Los identificadores con los que se le puede haber guardado. Las columnas que
// son llave foránea contra employees(id) sólo admiten el numérico.
window.idsDelEmpleado = (emp, soloIdNumerico) => {
    const ids = [];
    const fuentes = soloIdNumerico ? [emp.id] : [emp.id, emp.employee_id];
    fuentes.forEach(v => {
        const t = String(v == null ? '' : v).trim();
        if (t && !ids.includes(t)) ids.push(t);
    });
    return ids;
};

// Un `or` de PostgREST con las columnas que interesen. Una sola consulta por
// tabla, así que la solicitud que alguien se atendió a sí mismo no se cuenta
// dos veces.
window.filtroDeRastro = (columnas, ids) => {
    const lista = '(' + ids.map(v => '"' + String(v).replace(/"/g, '') + '"').join(',') + ')';
    return columnas.map(c => c + '.in.' + lista).join(',');
};

// Cuántas filas hay. Se pide `head` con `count`, así que no viaja ninguna fila:
// sólo el número. Una tabla que no exista todavía —o una columna que le falte—
// no puede tumbar el aviso: devuelve null y el resumen dice que no se pudo
// comprobar, que es distinto de decir que no hay nada.
window.contarRastroEmpleado = async (tabla, columnas, ids, llave) => {
    try {
        const { count, error } = await sb.from(tabla)
            .select(llave || 'id', { count: 'exact', head: true })
            .or(window.filtroDeRastro(columnas, ids));
        if (error) throw error;
        return typeof count === 'number' ? count : null;
    } catch (e) {
        console.warn('No se pudo contar el historial en ' + tabla + ':', e);
        return null;
    }
};

// Lo que se va a borrar y lo que se va a desligar, tabla por tabla, para
// enseñarlo antes de preguntar. Se consulta todo a la vez.
window.resumenHistorialEmpleado = async (emp) => {
    const tareas = [];
    window.RASTROS_DEL_EMPLEADO.forEach(r => {
        const ids = window.idsDelEmpleado(emp, r.soloIdNumerico);
        if (r.suyas) tareas.push({ rastro: r, tipo: 'suyas', ids, columnas: r.suyas });
        if (r.menciones) tareas.push({ rastro: r, tipo: 'menciones', ids, columnas: r.menciones });
    });
    const cuentas = await Promise.all(tareas.map(t =>
        window.contarRastroEmpleado(t.rastro.tabla, t.columnas, t.ids, t.rastro.llave)));
    return tareas.map((t, i) => ({ ...t, cuantos: cuentas[i] }));
};

// El borrado entero: el aviso de lo que se lleva por delante, las dos
// confirmaciones, la ficha, el barrido y el resumen final. Devuelve `true` sólo
// si la ficha dejó de existir, que es cuando quien llama tiene que recargar sus
// listas; `false` si se canceló o si la base se plantó.
//
// `avisar(texto)` es cómo cada pantalla cuenta en qué va —el subtítulo de su
// encabezado— y puede no venir.
window.eliminarEmpleadoConHistorial = async (emp, avisar) => {
    const decir = (t) => { if (typeof avisar === 'function') avisar(t || ''); };
    if (!emp || !emp.id) return false;

    // Nadie borra su propia ficha: la sesión de este navegador dura treinta días
    // y seguiría abierta apuntando a un empleado que ya no existe, con todo lo
    // que decide por su número —permisos incluidos— sin nada detrás.
    let userLog = null;
    try { userLog = JSON.parse(localStorage.getItem('usuarioLogueado')); } catch (e) { userLog = null; }
    if (userLog && window.idsDelEmpleado(emp).includes(String(userLog.id).trim())) {
        alert("No puedes eliminar tu propia ficha. Pídeselo a otro administrador.");
        return false;
    }

    decir('Revisando su historial…');
    let tareas;
    try {
        tareas = await window.resumenHistorialEmpleado(emp);
    } catch (e) {
        console.error("Error al revisar el historial del empleado:", e);
        tareas = null;
    } finally {
        decir('');
    }

    const conAlgo = (t) => t.cuantos === null || t.cuantos > 0;
    const aBorrar = (tareas || []).filter(t => t.tipo === 'suyas' && conAlgo(t));
    const aDesligar = (tareas || []).filter(t => t.tipo === 'menciones' && conAlgo(t));
    const cuantosTexto = (t) => (t.cuantos === null ? 'no se pudo comprobar' : t.cuantos);

    let aviso = `⚠️ Vas a ELIMINAR de forma permanente a ${emp.name}`;
    aviso += emp.employee_id ? ` (#${emp.employee_id}).` : '.';
    aviso += "\n\nSe borra su ficha y también su historial. No se puede deshacer.";
    aviso += "\n\nSi lo que quieres es que deje de aparecer conservando su historial, cierra esto y desmarca la casilla «Activo».";

    if (tareas === null) {
        aviso += "\n\nNo se pudo revisar su historial, así que no se sabe cuánto se va a borrar.";
    } else if (aBorrar.length) {
        aviso += "\n\nSe borrará:";
        aBorrar.forEach(t => { aviso += "\n· " + t.rastro.que + ": " + cuantosTexto(t); });
    } else {
        aviso += "\n\nNo se le encontró historial: sólo se borra la ficha.";
    }

    if (aDesligar.length) {
        aviso += "\n\nY se le desligará de lo que es de otros, que no se borra:";
        aDesligar.forEach(t => {
            aviso += "\n· " + t.rastro.que + ": " + cuantosTexto(t) +
                (t.rastro.desligadoEs ? ' (' + t.rastro.desligadoEs + ')' : '');
        });
    }

    aviso += "\n\n¿Eliminar a esta persona y todo su historial?";
    if (!confirm(aviso)) return false;

    // Segunda pregunta sólo cuando hay algo que perder: al alta duplicada, que
    // es el caso normal, no se le pide dos veces.
    if (tareas === null || aBorrar.length) {
        if (!confirm(`Confirma otra vez: se borra a ${emp.name} y todo lo que dejó registrado. No hay copia.`)) return false;
    }

    decir('Eliminando…');

    const fallos = [];
    const borrado = [];
    const desligado = [];

    // Cada escritura encadena .select() por lo de siempre: PostgREST responde
    // con éxito a un delete o un update que las políticas de RLS rechazan y sólo
    // el conteo de filas delata que no se hizo nada. Las políticas van por
    // operación, así que una tabla puede dejar actualizar —la baja funciona— y
    // no dejar borrar.
    const barrer = async (t) => {
        const filtro = window.filtroDeRastro(t.columnas, t.ids);
        const llave = t.rastro.llave || 'id';
        if (t.tipo === 'suyas') {
            const { data, error } = await sb.from(t.rastro.tabla)
                .delete().or(filtro).select(llave);
            if (error) throw error;
            if ((data || []).length) borrado.push(t.rastro.que + ': ' + (data || []).length);
            return (data || []).length;
        }
        // Desligar es una columna a la vez: el update pone a null la que toque y
        // el `or` no sabe de cuál de las dos vino cada fila.
        let tocadas = 0;
        for (const col of t.columnas) {
            const parche = {}; parche[col] = null;
            const { data, error } = await sb.from(t.rastro.tabla)
                .update(parche).in(col, t.ids).select(llave);
            if (error) throw error;
            tocadas += (data || []).length;
        }
        if (tocadas) desligado.push(t.rastro.que + ': ' + tocadas);
        return tocadas;
    };

    // Desligarlo de lo ajeno. Es lo único que hay que hacer antes de borrar la
    // ficha, y sólo cuando la base se queja: `certificado_por` es llave foránea
    // contra employees(id) y sin ponerla a null se niega a borrar a quien haya
    // certificado algo.
    let yaDesligado = false;
    const desligarDeLoAjeno = async () => {
        if (yaDesligado) return;
        yaDesligado = true;
        for (const t of (tareas || []).filter(t => t.tipo === 'menciones' && t.cuantos !== 0)) {
            try { await barrer(t); }
            catch (e) {
                console.error('No se pudo desligar en ' + t.rastro.tabla + ':', e);
                fallos.push('no se pudo desligar de ' + t.rastro.que);
            }
        }
    };

    try {
        // El orden lo manda lo que no tiene vuelta atrás: la ficha se borra
        // ANTES que el historial. Si la base rechaza el borrado —una política de
        // RLS sin DELETE, por ejemplo— no se ha perdido nada todavía; al revés,
        // el historial se habría barrido para dejar la ficha en pie.
        let { data: filas, error } = await sb.from('employees')
            .delete().eq('id', emp.id).select('id');

        // La única razón conocida para que la base se plante es la llave foránea
        // de las actas. Se desliga y se reintenta una vez; si vuelve a fallar, se
        // sale sin haber tocado su historial.
        if (error && (error.code === '23503' || String(error.message || '').includes('foreign key'))) {
            decir('Desligándolo de lo ajeno…');
            await desligarDeLoAjeno();
            decir('Eliminando…');
            ({ data: filas, error } = await sb.from('employees')
                .delete().eq('id', emp.id).select('id'));
        }

        if (error) throw error;
        if (!filas || filas.length === 0) {
            throw new Error("La base no borró la ficha: no se eliminó ninguna fila. Revisa que la tabla employees tenga política de DELETE (RLS).");
        }

        // De aquí en adelante la ficha ya no existe: lo que falle se queda
        // huérfano y hay que decirlo, porque no habrá otra ficha desde la que
        // reintentarlo.
        decir('Borrando su historial…');
        await desligarDeLoAjeno();
        for (const t of (tareas || []).filter(t => t.tipo === 'suyas' && t.cuantos !== 0)) {
            try { await barrer(t); }
            catch (e) {
                console.error('No se pudo borrar el historial en ' + t.rastro.tabla + ':', e);
                fallos.push('no se pudieron borrar sus ' + t.rastro.que);
            }
        }

        let hecho = `🗑️ Se eliminó a ${emp.name}.`;
        if (borrado.length) hecho += "\n\nHistorial borrado:\n· " + borrado.join("\n· ");
        if (desligado.length) hecho += "\n\nDesligado de lo ajeno:\n· " + desligado.join("\n· ");
        if (fallos.length) {
            hecho += "\n\n⚠️ Quedó pendiente, y ya no hay ficha desde la que reintentarlo:\n· " +
                fallos.join("\n· ") + "\n\nHay que limpiarlo desde el editor SQL de Supabase.";
        }
        alert(hecho);
        return true;
    } catch (e) {
        console.error("Error al eliminar empleado:", e);
        let mensaje;
        // 23503 es la violación de una llave foránea: alguna tabla lo tiene
        // declarado y la base se niega a dejar el registro huérfano. Ahí la baja
        // es la única salida sin tocar la base.
        if (e && (e.code === '23503' || String(e.message || '').includes('foreign key'))) {
            mensaje = "No se puede eliminar: hay registros en la base que dependen de esta ficha y no se pudieron desligar. Dale de baja desmarcando la casilla «Activo» para conservar su historial.";
        } else {
            mensaje = "No se pudo eliminar el empleado: " + (e.message || JSON.stringify(e));
        }
        // La ficha sigue en pie y su historial intacto —se borra después, y nunca
        // se llegó ahí—. Lo único que pudo cambiar es el intento de desligarlo de
        // lo ajeno, y eso se dice.
        if (desligado.length) {
            mensaje += "\n\nSí se le desligó de: " + desligado.join(', ') + ".";
        }
        alert(mensaje);
        return false;
    } finally {
        decir('');
    }
};

// --- ESTADO DE LA APLICACIÓN ---
window.modoAdminActivo = false;
window.mostrandoPendientes = false;

// --- CACHÉS DE DATOS ---
window.todosLosEmpleadosData = [];
window.empleadosLoginCache = [];

// --- MAPAS DE AYUDA (Relación ID -> Nombre/Depto) ---
window.employeeNameMap = {};
window.employeeDeptMap = {};
window.employeeSupMap = {};

// --- VARIABLES PARA ARCHIVOS TEMPORALES ---
window.filesToUpload = [];

// --- VARIABLES PARA ESTADÍSTICAS ---
window.statsTree = null;
window.totalFirmasGlobal = 0;
window.totalNecesariasGlobal = 0;

// --- VARIABLES PARA EVALUACIONES ---
window.preguntasTemp = [];
window.evalIdRespondiendo = null;
window.evalTituloRespondiendo = "";
window.gradesTemp = {};
window.gradingResponseId = null;
window.preguntasCacheActual = [];
window.idEditandoEval = null;

console.log("✅ Configuración cargada. Esperando sincronización global...");

// =========================================================
// --- MONITOR DE EGRESS ---
// =========================================================
// Cuánto se lleva bajado de Supabase en esta pantalla, en la píldora de la
// esquina de abajo. **Se enciende manteniendo pulsado «Cerrar Sesión» tres
// segundos**, y con eso lo puede encender cualquiera.
//
// Lo veía sólo el administrador —un `setInterval` de medio segundo miraba
// `modoAdminActivo`—, y eso es al revés de lo que hace falta: el dato que
// interesa es cuánto gasta **un teléfono cualquiera en campo**, y ésos no
// entran nunca en modo administrador. Con el modo encendido, además, salía
// siempre, que es una píldora flotando sobre el panel todo el rato para
// alguien que estaba administrando otra cosa.
//
// **Y es un conmutador**: volver a mantenerlo pulsado lo apaga, que si no no
// habría manera de quitarlo. **Recargar también lo apaga**: es una herramienta
// de medir y no un ajuste, así que lo que vale por defecto es apagada y no hay
// que acordarse de quitarla.
//
// El gesto vive aquí y no en `2a-core-nav.js` porque de aquí es la píldora, y
// porque los tres documentos cargan este archivo: en los otros dos no hay
// botón de cerrar sesión y el enganche simplemente no encuentra a nadie.
(function() {
    // 1. Crear el elemento visual estilo "Píldora" (Oculto por defecto)
    const egressDiv = document.createElement('div');
    egressDiv.id = 'egress-monitor';
    egressDiv.style.cssText = `
        position: fixed;
        bottom: 12px;
        right: 12px;
        background: rgba(30, 41, 59, 0.6); /* Slate oscuro */
        color: rgba(255, 255, 255, 0.9);
        font-size: 10px;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        padding: 4px 10px;
        border-radius: 20px;
        z-index: 99999;
        pointer-events: none;
        backdrop-filter: blur(4px);
        border: 1px solid rgba(255, 255, 255, 0.1);
        transition: opacity 0.3s ease;
        box-shadow: 0 2px 5px rgba(0,0,0,0.1);
        white-space: nowrap;
        display: none; /* Importante: Oculto al inicio */
    `;
    egressDiv.innerHTML = "Data: 0 KB";
    document.body.appendChild(egressDiv);

    let totalBytes = 0;

    // ----------------------------------------------------------------
    // LO QUE SE BAJA SE APUNTA, LO VEA ALGUIEN O NO
    // ----------------------------------------------------------------
    // La píldora dice lo de **esta pantalla** y se apaga al recargar, así que
    // por sí sola no contesta la pregunta que importa: si la aplicación entera
    // va a pasarse de los 5 GB del mes. Eso es la suma de lo que bajan todos
    // los teléfonos, y cada uno sólo sabe lo suyo.
    //
    // Por eso lo bajado se apunta **siempre** —la píldora es sólo el cristal
    // por el que se mira— y se le manda a la base cada tanto: una fila por
    // aparato y día (`sumar_consumo`, en `sql/consumo-datos.sql`), que es lo
    // que la pantalla de «Consumo» suma para dibujar el ciclo.
    //
    // **Reportar no puede costar lo que se está midiendo**: va una llamada por
    // minuto como mucho, sólo si hay algo que contar, y lo que devuelve son
    // unos bytes. Se cuenta también esa llamada, que tráfico es.
    const MINIMO_REPORTE = 100 * 1024;      // por debajo no vale la llamada
    const CADA_CUANTO = 60 * 1000;

    // Lo bajado y todavía sin reportar, **por día**: `{ '2026-09-21': 12345 }`.
    // Vive en `localStorage` porque el teléfono está en el campo y sin señal —o
    // se cierra la aplicación— antes de poder mandarlo, y eso no se puede
    // perder: al volver a abrirla se reintenta.
    //
    // **El almacén es la verdad y en memoria sólo va lo que falta por sumarle.**
    // Teniendo el mapa entero en memoria y escribiéndolo tal cual, dos pantallas
    // de la aplicación abiertas a la vez —son tres documentos distintos, y
    // saltar de una a otra es cargar otro— se pisaban la una a la otra: la
    // última en escribir se llevaba por delante lo que la otra llevaba apuntado.
    // Por eso **toda escritura relee, suma y vuelve a escribir**, y así lo
    // único que puede perderse es lo que caiga dentro de esa vuelta.
    const LLAVE_PENDIENTE = 'consumoPendiente';
    const DIAS_QUE_SE_GUARDAN = 7;          // lo más viejo que se reintenta

    const leerPendiente = () => {
        let m = null;
        try { m = JSON.parse(localStorage.getItem(LLAVE_PENDIENTE) || '{}'); } catch (e) { m = null; }
        if (!m || typeof m !== 'object' || Array.isArray(m)) m = {};
        // Nada que no sea un día de verdad con un número de verdad, y sólo lo
        // de la última semana: sin esta poda, un navegador que no pueda
        // reportar —porque el script no está corrido— se llevaría un mapa que
        // crece para siempre.
        //
        // **Y el día se comprueba, no se le mira la forma.** `2026-13-45` la
        // tiene y no existe: la base rechaza esa fecha, el envío se planta ahí
        // y **el bucle se para en ella cada vez**, así que una sola llave
        // estropeada —de un almacén corrupto, que es lo único que puede
        // escribirla— dejaría a ese teléfono sin reportar nunca más. Se arma la
        // fecha y se comprueba que vuelva a decir lo mismo.
        const limite = window.diaLocal(new Date(Date.now() - DIAS_QUE_SE_GUARDAN * 86400000));
        const manana = window.diaLocal(new Date(Date.now() + 86400000));
        const limpio = {};
        Object.keys(m).forEach(d => {
            const n = Number(m[d]);
            if (!isFinite(n) || n <= 0 || d < limite || d > manana) return;
            const f = window.fechaDeRegistro(d);
            if (!f || window.diaLocal(f) !== d) return;
            limpio[d] = n;
        });
        return limpio;
    };

    const escribirPendiente = (m) => {
        try { localStorage.setItem(LLAVE_PENDIENTE, JSON.stringify(m)); } catch (e) { /* sin almacén */ }
    };

    // Lo apuntado desde la última escritura. Escribir en `localStorage` en cada
    // respuesta que llega sería escribir decenas de veces por pantalla, así que
    // se junta y se vuelca dentro de un momento; al irse la página se vuelca a
    // secas, que ahí no hay momento que esperar.
    let sinVolcar = {};
    let relojVolcar = null;

    const volcar = () => {
        if (relojVolcar) { clearTimeout(relojVolcar); relojVolcar = null; }
        const m = leerPendiente();
        Object.keys(sinVolcar).forEach(d => { m[d] = (Number(m[d]) || 0) + sinVolcar[d]; });
        sinVolcar = {};
        escribirPendiente(m);
        return m;
    };

    const volcarLuego = () => {
        if (relojVolcar) return;
        relojVolcar = setTimeout(() => { relojVolcar = null; volcar(); }, 5000);
    };

    // **Sin la función en la base no se insiste.** PostgREST contesta a una
    // rpc que no existe con su propio código, y ahí el script no está corrido:
    // seguir llamando cada minuto sería gastar justo lo que se viene a medir.
    // Se apunta lo bajado igual, que el día que se corra se manda entero.
    let sinFuncion = false;
    let ultimoEnvio = 0;
    let enviando = null;

    window.reportarConsumo = (forzado) => {
        if (enviando) return enviando;
        if (sinFuncion) return Promise.resolve(false);
        const ahora = Date.now();
        if (!forzado && ahora - ultimoEnvio < CADA_CUANTO) return Promise.resolve(false);

        const pendiente = volcar();
        const hoy = window.diaLocal(new Date());
        // Un día ya cerrado se manda aunque sea poco: no va a crecer más.
        const dias = Object.keys(pendiente)
            .filter(d => forzado || d < hoy || pendiente[d] >= MINIMO_REPORTE);
        if (dias.length === 0) return Promise.resolve(false);

        ultimoEnvio = ahora;
        enviando = (async () => {
            for (const dia of dias) {
                // Se descuenta del almacén **antes** de mandarlo y se devuelve
                // si falla: al revés, lo que se apuntara mientras la petición va
                // de camino se borraría con ella al confirmarla.
                const m = volcar();
                const bytes = Math.round(Number(m[dia]) || 0);
                if (!(bytes > 0)) continue;
                delete m[dia];
                escribirPendiente(m);
                try {
                    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/sumar_consumo`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'apikey': SUPABASE_KEY,
                            'Authorization': `Bearer ${SUPABASE_KEY}`
                        },
                        // Lo que hace que el último envío salga aunque la página
                        // se esté yendo: sin esto el navegador cancela la
                        // petición al descargar el documento y lo de la última
                        // sesión no llega nunca.
                        keepalive: true,
                        body: JSON.stringify({ p_dispositivo: window.idDeDispositivo(), p_dia: dia, p_bytes: bytes })
                    });
                    if (!r.ok) {
                        const texto = await r.text().catch(() => '');
                        if (r.status === 404 || /PGRST202|could not find/i.test(texto)) sinFuncion = true;
                        throw new Error(texto || `HTTP ${r.status}`);
                    }
                } catch (e) {
                    sinVolcar[dia] = (sinVolcar[dia] || 0) + bytes;
                    volcar();
                    break;   // sin red, los demás días esperan a la próxima
                }
            }
            enviando = null;
            return true;
        })();
        return enviando;
    };

    // Lo que llega, venga de `fetch` o de una imagen. Lo apunta en el día de
    // **hoy**: lo que se estuviera bajando al cruzar la medianoche cuenta en el
    // día en que se terminó de bajar, que es lo más cerca que se puede estar.
    const anotar = (bytes) => {
        const n = Number(bytes);
        if (!isFinite(n) || n <= 0) return;
        totalBytes += n;
        const dia = window.diaLocal(new Date());
        sinVolcar[dia] = (sinVolcar[dia] || 0) + n;
        volcarLuego();
        updateText();
        window.reportarConsumo();
    };

    // Lo que lleva bajado esta pantalla, que es lo que dice la píldora.
    window.datosDeLaPantalla = () => totalBytes;

    // **Al irse la página se manda lo que quede**, que es cuando de verdad se
    // cierra la cuenta de una sesión: una aplicación instalada puede pasarse
    // horas abierta y el minuto del temporizador no llega a saltar con algo
    // dentro. Van los dos avisos porque ninguno se dispara siempre: en iOS lo
    // normal es que la aplicación se *esconda* y no que se descargue.
    const alIrse = () => { volcar(); window.reportarConsumo(true); };
    window.addEventListener('pagehide', alIrse);
    document.addEventListener('visibilitychange', () => { if (document.hidden) alIrse(); });
    // Y lo que quedó de la vez anterior se manda al arrancar, sin esperar al
    // primer minuto: puede ser de un día que ya cerró.
    setTimeout(() => window.reportarConsumo(true), 4000);

    // Función para actualizar el texto
    const updateText = () => {
        const mb = totalBytes / (1024 * 1024);
        const kb = totalBytes / 1024;
        
        let bgColor = "rgba(30, 41, 59, 0.6)";

        // Alertas de color
        if (mb >= 50) bgColor = "rgba(225, 29, 72, 0.7)"; // Rojo
        else if (mb >= 10) bgColor = "rgba(245, 158, 11, 0.7)"; // Naranja

        if (mb >= 1) {
            egressDiv.innerText = `Data: ${mb.toFixed(2)} MB`;
        } else {
            egressDiv.innerText = `Data: ${Math.round(kb)} KB`;
        }
        egressDiv.style.background = bgColor;
    };

    // 2. Visibilidad: se apaga sola al recargar, y el gesto que la cambia.
    //
    // La marca es una variable y nada más: **recargar la apaga**. Es una
    // herramienta de medir y no un ajuste, así que lo que tiene que valer por
    // defecto es apagada; dejándola en `sessionStorage` se quedaba encendida
    // el resto de la pestaña y había que acordarse de apagarla. La
    // contrapartida es que ya no viaja a refacciones ni al mapa —el gesto
    // vive donde está el botón, o sea sólo en el panel—, que es un salto de
    // pantalla y no una recarga.
    const SEGUNDOS = 3;

    let visible = false;

    window.monitorDeDatosEncendido = () => visible;
    window.alternarMonitorDeDatos = () => {
        visible = !visible;
        egressDiv.style.display = visible ? 'block' : 'none';
        if (visible) updateText();
        // Lo único que puede decir que el gesto llegó en un teléfono, que ahí
        // no hay puntero que cambie de forma. Donde no exista, no pasa nada.
        try { if (navigator.vibrate) navigator.vibrate(visible ? [25, 60, 25] : 25); } catch (e) {}
        return visible;
    };

    // --- El gesto: tres segundos sobre «Cerrar Sesión» ---
    //
    // Dos cosas que hay que mantener:
    //
    // - **La pulsación larga se come su click.** Si no, encender el monitor
    //   cerraría además la sesión, que es lo contrario de lo que se vino a
    //   hacer. Son dos frenos y hacen falta los dos: el `preventDefault` del
    //   `touchend` —que en un teléfono impide que iOS sintetice el click— y,
    //   para el ratón, tragarlo en la fase de captura y **desde `document`**:
    //   un oyente de captura sobre el propio botón no le gana a su `onclick`
    //   —en el destino corren en el orden en que se registraron—, mientras
    //   que `stopPropagation` desde `document` impide que el evento llegue
    //   siquiera al botón.
    // - **Y la marca caduca a los 400 ms contados desde que se suelta**, no
    //   desde que salta el gesto. Es lo mismo que hace la del arrastre de las
    //   hojas —dejándola puesta hasta el siguiente click, una pulsación larga
    //   que acabó con el dedo fuera del botón se comería el toque de después,
    //   que puede llegar mucho más tarde y ser el cierre de sesión de
    //   verdad—, pero el plazo **empieza al levantar el dedo**: contándolo
    //   desde el gesto, quien mantiene cinco segundos lo tenía ya caducado al
    //   soltar y el click le cerraba la sesión. El click que sigue al gesto
    //   llega en el mismo suspiro, así que 400 ms le sobran.
    // - **Soltar antes de tiempo deja el botón intacto**: el temporizador se
    //   cancela y el click cierra la sesión como siempre.
    const btnSalir = document.getElementById('btn-logout');
    if (btnSalir) {
        let reloj = null;
        let caducidad = null;
        let tragarClick = false;

        const soltar = (ev) => {
            if (reloj) { clearTimeout(reloj); reloj = null; }
            if (!tragarClick) return;
            if (caducidad) clearTimeout(caducidad);
            caducidad = setTimeout(() => { tragarClick = false; caducidad = null; }, 400);
            if (ev && ev.type === 'touchend' && ev.cancelable) ev.preventDefault();
        };
        const agarrar = () => {
            if (reloj) { clearTimeout(reloj); reloj = null; }
            reloj = setTimeout(() => {
                reloj = null;
                tragarClick = true;
                window.alternarMonitorDeDatos();
            }, SEGUNDOS * 1000);
        };

        document.addEventListener('click', (ev) => {
            if (!tragarClick || !btnSalir.contains(ev.target)) return;
            tragarClick = false;
            ev.stopPropagation();
            ev.preventDefault();
        }, true);

        // Toque y ratón: lo primero es el teléfono y lo segundo, poder
        // probarlo en un escritorio. El toque es pasivo a propósito —aquí no
        // se cancela ningún desplazamiento—, y desplazar el dedo cancela la
        // cuenta, que entonces el gesto era otro.
        btnSalir.addEventListener('touchstart', agarrar, { passive: true });
        btnSalir.addEventListener('touchend', soltar);
        btnSalir.addEventListener('touchcancel', soltar);
        btnSalir.addEventListener('touchmove', soltar, { passive: true });
        btnSalir.addEventListener('mousedown', agarrar);
        btnSalir.addEventListener('mouseup', soltar);
        btnSalir.addEventListener('mouseleave', soltar);
        // Manteniendo pulsado, iOS y el escritorio ofrecen su propio menú
        // encima; sin esto el gesto acaba en «Copiar» en vez de en la píldora.
        btnSalir.addEventListener('contextmenu', (ev) => ev.preventDefault());
        btnSalir.style.webkitTouchCallout = 'none';
        btnSalir.style.webkitUserSelect = 'none';
        btnSalir.style.userSelect = 'none';
    }

    // ----------------------------------------------------------------
    // CUÁNTO PESÓ DE VERDAD UNA RESPUESTA
    // ----------------------------------------------------------------
    // **Supabase cobra los bytes que van por el cable, y eso no es el tamaño
    // del JSON.** PostgREST responde comprimido, así que `blob.size` —que es el
    // cuerpo ya descomprimido, que es lo que esto contaba— infla la cifra
    // muchísimo: medido con una respuesta de doscientas filas de
    // `evaluation_responses`, **45.981 bytes de blob contra 1.705 por el
    // cable**, veintisiete veces más. Sobre eso se estaba dibujando el mes.
    //
    // Lo que sí mide el cable, con sus cabeceras incluidas, es el
    // `transferSize` de la entrada de rendimiento, **pero sólo si el servidor
    // manda `Timing-Allow-Origin`**: sin esa cabecera vale cero entre orígenes
    // distintos, y entonces esta medida no ve nada. Comprobado con las cuatro
    // combinaciones:
    //
    //                                   content-length  transfer  blob
    //     sin TAO, comprimido                     null         0  45981
    //     con TAO, comprimido                     null      1705  45981
    //     sin TAO, comprimido + Content-Length    1405         0  45981
    //
    // El respaldo es **`Content-Length`**, que sí se puede leer entre orígenes
    // —es una de las cabeceras que CORS deja ver sin permiso— y que con la
    // respuesta comprimida trae los bytes comprimidos: 1.405 contra 1.705
    // reales, o sea a un 18% del cable en vez de a veintisiete veces.
    //
    // Las respuestas de la base llegan sin ninguna de las dos, así que se comprime
    // aquí una muestra del cuerpo y se le aplica la proporción. Hasta el 28 de
    // diciembre de 2026 se contaba el cuerpo descomprimido, entre 6 y 9 veces más.
    let respuestasEstimadas = 0;   // contadas por la muestra
    const MUESTRA_CONSUMO = 64 * 1024;
    const pesoComprimido = async (blob) => {
        // Una foto ya viene comprimida.
        if (!/json|text|javascript/.test(blob.type)) return blob.size;
        const muestra = blob.slice(0, MUESTRA_CONSUMO);
        try {
            const z = await new Response(muestra.stream().pipeThrough(new CompressionStream('gzip'))).blob();
            return Math.round(blob.size * Math.min(1, z.size / muestra.size));
        } catch (e) {
            return Math.round(blob.size / window.COMPRESION_DE_DATOS);   // Safari viejo
        }
    };
    let recursosSinMedir = 0;      // imágenes que no dejaron medirse

    window.calidadDeLaMedida = () => ({
        estimadas: respuestasEstimadas,
        sinMedir: recursosSinMedir
    });

    // 3. Lo que pide la aplicación: la base, el almacén y la autenticación.
    //
    // **Aquí se cuenta el fetch y nada más**, y el observador de abajo se queda
    // con lo que no lo es. Antes el observador miraba también `initiatorType ===
    // 'fetch'`, o sea lo mismo que ya había contado esta función: con
    // `Timing-Allow-Origin` puesto, cada consulta se contaba dos veces.
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
        const response = await originalFetch(...args);
        if (!String(response.url || '').includes('supabase.co')) return response;

        const largo = Number(response.headers.get('content-length'));
        if (isFinite(largo) && largo > 0) { anotar(largo); return response; }

        // Sin `Content-Length` no queda más que el cuerpo, que llega descomprimido.
        response.clone().blob().then(async blob => {
            if (blob.size > 0) { respuestasEstimadas++; anotar(await pesoComprimido(blob)); }
        }).catch(() => {});
        return response;
    };

    // 4. Lo que pide el navegador por su cuenta: las imágenes, sobre todo —las
    //    fotos, las firmas y las páginas del material, que son lo que más pesa—.
    //
    // Aquí no hay respuesta que leer, sólo lo que diga la entrada de
    // rendimiento, y **sin `Timing-Allow-Origin` no dice nada**: ahí esas
    // imágenes no se pueden medir desde el navegador de ninguna manera, y lo
    // único honrado es no inventarse un número y dejar constancia de cuántas
    // fueron.
    if (window.PerformanceObserver) {
        const observer = new PerformanceObserver((list) => {
            list.getEntries().forEach((entry) => {
                if (!String(entry.name || '').includes('supabase.co')) return;
                if (entry.initiatorType === 'fetch' || entry.initiatorType === 'xmlhttprequest') return;
                const bytes = entry.transferSize > 0 ? entry.transferSize
                            : (entry.encodedBodySize > 0 ? entry.encodedBodySize : 0);
                if (bytes > 0) anotar(bytes);
                else recursosSinMedir++;
            });
        });
        try { observer.observe({ type: 'resource', buffered: true }); } catch (e) {}
    }

})();

// ==========================================
// FRANJA DE LA BARRA DE ESTADO AL ABRIR UN MODAL
// ==========================================
// Con la app instalada en la pantalla de inicio, iOS reserva la franja de la
// barra de estado fuera del viewport y la pinta con el color de fondo del
// documento. Ningún overlay llega hasta ahí, así que al abrir un modal esa
// franja se quedaba clara y el corte contra el fondo atenuado se notaba.
//
// Aquí se marca <html> con la clase 'modal-abierto' mientras haya algún
// overlay visible; el color lo aplica estilos.css. Se hace con un observador
// en lugar de tocar cada función que abre un modal, para que valga también
// para los modales que se crean sobre la marcha.
(() => {
    const esOverlayVisible = (el) => {
        const estilo = getComputedStyle(el);
        return estilo.position === 'fixed' && estilo.display !== 'none';
    };

    // --- EL FONDO NO SE DESPLAZA MIENTRAS HAY UNA HOJA ABIERTA ---
    //
    // La hoja es `position:fixed` y hace su propio scroll interno, pero eso no
    // impide que el dedo arrastre el documento de detrás: en iOS, en cuanto la
    // lista de la hoja llega a su tope, el gesto sigue de largo y lo que se
    // mueve es el panel. Se sale de la encuesta a otra altura de la que se
    // entró, y a veces con la hoja flotando sobre una pantalla que no es la
    // suya.
    //
    // Sólo `overflow:hidden` no basta en iOS —el toque sigue desplazando—, así
    // que el documento se ancla de verdad: `<body>` pasa a `position:fixed`
    // con su desplazamiento actual en negativo, de modo que el fondo se queda
    // exactamente donde estaba, y al cerrarse la última hoja se devuelve el
    // scroll. Sin guardarlo, cerrar la hoja dejaría el panel arriba del todo.
    //
    // El anclaje lleva **su propia clase**, `fondo-anclado`, y no se cuelga de
    // `modal-abierto`: ésa la llevan también las pantallas que no se desplazan
    // —el panel de refacciones y el mapa viven en un contenedor de altura
    // completa— y ahí `position:fixed` sobre el `<body>` sería tocarles la
    // maqueta a cambio de nada. Se ancla sólo lo que se puede desplazar, y la
    // clase la pone quien lo comprobó.
    let desplazamientoGuardado = null;

    const puedeDesplazarse = () =>
        (document.documentElement.scrollHeight - window.innerHeight) > 1;

    const anclarFondo = () => {
        if (desplazamientoGuardado !== null || !puedeDesplazarse()) return;
        desplazamientoGuardado = window.scrollY || window.pageYOffset || 0;
        // La variable se publica **antes** que la clase que ancla: las dos
        // cosas pasan en la misma tarea, así que el navegador no llega a
        // pintar un fotograma con el fondo pegado arriba.
        document.documentElement.style.setProperty(
            '--desplazamiento-fondo', '-' + desplazamientoGuardado + 'px');
        document.documentElement.classList.add('fondo-anclado');
    };

    const soltarFondo = () => {
        if (desplazamientoGuardado === null) return;
        const y = desplazamientoGuardado;
        desplazamientoGuardado = null;
        document.documentElement.classList.remove('fondo-anclado');
        document.documentElement.style.removeProperty('--desplazamiento-fondo');
        window.scrollTo(0, y);
    };

    const revisar = () => {
        // Se excluyen los elementos internos que comparten el prefijo pero no
        // son overlays; el filtro por position:fixed ya los descarta.
        const visibles = Array.from(document.querySelectorAll('[id^="modal-"]')).filter(esOverlayVisible);
        const hayAlguna = visibles.length > 0;

        if (hayAlguna) anclarFondo();
        document.documentElement.classList.toggle('modal-abierto', hayAlguna);
        if (!hayAlguna) soltarFondo();

        // El panel de administración se aparta solo en cuanto se abre otra
        // hoja. Sus botones la cierran ellos mismos antes de abrir la suya,
        // que es lo que evita el fotograma con las dos a la vista; esto es la
        // red de seguridad, para que un botón nuevo no tenga que acordarse ni
        // dependa de que su hoja lleve un z-index más alto. Dos hojas
        // apiladas esconden la de abajo y dejan dos tiradores a la vista.
        const admin = document.getElementById('modal-admin');
        if (admin && visibles.length > 1 && visibles.includes(admin)) {
            admin.style.display = 'none';
        }
        // «Mis encuestas» no se cierra, se esconde: al cerrar la clasificación
        // o la encuesta que se abrió desde ella, se vuelve a la lista.
        const misEncuestas = document.getElementById('modal-mis-encuestas');
        if (misEncuestas) misEncuestas.classList.toggle('queda-detras',
            visibles.length > 1 && visibles.includes(misEncuestas));
    };

    // Estas páginas repintan listas completas con innerHTML, así que las
    // mutaciones llegan en ráfagas. Se agrupan en un solo repaso por frame.
    let pendiente = false;
    const programarRevision = () => {
        if (pendiente) return;
        pendiente = true;
        requestAnimationFrame(() => {
            pendiente = false;
            revisar();
        });
    };

    const iniciar = () => {
        revisar();
        new MutationObserver(programarRevision).observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['style', 'class']
        });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar);
    } else {
        iniciar();
    }
})();

// ==========================================
// TECLADO EN iOS Y HOJAS INFERIORES
// ==========================================
// Safari no encoge la ventana al abrir el teclado: encoge el viewport visual
// y desplaza el documento entero para revelar el campo enfocado. Como las
// hojas (.hoja-overlay) son position:fixed y hacen su propio scroll interno,
// ese desplazamiento solo saca el encabezado de la hoja por arriba.
//
// Aquí se mide el teclado con visualViewport y se publica su altura en
// --alto-teclado. Las hojas la suman a su margen inferior, así que se apoyan
// sobre el teclado en vez de esconderse detrás, y ya no hace falta que el
// documento se mueva: se devuelve a cero.
//
// El bloque nació en el panel de refacciones, cuya página no se desplaza
// nunca (html, body con overflow:hidden). Aquí lo comparten pantallas que sí
// se desplazan, como el panel principal, así que la vuelta a cero se limita
// al rato en que hay una hoja abierta; el resto del tiempo la página se
// desplaza con normalidad.
//
// Ojo: sólo el teclado de texto justifica mover la hoja. La rueda de un
// <select> (y la de los campos de fecha y hora) encoge el viewport visual
// exactamente igual, pero iOS ya se encarga de dejar el campo enfocado a la
// vista. Si además subimos la hoja, todo el formulario se recoloca mientras
// la rueda está abierta y el toque que la cierra acaba cayendo sobre el
// control que quedó en esa posición: en el panel de refacciones, elegir la
// línea disparaba «Guardar Equipo». Por eso la altura se publica sólo
// cuando el foco está en un campo que de verdad levanta teclado.
(() => {
    const raiz = document.documentElement;

    // Tipos de <input> que no abren teclado: unos no tienen campo de texto y
    // otros (fecha, hora) abren su propia rueda, que es justo lo que hay que
    // ignorar.
    const TIPOS_SIN_TECLADO = new Set([
        'button', 'checkbox', 'color', 'date', 'datetime-local', 'file',
        'hidden', 'image', 'month', 'radio', 'range', 'reset', 'submit',
        'time', 'week'
    ]);

    const hayTecladoDeTexto = () => {
        const el = document.activeElement;
        if (!el || el === document.body) return false;
        if (el.isContentEditable) return true;
        if (el.tagName === 'TEXTAREA') return true;
        if (el.tagName !== 'INPUT') return false;
        return !TIPOS_SIN_TECLADO.has(String(el.type || 'text').toLowerCase());
    };

    const hayHojaAbierta = () => Array.from(document.querySelectorAll('.hoja-overlay'))
        .some(el => getComputedStyle(el).display !== 'none');

    const anclarDocumento = () => {
        if (window.scrollY !== 0 && hayHojaAbierta()) window.scrollTo(0, 0);
    };

    const ajustar = () => {
        const vv = window.visualViewport;
        if (!vv) return;

        // innerHeight es el viewport de maquetación, que no cambia con el
        // teclado; vv.height sí. La diferencia es lo que ocupa.
        const alto = hayTecladoDeTexto()
            ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
            : 0;
        raiz.style.setProperty('--alto-teclado', alto + 'px');

        anclarDocumento();
    };

    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', ajustar);
        window.visualViewport.addEventListener('scroll', ajustar);
        // Una medida inicial, para que la variable exista desde el arranque y
        // no sólo a partir del primer teclado.
        ajustar();
    }

    // El scroll del documento (no el de los contenedores internos, que no
    // burbujea hasta window) vuelve al origen mientras haya una hoja abierta.
    window.addEventListener('scroll', anclarDocumento, { passive: true });

    // Pasar de un campo de texto a un <select> no siempre cambia la altura
    // del viewport —el teclado y la rueda miden casi lo mismo—, así que el
    // evento de resize puede no llegar. Se recalcula también al mover el
    // foco. Al cerrar el teclado, además, Safari tarda un instante en
    // devolver las medidas definitivas.
    document.addEventListener('focusin', () => setTimeout(ajustar, 0));
    document.addEventListener('focusout', () => setTimeout(ajustar, 100));
})();

// ==========================================
// DESLIZAR LA HOJA HACIA ABAJO PARA CERRARLA
// ==========================================
// El gesto que ya espera el dedo en cualquier hoja de iOS. Vive aquí y no en
// cada pantalla porque las hojas son las mismas en los tres documentos: se
// engancha una vez, delegado, y toda hoja nueva lo trae puesta sin hacer nada.
//
// **Se arrastra por el borde de arriba**: el tirador y el encabezado, que es de
// donde se agarra una hoja. Desde cualquier punto, una encuesta que cabe entera
// —sin nada que desplazar por encima, así que el gesto era suyo— se cerraba al
// primer dedo que bajara por ella, y con ella la firma ya trazada y lo
// contestado a medias.
//
// **Y aun dentro de esa franja, sólo si no hay nada que desplazar por encima.**
// Ésa es la regla que lo hace convivir con las listas de dentro: si el dedo cae
// sobre un contenedor que se puede desplazar y no está en su tope, el gesto es
// suyo y aquí no se toca nada. La hoja misma entra en ese recorrido, que hay
// hojas que se desplazan ellas en vez de tener un cuerpo aparte.
//
// Para arrastrar la hoja hay que **cancelar** el desplazamiento del navegador,
// y eso sólo se puede en un `touchmove` no pasivo: con `pointermove` iOS ya ha
// decidido que el gesto es un scroll y no deja pararlo. Por eso van los eventos
// de toque; los de ratón son para poder probarlo en un escritorio.
//
// Al cerrar **se pulsa la cruz de la hoja**, no se le pone `display:none`: cada
// hoja limpia lo suyo al cerrarse —la de evaluaciones vacía su contenedor, la
// de refacciones olvida la foto a medio subir— y saltarse su función dejaría
// esa basura dentro. Cuando el botón del encabezado no es la cruz sino la
// flecha de volver, la hoja puede dejar dicho cómo se cierra en
// `overlay.__cerrarHoja`; es lo que hace la de evaluaciones, donde el gesto
// cierra del todo en vez de retroceder, que es lo que hace ese gesto en iOS.
(() => {
    const UMBRAL = 110;          // px arrastrados que cierran por sí solos
    const UMBRAL_RAPIDO = 45;    // px que bastan si el gesto va rápido
    const VELOCIDAD = 0.5;       // px/ms a partir de los cuales cuenta como rápido
    const HOLGURA = 8;           // px antes de dar el gesto por empezado
    const FRANJA_MINIMA = 56;    // el tirador, cuando la hoja no trae encabezado

    let hoja = null, overlay = null, inicioY = 0, inicioT = 0, avance = 0;
    let siguiendo = false, finDeArrastre = 0;

    const CAMPOS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

    // Hasta dónde llega la franja por la que se arrastra: el tirador y el
    // encabezado, que es de donde se agarra una hoja. Si el encabezado se fue
    // por arriba —hojas cuyo cuerpo desplaza la hoja entera— queda el tirador.
    const finDelTirador = (contenido) => {
        const arriba = contenido.getBoundingClientRect().top;
        const cabecera = contenido.querySelector('.hoja-encabezado, .hoja-encabezado-lista');
        const abajo = cabecera ? cabecera.getBoundingClientRect().bottom : 0;
        return Math.max(arriba + FRANJA_MINIMA, abajo);
    };

    // ¿Hay algo desplazable entre el dedo y la hoja que no esté en su tope?
    // **La hoja entra en el recorrido**: hay hojas que se desplazan ellas
    // mismas en vez de tener un cuerpo aparte, y pararse antes de mirarlas
    // daba por bueno el gesto con la lista a media altura.
    const nadaQueDesplazar = (nodo) => {
        let el = nodo;
        while (el && el.nodeType === 1) {
            if (el.scrollHeight > el.clientHeight + 1) {
                const desbordeY = getComputedStyle(el).overflowY;
                if (desbordeY === 'auto' || desbordeY === 'scroll') return el.scrollTop <= 0;
            }
            if (el === hoja) break;
            el = el.parentElement;
        }
        return true;
    };

    const limpiar = () => {
        if (hoja) { hoja.style.transition = ''; hoja.style.transform = ''; }
        hoja = null; overlay = null; siguiendo = false; avance = 0;
    };

    const cerrarLaHoja = (ov) => {
        if (!ov) return;
        if (typeof ov.__cerrarHoja === 'function') { ov.__cerrarHoja(); return; }
        const cruz = ov.querySelector('.ios-boton-cerrar');
        if (cruz) { cruz.click(); return; }
        ov.style.display = 'none';
    };

    const empezar = (nodo, y) => {
        if (siguiendo || hoja) return;
        if (!nodo || !nodo.closest) return;
        // Un documento abierto en «Mi carpeta»: ahí el dedo mueve la página.
        if (nodo.closest('#modal-visor')) return;
        if (CAMPOS.has(nodo.tagName)) return;          // escribir no es arrastrar
        const contenido = nodo.closest('.hoja-contenido');
        if (!contenido) return;
        const capa = contenido.closest('.hoja-overlay');
        if (!capa) return;

        // Sólo desde el borde de arriba. Arrastrando desde cualquier punto, una
        // encuesta que cabe entera —nada que desplazar por encima, así que el
        // gesto era suyo— se cerraba al primer dedo que bajara por ella, y con
        // ella la firma ya trazada y las respuestas a medias.
        if (y > finDelTirador(contenido)) return;

        hoja = contenido; overlay = capa;
        inicioY = y; inicioT = Date.now(); avance = 0;
        siguiendo = false;
    };

    const mover = (nodo, y, evento) => {
        if (!hoja) return;
        const dy = y - inicioY;

        if (!siguiendo) {
            // Hacia arriba, o antes de la holgura, todavía no es nuestro gesto.
            if (dy <= HOLGURA) { if (dy < -HOLGURA) limpiar(); return; }
            if (!nadaQueDesplazar(nodo)) { limpiar(); return; }
            siguiendo = true;
            hoja.style.transition = 'none';
        }

        avance = Math.max(0, dy);
        hoja.style.transform = `translateY(${avance}px)`;
        if (evento && evento.cancelable) evento.preventDefault();
    };

    const soltar = () => {
        if (!hoja) return;
        if (!siguiendo) { limpiar(); return; }

        const velocidad = avance / Math.max(1, Date.now() - inicioT);
        const cierra = avance > UMBRAL || (avance > UMBRAL_RAPIDO && velocidad > VELOCIDAD);
        const capa = overlay;
        finDeArrastre = Date.now();

        if (cierra) {
            hoja.style.transition = 'transform 0.18s ease-in';
            hoja.style.transform = 'translateY(calc(100% + 16px))';
            const laHoja = hoja;
            setTimeout(() => {
                laHoja.style.transition = ''; laHoja.style.transform = '';
                // El click con el que se pulsa la cruz es nuestro, no el del
                // dedo: se levanta el filtro antes de darlo o se lo tragaría.
                finDeArrastre = 0;
                cerrarLaHoja(capa);
            }, 180);
            hoja = null; overlay = null; siguiendo = false; avance = 0;
            return;
        }

        // Vuelve a su sitio con la misma curva con la que sube.
        hoja.style.transition = 'transform 0.24s cubic-bezier(0.32, 0.72, 0, 1)';
        hoja.style.transform = '';
        const laHoja = hoja;
        setTimeout(() => { laHoja.style.transition = ''; }, 240);
        hoja = null; overlay = null; siguiendo = false; avance = 0;
    };

    document.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        empezar(e.target, e.touches[0].clientY);
    }, { passive: true });

    // No pasivo a propósito: es el único sitio donde se le puede quitar el
    // gesto al desplazamiento del navegador.
    document.addEventListener('touchmove', (e) => {
        if (!hoja || e.touches.length !== 1) return;
        mover(e.target, e.touches[0].clientY, e);
    }, { passive: false });

    document.addEventListener('touchend', soltar, { passive: true });
    document.addEventListener('touchcancel', limpiar, { passive: true });

    // Con ratón, para el escritorio y para poder probarlo.
    document.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        empezar(e.target, e.clientY);
    });
    document.addEventListener('mousemove', (e) => { if (hoja) mover(e.target, e.clientY, null); });
    document.addEventListener('mouseup', soltar);

    // Un arrastre no es un toque: sin esto, soltar sobre un botón lo dispara
    // —pasa con el ratón; en un teléfono el `preventDefault` ya evita el
    // click—. La marca **caduca**: si se dejara puesta hasta el siguiente
    // click, un arrastre que no acabó en click se comería el toque de después,
    // que puede llegar mucho más tarde y a otra cosa.
    document.addEventListener('click', (e) => {
        if (!finDeArrastre || Date.now() - finDeArrastre > 400) return;
        finDeArrastre = 0;
        e.stopPropagation();
        e.preventDefault();
    }, true);
})();

// ==========================================
// TOQUE FANTASMA AL CERRAR UNA RUEDA DE iOS
// ==========================================
// La rueda de un <select> (o de un campo de fecha) es una vista nativa que
// se dibuja encima de la página. El toque que la cierra no llega al
// documento como pointerdown, pero iOS sí sintetiza después un click en esas
// coordenadas, que caen sobre lo que haya quedado debajo. Si es un botón, se
// dispara solo.
//
// Un toque de verdad siempre trae su pointerdown sobre el mismo botón. Aquí
// se descarta el click que no lo tenga, y sólo durante el rato siguiente a
// haber usado una rueda, para no estorbar a nada más. Se limita a <button>
// a propósito: el click programático sobre un <input type="file"> escondido
// tras una etiqueta tampoco trae pointerdown y tiene que seguir pasando.
(() => {
    const MARGEN_MS = 700;

    const esControlDeRueda = (el) => {
        if (!el) return false;
        if (el.tagName === 'SELECT') return true;
        if (el.tagName !== 'INPUT') return false;
        return ['date', 'datetime-local', 'month', 'time', 'week']
            .includes(String(el.type || '').toLowerCase());
    };

    let ultimaRueda = 0;
    let ultimoPointerdown = null;

    const marcarRueda = (e) => {
        if (esControlDeRueda(e.target)) ultimaRueda = Date.now();
    };
    document.addEventListener('change', marcarRueda, true);
    document.addEventListener('focusout', marcarRueda, true);

    document.addEventListener('pointerdown', (e) => {
        ultimoPointerdown = e.target;
    }, true);

    document.addEventListener('click', (e) => {
        const boton = e.target && e.target.closest && e.target.closest('button');

        // Cada pointerdown avala un solo click. Se consume aquí para que uno
        // viejo no acabe avalando al fantasma que venga después.
        const avalado = boton && ultimoPointerdown && boton.contains(ultimoPointerdown);
        ultimoPointerdown = null;

        if (!boton || avalado) return;
        if (Date.now() - ultimaRueda > MARGEN_MS) return;

        e.preventDefault();
        e.stopImmediatePropagation();
    }, true);
})();

// ==========================================
// EL MODO ADMINISTRADOR VIAJA ENTRE PANTALLAS
// ==========================================
// `index.html`, `10-refacciones.html` y `11-mapa-activos.html` son tres
// documentos distintos: al pasar de uno a otro se recarga todo y
// `window.modoAdminActivo` vuelve a false. Quien lo encendió tendría que
// volver a teclear la contraseña en cada salto, y de hecho no podía: el mapa
// no la pide en ningún sitio.
//
// Por eso el modo se sostiene en `sessionStorage`, que dura lo que la pestaña
// y no sobrevive a cerrar la aplicación. Se enciende y se apaga siempre por
// aquí para que no se quede un lado sin el otro: apagarlo en refacciones
// dejaba la marca puesta y al volver al panel principal seguías de
// administrador.
window.sostenerModoAdmin = (activo) => {
    window.modoAdminActivo = !!activo;
    if (activo) sessionStorage.setItem('adminSostenido', 'true');
    else sessionStorage.removeItem('adminSostenido');
};

// Lo que dejó puesto la pantalla anterior. Se lee al cargar cada documento.
window.modoAdminSostenido = () => sessionStorage.getItem('adminSostenido') === 'true';

// ==========================================
// ACCESO CON NÚMERO DE EMPLEADO Y PIN
// ==========================================
// El usuario es el número de empleado y la contraseña un PIN de 4 dígitos. El
// PIN no lo ve nunca el navegador: se comprueba dentro de la base, en las
// funciones `acceso_*` de `sql/acceso-con-pin.sql`, y lo que vuelve al acertar
// es la ficha y un token de sesión. El token es lo que identifica ante la base
// a quien restablece el PIN de otro o cambia el suyo; la sesión de la
// aplicación sigue siendo `usuarioLogueado`, como siempre.
//
//     await window.llamarAcceso('acceso_iniciar', { p_numero, p_pin })
//     window.textoDeAcceso(resultado)      // lo que se le dice a quien mira
//     window.tokenDeSesion(propio)          // el token, o null
//     window.guardarSesionConToken(ficha, token)
//     window.olvidarTokenDeSesion()
//
// `tokenDeSesion(true)` sólo lo devuelve si es de quien aparece como usuario:
// «Entrar como …» del administrador cambia `usuarioLogueado` y deja el token
// del administrador, y cambiar «mi» PIN ahí le cambiaría el suyo.
window.tokenDeSesion = (propio) => {
    try {
        const t = localStorage.getItem('tokenSesion');
        if (!t) return null;
        if (propio) {
            const u = JSON.parse(localStorage.getItem('usuarioLogueado') || 'null');
            if (!u || String(u.id) !== localStorage.getItem('tokenSesionDe')) return null;
        }
        return t;
    } catch (e) { return null; }
};

window.guardarSesionConToken = (ficha, token) => {
    localStorage.setItem('usuarioLogueado', JSON.stringify(ficha));
    localStorage.setItem('loginTimestamp', Date.now().toString());
    if (token) {
        localStorage.setItem('tokenSesion', token);
        localStorage.setItem('tokenSesionDe', String(ficha.id));
    }
};

window.olvidarTokenDeSesion = () => {
    localStorage.removeItem('tokenSesion');
    localStorage.removeItem('tokenSesionDe');
};

// Nunca lanza. Sin la función en la base devuelve `sin_script`, que es lo que
// deja la aplicación en pie mientras el script no se haya corrido.
window.llamarAcceso = async (funcion, args) => {
    try {
        const { data, error } = await sb.rpc(funcion, args || {});
        if (error) {
            const msg = error.message || '';
            if (error.code === 'PGRST202' || /could not find the function/i.test(msg)) return { ok: false, motivo: 'sin_script' };
            if (/fetch|network|load failed/i.test(msg)) return { ok: false, motivo: 'red' };
            return { ok: false, motivo: 'error', mensaje: msg };
        }
        return data || { ok: false, motivo: 'error', mensaje: 'Respuesta vacía.' };
    } catch (e) {
        return { ok: false, motivo: 'red', mensaje: e && e.message };
    }
};

window.textoDeAcceso = (r) => {
    if (!r) return 'No se pudo completar.';
    const quedan = (r.restantes !== undefined && r.restantes <= 3)
        ? ` Te ${r.restantes === 1 ? 'queda 1 intento' : 'quedan ' + r.restantes + ' intentos'} antes de que se bloquee.` : '';
    switch (r.motivo) {
        case 'incorrecto': return 'Número de empleado o PIN incorrectos.' + quedan;
        case 'bloqueado': {
            const h = r.hasta ? new Date(r.hasta) : null;
            const cuando = h && !isNaN(h) ? ' a las ' + h.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : ' más tarde';
            return `Demasiados intentos fallidos. Podrás volver a intentarlo${cuando}, o pide a tu jefe inmediato que restablezca tu PIN.`;
        }
        case 'nombre': return 'El nombre no coincide con el registrado. Escríbelo completo, con tus apellidos.' + quedan;
        case 'pin_debil': return r.mensaje || 'Elige otro PIN.';
        case 'correo': return 'Escribe completo tu correo de la empresa, como nombre@nissan.com.mx.';
        case 'cerrado': return 'La entrada por número ya se cerró. Pide a tu jefe inmediato o al administrador que te asigne un PIN.';
        case 'ya_tiene_pin': return 'Ya tienes PIN. Entra con tu número de empleado y tu PIN.';
        case 'sesion': return 'Para esto hace falta haber entrado con tu número y tu PIN. Cierra sesión y vuelve a entrar.';
        case 'sin_permiso': return 'Sólo puedes restablecer el PIN de la gente a tu cargo.';
        case 'temporal': return 'Tu PIN es temporal y no sirve para firmar. Cierra sesión, entra con él y crea el tuyo.';
        case 'propio': return 'Tu propio PIN se cambia desde tu perfil, con «Cambiar mi PIN».';
        case 'inactivo': return 'Esa persona está dada de baja.';
        case 'no_existe': return 'No hay nadie con ese número de empleado.';
        case 'sin_script': return 'El acceso con PIN todavía no está listo en la base (falta sql/acceso-con-pin.sql).';
        case 'red': return 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.';
        default: return 'No se pudo completar' + (r.mensaje ? ': ' + r.mensaje : '.');
    }
};

// ==========================================
// HOJAS DE CONTRASEÑA
// ==========================================
// Dos hojas salen de aquí, y las dos preguntan lo mismo de dos maneras:
//
//     window.abrirClaveAdmin(() => { ...encender el modo administrador... })
//     window.abrirClaveEmpleado(emp, () => { ...contestar lo suyo... })
//
// La primera la comparten `index.html` y `10-refacciones.html`, que no tienen
// más JavaScript en común que este archivo —es la razón por la que aquí viven
// también los permisos de refacciones—. La segunda es la que pide su
// contraseña a quien va a contestar una encuesta desde el teléfono de su jefe.
//
// **Y salen de la misma fábrica a propósito.** Son el mismo control: un campo
// de contraseña con su botón de ojo, su renglón de error y sus dos botones.
// Dos copias del mismo marcado acabarían discrepando —la de una pantalla
// aprendería algo que la otra no—, y el botón del ojo es además el sitio donde
// se mira cómo se hace aquí un campo de contraseña. Lo único que cambia de una
// a otra lo dice la receta: qué dice el encabezado, contra qué se compara lo
// tecleado y qué pasa al acertar.
//
// Ninguna se monta hasta que se pide, así que una pantalla que nunca las abra
// no carga con su marcado. Que se creen sobre la marcha no las deja fuera de
// nada: el observador de más arriba y el bloque del teclado miran el documento
// vivo.
//
// Y ninguna guarda la contraseña en ningún sitio: se compara y se borra el
// campo. Lo que se recuerda es sólo que se acertó, y eso lo decide quien la
// abrió.
//
// El panel principal la pedía con `prompt()`, que no vale para una contraseña:
// iOS capitaliza la primera letra —y la del administrador va en minúsculas—,
// no deja ocultar lo tecleado y se dibuja como un aviso del navegador encima
// de la aplicación instalada.
(() => {
    // Una hoja por receta. `nombres` son las funciones que cuelgan de `window`,
    // porque el marcado es una cadena y sus `onclick` no pueden ver un closure.
    const crearHojaDeClave = ({ id, sufijo, nombres, acierta, rotulo = 'Contraseña', atributosCampo = '' }) => {
        let alAcertar = null;
        let contexto = null;

        const idCampo = `inp-clave-${sufijo}`;
        const idError = `error-clave-${sufijo}`;
        const idOjo = `btn-ver-clave-${sufijo}`;

        const campo = () => document.getElementById(idCampo);

        const montarHoja = () => {
            let hoja = document.getElementById(id);
            if (hoja) return hoja;
            const envoltorio = document.createElement('div');
            envoltorio.innerHTML = `
    <div id="${id}" class="hoja-overlay" style="z-index:5300;">
        <div class="hoja-contenido" style="max-width: 420px; overflow: hidden; padding: 12px 20px 20px;">
            <div class="hoja-encabezado">
                <div style="min-width:0;">
                    <h3 class="hoja-titulo" id="titulo-clave-${sufijo}"></h3>
                    <div class="hoja-subtitulo" id="subtitulo-clave-${sufijo}"></div>
                </div>
                <button onclick="window.${nombres.cerrar}()" class="ios-boton-icono ios-boton-cerrar" title="Cerrar" aria-label="Cerrar"></button>
            </div>

            <div class="form-group">
                <label for="${idCampo}">${rotulo}</label>
                <div style="display:flex; gap:8px; align-items:stretch;">
                    <input type="password" id="${idCampo}" placeholder="${rotulo}"
                           autocapitalize="none" autocorrect="off" autocomplete="current-password"
                           spellcheck="false" enterkeyhint="go" ${atributosCampo}
                           onkeypress="window.${nombres.enter}(event)"
                           style="flex:1; min-width:0;">
                    <button type="button" id="${idOjo}" class="clave-ojo" onclick="window.${nombres.alternar}()" style="flex-shrink:0; width:44px; border:none; border-radius:10px; background:#f2f2f7; color:#007aff; display:flex; align-items:center; justify-content:center; cursor:pointer; padding:0;"></button>
                </div>
                <div id="${idError}" style="visibility:hidden; margin-top:6px; font-size:0.78rem; color:#ff3b30; font-weight:500;">${rotulo} incorrecto.</div>
            </div>

            <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:4px;">
                <button onclick="window.${nombres.cerrar}()" style="padding:10px 18px; background:#f2f2f7; color:#1c1c1e; border:none; border-radius:10px; font-weight:600; cursor:pointer; font-family:inherit; font-size:0.95rem;">Cancelar</button>
                <button onclick="window.${nombres.confirmar}()" style="padding:10px 20px; background:#007aff; color:white; border:none; border-radius:10px; font-weight:600; cursor:pointer; font-family:inherit; font-size:0.95rem;">Entrar</button>
            </div>
        </div>
    </div>`.trim();
            hoja = envoltorio.firstElementChild;
            document.body.appendChild(hoja);
            return hoja;
        };

        // El botón del ojo no lleva texto, así que lo que dice va al
        // `aria-label` y al `title`; el icono se reescribe entero porque es el
        // propio dibujo el que cambia.
        window[nombres.icono] = () => {
            const c = campo();
            const btn = document.getElementById(idOjo);
            if (!c || !btn) return;

            const visible = c.type === 'text';
            const etiqueta = visible ? 'Ocultar contraseña' : 'Mostrar contraseña';
            btn.setAttribute('aria-label', etiqueta);
            btn.setAttribute('title', etiqueta);
            btn.setAttribute('aria-pressed', visible ? 'true' : 'false');
            btn.innerHTML = visible
                ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.4 5.2A9.6 9.6 0 0 1 12 4.9c5 0 9 4.6 9 7.1 0 1-.7 2.3-1.8 3.5"/><path d="M6.3 6.9C4.2 8.4 3 10.6 3 12c0 2.5 4 7.1 9 7.1 1.4 0 2.7-.3 3.8-.9"/></svg>`
                : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12c0-2.5 4-7.1 9-7.1s9 4.6 9 7.1-4 7.1-9 7.1S3 14.5 3 12z"/><circle cx="12" cy="12" r="2.6"/></svg>`;
        };

        window[nombres.alternar] = () => {
            const c = campo();
            if (!c) return;
            c.type = c.type === 'password' ? 'text' : 'password';
            window[nombres.icono]();
            c.focus();
        };

        window[nombres.cerrar] = () => {
            alAcertar = null;
            contexto = null;
            const hoja = document.getElementById(id);
            if (hoja) hoja.style.display = 'none';
            const c = campo();
            if (c) c.value = '';
        };

        // `acierta` puede contestar en el acto o con una promesa —el PIN de
        // una persona se comprueba en la base—, y con `true`, `false` o el
        // texto del error que hay que enseñar.
        let comprobando = false;
        window[nombres.confirmar] = async () => {
            const c = campo();
            if (!c || comprobando) return;

            const datos = contexto;
            comprobando = true;
            let veredicto;
            try { veredicto = await acierta(c.value, datos); }
            finally { comprobando = false; }
            // La hoja pudo cerrarse mientras se preguntaba.
            if (contexto !== datos) return;

            if (veredicto !== true) {
                const error = document.getElementById(idError);
                if (error) {
                    error.textContent = typeof veredicto === 'string' ? veredicto : `${rotulo} incorrecto.`;
                    error.style.visibility = 'visible';
                }
                c.value = '';
                c.focus();
                return;
            }

            // Se guarda antes de cerrar, que es lo que lo borra.
            const seguir = alAcertar;
            window[nombres.cerrar]();
            if (seguir) seguir();
        };

        window[nombres.enter] = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                window[nombres.confirmar]();
            }
        };

        // `datos` es lo que la hoja necesita saber de esta vez: el rótulo que
        // enseña y contra qué comparar. Lo guarda el closure y lo borra el
        // cierre, así que una hoja cerrada no puede acertarle a nadie.
        return (datos, seguirAlAcertar) => {
            const hoja = montarHoja();
            alAcertar = typeof seguirAlAcertar === 'function' ? seguirAlAcertar : null;
            contexto = datos || null;

            document.getElementById(`titulo-clave-${sufijo}`).innerText = (datos && datos.titulo) || '';
            const sub = document.getElementById(`subtitulo-clave-${sufijo}`);
            sub.innerText = (datos && datos.subtitulo) || '';

            const c = campo();
            c.value = '';
            c.type = 'password';
            document.getElementById(idError).style.visibility = 'hidden';
            window[nombres.icono]();
            hoja.style.display = 'flex';

            // El foco se retrasa: en iOS enfocar un campo que todavía no se ha
            // pintado no levanta el teclado.
            requestAnimationFrame(() => setTimeout(() => c.focus(), 60));
        };
    };

    // --- La del modo administrador ---
    const pedirClaveAdmin = crearHojaDeClave({
        id: 'modal-clave-admin',
        sufijo: 'admin',
        nombres: {
            cerrar: 'cerrarClaveAdmin', confirmar: 'confirmarClaveAdmin',
            enter: 'manejarEnterClave', alternar: 'alternarVisibilidadClave',
            icono: 'actualizarIconoClave'
        },
        acierta: (escrito) => escrito === window.PASSWORD_ADMIN
    });

    window.abrirClaveAdmin = (seguirAlAcertar) =>
        pedirClaveAdmin({ titulo: 'Modo administrador' }, seguirAlAcertar);

    const pedirClaveEmpleado = crearHojaDeClave({
        id: 'modal-clave-empleado',
        sufijo: 'empleado',
        nombres: {
            cerrar: 'cerrarClaveEmpleado', confirmar: 'confirmarClaveEmpleado',
            enter: 'manejarEnterClaveEmpleado', alternar: 'alternarVisibilidadClaveEmpleado',
            icono: 'actualizarIconoClaveEmpleado'
        },
        rotulo: 'PIN',
        atributosCampo: 'inputmode="numeric" pattern="[0-9]*" maxlength="12"',
        // Se pregunta a la base, que es la única que sabe el PIN y la que
        // cuenta los intentos. Mientras la migración siga abierta, quien no
        // tiene PIN todavía usa su número de empleado; y sin el script de la
        // base, también, que es lo de antes.
        acierta: async (escrito, datos) => {
            if (!datos) return false;
            const r = await window.llamarAcceso('acceso_verificar_pin', { p_numero: datos.esperada, p_pin: escrito.trim() });
            if (r.ok) return true;
            if (r.motivo === 'sin_script') return escrito.trim() === datos.esperada;
            return window.textoDeAcceso(r);
        }
    });

    // --- La de una persona de la plantilla ---
    // Pide el PIN de esa persona y lo comprueba la base, con los mismos
    // intentos y el mismo bloqueo que el login (ver «ACCESO CON NÚMERO DE
    // EMPLEADO Y PIN», más arriba).
    //
    // El encabezado lleva el nombre de quien tiene que teclear, no el de quien
    // sostiene el teléfono: lo que esta hoja impide es exactamente que lo
    // conteste otro.
    window.abrirClaveEmpleado = (emp, seguirAlAcertar) => {
        if (!emp || emp.id === undefined || emp.id === null) return;
        pedirClaveEmpleado({
            titulo: emp.name || 'Identifícate',
            subtitulo: 'Escribe tu PIN para contestar tu encuesta',
            esperada: String(emp.id).trim()
        }, seguirAlAcertar);
    };
})();

// ==========================================================================
// COMPROBACIÓN DE VERSIÓN
// ==========================================================================
// Esta aplicación no tiene service worker ni paso de compilación: el navegador
// se guarda los `.js` y el `.html` con su propia caché, y una instalada en la
// pantalla de inicio puede pasarse semanas abierta sin recargar el documento
// ni una vez. El resultado es que un teléfono sigue ejecutando el JavaScript
// de hace un mes contra la base de datos de hoy, y eso no se nota hasta que
// algo nuevo pasa de largo: una pregunta de un tipo que ese código no conoce
// —una evidencia fotográfica— no dibuja ningún control, se envía en `null` y
// la respuesta queda incompleta sin que nadie avise. Pasó de verdad.
//
// La versión que sirve el servidor vive en `version.json`, que se pide con
// `cache: 'no-store'` y con un parámetro distinto cada vez: es la única
// petición que no puede venir de la caché, así que es la que descubre el
// desfase. Al encontrarlo se recarga a una URL con `?v=` nueva, que el
// navegador tampoco ha visto y por eso tiene que pedir a la red.
//
//     await window.comprobarVersionApp()             // ¿hay una más nueva?
//     await window.comprobarVersionApp({forzar:true})// sin esperar al intervalo
//     window.avisarVersionNueva({ bloqueante: true })// la hoja que lo dice
//     window.urlDePantalla('index.html')             // navegar sin caché vieja
//     window.actualizarYRecargar()                   // el botón del encabezado
//
// Sin `version.json` en el servidor, o sin red, todo se comporta como antes:
// no se avisa de nada y no se bloquea nada.
(() => {
    const ARCHIVO = 'version.json';
    const ESPERA_MAXIMA = 6000;          // ms antes de rendirse
    const INTERVALO = 5 * 60 * 1000;     // ms entre comprobaciones normales

    let ultimaComprobacion = 0;
    let versionEnServidor = null;
    let enCurso = null;

    const leerVersionDelServidor = async () => {
        const control = new AbortController();
        const corte = setTimeout(() => control.abort(), ESPERA_MAXIMA);
        try {
            const resp = await fetch(`${ARCHIVO}?t=${Date.now()}`, {
                cache: 'no-store',
                signal: control.signal
            });
            if (!resp.ok) return null;
            const datos = await resp.json();
            const v = datos && datos.version;
            return (typeof v === 'string' && v) ? v : null;
        } catch (e) {
            // Sin red o sin archivo se sigue con lo que hay: avisar de una
            // versión nueva que no se ha podido comprobar sería peor.
            return null;
        } finally {
            clearTimeout(corte);
        }
    };

    // Lo que ya se sabe, sin preguntar a nadie.
    window.hayVersionNueva = () =>
        !!versionEnServidor && versionEnServidor !== window.VERSION_APP;

    // La última que dijo el servidor, o null si todavía no ha dicho nada.
    window.versionEnServidor = () => versionEnServidor;

    window.comprobarVersionApp = async ({ forzar = false } = {}) => {
        if (window.hayVersionNueva()) return true;
        if (enCurso) return enCurso;
        if (!forzar && Date.now() - ultimaComprobacion < INTERVALO) return false;

        enCurso = (async () => {
            ultimaComprobacion = Date.now();
            const v = await leerVersionDelServidor();
            if (v) versionEnServidor = v;
            enCurso = null;
            return window.hayVersionNueva();
        })();
        return enCurso;
    };

    // La URL de otra pantalla, con la versión pegada. Las tres páginas son
    // documentos distintos y navegar entre ellas es pedir un `.html` que el
    // navegador puede tener guardado viejo; con la versión en la URL no.
    window.urlDePantalla = (archivo) => {
        try {
            const destino = new URL(archivo, window.location.href);
            destino.searchParams.set('v', versionEnServidor || window.VERSION_APP);
            return destino.toString();
        } catch (e) {
            return archivo;
        }
    };

    window.irAPantalla = (archivo) => {
        window.location.href = window.urlDePantalla(archivo);
    };

    // El botón de actualizar del encabezado. Pregunta al servidor sin
    // esperar al intervalo y recarga: si hay una versión nueva salta a su
    // URL —que el navegador no ha visto y tiene que pedir a la red—, y si
    // ya se está al día recarga a secas, que es lo que se le pide a un
    // botón de recargar.
    //
    // No lleva el freno de `versionIntentada`: ése existe para que un salto
    // automático no se repita solo en bucle, y aquí cada recarga la pide una
    // persona. El de la hoja abierta sí, y por lo de siempre: ahí puede
    // haber media encuesta llena o una foto ya tomada, y nada de eso
    // sobrevive a una recarga. Se pregunta en vez de negarse, que quien
    // pulsó fue quien lo pidió.
    window.actualizarYRecargar = async () => {
        const btn = document.getElementById('btn-actualizar-app');
        if (btn && btn.disabled) return;
        if (document.documentElement.classList.contains('modal-abierto') &&
            !confirm('Hay algo abierto sin enviar y recargar lo perderá. ¿Recargar de todos modos?')) return;
        if (btn) { btn.disabled = true; btn.classList.add('esta-actualizando'); }
        await window.comprobarVersionApp({ forzar: true });
        if (window.hayVersionNueva()) window.recargarAVersionNueva();
        else window.location.reload();
    };

    window.recargarAVersionNueva = () => {
        const btn = document.getElementById('btn-version-actualizar');
        if (btn) { btn.disabled = true; window.textoBoton(btn, 'Actualizando…'); }
        try {
            const destino = new URL(window.location.href);
            destino.searchParams.set('v', versionEnServidor || String(Date.now()));
            window.location.replace(destino.toString());
        } catch (e) {
            window.location.reload();
        }
    };

    const MARCADO = `
    <div id="modal-version-nueva" class="hoja-overlay" style="z-index:5400;">
        <div class="hoja-contenido" style="max-width: 420px; overflow: hidden; padding: 12px 20px 20px;">
            <div class="hoja-encabezado">
                <div style="min-width:0;">
                    <h3 class="hoja-titulo">Hay una versión nueva</h3>
                    <div class="hoja-subtitulo" id="sub-version-nueva"></div>
                </div>
            </div>
            <p id="texto-version-nueva" style="margin:4px 0 18px; color:#3c3c43; font-size:0.95rem; line-height:1.45;"></p>
            <div style="display:flex; justify-content:flex-end; gap:10px;">
                <button id="btn-version-luego" onclick="window.cerrarAvisoVersion()" style="padding:10px 18px; background:#f2f2f7; color:#1c1c1e; border:none; border-radius:10px; font-weight:600; cursor:pointer; font-family:inherit; font-size:0.95rem;">Ahora no</button>
                <button id="btn-version-actualizar" onclick="window.recargarAVersionNueva()" style="padding:10px 20px; background:#007aff; color:white; border:none; border-radius:10px; font-weight:600; cursor:pointer; font-family:inherit; font-size:0.95rem;"><span data-texto>Actualizar</span></button>
            </div>
        </div>
    </div>`;

    const montarHoja = () => {
        let hoja = document.getElementById('modal-version-nueva');
        if (hoja) return hoja;
        const envoltorio = document.createElement('div');
        envoltorio.innerHTML = MARCADO.trim();
        hoja = envoltorio.firstElementChild;
        document.body.appendChild(hoja);
        return hoja;
    };

    // Bloqueante quiere decir que no hay «Ahora no»: se usa donde seguir con la
    // versión vieja estropearía el trabajo, que hoy es al abrir una encuesta.
    window.avisarVersionNueva = ({ bloqueante = false } = {}) => {
        if (!window.hayVersionNueva()) return;
        const hoja = montarHoja();

        const sub = document.getElementById('sub-version-nueva');
        if (sub) sub.innerText = `${window.VERSION_APP} → ${versionEnServidor}`;

        const texto = document.getElementById('texto-version-nueva');
        if (texto) {
            texto.innerText = bloqueante
                ? 'Este dispositivo está usando una versión anterior de la aplicación y podría no mostrar todas las preguntas de la encuesta. Actualiza antes de contestarla.'
                : 'Este dispositivo está usando una versión anterior de la aplicación. Se pondrá al día solo la próxima vez que la abras. Si prefieres actualizar ahora, se perderá lo que tengas sin enviar.';
        }

        const luego = document.getElementById('btn-version-luego');
        if (luego) luego.style.display = bloqueante ? 'none' : '';

        hoja.style.display = 'flex';
    };

    window.cerrarAvisoVersion = () => {
        const hoja = document.getElementById('modal-version-nueva');
        if (hoja) hoja.style.display = 'none';
    };

    // ------------------------------------------------------------------
    // La actualización se pone sola
    // ------------------------------------------------------------------
    // Lo normal es que nadie tenga que tocar nada: si la pantalla está en
    // reposo se recarga sin preguntar, así que abrir la aplicación —o volver a
    // ella— basta para quedarse al día. El botón es para lo que no se puede
    // hacer solo.
    //
    // Con una hoja abierta no se recarga jamás: ahí puede haber media encuesta
    // llena, un incidente a medio redactar o una foto ya tomada, y nada de eso
    // sobrevive a una recarga. `modal-abierto` es la marca que el observador de
    // más arriba deja en <html> mientras haya cualquier panel a la vista, y es
    // exactamente donde vive todo formulario de la aplicación. En ese caso se
    // avisa y decide la persona.
    const hayTrabajoAMedias = () =>
        document.documentElement.classList.contains('modal-abierto');

    // Y no se recarga dos veces por la misma versión. Si tras el salto seguimos
    // desfasados es que el despliegue quedó a medias —`version.json` subido y
    // los `.js` todavía viejos, o al revés—, y sin esta marca la aplicación se
    // quedaría recargando en bucle para siempre. La marca vive en
    // `sessionStorage`, que dura lo que la pestaña: un intento por arranque.
    const LLAVE_INTENTO = 'versionIntentada';

    const yaSeIntento = (version) => {
        try { return sessionStorage.getItem(LLAVE_INTENTO) === version; }
        catch (e) { return true; }   // sin sessionStorage no hay red de seguridad
    };

    const anotarIntento = (version) => {
        try { sessionStorage.setItem(LLAVE_INTENTO, version); } catch (e) {}
    };

    const olvidarIntento = () => {
        try { sessionStorage.removeItem(LLAVE_INTENTO); } catch (e) {}
    };

    const comprobarYResolver = async (opciones) => {
        if (!await window.comprobarVersionApp(opciones)) {
            // Al día: si veníamos de un salto, salió bien y la marca sobra.
            olvidarIntento();
            return;
        }
        if (hayTrabajoAMedias() || yaSeIntento(window.versionEnServidor())) {
            window.avisarVersionNueva();
            return;
        }
        anotarIntento(window.versionEnServidor());
        window.recargarAVersionNueva();
    };

    // Al arrancar. Pronto, para que el salto ocurra antes de que nadie se haya
    // puesto a trabajar: es un archivo de sesenta bytes y no le quita sitio a
    // la primera carga de datos.
    window.addEventListener('load', () => setTimeout(() => comprobarYResolver(), 600));

    // Y al volver a primer plano, que es el único momento en que se entera una
    // aplicación instalada que lleva semanas abierta y no ha recargado nunca.
    // Cerrarla y abrirla pasa por aquí aunque iOS no relance el documento.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') comprobarYResolver();
    });
    window.addEventListener('pageshow', (e) => {
        if (e.persisted) comprobarYResolver({ forzar: true });
    });
})();

// ==========================================================================
// CIERRE DE SESIÓN ORDENADO POR EL ADMINISTRADOR
// ==========================================================================
// El administrador puede obligar a toda la plantilla a volver a identificarse.
// No es un interruptor que se enciende y se apaga, sino **un instante**: se
// guarda la hora de la orden en `system_config`, y toda sesión iniciada antes
// de esa hora deja de valer. La diferencia importa. Un interruptor encendido y
// olvidado deja a todo el mundo fuera para siempre; un instante se agota solo,
// porque en cuanto cada persona vuelve a entrar su sesión es posterior a la
// orden y ya no le afecta. Volver a darla es simplemente adelantar el
// instante.
//
//     await window.ordenarCierreDeSesiones()   // el administrador la da
//     await window.sesionEstaInvalidada()      // ¿le alcanza a esta sesión?
//     window.cerrarSesionForzada(mensaje)      // sacar a quien esté dentro
//
// La sesión se guarda en `localStorage` con su hora en `loginTimestamp`
// (2a-core-nav.js), y de ahí sale la comparación. Una sesión sin esa hora es
// de una versión anterior y se cierra igual, que es lo que ya hacía la
// caducidad de treinta días.
//
// Vive aquí porque lo comprueban los tres documentos —el panel, refacciones y
// el mapa— y porque `cerrarSesionForzada` tiene que existir en los tres: antes
// sólo la tenía `2a-core-nav.js`, que es el único que carga `index.html`.
(() => {
    window.CLAVE_CIERRE_SESION = 'cierre_sesion_global';

    const INTERVALO = 5 * 60 * 1000;   // ms entre consultas a la base

    let ultimaConsulta = 0;
    let instante = null;               // ms de la orden, 0 si no hay ninguna
    let enCurso = null;

    const leerInstante = async () => {
        try {
            const { data, error } = await sb.from('system_config')
                .select('texto').eq('key', window.CLAVE_CIERRE_SESION);
            if (error) return null;
            const texto = (data && data.length > 0) ? data[0].texto : null;
            if (!texto) return 0;      // nunca se ha dado la orden
            const ms = Date.parse(texto);
            return isNaN(ms) ? 0 : ms;
        } catch (e) {
            return null;               // sin red se sigue como se estaba
        }
    };

    window.instanteDeCierreGlobal = async ({ forzar = false } = {}) => {
        if (!forzar && instante !== null && Date.now() - ultimaConsulta < INTERVALO) return instante;
        if (enCurso) return enCurso;

        enCurso = (async () => {
            const ms = await leerInstante();
            if (ms !== null) { instante = ms; ultimaConsulta = Date.now(); }
            enCurso = null;
            return instante || 0;
        })();
        return enCurso;
    };

    // Sin sesión abierta no hay nada que invalidar: quien no ha entrado ya está
    // en el login.
    window.sesionEstaInvalidada = async (opciones) => {
        if (!localStorage.getItem('usuarioLogueado')) return false;

        const orden = await window.instanteDeCierreGlobal(opciones);
        if (!orden) return false;

        // Una sesión sin hora viene de una versión anterior a que se guardara:
        // no se puede saber si es de antes o de después de la orden, y ante la
        // duda se pide entrar de nuevo, que es lo que ya hace la caducidad.
        const inicio = parseInt(localStorage.getItem('loginTimestamp'), 10);
        return isNaN(inicio) ? true : inicio < orden;
    };

    // El administrador da la orden. Se sella el instante de ahora y **su propia
    // sesión se renueva**: quien la da no se echa a sí mismo, que si no acabaría
    // fuera a mitad de lo que estuviera administrando.
    window.ordenarCierreDeSesiones = async () => {
        const ahora = new Date();
        const texto = ahora.toISOString();

        // Una escritura que las políticas de RLS rechacen no da error, sólo
        // afecta a cero filas: hay que contar lo que devuelve el `.select()`.
        const { data: existentes, error: errorLectura } = await sb.from('system_config')
            .select('key').eq('key', window.CLAVE_CIERRE_SESION);
        if (errorLectura) throw errorLectura;

        const escritura = (existentes && existentes.length > 0)
            ? sb.from('system_config').update({ texto }).eq('key', window.CLAVE_CIERRE_SESION).select('key')
            : sb.from('system_config').insert([{ key: window.CLAVE_CIERRE_SESION, texto }]).select('key');

        const { data, error } = await escritura;
        if (error) throw error;
        if (!data || data.length === 0) {
            throw new Error('La base no aceptó la orden (ninguna fila se guardó).');
        }

        instante = ahora.getTime();
        ultimaConsulta = Date.now();
        if (localStorage.getItem('usuarioLogueado')) {
            localStorage.setItem('loginTimestamp', String(instante + 1000));
        }
        return ahora;
    };

    // Sacar a quien esté dentro. Estaba en `2a-core-nav.js` y se mudó aquí en
    // cuanto la necesitaron los tres documentos. El login vive sólo en
    // `index.html`, así que desde las otras pantallas hay que ir hasta allí en
    // vez de recargar la que se esté viendo.
    window.cerrarSesionForzada = (mensaje) => {
        if (mensaje) alert(mensaje);
        localStorage.removeItem('usuarioLogueado');
        localStorage.removeItem('loginTimestamp');
        const token = window.tokenDeSesion();
        if (token) window.llamarAcceso('acceso_cerrar_sesion', { p_token: token });
        window.olvidarTokenDeSesion();
        if (window.sostenerModoAdmin) window.sostenerModoAdmin(false);

        const enElPanel = /(^|\/)index\.html$/.test(window.location.pathname)
            || /\/$/.test(window.location.pathname);
        if (enElPanel) window.location.reload();
        else window.irAPantalla('index.html');
    };

    const AVISO = 'El administrador pidió que todos vuelvan a iniciar sesión.';

    // Al arrancar se aplica siempre: es lo que se le pide a esta función, que
    // al abrir la aplicación haya que entrar de nuevo, y ahí no hay nada a
    // medias que perder.
    //
    // Al volver a primer plano con una hoja abierta, no. Ahí puede haber media
    // encuesta llena o una foto ya tomada, y cerrar la sesión de golpe se lo
    // llevaría por delante sin haberlo enviado; se deja para la próxima vez que
    // se abra la aplicación, que es lo que la orden pedía de todas formas. Es
    // el mismo freno que usa la comprobación de versión, y por lo mismo.
    const comprobarYCerrar = async (opciones) => {
        if (await window.sesionEstaInvalidada(opciones)) window.cerrarSesionForzada(AVISO);
        else if (await sesionSinToken(opciones)) window.cerrarSesionForzada(AVISO_TOKEN);
    };

    // La base sólo contesta a quien trae un token vigente. Sin él —una sesión de
    // antes del PIN, o una que se cerró al restablecerlo— la aplicación se vería
    // vacía sin decir por qué: se pide entrar otra vez. Sin red, o si la base no
    // sabe contestar, no se saca a nadie.
    const AVISO_TOKEN = 'Para proteger tus datos, vuelve a entrar con tu número de empleado y tu PIN.';
    let ultimoToken = 0;
    const sesionSinToken = async ({ forzar = false } = {}) => {
        if (!localStorage.getItem('usuarioLogueado')) return false;
        if (!forzar && Date.now() - ultimoToken < INTERVALO) return false;
        const token = window.tokenDeSesion();
        const r = await window.llamarAcceso('acceso_sesion', { p_token: token || '' });
        if (!r.ok) return false;
        ultimoToken = Date.now();
        // Sólo se lo dice al administrador, y sólo cuando ya no falta nadie.
        if (r.todos_con_pin && window.avisarTodosConPin) window.avisarTodosConPin(r.todos_con_pin);
        // Pudo entrar otra persona mientras la pregunta iba de camino.
        return !r.vigente && token === window.tokenDeSesion();
    };

    window.addEventListener('load', () => setTimeout(() => comprobarYCerrar({ forzar: true }), 600));

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        if (document.documentElement.classList.contains('modal-abierto')) return;
        comprobarYCerrar();
    });
})();
