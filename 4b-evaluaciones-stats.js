// ==========================================
// 4b-evaluaciones-stats.js (V63: BARRA INDEPENDIENTE PARA CERTIFICADAS)
// ==========================================

window.encuestasRawData = null;
window.encuestasStatsCacheForDrilldown = null;
window.statsRadarChart = null;

// `window.sanitizeForHTML` vivía aquí, pero lo usan también las pantallas del
// administrador de `4-evaluaciones-admin.js`, que se carga antes: se mudó a
// `1-config.js`, que es el primero de todos.

// --- DESDE CUÁNDO LE CORRÍA EL PENDIENTE ---
// La base no guarda en ningún lado el momento en que una encuesta apareció en
// el panel de pendientes de alguien: los pendientes se calculan al vuelo cada
// vez que se abre el panel. No hace falta guardarlo, porque el inicio es
// determinista: una encuesta mensual arranca el día 1, una semanal el lunes.
// Es el mismo `window.periodoVigente` de 7-pendientes.js, que es justo la
// definición con la que el panel decide qué te muestra.
//
// El origen real de cada persona es el más tardío de tres fechas: el inicio
// del periodo, el alta de la encuesta —antes no existía— y el alta del
// empleado —antes no estaba para contestarla—.
window.origenDelPendiente = (frecuencia, altaEncuesta, empObj, fechaRespuesta) => {
    const periodo = window.periodoVigente ? window.periodoVigente(frecuencia, fechaRespuesta) : null;
    let origen = periodo ? new Date(periodo.inicio) : null;

    if (altaEncuesta) {
        const alta = new Date(altaEncuesta);
        if (!isNaN(alta) && (!origen || alta > origen)) origen = alta;
    }
    if (window.fechaDeAltaEmpleado) {
        const altaEmp = window.fechaDeAltaEmpleado(empObj);
        if (altaEmp && !isNaN(altaEmp) && origen && altaEmp > origen) origen = altaEmp;
    }
    if (!origen || isNaN(origen)) return null;

    return { origen: origen, cierre: periodo ? periodo.fin : null };
};

// --- REPARTO EN CUADROS (TREEMAP) ---
// El mismo dibujo que el mapa de activos, pero aquí la geometría se calcula a
// mano en lugar de con d3: el mapa es una pantalla aparte que ya carga la
// librería entera, y el panel principal no la carga para nada más. Traerla por
// este único gráfico serían 280 KB en el arranque de todos los días.
//
// El algoritmo es squarify (Bruls, Huizing y van Wijk), el mismo que hay
// detrás de d3.treemapSquarify: va formando filas contra el lado corto del
// rectángulo que queda libre y cierra la fila en cuanto añadir un cuadro más
// empeoraría la peor proporción de la fila.
window.repartirEnCuadros = (valores, ancho, alto) => {
    const items = valores
        .map((v, i) => ({ indice: i, valor: Math.max(Number(v) || 0, 0) }))
        .filter(it => it.valor > 0)
        .sort((a, b) => b.valor - a.valor);

    if (items.length === 0 || ancho <= 0 || alto <= 0) return [];

    const suma = items.reduce((a, it) => a + it.valor, 0);
    const escala = (ancho * alto) / suma;
    items.forEach(it => { it.area = it.valor * escala; });

    // Peor proporción (lado largo entre lado corto) de una fila de área total
    // `sumaFila` apoyada sobre un lado de longitud `lado`.
    const peorProporcion = (fila, lado, sumaFila) => {
        if (sumaFila <= 0) return Infinity;
        const grosor = sumaFila / lado;
        let peor = 1;
        fila.forEach(it => {
            const largo = it.area / grosor;
            peor = Math.max(peor, largo / grosor, grosor / largo);
        });
        return peor;
    };

    const cuadros = [];
    let x = 0, y = 0, libreAncho = ancho, libreAlto = alto;
    let fila = [], sumaFila = 0;

    const cerrarFila = () => {
        const lado = Math.min(libreAncho, libreAlto);
        const grosor = sumaFila / lado;
        let avance = 0;
        fila.forEach(it => {
            const largo = it.area / grosor;
            if (libreAncho >= libreAlto) {
                // Fila en columna, pegada al borde izquierdo de lo que queda.
                cuadros.push({ indice: it.indice, x: x, y: y + avance, ancho: grosor, alto: largo });
            } else {
                cuadros.push({ indice: it.indice, x: x + avance, y: y, ancho: largo, alto: grosor });
            }
            avance += largo;
        });
        if (libreAncho >= libreAlto) { x += grosor; libreAncho -= grosor; }
        else { y += grosor; libreAlto -= grosor; }
        fila = []; sumaFila = 0;
    };

    items.forEach(it => {
        const lado = Math.min(libreAncho, libreAlto);
        if (fila.length > 0 &&
            peorProporcion(fila.concat(it), lado, sumaFila + it.area) > peorProporcion(fila, lado, sumaFila)) {
            cerrarFila();
        }
        fila.push(it);
        sumaFila += it.area;
    });
    if (fila.length > 0) cerrarFila();

    return cuadros;
};

// --- CUESTIONARIO DE REFERENCIA DE UN PERIODO ---
// Una encuesta se edita: se agrega una pregunta, se borra otra. Las respuestas
// viejas siguen guardando su calificación bajo el id de las preguntas que
// tenían, así que un periodo puede traer respuestas de dos cuestionarios
// distintos y el radar acabaría dibujando ejes de preguntas que ya no existen.
//
// La regla es la del periodo: lo contestado antes de la edición vale para su
// periodo con el cuestionario que había entonces, y del periodo siguiente en
// adelante manda el cuestionario actualizado. Aquí se decide cuál de los dos
// rige lo que se está mirando: si en el periodo hay aunque sea una respuesta
// del cuestionario de hoy, es que la edición ya ocurrió y manda el de hoy; si
// no hay ninguna, el periodo es anterior a la edición y manda el suyo, el que
// más respuestas tenga.
//
// No hace falta ninguna columna nueva: el juego de preguntas calificadas es la
// huella de la versión con la que se contestó. Lo que no distingue es un
// cambio de enunciado, que conserva el id de la pregunta.
window.cuestionarioDeReferencia = (respuestas, preguntasVigentes) => {
    const firmaDe = (r) => Object.keys(r.grades_json || {}).sort().join('|');

    // Las que dejan constancia —evidencia, firma y asistencia— no se califican
    // nunca, así que no están en `grades_json` de ninguna respuesta y no pueden
    // formar parte de la huella: incluyéndolas, la del cuestionario vigente no
    // casaría con ninguna y el radar se dibujaría siempre con el cuestionario
    // reconstruido, avisando además de una mezcla de versiones que no existe.
    const vigentes = (preguntasVigentes || [])
        .filter(p => p && p.id)
        .filter(p => !window.esPreguntaDeConstancia({ question_type: p.tipo }));
    const firmaVigente = vigentes.map(p => String(p.id)).sort().join('|');

    // Sin calificar no hay huella: esas respuestas no dicen de qué versión son.
    const conNotas = (respuestas || []).filter(r => Object.keys(r.grades_json || {}).length > 0);

    const conteoFirmas = {};
    conNotas.forEach(r => {
        const f = firmaDe(r);
        conteoFirmas[f] = (conteoFirmas[f] || 0) + 1;
    });

    let firmaElegida = '';
    if (firmaVigente && conteoFirmas[firmaVigente]) {
        firmaElegida = firmaVigente;
    } else {
        let mejor = 0;
        Object.keys(conteoFirmas).forEach(f => {
            if (conteoFirmas[f] > mejor) { mejor = conteoFirmas[f]; firmaElegida = f; }
        });
    }

    let preguntas;
    if (firmaElegida && firmaElegida === firmaVigente) {
        preguntas = vigentes.map(p => ({ id: String(p.id), texto: p.texto || '' }));
    } else {
        // El cuestionario de ese periodo ya no está en la base. Se reconstruye
        // con las llaves de las respuestas y con el enunciado que ellas mismas
        // guardaron al calificarse.
        const textos = {};
        conNotas.forEach(r => {
            Object.entries(r.grades_json || {}).forEach(([qKey, g]) => {
                if (textos[qKey]) return;
                if (g && typeof g === 'object') textos[qKey] = g.question || g.title || g.text || g.label || '';
            });
        });
        preguntas = (firmaElegida ? firmaElegida.split('|') : []).map(id => ({ id: id, texto: textos[id] || '' }));
    }

    return {
        preguntas: preguntas,
        esElVigente: !!firmaVigente && firmaElegida === firmaVigente,
        totalCalificadas: conNotas.length,
        deOtraVersion: conNotas.filter(r => firmaDe(r) !== firmaElegida).length
    };
};

// Cuántos renglones aguanta el rótulo de una punta del radar antes de
// recortarse. Con el porcentaje debajo son cuatro líneas de 10px.
window.MAX_LINEAS_ROTULO_RADAR = 3;

// El rótulo de una punta del radar, partido en renglones. Antes se partía de
// tres palabras en tres —'de responsabilidades' ya se salía— y el enunciado de
// más de 40 caracteres ni se intentaba: se sustituía entero por «Pregunta 3»,
// que es lo que dejaba media gráfica sin decir qué se estaba midiendo. Se
// reparte por ancho, no por palabras, y sólo se recorta con «…» lo que pase de
// los renglones que caben.
window.rotuloDeEje = (texto, anchoLienzo) => {
    // El presupuesto por renglón va atado al ancho real del lienzo: en un
    // teléfono, dos rótulos de 21 caracteres a los lados dejan al polígono sin
    // sitio donde dibujarse.
    const porLinea = (anchoLienzo && anchoLienzo < 360) ? 15 : 21;
    const maxLineas = window.MAX_LINEAS_ROTULO_RADAR;
    // Una palabra sola puede pasarse un poco del presupuesto sin estorbar a
    // nadie: el presupuesto es para que no se junten dos, y partir
    // 'Responsabilidades' por la mitad se lee peor que dejarla sobresalir.
    const topeDePalabra = Math.round(porLinea * 1.4);

    const palabras = String(texto == null ? '' : texto).trim().split(/\s+/).filter(Boolean);
    if (palabras.length === 0) return [''];

    const lineas = [];
    let actual = '';
    palabras.forEach(palabra => {
        let resto = palabra;
        // Una sola palabra más larga que el renglón se parte: contar palabras
        // no impide que un 'responsabilidades' se salga del ancho.
        while (resto.length > topeDePalabra) {
            if (actual) { lineas.push(actual); actual = ''; }
            lineas.push(resto.slice(0, porLinea));
            resto = resto.slice(porLinea);
        }
        if (resto.length > porLinea) {
            // Cabe, pero sólo ella: se lleva su renglón entero.
            if (actual) { lineas.push(actual); actual = ''; }
            lineas.push(resto);
            return;
        }
        if (!resto) return;
        if (!actual) actual = resto;
        else if (actual.length + 1 + resto.length <= porLinea) actual += ' ' + resto;
        else { lineas.push(actual); actual = resto; }
    });
    if (actual) lineas.push(actual);

    if (lineas.length <= maxLineas) return lineas;
    const corte = lineas.slice(0, maxLineas);
    let ultima = corte[maxLineas - 1];
    if (ultima.length > topeDePalabra - 1) ultima = ultima.slice(0, topeDePalabra - 1);
    corte[maxLineas - 1] = ultima.replace(/[\s,;.]+$/, '') + '…';
    return corte;
};

// Ejes del radar cuando se mira una sola encuesta: uno por cada pregunta del
// cuestionario de referencia y en su orden, no uno por cada llave que aparezca
// en las respuestas. Una pregunta que nadie ha contestado todavía no dibuja
// eje: valdría cero y se leería como que todos la fallaron.
window.ejesPorPregunta = (referencia, mapaPreguntas, textoUsuarios) => {
    const labels = [], puntos = [], usuarios = [], completos = [];
    let n = 1;
    referencia.preguntas.forEach(p => {
        const d = mapaPreguntas[p.id];
        if (!d || d.count === 0) { n++; return; }
        const enunciado = p.texto || d.labelText || '';
        // El enunciado va entero: quien lo recorta para que quepa en la
        // gráfica es `rotuloDeEje`, al dibujar. `Pregunta N` es sólo para la
        // que no tiene enunciado —una borrada, calificada antes de que la
        // calificación guardara el texto—, y N es su posición en el
        // cuestionario, contando también las que no dibujan eje.
        const label = enunciado || `Pregunta ${n}`;
        labels.push(label);
        puntos.push(Math.round(d.sum / d.count));
        usuarios.push(textoUsuarios(d));
        completos.push(enunciado || p.id);
        n++;
    });
    return { labels, puntos, usuarios, completos };
};

// Aviso bajo el título del radar cuando el periodo mezcla versiones.
window.avisoDeVersion = (referencia) => {
    const el = document.getElementById('aviso-version-encuesta');
    if (!el) return;
    if (!referencia || referencia.deOtraVersion === 0) { el.style.display = 'none'; el.innerText = ''; return; }
    const n = referencia.deOtraVersion;
    el.style.display = 'block';
    el.innerText = `${n} de ${referencia.totalCalificadas} respuestas se contestaron con otra versión del cuestionario y no entran en la gráfica; sí cuentan en participación y calificación.`;
};

// --- 1. PUNTO DE ENTRADA (SOLO DESCARGA DAfv<TOS) ---
// --- LO QUE SE DESCARGA PARA LAS ESTADÍSTICAS, Y CUÁNTO DURA ---
//
// La hoja se traía cada vez que se abría **todas las respuestas de la
// historia** —siete páginas, casi un mega por el cable en modo administrador—
// aunque se acabara de cerrar. Hoy se quedan en memoria (`descargaDeStats`)
// mientras dure la pantalla, y abrirla otra vez no cuesta nada.
//
// La contrapartida es que **no se entera sola de lo que escriben otros**: lo
// que califique alguien desde otro teléfono sale al pulsar el botón de volver a
// descargar del encabezado o al recargar, y el subtítulo dice de cuándo es lo
// que se ve. Lo que se escribe **desde este** sí la tira, porque va con
// `invalidarCacheDashboard`. Y se guarda junto al modo en que se descargó: en
// modo administrador entran las encuestas apagadas, así que cambiar de modo
// vuelve a descargar.
//
// No se reusan las respuestas de la tarjeta del panel, que era lo primero que
// se miró: allí sólo van las encuestas activas, desde el periodo más viejo de
// su gráfica y sin `id` ni `employee_area`, y aquí hace falta la historia
// entera de todas.
window.descargaDeStats = null;          // { modoAdmin, datos, en }
window.descargaDeStatsEnCurso = null;   // { modoAdmin, promesa }

window.descargarDatosDeStats = async () => {
    const p1 = window.todosLosEmpleadosData && window.todosLosEmpleadosData.length > 0
        ? Promise.resolve(null)
        : window.cargarDatosEmpleados();
        
    // Las encuestas inactivas salen de las estadísticas de todo el mundo
    // salvo del administrador, que es el único que las sigue viendo.
    let consultaEvals = sb.from('evaluations').select('*');
    if (!window.modoAdminActivo) consultaEvals = consultaEvals.eq('active', true);
    const p2 = consultaEvals;
    
    // Paginación automática (Batch Fetching)
    // Con `relevo_de`: la respuesta que contestó un relevo cuenta para él y
    // por separado de la suya propia.
    const camposRespuestas = await window.camposConApoyo('id, employee_id, evaluation_id, grades_json, review_status, submitted_at, employee_area');
    const fetchTodasLasRespuestas = async () => {
        let todasLasRespuestas = [];
        let rangoInicio = 0;
        const limitePorPagina = 1000;
        let hayMasDatos = true;

        while (hayMasDatos) {
            const { data, error } = await sb.from('evaluation_responses')
                .select(camposRespuestas)
                .order('submitted_at', { ascending: false })
                // Desempate: las firmas migradas comparten hora, y sin él unas
                // se repiten entre páginas y otras se pierden.
                .order('id', { ascending: false })
                .range(rangoInicio, rangoInicio + limitePorPagina - 1);

            if (error) throw error;
            todasLasRespuestas = todasLasRespuestas.concat(data);

            if (data.length < limitePorPagina) hayMasDatos = false;
            else rangoInicio += limitePorPagina;
        }
        return todasLasRespuestas;
    };

    // El cuestionario de hoy. Las respuestas guardan la calificación bajo
    // el id de la pregunta, así que sin esta lista no hay forma de saber
    // cuáles de esas preguntas siguen existiendo.
    // `question_type` hace falta para dejar fuera de la huella del
    // cuestionario las preguntas que no se califican —evidencia, firma y
    // asistencia—: nunca aparecen en `grades_json`, así que contándolas la
    // huella vigente no casaría jamás y toda respuesta se leería como «de
    // otra versión». Una columna que no se pide llega `undefined`, y eso
    // se lee como que sí se califica, que es lo de antes.
    const p3 = sb.from('evaluation_questions').select('id, evaluation_id, question_text, question_type, order_index').order('order_index');

    // Aquí iba una quinta consulta con la última foto de cada área, que
    // encabezaba su tarjeta en la comparativa. Se fue con la foto del área:
    // ya no se toma ninguna —lo que se necesite fotografiar se pide con una
    // pregunta de evidencia—, así que ese encabezado se habría quedado
    // clavado en la última foto de antes del cambio, con su fecha encima,
    // enseñándose durante años como si fuera el estado de hoy. Las que ya
    // se subieron se siguen viendo al abrir su respuesta.
    // Qué encuestas puntúan, que es lo que separa «nadie la ha calificado» de
    // «aquí no hay nada que calificar»: sin esto, una hecha sólo de las que
    // dejan constancia entraba en el divisor de «Calificación» y le cobraba
    // un cero a quien no la hubiera contestado. Va en la misma tanda; sin
    // ella todo se comporta como antes, que es que toda encuesta puntúa.
    const p4 = window.cargarEncuestasQuePuntuan();

    const [_, resEvals, rawResponses, resPreguntas] = await Promise.all([p1, p2, fetchTodasLasRespuestas(), p3, p4]);

    if (resEvals.error) throw new Error("Error evaluaciones: " + resEvals.error.message);

    const evalsList = resEvals.data || [];

    const catSet = new Set();
    evalsList.forEach(e => catSet.add(e.category || 'General'));
    const categories = Array.from(catSet).sort();

    // Si la consulta falla, el mapa queda vacío y la pantalla se comporta
    // como antes: los ejes salen de las respuestas y no del cuestionario.
    const preguntasPorEncuesta = {};
    (resPreguntas && resPreguntas.data ? resPreguntas.data : []).forEach(q => {
        const clave = String(q.evaluation_id);
        if (!preguntasPorEncuesta[clave]) preguntasPorEncuesta[clave] = [];
        preguntasPorEncuesta[clave].push({ id: String(q.id), texto: q.question_text || '', tipo: q.question_type || '' });
    });


    const datos = {
        evalsList,
        rawResponses,
        categories,
        preguntasPorEncuesta
    };
    return datos;
};

window.pintarSelloDescargaStats = () => {
    const el = document.getElementById('stats-descargado');
    if (!el) return;
    const d = window.descargaDeStats;
    const hace = d && window.antiguedadDeLaMedida ? window.antiguedadDeLaMedida(d.en) : '';
    el.textContent = hace ? ` · datos de ${hace}` : '';
};

// El botón del encabezado: gira mientras descarga y no se deja pulsar dos veces.
window.recargarStats = async () => {
    const btn = document.getElementById('btn-recargar-stats');
    if (btn) { btn.disabled = true; btn.classList.add('esta-actualizando'); }
    try {
        await window.cargarStatsEncuestasGlobales(true);
    } finally {
        if (btn) { btn.disabled = false; btn.classList.remove('esta-actualizando'); }
    }
};

window.cargarStatsEncuestasGlobales = async (forzar) => {
    if (!window.modoAdminActivo) return;   // sólo del administrador
    const container = document.getElementById('contenedor-modal-stats-encuestas');
    // Lo descargado se reusa mientras dure la pantalla (ver `descargaDeStats`),
    // y sólo entonces se ahorra el spinner: sin nada guardado, o forzando, se
    // dice que se está descargando.
    const modoAdmin = !!window.modoAdminActivo;
    const guardada = window.descargaDeStats;
    const reusar = !forzar && guardada && guardada.modoAdmin === modoAdmin;
    if (!reusar) container.innerHTML = '<div style="text-align:center; padding:50px; color:#64748b;"><div class="spinner"></div><br>Analizando datos históricos por lotes...</div>';

    try {
        // A quién le toca cada encuesta lo decide `leTocaEstaEncuesta` en los
        // cinco sitios donde esta pantalla cuenta asignadas, y en una encuesta
        // que pregunta antes si le aplica eso sale de lo que contestó cada
        // quien: sin la caché, el denominador vuelve a ser la plantilla entera
        // y el porcentaje de esa encuesta no significa nada.
        if (window.cargarDecisionesDeAplica) await window.cargarDecisionesDeAplica();
        // Y las vacaciones: un periodo relevado no es de quien se fue, sino de su relevo.
        if (window.cargarVacaciones) await window.cargarVacaciones();

        // Lo de arriba son cachés de la sesión, que se piden igual: cuestan nada
        // si ya están. Lo caro es lo de aquí abajo —todas las respuestas de la
        // historia, ~1 MB por el cable en modo administrador— y eso sí se
        // guarda, o cada vez que se abre la hoja se vuelve a bajar entero.
        if (reusar) {
            await Promise.all([window.cargarEncuestasQuePuntuan(),
                (window.todosLosEmpleadosData || []).length ? null : window.cargarDatosEmpleados()]);
            window.encuestasRawData = guardada.datos;
        } else {
            if (!window.descargaDeStatsEnCurso || window.descargaDeStatsEnCurso.modoAdmin !== modoAdmin) {
                const promesa = window.descargarDatosDeStats();
                window.descargaDeStatsEnCurso = { modoAdmin, promesa };
                promesa.finally(() => {
                    if (window.descargaDeStatsEnCurso && window.descargaDeStatsEnCurso.promesa === promesa) {
                        window.descargaDeStatsEnCurso = null;
                    }
                });
            }
            const datos = await window.descargaDeStatsEnCurso.promesa;
            window.descargaDeStats = { modoAdmin, datos, en: new Date() };
            window.encuestasRawData = datos;
        }
        window.pintarSelloDescargaStats();

        window.renderizarPanelEstadisticas('GLOBAL');

    } catch (e) {
        console.error("Error fatal en stats:", e);
        container.innerHTML = `<div style="text-align:center; padding:40px;"><h3 style="color:#ef4444;">Error de Conexión</h3><p>${e.message}</p></div>`;
    }
};


// Una respuesta está procesada en cuanto alguien la calificó, sea cual sea el
// veredicto: revisada, certificada, falsa o mal revisada. Lo que queda fuera
// son las que nadie ha tocado todavía.
window.procesadasDe = (d) => (d.reviewed || 0) + (d.certificadas || 0)
    + (d.falsas || 0) + (d.malRevisadas || 0);

// Cumplir el mínimo **en cada una** de sus encuestas no es lo mismo que
// cumplirlo en el promedio, y ésa es toda la diferencia entre este criterio y
// «Revisadas ≥80%»: quien saca un 100 y un 60 promedia 80 y aun así reprobó
// una. Se mira sobre lo que ya está calificado, porque una encuesta que nadie
// ha revisado todavía no dice nada de quien la contestó, y meterla aquí
// volvería a medir participación en lugar de puntaje. Quien no tiene ni una
// calificada no cumple ni deja de cumplir: queda fuera de la cuenta.
//
// El divisor es `puntuadas` y no `procesadasDe`, y ahí está la diferencia que
// importa: una encuesta hecha sólo de las que dejan constancia —una
// asistencia, una evidencia fotográfica, una firma— se guarda ya «Revisado»
// con `grades_json` vacío, así que contaba como procesada y **nunca** podía
// contar como ≥80%: quien pasó lista a una junta dejaba de «cumplir en todas»
// por haber asistido. Lo que no puntúa no se compara con ningún mínimo.
window.cumpleMinimoEnTodas = (fila) => {
    const puntuadas = fila.puntuadas || 0;
    return puntuadas > 0 && (fila.revisadasAltas || 0) >= puntuadas;
};

// Los dos contadores del criterio puestos en una fila que **es** una persona:
// la de un colaborador y la de cada figura del gráfico de personas. En las
// cachés por departamento, supervisor y puesto no se derivan —ahí no se puede,
// porque el grupo suma respuestas y no gente—: los suma el motor persona a
// persona cuando ya están contadas todas las respuestas.
window.conMinimoEnTodas = (fila) => {
    fila.personasEvaluadas = (fila.puntuadas || 0) > 0 ? 1 : 0;
    fila.personasAlMinimo = window.cumpleMinimoEnTodas(fila) ? 1 : 0;
    return fila;
};

// **La calificación se mide sobre las asignadas, no sobre lo que llegó.** Un
// departamento donde una persona de cuatro contestó y sacó 89 no va al 89%:
// va como va la gente que no ha contestado, que es cero. Promediando sólo lo
// calificado, el cuadro decía 76% con tres de sus cuatro figuras en gris —el
// número más visible de la pantalla diciendo lo contrario que el dibujo de
// debajo—, y de paso el criterio no se podía comparar con los de al lado, que
// sí miden sobre lo asignado.
//
// Lo que **no** entra en el divisor es lo contestado y todavía sin calificar:
// eso no dice nada de quien lo contestó y su cero sería el atraso del
// revisor, no el suyo. Es la misma regla que ya sostienen «Avance de
// revisión» y «80% Líderes», y la que hace que el número suba solo según se
// va revisando en vez de mezclar dos cosas. Lo que se falló —una respuesta
// falsa o mal revisada— tampoco puntúa ni ocupa sitio, que es lo que ya hacía
// `countScore`.
//
// **Y lo que no se califica entra igual**, porque sí se mide: una encuesta
// hecha sólo de las que dejan constancia vale 100 al entregarla, así que entra
// en `countScore` como cualquier otra y no entregarla cuenta como el cero que
// es. No necesita contadores aparte.
//
// Sin nada calificado y sin nada por contestar no hay divisor, y entonces se
// dice «sin calificar» en lugar de un 0% que se leería como haberlo hecho
// mal.
window.baseDeCalificacion = (d) => {
    const asignadas = d.assignedCount || 0;
    const contestadas = d.responses || 0;
    return (d.countScore || 0) + Math.max(0, asignadas - contestadas);
};

// Cómo les fue a los que sí la contestaron, que es la otra pregunta y la que
// respondía antes el criterio. Se queda en el globo, con su nombre, para que
// las dos cifras no se lean como la misma.
window.calificacionDeLoContestado = (d) => (d.countScore || 0) > 0
    ? window.pctTexto(d.sumScore / d.countScore / 100) : null;

// El porcentaje que se lee en pantalla. `Math.round` decía 100% con 478 de
// 480 —faltando dos— y 0% con 1 de 480, que son las dos cifras que nadie
// quiere ver mal: el 100% es el cierre total y el 0% es no haber empezado.
// Así que los dos extremos se reservan para lo exacto y lo de en medio se
// aparca en 99 y en 1.
//
// Admite las dos formas en que aparece la medida por la pantalla: una
// proporción ya hecha —`pctTexto(0.995)`— o la cuenta y su total
// —`pctTexto(478, 480)`—.
//
// Sólo vale para el texto. La geometría —el alto de un relleno, el de una
// barra— se sigue calculando con la proporción sin redondear, que para eso
// no tiene que caber en dos cifras.
window.pctTexto = (parte, total) => {
    const p = total === undefined
        ? Number(parte)
        : (Number(total) > 0 ? Number(parte) / Number(total) : 0);

    if (!isFinite(p) || p <= 0) return 0;
    if (p >= 1) return 100;

    const pct = Math.round(p * 100);
    if (pct >= 100) return 99;  // Le falta algo: no es cierre total.
    if (pct <= 0) return 1;     // Algo hay: no es no haber empezado.
    return pct;
};

// Lo que mide el desglose. Ordena las barras y es lo que pintan y dicen los
// cuadros, así que el conmutador del encabezado gobierna las dos formas.
// `valor` devuelve una proporción de 0 a 1 sobre las encuestas asignadas; la
// calificación es la excepción, que ya viene en porcentaje.
window.CRITERIOS_STATS = [
    { clave: 'participacion', etiqueta: 'Participación', nombre: 'contestadas', color: '#3b82f6', relleno: '#bfdbfe',
      valor: (d) => d.assignedCount > 0 ? (d.responses || 0) / d.assignedCount : 0 },
    // Cuánto lleva revisado quien califica, de todo lo que ya le contestaron.
    // Es el único criterio que no se mide sobre las asignadas: una encuesta
    // sin contestar no se le puede revisar a nadie, así que meterla en el
    // denominador volvería a medir participación en lugar del trabajo del
    // revisor. Por lo mismo, quien no tiene ni una respuesta no dice 0% sino
    // «sin contestar»: no hay revisión atrasada que reprocharle.
    { clave: 'avance_revision', etiqueta: 'Avance de revisión', nombre: 'de lo contestado', color: '#0891b2', relleno: '#a5f3fc',
      valor: (d) => (d.responses || 0) > 0 ? window.procesadasDe(d) / d.responses : 0,
      texto: (d) => (d.responses || 0) > 0
          ? `${window.pctTexto(window.procesadasDe(d), d.responses)}% · ${window.procesadasDe(d)}/${d.responses}`
          : 'sin contestar',
      // En una columna no cabe todo de una línea, así que el conteo baja al
      // segundo renglón.
      corto: (d) => (d.responses || 0) > 0
          ? { cifra: `${window.pctTexto(window.procesadasDe(d), d.responses)}%`, detalle: `${window.procesadasDe(d)}/${d.responses}` }
          : { cifra: '—', detalle: 'sin contestar' } },
    { clave: 'revisadas_altas', etiqueta: 'Revisadas ≥80%', nombre: 'revisadas ≥80%', color: '#047857', relleno: '#6ee7b7',
      valor: (d) => d.assignedCount > 0 ? (d.revisadasAltas || 0) / d.assignedCount : 0 },
    // El mismo 80%, pero persona a persona y en **todas** sus encuestas: aquí
    // no basta con que el promedio llegue. Por eso se mide sobre la gente
    // —cuántos de los que ya tienen algo calificado no bajaron del mínimo en
    // ninguna— y no sobre las encuestas, que es lo que ya dice el criterio de
    // arriba. Quien no tiene ni una calificada dice «sin calificar»: todavía
    // no cumple ni deja de cumplir.
    { clave: 'minimo_en_todas', etiqueta: '80% Líderes', nombre: 'al mínimo en todas', color: '#0f766e', relleno: '#99f6e4',
      valor: (d) => (d.personasEvaluadas || 0) > 0 ? (d.personasAlMinimo || 0) / d.personasEvaluadas : 0,
      texto: (d) => {
          const evaluadas = d.personasEvaluadas || 0;
          if (evaluadas === 0) return 'sin calificar';
          // Un cuadro que es una persona —el último nivel del desglose, y cada
          // figura del gráfico de personas— no puede decir «100% · 1/1
          // personas»: ahí se cumple o no se cumple.
          if (evaluadas === 1) return (d.personasAlMinimo || 0) > 0 ? 'cumple en todas' : 'no cumple en todas';
          return `${window.pctTexto(d.personasAlMinimo || 0, evaluadas)}% · ${d.personasAlMinimo || 0}/${evaluadas} personas`;
      },
      corto: (d) => {
          const evaluadas = d.personasEvaluadas || 0;
          if (evaluadas === 0) return { cifra: '—', detalle: 'sin calificar' };
          if (evaluadas === 1) return { cifra: (d.personasAlMinimo || 0) > 0 ? 'Sí' : 'No', detalle: 'en todas' };
          return { cifra: `${window.pctTexto(d.personasAlMinimo || 0, evaluadas)}%`, detalle: `${d.personasAlMinimo || 0}/${evaluadas}` };
      },
      // Este criterio cuenta además grupos de supervisor: uno cuenta en cuanto
      // tiene a **alguien** al mínimo. Un grupo entero sin nadie es otra cosa
      // que un grupo con uno solo, y el porcentaje de personas no lo separa.
      cuentaAlGrupo: (ficha) => window.cumpleMinimoEnTodas(ficha) },
    { clave: 'certificadas', etiqueta: 'Certificadas', nombre: 'certificadas', color: '#eab308', relleno: '#fde68a',
      valor: (d) => d.assignedCount > 0 ? (d.certificadas || 0) / d.assignedCount : 0 },
    // En anuladas y mal revisadas lo malo es tener muchas, así que el puesto #1
    // del cuadro es el que menos tiene y no el que más (`peorEsAlto`).
    { clave: 'falsas', etiqueta: 'Anuladas', nombre: 'anuladas', color: '#ef4444', relleno: '#fecaca',
      peorEsAlto: true,
      valor: (d) => d.assignedCount > 0 ? (d.falsas || 0) / d.assignedCount : 0 },
    { clave: 'mal_revisadas', etiqueta: 'Mal rev.', nombre: 'mal revisadas', color: '#a855f7', relleno: '#e9d5ff',
      peorEsAlto: true,
      valor: (d) => d.assignedCount > 0 ? (d.malRevisadas || 0) / d.assignedCount : 0 },
    // Sobre las asignadas: quien no contestó cuenta como cero (ver
    // `baseDeCalificacion`). Lo contestado y sin calificar no entra en el
    // divisor, así que sin nada que medir se dice «sin calificar» y no 0%.
    { clave: 'calificacion', etiqueta: 'Calificación', nombre: 'de calificación', color: '#16a34a', relleno: '#86efac',
      valor: (d) => {
          const base = window.baseDeCalificacion(d);
          return base > 0 ? (d.sumScore || 0) / 100 / base : 0;
      },
      texto: (d) => window.baseDeCalificacion(d) > 0
          ? `${window.pctTexto((d.sumScore || 0) / 100, window.baseDeCalificacion(d))}% de calificación`
          : 'sin calificar',
      corto: (d) => window.baseDeCalificacion(d) > 0
          ? { cifra: `${window.pctTexto((d.sumScore || 0) / 100, window.baseDeCalificacion(d))}%`, detalle: '' }
          : { cifra: '—', detalle: 'sin calificar' } },
    // Prontitud: qué parte del plazo quedaba sin gastar al contestar. Lleno es
    // pronto. Dentro del cuadro no se enseña esa proporción sino los días, que
    // es lo que se entiende sin explicación.
    { clave: 'prontitud', etiqueta: 'Prontitud', nombre: 'de prontitud', color: '#6366f1', relleno: '#c7d2fe',
      escalaRelativa: true,
      valor: (d) => d.countProntitud > 0 ? d.sumProntitud / d.countProntitud : 0,
      texto: (d) => d.countDias > 0 ? window.textoDias(d.sumDias / d.countDias) : 'sin datos' }
];

// Días con una cifra, y en horas cuando es menos de un día: «4.2 días» dice
// poco de una encuesta que se contesta la misma mañana.
window.textoDias = (dias) => {
    if (dias === null || dias === undefined || isNaN(dias)) return 'sin datos';
    if (dias < 1) {
        const horas = Math.round(dias * 24);
        return horas <= 1 ? 'menos de 1 h' : `${horas} h`;
    }
    return `${dias.toFixed(1)} días`;
};

// La cifra de una fila según el criterio: los días en prontitud, el porcentaje
// en los demás.
window.cifraDelCriterio = (fila) => {
    const criterio = window.criterioStats();
    if (criterio.texto) return criterio.texto(fila);
    return `${window.pctTexto(criterio.valor(fila))}% ${criterio.nombre}`;
};

window.criterioStats = () => window.CRITERIOS_STATS.find(c => c.clave === window.currentStatsSortCriterion)
    || window.CRITERIOS_STATS[0];

// La cifra de una columna. Es estrecha —78px en un teléfono—, así que lo que
// no cabe de una línea baja al segundo renglón. En un cuadro hay sitio para
// una sola línea larga y de eso se encarga `cifraDelCriterio`.
// La cifra pelada, para el renglón de dentro de un cuadro: sólo el número.
// Ahí al lado ya está el nombre del departamento y encima el título del
// gráfico dice qué se mide, así que repetir «contestadas» en cada cuadro
// gasta el ancho que necesita el nombre —y en avance de revisión el
// «798/800» de detrás llegaba a partir el renglón en dos—.
//
// «5.0 días» y «sin contestar» no son una palabra de adorno detrás de un
// número sino la medida entera, y se quedan.
window.cifraDesnudaDelCriterio = (fila) => {
    const { cifra, detalle } = window.cifraCortaDelCriterio(fila);
    return cifra === '—' ? detalle : cifra;
};

window.cifraCortaDelCriterio = (fila) => {
    const criterio = window.criterioStats();
    if (criterio.corto) return criterio.corto(fila);
    if (criterio.texto) return { cifra: criterio.texto(fila), detalle: '' };
    return { cifra: `${window.pctTexto(criterio.valor(fila))}%`, detalle: '' };
};

// La escala con la que se llena un nivel. Casi siempre es la absoluta, de 0 a
// 1. Prontitud es la excepción (`escalaRelativa`): en un mes de 31 días,
// contestar en 6 o en 7 son 81% y 77%, y en absoluto todos salían igual de
// llenos. Con la escala del nivel, el más rápido llena y el más lento vacía.
// Si van todos igual —menos de dos puntos entre el mejor y el peor— no se
// estira nada: amplificar ese ruido diría que uno va mal cuando no va peor
// que nadie.
window.escalaDelNivel = (filas) => {
    const criterio = window.criterioStats();
    if (!criterio.escalaRelativa) return null;

    const valores = (filas || [])
        .filter(d => criterio.clave !== 'prontitud' || (d.countProntitud || 0) > 0)
        .map(d => criterio.valor(d));
    if (valores.length < 2) return null;

    const min = Math.min.apply(null, valores);
    const max = Math.max.apply(null, valores);
    return (max - min > 0.02) ? { min: min, max: max } : null;
};

// Cuánto se llena una fila, de 0 a 100. Es geometría, así que va sin
// redondear: el rótulo es quien tiene que decir 99% cuando falta algo.
window.alturaDeCriterio = (fila, escala) => {
    const valor = window.criterioStats().valor(fila) || 0;
    const bruto = escala
        ? (valor - escala.min) / (escala.max - escala.min) * 100
        : valor * 100;
    return Math.min(100, Math.max(bruto, 0));
};

// La columna de un colaborador. Su fila usa otros nombres de campo, así que
// pasa por `filaCanonica`, y su rótulo lleva cuatro renglones —nombre, puesto,
// departamento y área— en lugar de uno. Es el último nivel: no se entra a
// ningún sitio desde aquí, y por eso no es clicable.
window.columnaDeColaborador = (emp, escala) => {
    const fila = window.filaCanonica(emp);
    const safeName = window.sanitizeForHTML(emp.name);
    const safeJob = window.sanitizeForHTML(emp.job);
    const safeDept = window.sanitizeForHTML(emp.dept);
    const safeArea = window.sanitizeForHTML(emp.area);

    return window.columnaDeCriterio({
        fila: fila,
        escala: escala,
        clicable: false,
        // Atenuado y con una línea más en el globo cuando le faltan
        // obligatorias, que es lo que la lista venía señalando.
        opacidad: emp.incompleto ? '0.6' : '',
        titulo: window.globoDeFila(`${safeName}&#10;📍 Área: ${safeArea}&#10;Departamento: ${safeDept}&#10;Puesto: ${safeJob}`, fila)
            + (emp.incompleto ? '&#10;¡Faltan Obligatorias!' : ''),
        rotulo: `<div class="stats-columna-rotulo-persona">
                <div class="stats-columna-persona-nombre">${safeName}</div>
                <div class="stats-columna-persona-puesto" title="${safeJob}">${safeJob}</div>
                <div class="stats-columna-persona-depto" title="${safeDept}">${safeDept}</div>
                <div class="stats-columna-persona-area" title="${safeArea}">📍 ${safeArea}</div>
            </div>`
    });
};

// Una columna del desglose en barras: la cifra del criterio arriba, una sola
// barra —la del criterio, como en los cuadros— y el rótulo debajo. La
// comparten los cinco niveles (departamento, puesto, supervisores y las dos
// listas de colaboradores), que antes repetían cada uno el mismo bloque de
// marcado con dos barras y cinco colores dentro.
window.columnaDeCriterio = ({ fila, escala, atributos, titulo, rotulo, opacidad, clicable = true }) => {
    const criterio = window.criterioStats();
    const { cifra, detalle } = window.cifraCortaDelCriterio(fila);
    const alto = window.alturaDeCriterio(fila, escala);
    // Los grupos de supervisor de esta columna, en los criterios que los
    // cuentan. Sin el porcentaje delante: la columna mide 78px en un teléfono
    // y el porcentaje ya está arriba, que es el de las personas.
    const grupos = window.gruposDeLaFila(fila);

    const estilo = (clicable ? '' : 'cursor:default;') + (opacidad ? `opacity:${opacidad};` : '');

    return `
        <div ${atributos || ''} title="${titulo}" class="stats-columna"${estilo ? ` style="${estilo}"` : ''}
            onmouseover="this.style.background='#f8fafc'; this.style.transform='translateY(-2px)';"
            onmouseout="this.style.background='transparent'; this.style.transform='none';">
            <div class="stats-columna-cifra" style="color:${criterio.color};">
                ${cifra}
                ${detalle ? `<span class="stats-columna-detalle">${detalle}</span>` : ''}
            </div>
            ${grupos ? `<div class="stats-columna-grupos" title="${window.LEYENDA_GRUPOS}">${window.textoGruposCorto(grupos)}</div>` : ''}
            <div class="stats-columna-barra">
                <div class="stats-columna-relleno" style="height:${alto}%; background:${criterio.color};"></div>
            </div>
            ${rotulo}
        </div>`;
};

window.currentStatsSortCriterion = sessionStorage.getItem('criterioStats') || 'participacion';

window.cambiarOrdenStats = (criterio) => {
    window.currentStatsSortCriterion = criterio;
    sessionStorage.setItem('criterioStats', criterio);
    // Sólo hay que repintar el desglose: los totales de arriba y el radar no
    // dependen del criterio. Y se repinta **el nivel que se esté mirando**, no
    // la raíz: cambiar de medida no es salirse del departamento en el que se
    // había entrado (ver `repintarNivelDesglose`).
    window.repintarNivelDesglose();
};


// --- POR DÓNDE SE CORTA EL DESGLOSE ---
// De qué habla cada fila del gráfico. Estaban escritos a mano en media docena
// de sitios —tres copias del mismo `getPuesto`, otras tres del mismo `getArea`—
// y cada corte nuevo obligaba a tocarlos todos.
//
// El empleado llega de `window.todosLosEmpleadosData`, que unas pantallas
// llenan con los nombres de la base y otras con los suyos, así que cada
// ayudante mira los dos.
window.deptDeEmpleado = (e) => (e.department || e.departamento || e.dept || "Sin Departamento").trim();
window.supDeEmpleado = (e) => (e.sup || e.supervisor || e.supervisor_name || "Sin Supervisor").trim();
window.puestoDeEmpleado = (e) => (e.puesto || e.Puesto || "").trim() || "Sin Puesto";

window.areaDeEmpleado = (e) => {
    if (e.areas && e.areas.name) return e.areas.name;
    if (e.area && typeof e.area === 'object' && e.area.name) return e.area.name;
    if (e.area && typeof e.area === 'string' && e.area.trim() !== '') return e.area.trim();
    return "Sin Área";
};

// Los encargos los trae `cargarDatosEmpleados` desde que este desglose existe.
// Si la columna todavía no está en la base —la añade un script de sql/— llegan
// vacíos y todo el mundo cae en «Sin encargos», que es lo que de verdad hay.
window.encargosDeEmpleado = (e) => window.normalizarEncargos(e && e.encargos);

// **El desglose por encargos reparte a una persona en varias filas**, porque un
// encargo no es como el puesto: se llevan varios a la vez. Quien tiene
// «Seguridad» y «Capacitación» suma sus encuestas en las dos filas, que es lo
// que se está preguntando —cómo va la gente de seguridad, cómo va la de
// capacitación—, y por eso la suma de las filas de este corte pasa del total de
// la plantilla. La cifra del encabezado no se saca sumando filas sino de
// `universo`, la fila que cuenta a cada quien una sola vez.
window.DIMENSIONES_DESGLOSE = [
    { clave: 'departamento', etiqueta: 'Departamento', cache: 'statsCache',
      alTocar: 'verStatsDetalleDepto',   valores: (e) => [window.deptDeEmpleado(e)] },
    { clave: 'puesto', etiqueta: 'Puesto', cache: 'puestoCache',
      alTocar: 'verStatsDetallePuesto',  valores: (e) => [window.puestoDeEmpleado(e)] },
    { clave: 'area', etiqueta: 'Área', cache: 'areaCache',
      alTocar: 'verStatsDetalleArea',    valores: (e) => [window.areaDeEmpleado(e)] },
    { clave: 'encargos', etiqueta: 'Encargos', cache: 'encargoCache', varias: true,
      alTocar: 'verStatsDetalleEncargo',
      valores: (e) => {
          const suyos = window.encargosDeEmpleado(e);
          return suyos.length ? suyos : ['Sin encargos'];
      } }
];

// Nadie lee `window.dimensionDesglose` a pelo: `sessionStorage` puede traer un
// corte de una versión anterior, y todo lo que no esté en la lista es
// departamento. Es lo mismo que hace `formaDesgloseActual`.
window.dimensionStats = () => window.DIMENSIONES_DESGLOSE.find(d => d.clave === window.dimensionDesglose)
    || window.DIMENSIONES_DESGLOSE[0];

window.dimensionStatsPor = (clave) => window.DIMENSIONES_DESGLOSE.find(d => d.clave === clave)
    || window.DIMENSIONES_DESGLOSE[0];

// Los contadores de una fila de caché, todos a cero. Los cinco cortes y el
// universo llevan exactamente los mismos, que es lo que permite sumarlos con un
// solo recorrido y lo que hace que `valorDeCriterio` mida cualquiera de ellos
// sin saber de cuál viene. Una caché nueva que quiera dibujarse aquí sale de
// esta función y no de un literal copiado.
window.filaVaciaStats = () => ({
    employeesCount: 0, personasAsignadas: 0, assignedCount: 0, responses: 0,
    reviewed: 0, certificadas: 0, falsas: 0, malRevisadas: 0, revisadasAltas: 0,
    // De las procesadas, las que traen alguna pregunta calificada. No es lo
    // mismo que `procesadasDe`: lo que sólo deja constancia se procesa solo y
    // no puntúa. Ver `cumpleMinimoEnTodas`.
    puntuadas: 0,
    personasAlMinimo: 0, personasEvaluadas: 0, sumScore: 0, countScore: 0,
    sumDias: 0, countDias: 0, sumProntitud: 0, countProntitud: 0,
    empleados: []
});

// --- 2. MOTOR DE CÁLCULO Y RENDERIZADO ---
window.renderizarPanelEstadisticas = (categoriaFiltro, periodoFiltro = 'CURRENT') => {
    const raw = window.encuestasRawData;
    if (!raw) return;

    const container = document.getElementById('contenedor-modal-stats-encuestas');
    
    let evalsList = raw.evalsList;
    if (categoriaFiltro !== 'GLOBAL') {
        evalsList = evalsList.filter(e => (e.category || 'General') === categoriaFiltro);
    }

    // --- NUEVA LÓGICA: DETECTAR FRECUENCIA DOMINANTE ---
    let maxFreq = 'once';
    const freqWeight = { 'once':0, 'weekly':1, 'biweekly':2, 'monthly':3, 'quarterly':4, 'semiannual':5, 'yearly':6, 'biennial':7 };

    const evalMap = {};
    evalsList.forEach(e => {
        const f = e.frequency || 'once';
        if (freqWeight[f] > freqWeight[maxFreq]) maxFreq = f;

        evalMap[e.id] = {
            // La fila entera, para las reglas que necesitan `mode`,
            // `target_employees` y demás campos que este resumen no copia. A
            // quién le toca la encuesta lo decide `leTocaEstaEncuesta` desde
            // aquí, así que el resumen no vuelve a parsear los destinatarios.
            encuesta: e,
            title: e.title,
            category: e.category || "General",
            is_obligatory: e.is_obligatory !== false,
            evaluates_area: e.evaluates_area === true,
            frequency: f,
            // Desde cuándo cuenta la encuesta, que es el origen desde el que se
            // miden los días que se tardó en contestarla. Manda la fecha puesta
            // a mano sobre la de alta: una copia nace hoy y sin esto los días
            // de una respuesta anterior saldrían negativos.
            alta: window.inicioDeEncuesta(e)
        };
    });

    // --- NUEVA LÓGICA: GENERAR OPCIONES DE VIAJE EN EL TIEMPO ---
    const isYearlyMode = (maxFreq === 'yearly' || maxFreq === 'biennial');
    
    // Resetear filtro si hay choque de formatos (Ej. de Mensual a Anual)
    if (periodoFiltro !== 'CURRENT') {
        if (isYearlyMode && periodoFiltro.includes('-')) periodoFiltro = 'CURRENT';
        else if (!isYearlyMode && !periodoFiltro.includes('-')) periodoFiltro = 'CURRENT';
    }

    const availablePeriods = new Set();
    raw.rawResponses.forEach(r => {
        if (!evalMap[r.evaluation_id]) return;
        const d = new Date(r.submitted_at);
        if (isYearlyMode) {
            availablePeriods.add(d.getFullYear().toString());
        } else {
            const m = String(d.getMonth() + 1).padStart(2, '0');
            availablePeriods.add(`${d.getFullYear()}-${m}`);
        }
    });
    
    const periodosArray = Array.from(availablePeriods).sort((a,b) => b.localeCompare(a));

    const statsCache = {};
    const puestoCache = {};
    const areaCache = {};
    const encargoCache = {};
    // El nivel entero contado **una vez por persona**. Es lo que dice la cifra
    // del encabezado del gráfico: sumar las filas del corte por encargos daría
    // de más, porque ahí una persona está en varias.
    const universo = window.filaVaciaStats();
    // Una fila por persona, con su ficha y sus mismos contadores. Es lo que
    // convierte cada figura del gráfico de personas en alguien con nombre: el
    // cuadro guarda la lista de ids y el dibujo saca de aquí a quién le toca
    // cada figura, cuánto lleva y qué decir en el globo.
    const porEmpleado = {};
    const getDept = window.deptDeEmpleado;
    const getSup = window.supDeEmpleado;
    const getPuesto = window.puestoDeEmpleado;
    const getAreaEmp = window.areaDeEmpleado;

    // A qué filas suma cada persona: la de su departamento, la de su
    // supervisor, la de su puesto, la de su área y una por cada encargo que
    // lleve. Se arma una vez y se recorre en cada contador, que es lo que evita
    // el cuarteto de `if`s repetido diez veces —y lo que hacía que añadir un
    // corte obligara a tocarlos todos—.
    const filasDeGrupo = {};
    const filaDe = (cache, clave) => {
        if (!cache[clave]) cache[clave] = window.filaVaciaStats();
        return cache[clave];
    };

    let totalAsignadasGlobal = 0;
    const radarGroupingUsersAssigned = {};

    // **Las vacaciones.** El tramo que mira cada encuesta —su periodo en
    // «Periodo actual», el mes o el año elegidos mirando atrás—, contra el que
    // se decide si esa encuesta está relevada para alguien. Si lo está entera,
    // a quien se fue no se le cuenta, y a su relevo se le suma una asignación
    // por cada persona que cubre. Sin frecuencia no hay tramo, y lo de «única
    // vez» no se releva.
    const ahoraStats = new Date();
    const ventanaStats = (info) => {
        if (!info || !info.frequency || info.frequency === 'once') return null;
        if (periodoFiltro === 'CURRENT') {
            const p = typeof window.periodoVigente === 'function' ? window.periodoVigente(info.frequency, ahoraStats) : null;
            return p && p.fin ? p : null;
        }
        if (periodoFiltro.includes('-')) {
            const [y, m] = periodoFiltro.split('-').map(Number);
            return { inicio: new Date(y, m - 1, 1), fin: new Date(y, m, 1) };
        }
        const y = parseInt(periodoFiltro);
        return { inicio: new Date(y, 0, 1), fin: new Date(y + 1, 0, 1) };
    };
    const hayVacaciones = (window.VACACIONES || []).length > 0;
    const relevosConApoyo = new Set((window.VACACIONES || [])
        .filter(v => v.relevo_id != null).map(v => String(v.relevo_id)));
    const relevadaPara = (info, empId) => {
        if (!hayVacaciones) return false;
        const ventana = ventanaStats(info);
        return !!ventana && window.encuestaRelevadaEnTramo(info.encuesta, empId, ventana.inicio, ventana.fin);
    };
    const apoyosEnVentana = (info, empId) => {
        if (!relevosConApoyo.has(String(empId))) return 0;
        const ventana = ventanaStats(info);
        if (!ventana) return 0;
        return new Set(window.apoyosDelRelevo(empId, [info.encuesta], ventana.inicio, ventana.fin)
            .map(a => String(a.ausente.id))).size;
    };

    // Lo mismo para los desgloses por colaborador, que cuentan sus asignadas
    // por su cuenta: con el tramo del filtro que se está mirando, **la suya**
    // (0 o 1) y **las que cubre** por vacaciones de otros. Separadas, porque
    // «¡Faltan Obligatorias!» habla sólo de la suya.
    window.asignacionesDeStats = (ev, emp, tieneEquipo) => {
        const info = { encuesta: ev, frequency: ev.frequency || 'once' };
        const suya = window.leTocaEstaEncuesta(ev, emp, tieneEquipo) && !relevadaPara(info, emp.id) ? 1 : 0;
        return { suya, cubiertas: apoyosEnVentana(info, emp.id) };
    };

    window.todosLosEmpleadosData.forEach(e => {
        if (e.isActive === false) return; // <-- NUEVO: Excluir inactivos del universo asignado
        const dept = getDept(e);
        const sup = getSup(e);
        const empId = String(e.id);

        // NUEVO: Agregado contador "certificadas", "malRevisadas" y "revisadasAltas"
        // `personasAsignadas` es la gente de la que habla el gráfico de personas:
        // los que tienen al menos una encuesta de este filtro. No es la
        // plantilla entera (`employeesCount`) a propósito: a quien no le toca
        // ninguna encuesta no le puede tocar ninguna respuesta, así que su
        // figura no podría colorearse nunca y sólo engordaría el gris.
        if (!statsCache[dept]) statsCache[dept] = Object.assign(window.filaVaciaStats(), { supervisors: {} });
        if (!statsCache[dept].supervisors[sup]) statsCache[dept].supervisors[sup] = window.filaVaciaStats();

        let empAssignments = 0;

        const empPuestoKey = getPuesto(e);

        // Las filas de este empleado, en el orden del catálogo de cortes. El
        // departamento lleva además la de su supervisor, que es el nivel de
        // dentro y no un corte suyo.
        const suyas = [statsCache[dept], statsCache[dept].supervisors[sup], filaDe(puestoCache, empPuestoKey)];
        suyas.push(filaDe(areaCache, getAreaEmp(e)));
        window.dimensionStatsPor('encargos').valores(e)
            .forEach(encargo => suyas.push(filaDe(encargoCache, encargo)));
        suyas.push(universo);
        filasDeGrupo[empId] = suyas;

        suyas.forEach(fila => { fila.employeesCount++; });

        porEmpleado[empId] = {
            nombre: e.name || e.nombre || 'Sin nombre',
            departamento: dept, supervisor: sup, puesto: empPuestoKey, area: getAreaEmp(e),
            assignedCount: 0, responses: 0, reviewed: 0, certificadas: 0, falsas: 0,
            malRevisadas: 0, revisadasAltas: 0, puntuadas: 0, personasAlMinimo: 0, personasEvaluadas: 0, sumScore: 0, countScore: 0,
            sumDias: 0, countDias: 0, sumProntitud: 0, countProntitud: 0
        };
        
        // Se calcula una vez por persona y no por encuesta: `tieneEquipoDirecto`
        // recorre la plantilla entera.
        const tieneEquipoEste = window.tieneEquipoDirecto(e.id);

        evalsList.forEach(ev => {
             const info = evalMap[ev.id];

             // Lo relevado no es suyo en ese tramo: lo cubre su relevo. Y lo
             // que cubre él por las vacaciones de otro sí lo es.
             const suya = window.leTocaEstaEncuesta(ev, e, tieneEquipoEste) && !relevadaPara(info, empId);
             const cubiertas = apoyosEnVentana(info, empId);

             if (suya || cubiertas > 0) {
                 empAssignments += (suya ? 1 : 0) + cubiertas;
                 const radarKey = categoriaFiltro === 'GLOBAL' ? info.category : info.title;
                 if (!radarGroupingUsersAssigned[radarKey]) radarGroupingUsersAssigned[radarKey] = new Set();
                 radarGroupingUsersAssigned[radarKey].add(empId);
             }
        });

        suyas.forEach(fila => { fila.assignedCount += empAssignments; });
        totalAsignadasGlobal += empAssignments;

        porEmpleado[empId].assignedCount = empAssignments;

        // Sólo entra en la lista quien tiene algo asignado: son las figuras
        // que se van a dibujar, y su cuenta es `personasAsignadas`.
        if (empAssignments > 0) {
            suyas.forEach(fila => {
                fila.personasAsignadas++;
                fila.empleados.push(empId);
            });
        }
    });

    const uniqueResponseMap = {};
    const now = new Date();
    const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();

        raw.rawResponses.forEach(r => {
            const info = evalMap[r.evaluation_id];
            if (!info) return;

            // --- NUEVO FILTRO: IGNORAR RESPUESTAS DE USUARIOS NO ASIGNADOS ---
            const empObj = window.todosLosEmpleadosData.find(e => String(e.id) === String(r.employee_id));
            if (!empObj || empObj.isActive === false) return; // Ignoramos si no existe o está inactivo

            // Una respuesta de apoyo es de quien la contestó cubriendo a otro:
            // la encuesta no tiene por qué tocarle a él, así que lo que se mira
            // es que le tocara a quien cubría. Una propia en un tramo que se le
            // relevó entero no cuenta: ese tramo es de su relevo.
            const deApoyo = window.esRespuestaDeApoyo(r);
            if (deApoyo) {
                const ausente = window.todosLosEmpleadosData.find(e => String(e.id) === String(r.relevo_de));
                if (!ausente || !window.leTocaEstaEncuesta(info.encuesta, ausente, window.tieneEquipoDirecto(ausente.id))) return;
            } else {
                if (!window.leTocaEstaEncuesta(info.encuesta, empObj, window.tieneEquipoDirecto(empObj.id))) {
                    return; // ⛔ Contestó, pero la encuesta no iba dirigida a esta persona. Se ignora.
                }
                if (relevadaPara(info, empObj.id)) return;
            }
            // -------------------------------------------------------------------

            const subDate = new Date(r.submitted_at);
            const subYear = subDate.getFullYear();
            const subMonth = subDate.getMonth();
        
        let validForPeriod = false;

        if (periodoFiltro === 'CURRENT') {
            let expirada = false;
            if (info.frequency && info.frequency !== 'once') {
                switch (info.frequency) {
                    case 'weekly':
                        const diaSemanaActual = now.getDay() || 7;
                        const inicioSemana = new Date(now);
                        inicioSemana.setHours(0,0,0,0);
                        inicioSemana.setDate(now.getDate() - diaSemanaActual + 1);
                        expirada = subDate < inicioSemana;
                        break;
                    case 'biweekly':
                        const quincenaActual = now.getDate() <= 15 ? 1 : 2;
                        const subQuincena = subDate.getDate() <= 15 ? 1 : 2;
                        expirada = (currentYear !== subYear) || (currentMonth !== subMonth) || (quincenaActual !== subQuincena);
                        break;
                    case 'monthly':
                        expirada = (currentYear !== subYear) || (currentMonth !== subMonth);
                        break;
                    case 'quarterly':
                        const subQuarter = Math.floor(subMonth / 3);
                        const currentQuarter = Math.floor(currentMonth / 3);
                        expirada = (currentYear !== subYear) || (currentQuarter !== subQuarter);
                        break;
                    case 'semiannual':
                        const subHalf = Math.floor(subMonth / 6);
                        const currentHalf = Math.floor(currentMonth / 6);
                        expirada = (currentYear !== subYear) || (currentHalf !== subHalf);
                        break;
                    case 'yearly':
                        expirada = subDate < window.periodoDeDoceMeses(new Date()).inicio;
                        break;
                    case 'biennial':
                        expirada = (currentYear - subYear) >= 2;
                        break;
                }
            }
            validForPeriod = !expirada;
        } else {
            // Evaluando historial (Modo Viaje en el Tiempo)
            if (periodoFiltro.includes('-')) {
                const [targetYear, targetMonth] = periodoFiltro.split('-');
                if (subYear === parseInt(targetYear) && subMonth === (parseInt(targetMonth) - 1)) {
                    validForPeriod = true;
                }
            } else {
                if (subYear === parseInt(periodoFiltro)) {
                    validForPeriod = true;
                }
            }
        }

        if (validForPeriod) {
            // Las de apoyo, aparte de la suya y una por persona cubierta: si los
            // dos tienen la misma encuesta, esa semana cuentan las dos.
            const key = `${r.employee_id}_${r.evaluation_id}` + (deApoyo ? `_apoyo_${r.relevo_de}` : '');
            // Mantiene el último intento válido para el periodo seleccionado
            if (!uniqueResponseMap[key]) {
                uniqueResponseMap[key] = r;
            }
        }
    });
    
    const dataset = Object.values(uniqueResponseMap);

    let totalContestadas = dataset.length;
    let totalRevisadas = 0; // Agrupa Revisadas y Certificadas para el progreso global
    // Y de ésas, las que traen algo calificado: es el divisor de la
    // «Calificación Promedio» del encabezado. `totalRevisadas` sigue diciendo
    // cuántas se procesaron, que es otra cosa y es lo que lee su pie.
    let totalPuntuadas = 0;
    let totalScoreSum = 0;
    let totalDiasAtencion = 0;
    let countDiasAtencion = 0;
    
    const evalPerfMap={};
    const radarPerfMap={};
    const areaPerfMap={};
    let evaluaAreas=false;
    evalsList.forEach(ev=>{
    if(evalMap[ev.id]&&evalMap[ev.id].evaluates_area)evaluaAreas=true;
    });
    if(evaluaAreas){
    window.todosLosEmpleadosData.forEach(e=>{
    if(e.isActive===false)return;
    let empArea="Sin Área";
    if(e.area&&typeof e.area==='string'&&e.area.trim()!==""){
    empArea=e.area.trim();
    }else if(e.area&&typeof e.area==='object'&&e.area.name){
    empArea=e.area.name;
    }else{
    empArea=getDept(e);
    }
    if(!areaPerfMap[empArea])areaPerfMap[empArea]={sum:0,count:0,details:{},users:new Set(),userStats:{}};
    });
    }
    const isSingleEvalMode=categoriaFiltro!=='GLOBAL'&&evalsList.length===1;
    const radarQuestionsMap={};
    dataset.forEach(r => {
        const empObj = window.todosLosEmpleadosData.find(e => String(e.id) === String(r.employee_id));
        if (!empObj || empObj.isActive === false) return; // <-- NUEVO: Ignorar respuestas de inactivos
        const empId = String(r.employee_id);

        const dept = getDept(empObj);
        const sup = getSup(empObj);
        const empPuestoKey = getPuesto(empObj);
        const evalInfo = evalMap[r.evaluation_id];
        const title = evalInfo.title;
        const radarKey = categoriaFiltro === 'GLOBAL' ? evalInfo.category : evalInfo.title;

        // Cuánto tardó en atenderla desde que le apareció como pendiente, y qué
        // parte del plazo le quedaba sin gastar al enviarla. Se guardan en la
        // respuesta como el puntaje, para que los desgloses por colaborador no
        // tengan que volver a calcularlos.
        r.diasAtencion = null;
        r.prontitud = null;
        const marca = window.origenDelPendiente(evalInfo.frequency, evalInfo.alta, empObj, new Date(r.submitted_at));
        if (marca) {
            const transcurrido = new Date(r.submitted_at) - marca.origen;
            r.diasAtencion = Math.max(0, transcurrido) / 86400000;
            if (marca.cierre) {
                const plazo = marca.cierre - marca.origen;
                // Sin plazo no hay prontitud que medir: las encuestas de una
                // sola vez no tienen periodo que gastar.
                if (plazo > 0) r.prontitud = Math.max(0, Math.min(1, 1 - Math.max(0, transcurrido) / plazo));
            }
        }

        // La fila de la persona lleva los mismos contadores que su
        // departamento, y se incrementa al lado de ellos: es la que rellena su
        // propia figura en el gráfico de personas y la que cuenta su globo.
        const suya = porEmpleado[empId];

        // Las filas a las que suma esta respuesta: los cortes de esa persona
        // —departamento, supervisor, puesto, área y cada encargo—, el universo
        // y la suya propia. Todos los contadores de aquí abajo se incrementan
        // igual en todas, que es lo que permitió que añadir un corte no fuera
        // repetir un `if` más en cada uno.
        const filas = (filasDeGrupo[empId] || []).concat(suya ? [suya] : []);

        filas.forEach(fila => { fila.responses++; });

        const sumarTiempos = (fila) => {
            if (!fila) return;
            if (r.diasAtencion !== null) {
                fila.sumDias = (fila.sumDias || 0) + r.diasAtencion;
                fila.countDias = (fila.countDias || 0) + 1;
            }
            if (r.prontitud !== null) {
                fila.sumProntitud = (fila.sumProntitud || 0) + r.prontitud;
                fila.countProntitud = (fila.countProntitud || 0) + 1;
            }
        };
        filas.forEach(sumarTiempos);
        if (r.diasAtencion !== null) { totalDiasAtencion += r.diasAtencion; countDiasAtencion++; }

        if(!evalPerfMap[title]) evalPerfMap[title] = { sum: 0, countRevisadas: 0, countTotal: 0 };
        evalPerfMap[title].countTotal++;
        
        // Clasificación detallada para las barras
        const CONTADOR_DE_ESTADO = {
            'Falsa': 'falsas', 'Certificada': 'certificadas',
            'Revisado': 'reviewed', 'Mal Revisada': 'malRevisadas'
        };
        const contador = CONTADOR_DE_ESTADO[r.review_status];
        if (contador) filas.forEach(fila => { fila[contador]++; });
        
        // 1. CALCULAMOS EL PUNTAJE PARA TODAS LAS RESPUESTAS
        const grades = r.grades_json || {};
        let sumScore = 0; let qCount = 0;
        
        Object.entries(grades).forEach(([qKey, g]) => {
            qCount++;
            let qScore = 0;
            let qTitle = qKey;
            
            if (g && typeof g === 'object') {
                if(g.type === 'numeric_score') qScore = (parseFloat(g.percentage) || 0);
                else if (g.type === 'list_match' && Array.isArray(g.items)) {
                    const ok = g.items.filter(i=>i.status==='correct').length;
                    const tot = Math.max(g.items.length, 1);
                    qScore = ((ok/tot)*100);
                } else { if(g.status === 'correct') qScore = 100; }
                
                if (g.question) qTitle = g.question;
                else if (g.title) qTitle = g.title;
                else if (g.text) qTitle = g.text;
                else if (g.label) qTitle = g.label;
            } else if (g === 'correct') {
                qScore = 100;
            }
            
            sumScore += qScore;
            
            if (isSingleEvalMode && (r.review_status === 'Revisado' || r.review_status === 'Certificada')) {
                if (!radarQuestionsMap[qKey]) radarQuestionsMap[qKey] = { sum: 0, count: 0, users: new Set(), labelText: qTitle };
                radarQuestionsMap[qKey].sum += qScore;
                radarQuestionsMap[qKey].count++;
                radarQuestionsMap[qKey].users.add(empId);
            }
        });
        
        // **Una respuesta sin ninguna pregunta calificada no sacó cero**, y lo
        // que vale depende de su encuesta:
        //
        // - Si la encuesta **no puntúa** —la hecha sólo de las que dejan
        //   constancia: una asistencia, una evidencia, una firma— vale **100**:
        //   ahí entregarla es todo lo que se pide, así que entregar es cumplir.
        //   Quien no la entregó no tiene respuesta y cuenta como cero sobre las
        //   asignadas, como en cualquier otra.
        // - Si la encuesta **sí puntúa**, es que nadie la ha calificado todavía,
        //   y eso no dice nada: vale `null` y no se promedia con nada. Su cero
        //   sería el atraso del revisor y no el de quien contestó.
        const finalScore = qCount > 0 ? (sumScore / qCount)
            : (window.encuestaPuntua(r.evaluation_id) ? null : window.PUNTAJE_POR_ENTREGAR);
        r.finalScoreCalculated = finalScore; // Guardar para el drilldown (vistas secundarias)

        const procesada = ['Revisado', 'Certificada', 'Falsa', 'Mal Revisada'].includes(r.review_status);

        // 2. CONTADOR DE REVISADAS ALTAS (Para cualquier evaluación procesada que supere 80%)
        if (procesada && finalScore !== null && finalScore >= 80) {
            filas.forEach(fila => { fila.revisadasAltas = (fila.revisadasAltas || 0) + 1; });
        }

        // 2b. Y cuántas de las procesadas traen puntaje, que es el divisor de
        // «80% Líderes»: sin esto, lo que no puntúa contaba como una encuesta
        // más que nunca llegaba al mínimo. Ver `cumpleMinimoEnTodas`.
        if (procesada && finalScore !== null) {
            filas.forEach(fila => { fila.puntuadas = (fila.puntuadas || 0) + 1; });
        }

        // Lo procesado se cuenta igual tenga puntaje o no: el revisor no tiene
        // nada pendiente con una encuesta que se revisa sola, y de esa cuenta
        // vive «Avance de revisión».
        if (r.review_status === 'Revisado' || r.review_status === 'Certificada') totalRevisadas++;

        // 3. Lógica Global Original: Tanto Revisado como Certificada suman puntos y cuentan como progreso general
        if (finalScore !== null && (r.review_status === 'Revisado' || r.review_status === 'Certificada')) {
        filas.forEach(fila => { fila.sumScore += finalScore; fila.countScore++; });
        totalPuntuadas++;
        totalScoreSum += finalScore;
            
            evalPerfMap[title].sum += finalScore;
            evalPerfMap[title].countRevisadas++;

            if (!isSingleEvalMode) {
                if (!radarPerfMap[radarKey]) radarPerfMap[radarKey] = { sum: 0, count: 0, users: new Set() };
                radarPerfMap[radarKey].sum += finalScore;
                radarPerfMap[radarKey].count++;
                radarPerfMap[radarKey].users.add(empId);
            }

            if(evalInfo.evaluates_area){
            let empArea="Sin Área";
            if(r.employee_area&&r.employee_area!=='Sin Área'){
            empArea=r.employee_area;
            }else if(empObj.area&&empObj.area.trim()!==""){
            empArea=empObj.area.trim();
            }else{
            empArea=getDept(empObj);
            }
            const deptoAsignado=getDept(empObj);
            const nombreConDepto=empObj.name?`${empObj.name} (${deptoAsignado})`:'Desconocido';
            if(!areaPerfMap[empArea])areaPerfMap[empArea]={sum:0,count:0,details:{},users:new Set(),userStats:{}};
            areaPerfMap[empArea].sum+=finalScore;
            areaPerfMap[empArea].count++;
            areaPerfMap[empArea].users.add(nombreConDepto);
                if(!areaPerfMap[empArea].userStats[empId]){
                areaPerfMap[empArea].userStats[empId]={name:empObj.name,dept:deptoAsignado,puesto:empPuestoKey,sum:0,count:0};
                }
                areaPerfMap[empArea].userStats[empId].sum+=finalScore;
                areaPerfMap[empArea].userStats[empId].count++;
            if(!areaPerfMap[empArea].details[title])areaPerfMap[empArea].details[title]={sum:0,count:0,users:new Set()};
            areaPerfMap[empArea].details[title].sum+=finalScore;
            areaPerfMap[empArea].details[title].count++;
            areaPerfMap[empArea].details[title].users.add(nombreConDepto);
            }
        }
    });

    // Quién cumple el mínimo en todas sus encuestas es una cuenta de **gente**,
    // no de respuestas, así que se hace aquí, cuando ya están contadas todas:
    // cada persona se resuelve con lo suyo y suma uno en su departamento, en su
    // supervisor y en su puesto. Sumarlo dentro del bucle de respuestas contaría
    // a la misma persona una vez por encuesta.
    Object.entries(porEmpleado).forEach(([empId, ficha]) => {
        window.conMinimoEnTodas(ficha);
        if (!ficha.personasEvaluadas) return;

        (filasDeGrupo[empId] || []).forEach(fila => {
            fila.personasEvaluadas = (fila.personasEvaluadas || 0) + 1;
            fila.personasAlMinimo = (fila.personasAlMinimo || 0) + ficha.personasAlMinimo;
        });
    });


    const radarLabels=[];
    const radarDataPoints=[];
    const radarUserStats=[];
    const radarFullLabels=[];
    let referenciaCuestionario=null;
    if(isSingleEvalMode){
    const evalTitle=evalsList[0].title;
    referenciaCuestionario=window.cuestionarioDeReferencia(
        dataset.filter(r=>r.review_status==='Revisado'||r.review_status==='Certificada'),
        raw.preguntasPorEncuesta?raw.preguntasPorEncuesta[String(evalsList[0].id)]:[]
    );
    const uniqueAssigned=radarGroupingUsersAssigned[evalTitle]?radarGroupingUsersAssigned[evalTitle].size:0;
    const ejes=window.ejesPorPregunta(referenciaCuestionario,radarQuestionsMap,
        (d)=>`${d.users.size} de ${uniqueAssigned} usuarios`);
    radarLabels.push(...ejes.labels);
    radarDataPoints.push(...ejes.puntos);
    radarUserStats.push(...ejes.usuarios);
    radarFullLabels.push(...ejes.completos);
    }else{
    Object.keys(radarPerfMap).sort().forEach(key=>{
    const d=radarPerfMap[key];
    const avg=d.count>0?window.pctTexto(d.sum/d.count/100):0;
    const uniqueParticipating=d.users.size;
    const uniqueAssigned=radarGroupingUsersAssigned[key]?radarGroupingUsersAssigned[key].size:0;
    radarLabels.push(key);
    radarDataPoints.push(avg);
    radarUserStats.push(`${uniqueParticipating} de ${uniqueAssigned} usuarios`);
    radarFullLabels.push(key);
    });
    }

    window.encuestasStatsCacheForDrilldown = {
        statsCache,
        puestoCache,
        areaCache,
        encargoCache,
        universo,
        porEmpleado,
        cleanResponses: dataset,
        activeEvalsList: evalsList
    };

    let areasHtml = '';
    if (Object.keys(areaPerfMap).length > 0) {
        areasHtml = `
        <div class="stats-seccion" style="border-color:#fbcfe8; box-shadow:0 4px 6px -1px rgba(190, 24, 93, 0.05);">
            <div class="stats-seccion-encabezado" style="border-bottom-color:#fdf2f8;">
                <h3 class="stats-seccion-titulo" style="color:#be185d;">📍 Comparativa de Desempeño por Áreas</h3>
                <span style="font-size:0.8rem; color:#be185d; font-weight:600;">Evaluaciones enfocadas en áreas</span>
            </div>
            <!-- Las áreas no se apilan: van en fila y se arrastran con el dedo,
                 que es lo que evita que esta sección se coma la pantalla. -->
            <div class="stats-carrusel hide-scrollbar">
                ${window.renderAreaStats(areaPerfMap)}
            </div>
        </div>`;
    }

    try {
        const participacionGlobal = window.pctTexto(totalContestadas, totalAsignadasGlobal);
        const porcentajeRevision = window.pctTexto(totalRevisadas, totalContestadas);
        const globalAvgScore = totalPuntuadas > 0 ? window.pctTexto(totalScoreSum / totalPuntuadas / 100) : 0;
        const promedioDias = countDiasAtencion > 0 ? (totalDiasAtencion / countDiasAtencion) : null;
        
        const getColor = window.getColorScore || ((s) => s >= 80 ? '#166534' : '#ef4444');
        const colorGlobalScore = getColor(globalAvgScore);

        const optionsHtml = ['GLOBAL', ...raw.categories].map(c =>
            `<option value="${c}" ${c === categoriaFiltro ? 'selected' : ''}>${c === 'GLOBAL' ? '🏆 Todas las Categorías' : '📂 ' + c}</option>`
        ).join('');

        // Generar HTML para el selector de periodo (Viaje en el tiempo)
        let periodOptionsHtml = `<option value="CURRENT" ${periodoFiltro === 'CURRENT' ? 'selected' : ''}>⏳ Periodo Actual</option>`;
        periodosArray.forEach(p => {
            let label = p;
            if (p.includes('-')) {
                const [y, m] = p.split('-');
                const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
                label = `${meses[parseInt(m)-1]} ${y}`;
            }
            periodOptionsHtml += `<option value="${p}" ${periodoFiltro === p ? 'selected' : ''}>🕒 ${label}</option>`;
        });

        const filtroContainer = document.getElementById('encabezado-filtro-stats');
        if (filtroContainer) {
            // El aspecto de la fila y de los desplegables lo pone .stats-filtros
            // en estilos.css; aquí sólo queda el color de cada uno.
            filtroContainer.innerHTML = `
                <select id="global-stats-filter" onchange="window.renderizarPanelEstadisticas(this.value, document.getElementById('global-period-filter') ? document.getElementById('global-period-filter').value : 'CURRENT')"
                    style="color:#1e40af; background:#eff6ff;">
                    ${optionsHtml}
                </select>
                <select id="global-period-filter" onchange="window.renderizarPanelEstadisticas(document.getElementById('global-stats-filter').value, this.value)"
                    style="color:#0f766e; background:#f0fdf4;">
                    ${periodOptionsHtml}
                </select>
            `;
        }
        const universoContainer = document.getElementById('stats-universo-count');
        if (universoContainer) {
            universoContainer.innerText = `${totalAsignadasGlobal} asignadas`;
        }

        let html = `
        <div class="stats-resumen">
            <div class="stats-tarjeta">
                <div class="stats-tarjeta-rotulo">Participación</div>
                <div class="stats-tarjeta-cifra" style="color:#3b82f6;">${participacionGlobal}<span>%</span></div>
                <div class="stats-tarjeta-pie">${totalContestadas} de ${totalAsignadasGlobal} realizadas</div>
            </div>
            <div class="stats-tarjeta">
                <div class="stats-tarjeta-rotulo">Progreso Revisión</div>
                <div class="stats-tarjeta-cifra" style="color:#10b981;">${porcentajeRevision}<span>%</span></div>
                <div class="stats-tarjeta-pie">${totalRevisadas} de ${totalContestadas} procesadas</div>
            </div>
            <div class="stats-tarjeta" style="border-bottom: 4px solid ${colorGlobalScore};">
                <div class="stats-tarjeta-rotulo">Calificación Promedio</div>
                <div class="stats-tarjeta-cifra" style="color:#1e293b;">${globalAvgScore}<span>%</span></div>
                <div class="stats-tarjeta-pie">Considera cumplimiento</div>
            </div>
            <div class="stats-tarjeta">
                <div class="stats-tarjeta-rotulo">Tiempo de Atención</div>
                <div class="stats-tarjeta-cifra" style="color:#6366f1;">${window.textoDias(promedioDias).replace(/ (días|h)$/, '<span> $1</span>')}</div>
                <div class="stats-tarjeta-pie">${countDiasAtencion > 0 ? 'Desde que abre el periodo' : 'Sin datos en este periodo'}</div>
            </div>
        </div>

        ${areasHtml}
        
        <div class="stats-seccion">
            <div class="stats-seccion-encabezado">
                <h3 class="stats-seccion-titulo">Desglose</h3>
                <!-- Los cuatro cortes no caben de ancho en un teléfono, así que
                     este conmutador se arrastra como el de los criterios. -->
                <div class="stats-conmutador stats-conmutador--desliza hide-scrollbar" id="conmutador-dimension">
                    ${window.DIMENSIONES_DESGLOSE.map(d =>
                        `<button data-dimension="${d.clave}" onclick="window.cambiarDimensionDesglose('${d.clave}')">${d.etiqueta}</button>`).join('')}
                </div>
                <div class="stats-conmutador" id="conmutador-forma">
                    <button data-forma="cuadros" onclick="window.cambiarFormaDesglose('cuadros')">Cuadros</button>
                    <button data-forma="personas" onclick="window.cambiarFormaDesglose('personas')">Personas</button>
                    <button data-forma="barras" onclick="window.cambiarFormaDesglose('barras')">Barras</button>
                </div>
                <div class="stats-conmutador stats-conmutador--desliza hide-scrollbar" id="conmutador-criterio">
                    ${window.CRITERIOS_STATS.map(c => `<button data-criterio="${c.clave}" onclick="window.cambiarOrdenStats('${c.clave}')">${c.etiqueta}</button>`).join('')}
                </div>
            </div>
            <div id="desglose-container"></div>
        </div>

        <div class="stats-seccion" id="stats-seccion-radar">
            <div style="border-bottom:1px solid #f1f5f9; padding-bottom:12px; margin-bottom:15px;">
                <h3 id="titulo-radar-text" class="stats-seccion-titulo">Panorama de cumplimiento</h3>
            </div>

            <div id="stats-radar-wrapper" style="width: 100%; max-width: 400px; margin: 0 auto; display:block;">
                <h4 id="radar-title" style="text-align:center; color:#64748b; font-size:0.85rem; text-transform:uppercase; margin-bottom:10px;">
                    ${categoriaFiltro === 'GLOBAL' ? 'Promedio por categoría' : 'Detalle de Evaluaciones: ' + categoriaFiltro}
                </h4>
                <div id="aviso-version-encuesta" style="display:none; background:#fffbeb; border:1px solid #fde68a; color:#92400e; font-size:0.75rem; line-height:1.35; border-radius:8px; padding:8px 10px; margin-bottom:10px;"></div>
                <div style="position: relative; width: 100%; height: 300px;">
                    <canvas id="stats-radar-chart"></canvas>
                </div>
            </div>
        </div>

        <div class="stats-seccion">
            <h3 class="stats-seccion-titulo" style="border-bottom:1px solid #f1f5f9; padding-bottom:10px; margin-bottom:15px;">📝 Por Tipo de Encuesta</h3>
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr)); gap:15px;">
                ${window.renderMiniTable(evalPerfMap)}
            </div>
        </div>`;

        container.innerHTML = html;
        window.avisoDeVersion(referenciaCuestionario);
        window.pintarDesglose();

        if (radarLabels.length > 0) {
            const ctx = document.getElementById('stats-radar-chart');
            if (window.statsRadarChart) window.statsRadarChart.destroy();
            
            // El ancho del lienzo decide cuánto texto cabe por renglón, así
            // que se mide antes de partir los rótulos.
            const anchoRadar = ctx && ctx.parentElement ? ctx.parentElement.clientWidth : 0;
            const formattedLabels = radarLabels.map((label, idx) => {
                const lines = window.rotuloDeEje(label, anchoRadar);
                lines.push(`${radarDataPoints[idx]}%`);
                return lines;
            });

            window.statsRadarChart = new Chart(ctx, {
                type: 'radar',
                data: {
                    labels: formattedLabels,
                    datasets: [{
                        label: 'Promedio',
                        data: radarDataPoints,
                        backgroundColor: 'rgba(34, 197, 94, 0.2)',
                        borderColor: '#22c55e',
                        pointBackgroundColor: '#166534',
                        borderWidth: 2,
                        pointRadius: 4,
                        pointHoverRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        r: {
                            angleLines: { display: true, color: '#f1f5f9' },
                            grid: { color: '#e2e8f0' },
                            pointLabels: { font: { size: 10, weight: 'bold' }, color: '#334155', display: true },
                            suggestedMin: 0, suggestedMax: 100, ticks: { display: false, stepSize: 20 }
                        }
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: 'rgba(15, 23, 42, 0.9)',
                            padding: 10,
                            callbacks: {
                                // El rótulo de la punta puede venir recortado;
                                // aquí es donde se lee el enunciado entero.
                                title: function(items) {
                                    if (!items || items.length === 0) return '';
                                    return radarFullLabels[items[0].dataIndex] || '';
                                },
                                label: function(context) {
                                    const index = context.dataIndex;
                                    const uStat = radarUserStats[index] || "";
                                    return [`Promedio: ${context.parsed.r}%`, `(${uStat})`];
                                }
                            }
                        }
                    }
                },
                plugins: [{
                    afterDatasetsDraw(chart) {
                        const { ctx } = chart;
                        // El número del centro es el mismo que el del recuadro
                        // «Calificación Promedio»: la media de las respuestas,
                        // redondeada una sola vez. Promediar las puntas de la
                        // gráfica daría otra cosa —cada punta ya viene
                        // redondeada y todas pesarían igual sin importar
                        // cuántas respuestas hay detrás—, y por eso el centro
                        // decía 81% donde el recuadro decía 80%.
                        const avg = globalAvgScore;

                        const totalU=new Set();
                        const totalA=new Set();
                        if(isSingleEvalMode){
                        Object.values(radarQuestionsMap).forEach(d=>d.users.forEach(u=>totalU.add(u)));
                        }else{
                        Object.values(radarPerfMap).forEach(d=>d.users.forEach(u=>totalU.add(u)));
                        }
                        Object.values(radarGroupingUsersAssigned).forEach(s=>s.forEach(u=>totalA.add(u)));
                        const textPart=`${totalU.size} de ${totalA.size} usuarios`;
                        
                        const x = chart.scales.r.xCenter;
                        const y = chart.scales.r.yCenter;
                        
                        ctx.save();
                        ctx.textAlign = "center";
                        ctx.textBaseline = "middle";
                        ctx.lineWidth = 4;
                        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";

                        ctx.font = "bolder 1.5rem -apple-system, BlinkMacSystemFont, sans-serif";
                        ctx.fillStyle = "#166534";
                        ctx.strokeText(avg + "%", x, y - 8);
                        ctx.fillText(avg + "%", x, y - 8);
                        
                        ctx.font = "bold 0.7rem -apple-system, BlinkMacSystemFont, sans-serif";
                        ctx.fillStyle = "#64748b";
                        ctx.strokeText(textPart, x, y + 14);
                        ctx.fillText(textPart, x, y + 14);
                        
                        ctx.restore();
                    }
                }]
            });
        } else {
            // Sin datos que dibujar, la sección se esconde entera: ya no queda
            // nada debajo del radar que la justifique.
            const seccionRadar = document.getElementById('stats-seccion-radar');
            if (seccionRadar) seccionRadar.style.display = 'none';
        }

    } catch(e) {
        console.error("Error visual stats:", e);
        document.getElementById('contenedor-modal-stats-encuestas').innerHTML = `<div style="color:red; padding:20px;">Error visual: ${e.message}</div>`;
    }
};

// Redibuja el radar con el recorte que se esté mirando: un departamento, el
// grupo de un supervisor o un puesto. El título de la sección es lo único que
// dice a qué recorte pertenece lo que muestra la gráfica.
// El recorte que enseña el radar. Los dos primeros argumentos son los niveles
// del departamento; el tercero, `grupo`, es un corte de los que no tienen
// supervisores debajo —el puesto, el área o un encargo— y llega como
// `{ dimension, valor }`, que es lo que sabe qué gente cae dentro sin que esta
// función tenga que conocer cada corte.
window.actualizarRadarDOM = (deptName = null, supName = null, grupo = null) => {
    const cache = window.encuestasStatsCacheForDrilldown;
    if (!cache || !cache.activeEvalsList) return;

    let tituloBase = 'Panorama de cumplimiento';

    if (grupo && grupo.valor) {
        tituloBase = `Panorama · ${grupo.dimension.etiqueta}: ${grupo.valor}`;
    } else if (deptName && supName) {
        tituloBase = `Panorama: ${supName}`;
    } else if (deptName) {
        tituloBase = `Panorama: ${deptName}`;
    }

    const tituloEl = document.getElementById('titulo-radar-text');
    if (tituloEl) tituloEl.innerText = tituloBase;

    const getDept = window.deptDeEmpleado;
    const getSup = window.supDeEmpleado;

    const validEmpIds = new Set();
    window.todosLosEmpleadosData.forEach(e => {
         if (e.isActive === false) return; // Los dados de baja no cuentan en el radar
         const d = getDept(e);
         const s = getSup(e);

         if (grupo && grupo.valor) {
             if (grupo.dimension.valores(e).indexOf(grupo.valor) >= 0) validEmpIds.add(String(e.id));
         } else if (deptName && supName) {
             if (d === deptName && s === supName) validEmpIds.add(String(e.id));
         } else if (deptName) {
             if (d === deptName) validEmpIds.add(String(e.id));
         } else {
             validEmpIds.add(String(e.id));
         }
    });

    const radarMap = {};
    const assignedMap = {};
    // Media del recorte, con la misma definición que el recuadro de
    // «Calificación Promedio»: se suma el promedio de cada respuesta y se
    // redondea una sola vez, al final.
    let sumaRecorte = 0;
    let conteoRecorte = 0;
    const activeEvalsMap = {};
    cache.activeEvalsList.forEach(e => activeEvalsMap[e.id] = e);
    
    const filterEl = document.getElementById('global-stats-filter');
    const currentFilter = filterEl ? filterEl.value : 'GLOBAL';

    window.todosLosEmpleadosData.forEach(e => {
        if (e.isActive === false) return; // <-- NUEVO: Doble filtro por seguridad
        if (!validEmpIds.has(String(e.id))) return;
        cache.activeEvalsList.forEach(ev => {
             const asignacion = window.asignacionesDeStats
                 ? window.asignacionesDeStats(ev, e, window.tieneEquipoDirecto(e.id))
                 : { suya: window.leTocaEstaEncuesta(ev, e, window.tieneEquipoDirecto(e.id)) ? 1 : 0, cubiertas: 0 };
             if (asignacion.suya || asignacion.cubiertas) {
                 const radarKey = currentFilter === 'GLOBAL' ? (ev.category || 'General') : ev.title;
                 if (!assignedMap[radarKey]) assignedMap[radarKey] = new Set();
                 assignedMap[radarKey].add(String(e.id));
             }
        });
    });

    // --- NUEVO: Detectar Single Eval Mode en el Drilldown ---
    const evalsInCat = currentFilter === 'GLOBAL' ? cache.activeEvalsList : cache.activeEvalsList.filter(e => (e.category || 'General') === currentFilter);
    const isSingleEvalMode = currentFilter !== 'GLOBAL' && evalsInCat.length === 1;
    const radarQuestionsMap = {}; // Caché para el Drilldown

    const respuestasDelRecorte = [];
    cache.cleanResponses.forEach(r => {
        if (r.review_status !== 'Revisado' && r.review_status !== 'Certificada') return;
        const evalInfo = activeEvalsMap[r.evaluation_id];
        if (!evalInfo) return;
        if (!validEmpIds.has(String(r.employee_id))) return;
        respuestasDelRecorte.push(r);

        const radarKey = currentFilter === 'GLOBAL' ? (evalInfo.category || 'General') : evalInfo.title;

        const grades = r.grades_json || {};
        let sumScore = 0; let qCount = 0;
        
        Object.entries(grades).forEach(([qKey, g]) => {
            qCount++;
            let qScore = 0;
            let qTitle = qKey;
            
            if (g && typeof g === 'object') {
                if(g.type === 'numeric_score') qScore = (parseFloat(g.percentage) || 0);
                else if (g.type === 'list_match' && Array.isArray(g.items)) {
                    const ok = g.items.filter(i=>i.status==='correct').length;
                    const tot = Math.max(g.items.length, 1);
                    qScore = ((ok/tot)*100);
                } else { if(g.status === 'correct') qScore = 100; }
                
                if (g.question) qTitle = g.question;
                else if (g.title) qTitle = g.title;
                else if (g.text) qTitle = g.text;
                else if (g.label) qTitle = g.label;
            } else if (g === 'correct') {
                qScore = 100;
            }
            
            sumScore += qScore;
            
            if (isSingleEvalMode) {
                if (!radarQuestionsMap[qKey]) radarQuestionsMap[qKey] = { sum: 0, count: 0, users: new Set(), labelText: qTitle };
                radarQuestionsMap[qKey].sum += qScore;
                radarQuestionsMap[qKey].count++;
                radarQuestionsMap[qKey].users.add(String(r.employee_id));
            }
        });
        
        // Sin nada calificado, lo que vale lo dice su encuesta: la que no
        // puntúa se mide por la entrega —100— y la que sí, es que nadie la ha
        // revisado todavía y no se promedia con nada. Es la misma regla del
        // bucle principal.
        const sinPuntaje = qCount === 0 && window.encuestaPuntua(r.evaluation_id);
        if (sinPuntaje) return;

        const finalScore = qCount > 0 ? (sumScore / qCount) : window.PUNTAJE_POR_ENTREGAR;
        sumaRecorte += finalScore;
        conteoRecorte++;

        if (!isSingleEvalMode) {
            if (!radarMap[radarKey]) radarMap[radarKey] = { sum: 0, count: 0, users: new Set() };
            radarMap[radarKey].sum += finalScore;
            radarMap[radarKey].count++;
            radarMap[radarKey].users.add(String(r.employee_id));
        }
    });

    const radarLabels = [];
    const radarDataPoints = [];
    const radarUserStats = [];
    const radarFullLabels = [];
    
    const totalU = new Set();
    const totalA = new Set();
    
    let referenciaCuestionario = null;
    if (isSingleEvalMode) {
        const evalTitle = evalsInCat[0].title;
        const preguntasDeLaBase = window.encuestasRawData && window.encuestasRawData.preguntasPorEncuesta
            ? window.encuestasRawData.preguntasPorEncuesta[String(evalsInCat[0].id)]
            : [];
        referenciaCuestionario = window.cuestionarioDeReferencia(respuestasDelRecorte, preguntasDeLaBase);

        const uniqueAssigned = assignedMap[evalTitle] ? assignedMap[evalTitle].size : 0;
        const ejes = window.ejesPorPregunta(referenciaCuestionario, radarQuestionsMap,
            (d) => `${d.users.size} de ${uniqueAssigned} usuarios`);
        radarLabels.push(...ejes.labels);
        radarDataPoints.push(...ejes.puntos);
        radarUserStats.push(...ejes.usuarios);
        radarFullLabels.push(...ejes.completos);

        referenciaCuestionario.preguntas.forEach(p => {
            const d = radarQuestionsMap[p.id];
            if (d) d.users.forEach(u => totalU.add(u));
        });
        if (assignedMap[evalTitle]) assignedMap[evalTitle].forEach(u => totalA.add(u));
    } else {
        Object.keys(radarMap).sort().forEach(key => {
            const d = radarMap[key];
            const avg = d.count > 0 ? window.pctTexto(d.sum / d.count / 100) : 0;
            const uniqueParticipating = d.users.size;
            const uniqueAssigned = assignedMap[key] ? assignedMap[key].size : 0;
            
            radarLabels.push(key);
            radarDataPoints.push(avg);
            radarUserStats.push(`${uniqueParticipating} de ${uniqueAssigned} usuarios`);
            radarFullLabels.push(key);
            
            d.users.forEach(u => totalU.add(u));
            if (assignedMap[key]) assignedMap[key].forEach(u => totalA.add(u));
        });
    }

    // El recorte que se esté mirando lo dice el título de la sección; aquí sólo
    // va cómo están agrupadas las puntas de la gráfica.
    const radarTitleEl = document.getElementById('radar-title');
    if (radarTitleEl) {
        radarTitleEl.innerText = currentFilter === 'GLOBAL' ? 'Promedio por categoría' : 'Detalle de Evaluaciones: ' + currentFilter;
    }
    window.avisoDeVersion(referenciaCuestionario);

    const ctx = document.getElementById('stats-radar-chart');
    const seccionRadar = document.getElementById('stats-seccion-radar');

    if (radarLabels.length > 0 && ctx) {
        if (seccionRadar) seccionRadar.style.display = 'block';
        if (window.statsRadarChart) window.statsRadarChart.destroy();
        
        const anchoRadar = ctx && ctx.parentElement ? ctx.parentElement.clientWidth : 0;
        const formattedLabels = radarLabels.map((label, idx) => {
            const lines = window.rotuloDeEje(label, anchoRadar);
            lines.push(`${radarDataPoints[idx]}%`);
            return lines;
        });

        window.statsRadarChart = new Chart(ctx, {
            type: 'radar',
            data: {
                labels: formattedLabels,
                datasets: [{
                    label: 'Promedio',
                    data: radarDataPoints,
                    backgroundColor: 'rgba(34, 197, 94, 0.2)',
                    borderColor: '#22c55e',
                    pointBackgroundColor: '#166534',
                    borderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    r: {
                        angleLines: { display: true, color: '#f1f5f9' },
                        grid: { color: '#e2e8f0' },
                        pointLabels: { font: { size: 10, weight: 'bold' }, color: '#334155', display: true },
                        suggestedMin: 0, suggestedMax: 100, ticks: { display: false, stepSize: 20 }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        padding: 10,
                        callbacks: {
                            title: function(items) {
                                if (!items || items.length === 0) return '';
                                return radarFullLabels[items[0].dataIndex] || '';
                            },
                            label: function(context) {
                                const index = context.dataIndex;
                                const uStat = radarUserStats[index] || "";
                                return [`Promedio: ${context.parsed.r}%`, `(${uStat})`];
                            }
                        }
                    }
                }
            },
            plugins: [{
                afterDatasetsDraw(chart) {
                    const { ctx } = chart;
                    const avg = conteoRecorte > 0 ? window.pctTexto(sumaRecorte / conteoRecorte / 100) : 0;

                    const totalU=new Set();
                    const totalA=new Set();
                    if(isSingleEvalMode){
                    Object.values(radarQuestionsMap).forEach(d=>d.users.forEach(u=>totalU.add(u)));
                    }else{
                    Object.values(radarMap).forEach(d=>d.users.forEach(u=>totalU.add(u)));
                    }
                    Object.values(assignedMap).forEach(s=>s.forEach(u=>totalA.add(u)));
                    const textPart=`${totalU.size} de ${totalA.size} usuarios`;
                    
                    const x = chart.scales.r.xCenter;
                    const y = chart.scales.r.yCenter;
                    
                    ctx.save();
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";
                    ctx.lineWidth = 4;
                    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";

                    ctx.font = "bolder 1.5rem -apple-system, BlinkMacSystemFont, sans-serif";
                    ctx.fillStyle = "#166534";
                    ctx.strokeText(avg + "%", x, y - 8);
                    ctx.fillText(avg + "%", x, y - 8);
                    
                    ctx.font = "bold 0.7rem -apple-system, BlinkMacSystemFont, sans-serif";
                    ctx.fillStyle = "#64748b";
                    ctx.strokeText(textPart, x, y + 14);
                    ctx.fillText(textPart, x, y + 14);
                    
                    ctx.restore();
                }
            }]
        });
    } else {
        if (seccionRadar) seccionRadar.style.display = 'none';
    }
};

window.renderMiniTable = (dataMap) => {
    const keys = Object.keys(dataMap).sort((a,b) => {
        const sa = dataMap[a].countRevisadas > 0 ? (dataMap[a].sum/dataMap[a].countRevisadas) : 0;
        const sb = dataMap[b].countRevisadas > 0 ? (dataMap[b].sum/dataMap[b].countRevisadas) : 0;
        return sb - sa;
    });
    const getColor = window.getColorScore || ((s) => s >= 80 ? '#166534' : '#ef4444');
    let h = '';
    keys.forEach(k => {
        const d = dataMap[k];
        if (d.countRevisadas === 0) return;
        const avg = window.pctTexto(d.sum / d.countRevisadas / 100);
        const col = getColor(avg);
        h += `
        <div style="background:white; border:1px solid #f1f5f9; padding:15px; border-radius:10px; box-shadow:0 1px 2px rgba(0,0,0,0.02);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
                <div style="font-size:0.9rem; color:#334155; font-weight:600; min-width:0;">${k}</div>
                <div style="text-align:right; flex-shrink:0;">
                    <span style="display:inline-block; background:${col}20; color:${col}; padding:3px 8px; border-radius:6px; font-weight:bold; font-size:0.85rem;">${avg}%</span>
                    <div style="font-size:0.7rem; color:#94a3b8; margin-top:3px; white-space:nowrap;">(${d.countRevisadas} rev.)</div>
                </div>
            </div>
            <div style="width:100%; height:6px; background:#f1f5f9; border-radius:3px; overflow:hidden;">
                <div style="width:${avg}%; height:100%; background:${col}; border-radius:3px;"></div>
            </div>
        </div>`;
    });
    return h || '<div style="color:#cbd5e1; font-style:italic;">Sin datos revisados aún</div>';
};

window.renderAreaStats=(areaMap)=>{
const keys=Object.keys(areaMap).sort((a,b)=>{
const avgA=areaMap[a].count>0?areaMap[a].sum/areaMap[a].count:-1;
const avgB=areaMap[b].count>0?areaMap[b].sum/areaMap[b].count:-1;
if(avgB===avgA)return a.localeCompare(b);
return avgB-avgA;
});
const getColor=window.getColorScore||((s)=>s>=80?'#166534':'#ef4444');
let h='';
keys.forEach((k,index)=>{
const d=areaMap[k];
const avg=d.count>0?window.pctTexto(d.sum/d.count/100):0;
const col=d.count>0?getColor(avg):'#94a3b8';
const medal=d.count>0?`#${index+1}`:'-';
let usersHtml='';
if(d.userStats&&Object.keys(d.userStats).length>0){
const userKeys=Object.keys(d.userStats).sort((a,b)=>{
const uA=d.userStats[a];
const uB=d.userStats[b];
const avgA=Math.round(uA.sum/uA.count);
const avgB=Math.round(uB.sum/uB.count);
return avgB-avgA;
});
userKeys.forEach(uid=>{
const u=d.userStats[uid];
const uAvg=window.pctTexto(u.sum/u.count/100);
const uCol=getColor(uAvg);
const puestoText=u.puesto?u.puesto:'Sin Puesto';
usersHtml+=`
<div style="display:flex; justify-content:space-between; align-items:center; padding:5px 0; border-bottom:1px solid #f8fafc;">
<div style="display:flex; flex-direction:column; padding-right:10px;">
<span style="color:#334155; font-weight:600; font-size:0.8rem; line-height:1.2;">${u.name}</span>
<span style="color:#94a3b8; font-size:0.7rem; margin-top:2px;">${puestoText} &bull; ${u.dept}</span>
</div>
<span style="font-weight:bold; font-size:0.75rem; color:${uCol}; background:${uCol}15; padding:3px 8px; border-radius:6px; flex-shrink:0;">${uAvg}%</span>
</div>`;
});
}else{
usersHtml=`<div style="font-size:0.75rem; color:#94a3b8; font-style:italic; padding:5px 0;">Aún no hay evaluaciones</div>`;
}
// La lista de participantes va plegada: con un catálogo grande, abierta se
// llevaba casi toda la pantalla. El <details> guarda su propio estado y no
// necesita ninguna función colgada de window.
const numParticipantes=d.userStats?Object.keys(d.userStats).length:0;
h+=`
<div class="stats-area" style="border-left-color:${col}; opacity:${d.count>0?'1':'0.6'}; overflow:hidden;">
<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:12px;">
<div style="flex: 1; min-width:0;">
<div style="font-size:1rem; color:#334155; font-weight:700; display:flex; align-items:center; gap:8px;">
<span style="font-size:1.2rem; color:${d.count>0?'inherit':'#cbd5e1'}; flex-shrink:0;">${medal}</span> ${k}
</div>
</div>
<div style="text-align:right; flex-shrink:0;">
<span style="display:inline-block; background:${d.count>0?col+'20':'#f1f5f9'}; color:${col}; padding:4px 10px; border-radius:8px; font-weight:bold; font-size:1rem;">${d.count>0?avg+'%':'N/A'}</span>
<div style="font-size:0.7rem; color:#94a3b8; margin-top:2px; white-space:nowrap;">(${d.count} encuestas)</div>
</div>
</div>
<details class="stats-plegable">
<summary>Participantes${numParticipantes>0?` <span class="stats-plegable-conteo">${numParticipantes}</span>`:''}</summary>
<div class="stats-plegable-cuerpo">
${usersHtml}
</div>
</details>
</div>`;
});
return h;
};

// --- DESGLOSE POR DEPARTAMENTO O POR PUESTO ---
// Un solo bloque con dos conmutadores: por qué se corta —departamento o
// puesto— y con qué forma se dibuja —cuadros o barras—. Antes eran dos
// secciones con el mismo gráfico repetido, una debajo de la otra.
//
// Ambas elecciones se recuerdan mientras dure la sesión, no en localStorage:
// son formas de mirar, no preferencias que valga la pena guardar para siempre.
window.dimensionDesglose = sessionStorage.getItem('dimensionDesglose') || 'departamento';
window.formaDesglose = sessionStorage.getItem('formaDesglose') || 'cuadros';

// Las tres formas del desglose. `personas` es el mismo treemap que `cuadros`
// —la misma geometría, el mismo orden y los mismos toques—, pero en vez de
// subir un relleno liso pinta figuras: cada cuadro se llena de gente y las de
// color son la parte que mide el criterio. Un relleno al 62% y otro al 71% se
// ven casi iguales; catorce figuras de veinte contra dieciséis, no.
window.FORMAS_DESGLOSE = ['cuadros', 'personas', 'barras'];

// Nadie lee `window.formaDesglose` a pelo: `sessionStorage` puede traer una
// forma de una versión anterior, y todo lo que no sea de la lista es cuadros.
window.formaDesgloseActual = () =>
    window.FORMAS_DESGLOSE.indexOf(window.formaDesglose) >= 0 ? window.formaDesglose : 'cuadros';

// --- POR DÓNDE SE ESTÁ MIRANDO ---
// El desglose tiene niveles —la raíz, los supervisores de un departamento, los
// colaboradores de un supervisor o de un puesto—, y cambiar **qué se mide** o
// **cómo se dibuja** no es salirse de donde se está: quien entró a PRODUCCIÓN
// para ver su participación y pulsa «Calificación» quiere la calificación de
// PRODUCCIÓN, no volver a la lista de departamentos. Antes los tres
// conmutadores llamaban a `pintarDesglose`, que **es** la raíz, así que
// cualquiera de los dos devolvía al principio y había que volver a entrar.
//
// De dónde se está se acuerda `window.nivelDesglose` —null es la raíz— y
// repintarlo es volver a llamar a la misma función que dibujó ese nivel, que
// lee la caché al vuelo y de paso deja el radar en el sitio que le toca.
//
// El corte sí reinicia, y tiene que hacerlo: el nivel es de su corte —dentro
// de un departamento no hay nada que enseñar si ahora se mira por puesto—.
window.nivelDesglose = null;

// ¿Sigue en pie el nivel apuntado? La caché se rehace con cada filtro y el
// corte se puede haber cambiado, así que antes de repintar se comprueba que
// eso que se estaba mirando siga existiendo; si no, se vuelve a la raíz, que
// es lo que hacía siempre.
window.nivelDesgloseVigente = () => {
    const nivel = window.nivelDesglose;
    const cache = window.encuestasStatsCacheForDrilldown;
    if (!nivel || !cache) return null;

    const corte = window.dimensionStats().clave;

    if (nivel.tipo === 'grupo') return nivel.dimension === corte ? nivel : null;

    // Los otros dos niveles cuelgan del corte por departamento.
    if (corte !== 'departamento') return null;
    const depto = (cache.statsCache || {})[nivel.dept];
    if (!depto) return null;
    if (nivel.tipo === 'supervisor') {
        return (depto.supervisors || {})[nivel.sup] ? nivel : null;
    }
    return nivel;
};

// Repinta el nivel que se esté mirando. Es lo que llaman el conmutador de
// criterio y el de forma, que no cambian de nivel: sólo qué se mide y cómo se
// dibuja.
window.repintarNivelDesglose = () => {
    const nivel = window.nivelDesgloseVigente();
    if (!nivel) return window.pintarDesglose();

    // Dibujar un nivel de dentro no pasa por `pintarDesglose`, así que los
    // conmutadores se marcan aquí o se quedarían diciendo lo anterior.
    window.marcarConmutadoresDesglose();

    if (nivel.tipo === 'supervisor') return window.verStatsDetalleSupervisor(nivel.dept, nivel.sup);
    if (nivel.tipo === 'grupo') return window.verStatsDetalleGrupo(nivel.dimension, nivel.nombre);
    return window.verStatsDetalleDepto(nivel.dept);
};

window.cambiarDimensionDesglose = (dimension) => {
    window.dimensionDesglose = window.dimensionStatsPor(dimension).clave;
    sessionStorage.setItem('dimensionDesglose', window.dimensionDesglose);
    window.pintarDesglose();
};

window.cambiarFormaDesglose = (forma) => {
    window.formaDesglose = window.FORMAS_DESGLOSE.indexOf(forma) >= 0 ? forma : 'cuadros';
    sessionStorage.setItem('formaDesglose', window.formaDesglose);
    window.repintarNivelDesglose();
};

// Los tres conmutadores del encabezado dicen qué hay elegido, y eso no depende
// del nivel que se esté mirando: se marcan igual desde la raíz que desde dentro
// de un departamento. Por eso se marcan aparte de `pintarDesglose`, que es sólo
// la raíz —`repintarNivelDesglose` los marca sin pasar por ella—.
window.marcarConmutadoresDesglose = () => {
    const dimension = window.dimensionStats();
    const forma = window.formaDesgloseActual();
    const criterio = window.criterioStats();

    document.querySelectorAll('#conmutador-dimension button').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.dimension === dimension.clave));
    });
    document.querySelectorAll('#conmutador-forma button').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.forma === forma));
    });
    document.querySelectorAll('#conmutador-criterio button').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.criterio === criterio.clave));
    });
};

// Pinta el desglose como esté elegido y devuelve el radar a la vista general.
// Es también lo que llaman los botones «Volver», para no salirse del modo.
window.pintarDesglose = () => {
    const cont = document.getElementById('desglose-container');
    const cache = window.encuestasStatsCacheForDrilldown;
    if (!cont || !cache) return;

    const dimension = window.dimensionStats();
    const forma = window.formaDesgloseActual();

    // Esto es la raíz, así que ya no se está mirando dentro de nada: lo que
    // haya apuntado `nivelDesglose` deja de valer.
    window.nivelDesglose = null;
    window.marcarConmutadoresDesglose();

    // Volver al nivel de arriba también devuelve el radar a la vista general:
    // lo que se estuviera mirando ya no está en pantalla.
    window.actualizarRadarDOM();

    // El gráfico dice de entrada qué está midiendo. El conmutador lo marca,
    // pero se desplaza y el elegido puede quedar fuera de la vista; además,
    // dentro de los cuadros pequeños no cabe ningún texto.
    const mapa = cache[dimension.cache] || {};
    const nodos = window.nodosDeCuadros(mapa);
    // En el corte por encargos una persona está en varias filas, así que el
    // total no se saca sumándolas: se pasa el universo, que la cuenta una vez.
    // Y se dice, que es lo que evita leer el gráfico como si sobrara gente:
    // los cuadros suman más que la plantilla a propósito.
    const encabezado = window.encabezadoDelGrafico(nodos, dimension.varias ? cache.universo : null)
        + (dimension.varias
            ? '<div class="stats-nota-dimension">Quien lleva varios encargos cuenta en cada uno, así que los cuadros suman más gente que la plantilla. La cifra de arriba cuenta a cada quien una vez.</div>'
            : '');

    if (forma === 'barras') {
        cont.innerHTML = encabezado + window.renderCacheDetailed(mapa, dimension.alTocar);
        return;
    }

    cont.innerHTML = encabezado + window.lienzoDeCuadros();
    window.dibujarCuadros(nodos, window[dimension.alTocar]);
};

// El lienzo donde se reparten los cuadros. En personas necesita más alto: una
// figura por debajo de `MIN_ALTO_PERSONA` deja de leerse, así que en un lienzo
// bajo los cuadros pequeños no cabría ninguna y caerían al relleno liso.
window.lienzoDeCuadros = () => '<div id="desglose-treemap" class="stats-treemap'
    + (window.formaDesgloseActual() === 'personas' ? ' stats-treemap--personas' : '')
    + '"></div>';

// El nivel entero sumado en una sola fila: los mismos contadores de una fila
// de caché, sumados sobre todos los cuadros que se están viendo. Es lo que
// permite decir el total con la misma medida del criterio —«9% · 38/430
// personas»— sin contar figuras a ojo. Los campos que no son números —la lista
// de empleados, el mapa de supervisores— se quedan fuera.
window.totalDelNivel = (nodos) => {
    const total = {};
    (nodos || []).forEach(n => {
        const d = n.datos || {};
        Object.keys(d).forEach(campo => {
            if (typeof d[campo] === 'number') total[campo] = (total[campo] || 0) + d[campo];
        });
    });
    return total;
};

// Los grupos de supervisor que hay detrás de un puñado de fichas y cuántos
// tienen a alguien que cumpla. Un grupo cuenta en cuanto **uno** de los suyos
// lo consigue: entre un grupo sin nadie y otro con uno hay toda la diferencia,
// y el porcentaje de personas no la enseña.
//
// Se cuentan desde la gente que se está viendo y no sumando las filas, que en
// el desglose por puesto repetirían el mismo grupo una vez por puesto. La
// clave es el par departamento + supervisor: «Sin Supervisor» existe en más
// de un departamento y no es el mismo grupo.
//
// Sólo lo hacen los criterios que traen `cuentaAlGrupo`, y sólo donde las
// fichas dicen de qué grupo es cada quien: en el último nivel, donde el cuadro
// ya es una persona, no hay grupos que contar.
window.contarGrupos = (gente) => {
    const criterio = window.criterioStats();
    if (!criterio.cuentaAlGrupo) return null;

    const grupos = new Map();
    (gente || []).forEach(ficha => {
        if (!ficha || !ficha.supervisor) return;
        const clave = (ficha.departamento || '') + ' ▸ ' + ficha.supervisor;
        if (!grupos.has(clave)) grupos.set(clave, false);
        if (criterio.cuentaAlGrupo(ficha)) grupos.set(clave, true);
    });

    if (grupos.size === 0) return null;
    let conAlguno = 0;
    grupos.forEach(tiene => { if (tiene) conAlguno++; });
    return { total: grupos.size, conAlguno: conAlguno };
};

// Los del nivel entero, que es lo que dice el encabezado del gráfico: la gente
// de todos los cuadros que se están viendo, junta.
window.gruposDelNivel = (nodos) => {
    const gente = [];
    (nodos || []).forEach(n => { (n.gente || []).forEach(f => gente.push(f)); });
    return window.contarGrupos(gente);
};

// Los de **una sola fila** —un departamento, un puesto—, que es lo que dicen
// su cuadro y su columna. Un porcentaje de personas no separa al departamento
// donde cumple mucha gente de un mismo grupo del que reparte a uno por grupo,
// y son dos cosas distintas.
//
// Una fila que **es** un grupo no lo dice: «1/1 grupos» no compara nada, y si
// su gente cumple o no ya lo está diciendo el relleno. Por eso el nivel de los
// supervisores se queda sin este renglón, igual que el de los colaboradores,
// donde las fichas ni siquiera dicen de qué grupo son.
window.gruposDeLaFila = (fila) => {
    const grupos = window.contarGrupos(window.genteDeLaFila(fila || {}));
    return grupos && grupos.total > 1 ? grupos : null;
};

// Los de un cuadro, contados una sola vez por dibujo. Recorren a toda su
// gente, y en la forma de personas se preguntan decenas de veces por cuadro
// —una por cada altura de lienzo que se prueba—, así que el resultado se
// guarda en el propio nodo junto al criterio con el que salió: al cambiar de
// criterio se vuelve a contar.
window.gruposDelCuadro = (n) => {
    const clave = window.criterioStats().clave;
    if (!n.__grupos || n.__grupos.clave !== clave) {
        n.__grupos = { clave: clave, valor: window.gruposDeLaFila(n.datos) };
    }
    return n.__grupos.valor;
};

// Cómo se dicen los grupos. La forma larga es la del encabezado y la de dentro
// de un cuadro; la corta es la de una columna de barras, que mide 78px en un
// teléfono y no admite el porcentaje delante. La leyenda es lo que le queda a
// un renglón que no puede explicarse a sí mismo sin partirse en tres líneas.
window.textoGrupos = (g) => `${window.pctTexto(g.conAlguno, g.total)}% · ${g.conAlguno}/${g.total} grupos`;
window.textoGruposCorto = (g) => `${g.conAlguno}/${g.total} grupos`;
window.LEYENDA_GRUPOS = 'Grupos de supervisor con al menos una persona que cumple en todas sus encuestas';
window.lineaGrupos = (g) => `👥 Grupos con alguien que cumple: ${g.conAlguno}/${g.total}`
    + ` (${window.pctTexto(g.conAlguno, g.total)}%)`;

// Encabezado del gráfico: qué se está midiendo y cuánto suma el nivel entero.
// Lo comparten el nivel de arriba y los de dentro.
// `filaTotal` sólo la pasa el corte por encargos, donde sumar los cuadros
// contaría dos veces a quien lleva dos: ahí el total viene del universo, que
// cuenta a cada persona una sola vez. En los demás cortes la suma de las filas
// **es** el universo, así que no hace falta.
window.encabezadoDelGrafico = (nodos, filaTotal) => {
    const criterio = window.criterioStats();
    const total = window.cifraDelCriterio(filaTotal || window.totalDelNivel(nodos));
    const grupos = window.gruposDelNivel(nodos);

    // Las dos cifras van juntas y a la derecha, una debajo de otra: la de la
    // gente y, si el criterio los cuenta, la de los grupos.
    return '<div class="stats-grafico-titulo">' +
            `<span class="stats-grafico-punto" style="background:${criterio.color};"></span>` +
            criterio.etiqueta +
            '<span class="stats-grafico-cifras">' +
                `<span class="stats-grafico-total" style="color:${criterio.color};">${window.sanitizeForHTML(total)}</span>` +
                (grupos
                    // Corta a propósito: a esa altura de la pantalla no cabe
                    // la frase entera sin partirse, y lo que cuenta el
                    // renglón lo dice el globo.
                    ? `<span class="stats-grafico-grupos" title="${window.LEYENDA_GRUPOS}">` +
                          window.textoGrupos(grupos) +
                      '</span>'
                    : '') +
            '</span>' +
        '</div>';
};

// Un nivel de dentro del desglose dibujado en cuadros: encabezado con
// «Volver», el nombre de lo que se está mirando y el lienzo. Es lo que ven
// los supervisores de un departamento y los colaboradores de un supervisor o
// de un puesto cuando la forma elegida son cuadros.
window.vistaCuadrosDentro = ({ titulo, subtitulo, volver, nodos, alTocar }) => {
    const cont = document.getElementById('desglose-container');
    if (!cont) return;

    cont.innerHTML =
        window.encabezadoDelGrafico(nodos) +
        '<div class="stats-migas">' +
            '<button type="button" id="btn-volver-cuadros">Volver</button>' +
            `<span class="stats-migas-titulo">${window.sanitizeForHTML(titulo)}</span>` +
            (subtitulo ? `<span class="stats-migas-sub">${window.sanitizeForHTML(subtitulo)}</span>` : '') +
        '</div>' +
        window.lienzoDeCuadros();

    document.getElementById('btn-volver-cuadros').onclick = volver;
    window.dibujarCuadros(nodos, alTocar);
};

// Las filas por colaborador no usan los mismos nombres que las cachés por
// departamento y por puesto, así que se traducen antes de medirlas o dibujarlas.
// La ficha de un colaborador con la forma que espera el gráfico de personas:
// la identidad que va al globo y los contadores con los que se llena su figura.
// Sus campos se llaman de otra manera que en las cachés, y de traducirlos se
// encarga `filaCanonica`, que es por donde pasa.
// Los contadores de «80% Líderes» los pone `conMinimoEnTodas`: una fila de
// colaborador es una persona, así que se resuelve con lo suyo y no hay nada
// que sumar.
window.fichaDeColaborador = (emp) => window.conMinimoEnTodas({
    nombre: emp.name,
    departamento: emp.dept,
    puesto: emp.job,
    area: emp.area,
    assignedCount: emp.totalAssigned || 0,
    responses: emp.totalResp || 0,
    reviewed: emp.reviewedCount || 0,
    certificadas: emp.certificadasCount || 0,
    falsas: emp.falsasCount || 0,
    malRevisadas: emp.malRevisadasCount || 0,
    revisadasAltas: emp.revisadasAltasCount || 0,
    puntuadas: emp.puntuadasCount || 0,
    sumScore: emp.sumScore || 0,
    countScore: emp.countScore || 0,
    sumDias: emp.sumDias || 0,
    countDias: emp.countDias || 0,
    sumProntitud: emp.sumProntitud || 0,
    countProntitud: emp.countProntitud || 0
});

window.filaCanonica = (emp) => window.conMinimoEnTodas({
    // Una fila de colaborador es una persona, así que su cuadro lleva una
    // figura —ella misma— y se llena por partes con lo que haya hecho.
    personasAsignadas: 1,
    gente: [window.fichaDeColaborador(emp)],
    assignedCount: emp.totalAssigned || 0,
    responses: emp.totalResp || 0,
    reviewed: emp.reviewedCount || 0,
    certificadas: emp.certificadasCount || 0,
    falsas: emp.falsasCount || 0,
    malRevisadas: emp.malRevisadasCount || 0,
    revisadasAltas: emp.revisadasAltasCount || 0,
    puntuadas: emp.puntuadasCount || 0,
    sumScore: emp.sumScore || 0,
    countScore: emp.countScore || 0,
    sumDias: emp.sumDias || 0,
    countDias: emp.countDias || 0,
    sumProntitud: emp.sumProntitud || 0,
    countProntitud: emp.countProntitud || 0
});

window.nodosDeColaboradores = (empStats) => {
    const mapa = {};
    empStats.forEach(emp => { mapa[emp.name] = window.filaCanonica(emp); });
    return window.nodosDeCuadros(mapa);
};

// Con qué se ordena cualquier desglose: el criterio elegido, midiendo la fila
// venga de donde venga. Antes cada nivel repetía la misma cadena de ifs, y
// añadir un criterio obligaba a tocar las cinco.
window.valorDeCriterio = (fila) => {
    if (!fila) return 0;
    const d = (fila.totalAssigned !== undefined || fila.totalResp !== undefined)
        ? window.filaCanonica(fila) : fila;
    return window.criterioStats().valor(d) || 0;
};

// Ancho de un texto por cada píxel de fuente, medido con un lienzo suelto.
// Se mide una sola vez por texto: dibujar los cuadros llama a esto para cada
// palabra de cada nombre.
window.anchoPorPixelDeTexto = (() => {
    const medidor = document.createElement('canvas').getContext('2d');
    const cache = {};
    return (texto) => {
        if (cache[texto] === undefined) {
            medidor.font = '800 10px -apple-system, BlinkMacSystemFont, sans-serif';
            cache[texto] = medidor.measureText(texto).width / 10;
        }
        return cache[texto];
    };
})();

// Convierte un mapa {nombre: fila} en los nodos que dibuja el treemap. La
// fila tiene que traer los nombres canónicos de las cachés
// (`assignedCount`, `responses`, `reviewed`…), que son los que mide cada
// criterio de CRITERIOS_STATS.
// Las fichas de la gente de una fila de caché. La fila guarda sólo los ids
// —una lista por departamento, por supervisor y por puesto— y las fichas viven
// una sola vez en `porEmpleado`. Una fila que ya venga con las fichas puestas
// —la de un colaborador, que es una persona— se devuelve tal cual.
window.genteDeLaFila = (d) => {
    if (Array.isArray(d.gente)) return d.gente;
    const fichas = window.encuestasStatsCacheForDrilldown
        && window.encuestasStatsCacheForDrilldown.porEmpleado;
    if (!fichas || !Array.isArray(d.empleados)) return [];
    return d.empleados.map(id => fichas[id]).filter(Boolean);
};

window.nodosDeCuadros = (mapa) => {
    const nodos = [];
    Object.keys(mapa).forEach(nombre => {
        const d = mapa[nombre];
        const asignadas = d.assignedCount || 0;
        if (asignadas === 0 && (d.responses || 0) === 0) return;
        nodos.push({
            nombre: nombre,
            datos: d,
            // Cuánta gente hay detrás de este cuadro y quiénes son. Es lo que
            // cuenta y lo que dibuja el gráfico de personas: una figura por
            // persona, ni una más, y cada una con su nombre y lo suyo.
            personas: d.personasAsignadas || 0,
            gente: window.genteDeLaFila(d),
            asignadas: asignadas,
            respuestas: d.responses || 0,
            procesadas: window.procesadasDe(d),
            calificacion: window.calificacionDeLoContestado(d)
        });
    });
    return nodos;
};

// Quién repinta al girar el teléfono. Lo deja puesto el último dibujo, así
// que la rotación conserva el nivel en el que se esté y no vuelve al de
// arriba.
window.__redibujarCuadros = null;

window.dibujarCuadrosDesglose = () => {
    const cache = window.encuestasStatsCacheForDrilldown;
    if (!cache) return;
    const dimension = window.dimensionStats();
    window.dibujarCuadros(
        window.nodosDeCuadros(cache[dimension.cache] || {}),
        window[dimension.alTocar]
    );
};

// --- EL GRÁFICO DE PERSONAS ---
// Es el mismo treemap de siempre: el tamaño del cuadro sigue siendo lo
// asignado y el toque sigue llevando al nivel de abajo. Lo que cambia es el
// relleno: en vez de una banda lisa que sube, el cuadro se llena de figuras y
// se pintan de color las que le tocan al criterio. Un 62% y un 71% dan dos
// bandas casi iguales; catorce figuras de veinte contra dieciséis se cuentan
// de un vistazo.

// La proporción de la figura (ancho entre alto) y los dos tamaños entre los
// que se mueve: por debajo del mínimo deja de leerse como una persona y se ve
// como una mota; por encima del máximo, el cuadro de una sola persona sacaría
// un monigote gigante.
window.ASPECTO_PERSONA = 10 / 24;
window.MIN_ALTO_PERSONA = 10;
// El máximo es alto a propósito: en el último nivel cada cuadro es **una**
// persona, así que el tamaño común lo marca el cuadro más pequeño de ese
// nivel y no la cantidad de gente. Con un tope bajo, esos cuadros salían con
// un monigote diminuto perdido en el centro. Donde hay mucha gente el tope no
// llega a tocarse nunca: manda el cuadro más apretado.
window.MAX_ALTO_PERSONA = 72;
window.COLOR_PERSONA_VACIA = '#cbd5e1';

// --- UNA FIGURA ES UNA PERSONA ---
// No es un relleno con forma de gente: **el número de figuras de un cuadro es
// el número de personas que hay detrás de él** —las del departamento, las del
// grupo del supervisor, las del puesto—, y en el último nivel, donde el cuadro
// ES una persona, hay exactamente una. Sin eso, las figuras eran decoración:
// se dibujaban las que cupieran, así que dos cuadros con la misma plantilla
// enseñaban distinta gente según lo grandes que hubieran salido.
//
// Lo que se cuenta es la gente **a la que le toca alguna encuesta del filtro**
// (`personasAsignadas`) y no la plantilla entera: a quien no le toca ninguna
// no le puede tocar ninguna respuesta, así que su figura no podría colorearse
// nunca y sólo engordaría el gris.

// El tamaño sigue siendo **uno solo para todo el lienzo**, y ahora además
// tiene que dar cabida al conteo de cada cuadro: es el mayor tamaño al que
// todos los cuadros meten a su gente entera.
//
// Un cuadro que no la mete ni al tamaño mínimo **queda fuera del acuerdo** y
// cae al relleno liso de siempre: arrastrar a los demás con él dejaría el
// gráfico entero en figuras diminutas por culpa de uno.
window.celdaDeTodosLosCuadros = (cajas) => {
    let celda = window.MAX_ALTO_PERSONA;
    (cajas || []).forEach(c => {
        const cabe = window.celdaQueCabe(c.ancho, c.alto, c.personas);
        if (cabe >= window.MIN_ALTO_PERSONA && cabe < celda) celda = cabe;
    });
    return Math.max(window.MIN_ALTO_PERSONA, Math.min(window.MAX_ALTO_PERSONA, celda));
};

// El mayor tamaño de celda al que `personas` figuras enteras caben en una
// caja. Se prueba renglón a renglón: con `filas` renglones hacen falta
// `ceil(personas / filas)` columnas, y la celda más grande es la menor de las
// dos que consienten el alto y el ancho. El mejor de esos repartos es la
// respuesta; son treinta vueltas como mucho.
window.celdaQueCabe = (ancho, alto, personas) => {
    if (!(personas > 0) || ancho <= 0 || alto <= 0) return 0;

    let mejor = 0;
    const tope = Math.max(1, Math.floor(alto / window.MIN_ALTO_PERSONA));
    for (let filas = 1; filas <= tope; filas++) {
        const columnas = Math.ceil(personas / filas);
        const celda = Math.min(alto / filas, (ancho / columnas) / window.ASPECTO_PERSONA);
        if (celda > mejor) mejor = celda;
    }
    return mejor;
};

window.SVG_PERSONA_ID = 'stats-icono-persona';

// La figura vive una sola vez en el documento y cada cuadro la reusa con
// `<use>`: son cientos de figuras por pantalla y repetir el trazado en todas
// engordaría el marcado sin ganar nada. Va colgada de `<body>` y no del
// contenedor del desglose, que se reescribe entero con `innerHTML` a cada
// repintado y se la llevaría por delante.
window.montarIconoPersona = () => {
    if (document.getElementById('stats-sprite-persona')) return;
    const caja = document.createElement('div');
    caja.id = 'stats-sprite-persona';
    caja.setAttribute('aria-hidden', 'true');
    caja.style.cssText = 'position:absolute; width:0; height:0; overflow:hidden;';
    // La figura se arma con primitivas —cabeza, tronco con brazos y dos
    // piernas— en lugar de un trazado suelto: se lee igual y se puede
    // retocar sin recalcular ninguna curva. Ninguna lleva `fill`, así que
    // heredan el color que le ponga cada `<use>`.
    caja.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0">' +
            '<symbol id="' + window.SVG_PERSONA_ID + '" viewBox="0 0 10 24">' +
                '<circle cx="5" cy="2.9" r="2.7"/>' +
                '<rect x="1.3" y="6.4" width="7.4" height="9.2" rx="3.1"/>' +
                '<rect x="2.85" y="13.4" width="1.9" height="10.6" rx="0.95"/>' +
                '<rect x="5.25" y="13.4" width="1.9" height="10.6" rx="0.95"/>' +
            '</symbol>' +
        '</svg>';
    document.body.appendChild(caja);
};

// Cómo se colocan las `personas` de un cuadro con la celda que ya trae
// decidida el lienzo. Aquí no se elige el tamaño ni la cantidad: las figuras
// son las que son, y lo único que se reparte es en cuántos renglones caben.
//
// Devuelve null cuando no caben todas. Ese cuadro se pinta con el relleno liso
// de siempre: enseñar veinte figuras donde hay treinta personas sería mentir,
// y es justo lo que este gráfico vino a arreglar.
window.rejillaDePersonas = (ancho, alto, altoCelda, personas) => {
    if (!(personas > 0)) return null;

    // Los tres `floor` van con una pizca de holgura, y hace falta: el tamaño
    // común es **exactamente** el que consiente el cuadro más apretado, así que
    // ahí la división da 2.0000 y la coma flotante la deja en 1.9999999. Sin la
    // holgura, el único cuadro que se quedaba sin figuras era justamente el que
    // había fijado el tamaño de todos los demás.
    const anchoCelda = altoCelda * window.ASPECTO_PERSONA;
    const topeColumnas = Math.floor(ancho / anchoCelda + 1e-6);
    const topeFilas = Math.floor(alto / altoCelda + 1e-6);
    if (topeColumnas < 1 || topeFilas < 1 || topeColumnas * topeFilas < personas) return null;

    // **La figura no se estira, pero el hueco entre figuras sí.** El tamaño es
    // el mismo en todo el gráfico —eso es lo que se compara—, y con él fijo lo
    // único que queda por decidir es en cuántos renglones se reparte la gente.
    // Amontonarla contra el suelo dejaba medio cuadro en blanco: el tamaño
    // único lo manda el cuadro más apretado de todos, así que a los demás les
    // sobra sitio por definición. El hueco no mide nada, así que puede crecer.
    //
    // Se elige el reparto **menos desproporcionado**: el que deja los huecos
    // igual de anchos que de altos. Con 64 personas en una caja de 205×116,
    // tres renglones dejan el doble de aire por arriba que por los lados y
    // cuatro lo dejan parejo; los dos llenan la caja igual de bien, pero uno
    // se lee como una rejilla y el otro como tres tiras sueltas.
    let mejor = null;
    for (let filas = 1; filas <= topeFilas; filas++) {
        const columnas = Math.ceil(personas / filas);
        if (columnas > topeColumnas) continue;

        const pasoX = ancho / columnas;
        const pasoY = alto / filas;
        const holguraX = pasoX / anchoCelda;
        const holguraY = pasoY / altoCelda;
        const desproporcion = Math.max(holguraX, holguraY) / Math.min(holguraX, holguraY);
        // A igualdad de proporción, el reparto que desperdicia menos sitios.
        const sobran = filas * columnas - personas;

        if (mejor && (desproporcion > mejor.desproporcion + 1e-9 ||
            (desproporcion > mejor.desproporcion - 1e-9 && sobran >= mejor.sobran))) continue;

        mejor = {
            filas: filas, columnas: columnas, total: personas,
            pasoX: pasoX, pasoY: pasoY, altoCelda: altoCelda, anchoCelda: anchoCelda,
            desproporcion: desproporcion, sobran: sobran
        };
    }

    return mejor;
};

// El lienzo de figuras de un cuadro. Se pintan de abajo arriba, que es como
// subía el relleno: lo que queda en gris es exactamente lo que falta.
// Cuánto se ve de una figura a medio llenar cuando la medida no da ni para
// eso: por debajo, esa persona no se distingue de las que no han hecho nada.
window.MINIMO_VISIBLE_PERSONA = 0.12;

window.__nRecortePersona = 0;

// Lo que cada figura lleva llena, de 0 a 1: **lo suyo**, no un trozo del
// promedio del grupo. Es lo que hace que el globo pueda decir un nombre y un
// porcentaje sin contradecir al dibujo: la figura de Luis está llena hasta
// donde llega Luis.
//
// Aquí el criterio se mide siempre en absoluto, también prontitud, que en los
// cuadros y en las barras se estira con la escala del nivel (`escalaRelativa`).
// Esa escala existe para separar promedios de departamento que se parecen
// demasiado; entre personas no hace falta —varían de sobra— y encima
// aplastaría a media plantilla contra el 0 o el 100 según con quién le tocara
// compartir cuadro.
window.llenadoDeLaPersona = (ficha) => {
    const valor = window.criterioStats().valor(ficha);
    return Math.max(0, Math.min(1, valor || 0));
};

// Lo que dice el globo de una figura: quién es, de dónde y cómo va.
window.globoDePersona = (ficha) => {
    const criterio = window.criterioStats();
    const calificacion = window.calificacionDeLoContestado(ficha);

    return [
        ficha.nombre || 'Sin nombre',
        ficha.puesto ? 'Puesto: ' + ficha.puesto : '',
        ficha.departamento ? 'Departamento: ' + ficha.departamento : '',
        ficha.area ? '📍 Área: ' + ficha.area : '',
        criterio.etiqueta + ': ' + window.cifraDelCriterio(ficha),
        'Asignadas: ' + (ficha.assignedCount || 0) + ' · Contestadas: ' + (ficha.responses || 0),
        calificacion === null ? '' : '⭐ Calificación de lo contestado: ' + calificacion + '%'
    ].filter(Boolean).join('\n');
};

// El lienzo de figuras de un cuadro: una por persona, cada una llena hasta
// donde llegue esa persona y con su globo.
//
// Van ordenadas de más llena a menos y se colocan de abajo arriba, así que el
// cuadro se sigue leyendo como se leía el relleno liso —lo de arriba es lo que
// falta—, sólo que ahora se puede señalar quién es cada cual.
window.lienzoDeGente = (rejilla, ancho, alto, gente, color) => {
    window.montarIconoPersona();

    const ordenada = (gente || []).slice()
        .sort((a, b) => window.llenadoDeLaPersona(b) - window.llenadoDeLaPersona(a));

    // La rejilla ocupa la caja entera; cada figura va centrada en su hueco.
    const altoFigura = rejilla.altoCelda * 0.86;
    const anchoFigura = altoFigura * window.ASPECTO_PERSONA;

    const figura = (x, y, relleno, globo) => '<use href="#' + window.SVG_PERSONA_ID + '"'
        + ' x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '"'
        + ' width="' + anchoFigura.toFixed(1) + '" height="' + altoFigura.toFixed(1) + '"'
        + ' fill="' + relleno + '">'
        + (globo ? '<title>' + window.sanitizeForHTML(globo) + '</title>' : '')
        + '</use>';

    let figuras = '';
    let recortes = '';

    for (let i = 0; i < rejilla.total; i++) {
        // Se llena de abajo arriba y de izquierda a derecha, que es como subía
        // el relleno liso. El renglón de arriba es el que puede quedar a
        // medias de figuras.
        const fila = Math.floor(i / rejilla.columnas);
        const columna = i % rejilla.columnas;
        const x = columna * rejilla.pasoX + (rejilla.pasoX - anchoFigura) / 2;
        const y = alto - (fila + 1) * rejilla.pasoY + (rejilla.pasoY - altoFigura) / 2;

        const ficha = ordenada[i];
        const globo = ficha ? window.globoDePersona(ficha) : '';
        let llena = ficha ? window.llenadoDeLaPersona(ficha) : 0;
        if (llena > 0) llena = Math.max(llena, window.MINIMO_VISIBLE_PERSONA);
        if (llena < 1) llena = Math.min(llena, 1 - window.MINIMO_VISIBLE_PERSONA);

        if (llena >= 1) {
            figuras += figura(x, y, color, globo);
        } else if (llena > 0) {
            // La persona a medias: la figura gris entera y encima la de color
            // recortada por abajo, que es como se llena un vaso.
            //
            // El recorte va sobre un `<g>` que envuelve al `<use>`, y no como
            // degradado sobre el propio `<use>`: un `<symbol>` con `viewBox`
            // abre su propio sistema de coordenadas, así que dentro de él
            // `userSpaceOnUse` se resuelve contra la caja del icono
            // (0 0 10 24) y no contra la del lienzo. El degradado caía entero
            // fuera de esa caja y la figura salía toda del color de la última
            // parada: gris, siempre, pasara lo que pasara con la medida. El
            // `<g>` sí vive en las coordenadas del lienzo.
            const alturaLlena = altoFigura * llena;
            const id = 'persona-parcial-' + (++window.__nRecortePersona);
            recortes += '<clipPath id="' + id + '" clipPathUnits="userSpaceOnUse">'
                + '<rect x="' + x.toFixed(1) + '" y="' + (y + altoFigura - alturaLlena).toFixed(1) + '"'
                + ' width="' + anchoFigura.toFixed(1) + '" height="' + alturaLlena.toFixed(1) + '"/>'
                + '</clipPath>';
            figuras += figura(x, y, window.COLOR_PERSONA_VACIA, globo)
                + '<g clip-path="url(#' + id + ')">' + figura(x, y, color, globo) + '</g>';
        } else {
            figuras += figura(x, y, window.COLOR_PERSONA_VACIA, globo);
        }
    }

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'stats-cuadro-gente');
    svg.setAttribute('viewBox', '0 0 ' + ancho + ' ' + alto);
    // El lienzo mide exactamente lo que el cuadro, así que la caja de vista va
    // 1:1 y `none` sólo evita que un redondeo de medio píxel escale las
    // figuras.
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.innerHTML = (recortes ? '<defs>' + recortes + '</defs>' : '') + figuras;
    return { svg: svg, total: rejilla.total };
};

// De qué tamaño va el rótulo de un cuadro y si le cabe el renglón de la cifra.
// Vive aparte porque lo necesitan dos: el dibujo, para escribirlo, y la
// búsqueda de la altura del lienzo, para estimar cuánto sitio se lleva antes
// de que exista ningún cuadro.
window.medidasDelRotulo = (w, h, nombre, enPersonas, conGrupos) => {
    const area = w * h;

    // En personas el título va mucho más pequeño y de un solo renglón: cada
    // píxel que se lleva la chapa es una fila de figuras menos, y en esta
    // forma lo que hay que leer es la gente. En cuadros el nombre es lo único
    // que hay dentro y se queda como estaba.
    const tam = enPersonas
        ? Math.max(8, Math.min(11, Math.sqrt(area) / 11))
        : Math.max(8, Math.min(20, Math.sqrt(area) / 7));

    // El nombre se parte entre palabras, nunca a media palabra: la fuente se
    // encoge hasta que la palabra más larga cabe de ancho. Sin esto,
    // «MANTENIMIENTO» se leía «MANTENIMIENT / O». En personas no hace falta:
    // el título va en un renglón y lo que no cabe lo recorta el navegador con
    // puntos suspensivos. El entero sigue en el globo.
    const palabras = String(nombre == null ? '' : nombre).split(/\s+/).filter(Boolean);
    const anchoUtil = Math.max(w - 9, 4);
    const anchoPalabra = palabras.reduce((m, p) => Math.max(m, window.anchoPorPixelDeTexto(p)), 0.01);

    return {
        tam: tam,
        tamTitulo: enPersonas ? tam : Math.max(6, Math.min(tam, anchoUtil / anchoPalabra)),
        // El renglón de abajo sólo cabe en los cuadros grandes. En personas se
        // piden además 70px de ancho: por debajo de eso la cifra se queda en
        // tres letras y unos puntos suspensivos, y ese renglón vale menos que
        // la fila de figuras que se está comiendo.
        hayDato: area >= 2600 && h >= 44 && (!enPersonas || w >= 70),
        tamDato: enPersonas ? Math.max(7, tam * 0.8) : Math.max(8, tam * 0.62),
        // Y el de los grupos es el tercero, así que pide más sitio todavía: es
        // el que primero sobra si hay que elegir, porque lo dice también el
        // globo. En personas se paga además con una fila de figuras.
        hayGrupos: !!conGrupos && area >= 4200 && h >= 62 && (!enPersonas || w >= 84),
        tamGrupos: enPersonas ? Math.max(7, tam * 0.72) : Math.max(7, tam * 0.5)
    };
};

// --- LA ALTURA DEL LIENZO EN PERSONAS NO ES FIJA ---
// Las otras dos formas viven con la altura que les da la hoja de estilos. En
// personas no conviene: el reparto en cuadros depende de la proporción del
// lienzo, y una altura que no le sienta bien produce cuadros largos y
// estrechos donde la gente no cabe en filas enteras. Con un lienzo más bajo,
// el mismo reparto sale con otras proporciones y las figuras entran más
// grandes —o entran, a secas, en un cuadro que si no se quedaba con el relleno
// liso—.
//
// Sólo puede **encoger** desde el alto de la hoja de estilos, nunca crecer: ese
// alto es el techo que la pantalla puede dedicarle.
window.MINIMO_ALTO_LIENZO_PERSONAS = 190;
window.PASO_ALTO_LIENZO = 8;

// El rótulo aquí se **estima** —el de verdad se mide, en la segunda pasada del
// dibujo—: para elegir la altura hay que valorar decenas de repartos que
// todavía no existen en el documento, y medir cada uno costaría un recálculo
// de maqueta por cada uno. Como en personas el título y la cifra van a un solo
// renglón cada uno, la cuenta se queda muy cerca; y aunque se pase, lo único
// que hay en juego es cuál de dos alturas parecidas se elige.
window.altoRotuloEstimado = (w, h, nombre, conGrupos) => {
    const m = window.medidasDelRotulo(w, h, nombre, true, conGrupos);
    return m.tamTitulo * 1.2 + (m.hayDato ? m.tamDato * 1.25 : 0)
        + (m.hayGrupos ? m.tamGrupos * 1.25 : 0) + 7;
};

// Cómo de bien sale el reparto a una altura dada: cuántos cuadros se quedarían
// sin poder enseñar a su gente y de qué tamaño saldrían las figuras.
window.balanceDeReparto = (nodos, pesos, ancho, alto) => {
    const cuadros = window.repartirEnCuadros(pesos, ancho, alto);
    let sinFiguras = 0;
    let celda = window.MAX_ALTO_PERSONA;

    cuadros.forEach(c => {
        const n = nodos[c.indice];
        const w = Math.max(c.ancho - 1, 1);
        const h = Math.max(c.alto - 1, 1);
        const region = h - window.altoRotuloEstimado(w, h, n.nombre, window.gruposDelCuadro(n));
        const cabe = window.celdaQueCabe(w, region, n.personas || 0);

        if (!(n.personas > 0)) return;
        if (cabe < window.MIN_ALTO_PERSONA) { sinFiguras++; return; }
        if (cabe < celda) celda = cabe;
    });

    return { sinFiguras: sinFiguras, celda: Math.min(celda, window.MAX_ALTO_PERSONA) };
};

// La mejor altura, probando de la más alta a la más baja. Manda que nadie se
// quede sin figuras; después, que las figuras salgan lo más grandes posible.
// Como se recorre de arriba abajo y sólo se cambia de campeón ante una mejora
// clara, en un empate gana la altura mayor: encoger sin ganar nada sería
// quitarle sitio al gráfico por gusto.
window.alturaDeLienzoPersonas = (nodos, pesos, ancho, altoTecho) => {
    const suelo = Math.max(window.MINIMO_ALTO_LIENZO_PERSONAS, Math.round(altoTecho * 0.55));
    if (ancho <= 0 || altoTecho <= suelo) return altoTecho;

    let mejor = null;
    for (let alto = altoTecho; alto >= suelo; alto -= window.PASO_ALTO_LIENZO) {
        const b = window.balanceDeReparto(nodos, pesos, ancho, alto);
        const gana = !mejor
            || b.sinFiguras < mejor.sinFiguras
            || (b.sinFiguras === mejor.sinFiguras && b.celda > mejor.celda * 1.02);
        if (gana) mejor = { alto: alto, sinFiguras: b.sinFiguras, celda: b.celda };
    }
    return mejor ? mejor.alto : altoTecho;
};

window.dibujarCuadros = (nodos, alTocar) => {
    window.__redibujarCuadros = () => window.dibujarCuadros(nodos, alTocar);

    const lienzo = document.getElementById('desglose-treemap');
    if (!lienzo) return;

    // Se le quita el alto que pudiera haberle puesto un dibujo anterior antes
    // de medirlo: si no, cada repintado —girar el teléfono, cambiar de
    // criterio— encogería un poco más sobre lo ya encogido hasta dejar el
    // gráfico en nada.
    lienzo.style.height = '';
    const ancho = lienzo.clientWidth;
    let alto = lienzo.clientHeight;
    lienzo.innerHTML = '';
    if (ancho <= 0 || alto <= 0) return;

    const criterio = window.criterioStats();
    const enPersonas = window.formaDesgloseActual() === 'personas';

    if (nodos.length === 0) {
        lienzo.innerHTML = '<div style="display:flex; align-items:center; justify-content:center; height:100%; color:#94a3b8; font-size:0.85rem;">Sin datos para este periodo.</div>';
        return;
    }

    // Puesto de cada nodo según el criterio: 1 es el mejor. Con rellenos tan
    // parecidos, el número es lo único que dice de un vistazo quién va último.
    const ordenados = nodos.slice().sort((a, b) => {
        const va = criterio.valor(a.datos), vb = criterio.valor(b.datos);
        return criterio.peorEsAlto ? va - vb : vb - va;
    });
    const puesto = {};
    ordenados.forEach((n, i) => { puesto[n.nombre] = i + 1; });

    // Prontitud se llena en relativo; los días de dentro y el puesto siguen
    // siendo los absolutos, que es lo que da la medida de verdad. La misma
    // escala rige las barras.
    const escala = window.escalaDelNivel(ordenados.map(n => n.datos));

    // Qué mide el tamaño del cuadro. En cuadros, lo asignado, como siempre.
    // **En personas, la gente**, que es lo único coherente con lo que se
    // dibuja dentro: si el cuadro midiera lo asignado, un departamento con
    // muchas encuestas por cabeza saldría enorme y medio vacío, y el de al
    // lado saldría pequeño y a reventar. Midiendo la gente, todos los cuadros
    // salen igual de llenos y las figuras caben a un tamaño mayor.
    //
    // No es la misma repartición que en cuadros, y eso se ve al cambiar de
    // forma: son dos gráficos que miden dos cosas. Lo asignado sigue en el
    // globo.
    const peso = (n) => enPersonas ? (n.personas || 0) : n.asignadas;

    // Un departamento sin encuestas asignadas no puede desaparecer del todo o
    // no habría manera de abrirlo; se le deja un peso mínimo y queda diminuto.
    const mayor = nodos.reduce((m, n) => Math.max(m, peso(n)), 0);
    const pesos = nodos.map(n => Math.max(peso(n), mayor * 0.02, 0.5));

    // En personas el alto de la hoja de estilos es un techo, no una medida: si
    // un lienzo más bajo reparte mejor a la gente, se encoge hasta ahí.
    if (enPersonas) {
        const mejorAlto = window.alturaDeLienzoPersonas(nodos, pesos, ancho, alto);
        if (mejorAlto < alto) {
            lienzo.style.height = mejorAlto + 'px';
            alto = mejorAlto;
        }
    }

    const cuadros = window.repartirEnCuadros(pesos, ancho, alto);

    // En personas el dibujo va en dos pasadas. La primera monta los cuadros
    // con su rótulo; la segunda mide lo que ese rótulo acabó ocupando y
    // reparte la gente en el hueco que queda debajo. Estimar el alto del
    // rótulo no vale: la cifra («#2 · 93% contestadas») cabe de un renglón en
    // un cuadro ancho y de tres en uno estrecho, y por catorce píxeles de más
    // la primera fila de figuras se queda escondida detrás.
    //
    // Todas las escrituras van en la primera pasada y todas las lecturas en la
    // segunda, así que el navegador recalcula la maqueta una sola vez y no una
    // por cuadro.
    const pendientes = [];

    cuadros.forEach(c => {
        const n = nodos[c.indice];
        // 1px de separación, que es el blanco de la tarjeta asomando.
        const w = Math.max(c.ancho - 1, 1);
        const h = Math.max(c.alto - 1, 1);
        const area = w * h;

        const pctCriterio = window.alturaDeCriterio(n.datos, escala);

        const el = document.createElement('div');
        el.className = 'stats-cuadro' + (enPersonas ? ' stats-cuadro--personas' : '');
        el.style.left = c.x + 'px';
        el.style.top = c.y + 'px';
        el.style.width = w + 'px';
        el.style.height = h + 'px';
        el.dataset.nombre = n.nombre;
        if (alTocar) el.onclick = () => alTocar(n.nombre);
        else el.style.cursor = 'default';

        // --- El rótulo, que es quien decide cuánto sitio le queda a la gente ---
        // Los grupos de supervisor de este cuadro, que sólo cuenta el criterio
        // que los mira: en los demás no hay renglón que escribir.
        const grupos = window.gruposDelCuadro(n);
        const { tamTitulo, tamDato, hayDato, tamGrupos, hayGrupos } =
            window.medidasDelRotulo(w, h, n.nombre, enPersonas, grupos);

        el.title = `${n.nombre}\nAsignadas: ${n.asignadas}\nContestadas: ${n.respuestas}`
            + `\nRevisadas: ${n.procesadas}` + (n.calificacion === null ? '' : `\n⭐ Calificación de lo contestado: ${n.calificacion}%`)
            + `\n${criterio.etiqueta}: ${window.cifraDelCriterio(n.datos)} (puesto ${puesto[n.nombre]} de ${nodos.length})`
            + (grupos ? `\n${window.lineaGrupos(grupos)}` : '');

        // Un cuadro, una medida: la del criterio elegido y nada más.
        // Participación llevaba encima una segunda banda con lo ya revisado,
        // de cuando no había dónde más verlo; hoy eso es «Avance de revisión»
        // y su propio cuadro, así que aquí sólo estorbaba —dos rellenos
        // midiendo cosas distintas sobre el mismo cuadro no se comparan con
        // los de al lado—.
        //
        // La proporción va sin redondear: con el 99% redondeado a 100 el
        // cuadro se vería lleno sin estarlo. Las figuras sí se cuentan
        // enteras, y ahí `lienzoDeGente` reserva los dos extremos para lo
        // exacto.
        if (!enPersonas) {
            const relleno = document.createElement('div');
            relleno.className = 'stats-cuadro-relleno';
            relleno.style.background = criterio.relleno;
            relleno.style.height = pctCriterio + '%';
            el.appendChild(relleno);
        }

        const cuerpo = document.createElement('div');
        cuerpo.className = 'stats-cuadro-cuerpo' + (enPersonas ? ' stats-cuadro-cuerpo--personas' : '');

        const titulo = document.createElement('div');
        titulo.className = 'stats-cuadro-titulo';
        titulo.style.fontSize = tamTitulo + 'px';
        titulo.innerText = n.nombre;

        // En personas el rótulo no puede ir centrado sobre las figuras: se
        // sube a una chapa translúcida pegada al techo del cuadro, que es
        // justo el hueco que dejó libre `altoRotulo`.
        const chapa = enPersonas ? document.createElement('div') : null;
        if (chapa) chapa.className = 'stats-cuadro-chapa';
        const destino = chapa || cuerpo;
        destino.appendChild(titulo);

        if (hayDato) {
            const dato = document.createElement('div');
            dato.className = 'stats-cuadro-dato';
            dato.style.fontSize = tamDato + 'px';
            dato.innerText = `#${puesto[n.nombre]} · ` + window.cifraDesnudaDelCriterio(n.datos);
            destino.appendChild(dato);
        }

        // El renglón de los grupos va debajo de la cifra y dice otra cosa que
        // ella: la de arriba es de personas y ésta de grupos de supervisor.
        // Aquí sí lleva la palabra detrás —«5/8 grupos»—, que sin ella las dos
        // cifras del cuadro se leerían como la misma medida dos veces.
        if (hayGrupos) {
            const linea = document.createElement('div');
            linea.className = 'stats-cuadro-grupos';
            linea.style.fontSize = tamGrupos + 'px';
            linea.innerText = window.textoGrupos(grupos);
            destino.appendChild(linea);
        }
        if (chapa) {
            cuerpo.appendChild(chapa);
            pendientes.push({ el: el, chapa: chapa, cuerpo: cuerpo, w: w, h: h,
                pct: pctCriterio, personas: n.personas || 0, gente: n.gente || [] });
        }

        el.appendChild(cuerpo);
        lienzo.appendChild(el);
    });

    // Segunda pasada. Primero se miden **todas** las chapas y sólo después se
    // dibuja: el tamaño de la figura es uno solo para el lienzo entero y sale
    // de la caja más apretada de todas, así que no se puede saber hasta tener
    // medida la última. Con las lecturas juntas y por delante de las
    // escrituras, el navegador recalcula la maqueta una vez y no una por
    // cuadro.
    pendientes.forEach(pd => { pd.alto = pd.h - pd.chapa.offsetHeight; });
    const altoCelda = window.celdaDeTodosLosCuadros(
        pendientes.map(pd => ({ ancho: pd.w, alto: pd.alto, personas: pd.personas })));

    pendientes.forEach(pd => {
        const rejilla = window.rejillaDePersonas(pd.w, pd.alto, altoCelda, pd.personas);
        if (rejilla) {
            const gente = window.lienzoDeGente(rejilla, pd.w, pd.h, pd.gente, criterio.color);
            pd.el.title += `\n👥 ${gente.total} ${gente.total === 1 ? 'persona' : 'personas'}`
                + ' (pasa el cursor por una para ver quién es)';
            pd.el.insertBefore(gente.svg, pd.cuerpo);
        } else {
            // Su gente no cabe entera ni al tamaño mínimo. Enseñar veinte
            // figuras donde hay treinta personas sería mentir, así que ese
            // cuadro se queda con el relleno liso.
            const relleno = document.createElement('div');
            relleno.className = 'stats-cuadro-relleno';
            relleno.style.background = criterio.relleno;
            relleno.style.height = pd.pct + '%';
            pd.el.insertBefore(relleno, pd.cuerpo);
        }
    });
};

// El reparto se calcula en píxeles, así que al girar el teléfono hay que
// rehacerlo. El oyente se pone una sola vez.
if (!window.__cuadrosDesgloseEscucha) {
    window.__cuadrosDesgloseEscucha = true;
    let temporizador = null;
    window.addEventListener('resize', () => {
        if (!document.getElementById('desglose-treemap')) return;
        clearTimeout(temporizador);
        temporizador = setTimeout(() => {
            if (window.__redibujarCuadros) window.__redibujarCuadros();
        }, 150);
    });
}

// El globo de una fila, el mismo en barras y en cuadros: el detalle completo
// y, al final, lo que mide el criterio elegido. El encabezado va aparte
// porque las filas de colaborador cuelgan de él su área, departamento y
// puesto.
window.globoDeFila = (encabezado, fila) => {
    const criterio = window.criterioStats();
    const calificacion = window.calificacionDeLoContestado(fila);
    const grupos = window.gruposDeLaFila(fila);

    return `${encabezado}`
        + `&#10;Asignadas: ${fila.assignedCount || 0}`
        + `&#10;Contestadas: ${fila.responses || 0}`
        + `&#10;Revisadas: ${window.procesadasDe(fila)}`
        + `&#10;Certificadas: ${fila.certificadas || 0}`
        + `&#10;Anuladas: ${fila.falsas || 0}`
        + `&#10;Mal Revisadas: ${fila.malRevisadas || 0}`
        + (calificacion === null ? '' : `&#10;⭐ Calificación de lo contestado: ${calificacion}%`)
        + `&#10;${criterio.etiqueta}: ${window.cifraDelCriterio(fila)}`
        + (grupos ? `&#10;${window.lineaGrupos(grupos)}` : '');
};

// El gráfico de barras de un mapa {nombre: fila}. Departamento y puesto sólo
// se diferencian en a dónde lleva el toque, así que comparten esto entero.
window.renderCacheDetailed = (dataMap, funcionAlTocar) => {
    const keys = Object.keys(dataMap)
        .filter(k => (dataMap[k].assignedCount || 0) > 0 || (dataMap[k].responses || 0) > 0)
        .sort((a, b) => {
            const dA = dataMap[a], dB = dataMap[b];
            const valA = window.valorDeCriterio(dA), valB = window.valorDeCriterio(dB);
            if (valB !== valA) return valB - valA;
            // Rompe empates con la participación base y, si sigue el empate,
            // con el tamaño.
            const assA = dA.assignedCount || 0, assB = dB.assignedCount || 0;
            const partA = assA > 0 ? dA.responses / assA : 0;
            const partB = assB > 0 ? dB.responses / assB : 0;
            if (partB !== partA) return partB - partA;
            return assB - assA;
        });

    if (keys.length === 0) return '<div style="padding:10px; font-size:0.8rem; color:#94a3b8;">Sin datos.</div>';

    const escala = window.escalaDelNivel(keys.map(k => dataMap[k]));

    const columnas = keys.map(k => {
        const safeK = window.sanitizeForHTML(k);
        return window.columnaDeCriterio({
            fila: dataMap[k],
            escala: escala,
            atributos: `onclick="${funcionAlTocar}(this.dataset.name)" data-name="${safeK}"`,
            titulo: window.globoDeFila(safeK, dataMap[k]),
            rotulo: `<div class="stats-columna-rotulo">${safeK}</div>`
        });
    }).join('');

    return `<div style="display:flex; flex-direction:column; width:100%;">
        <div class="stats-barras hide-scrollbar">${columnas}</div>
    </div>`;
};

window.renderDeptDetailed = (dataMap) => window.renderCacheDetailed(dataMap, 'verStatsDetalleDepto');

window.verStatsDetalleDepto = (deptName) => {
    window.actualizarRadarDOM(deptName);
    
    const data = window.encuestasStatsCacheForDrilldown.statsCache[deptName];
    if (!data) return;

    // Aquí es donde se está, y de eso vive el conmutador de criterio: cambiar
    // de medida repinta este mismo departamento en vez de volver a la raíz.
    window.nivelDesglose = { tipo: 'departamento', dept: deptName };

    const supList = Object.keys(data.supervisors).map(supName => ({ name: supName, ...data.supervisors[supName] }));
    supList.sort((a,b) => {
        const assA = a.assignedCount || 0;
        const assB = b.assignedCount || 0;
        const valA = window.valorDeCriterio(a);
        const valB = window.valorDeCriterio(b);

        if (valB !== valA) return valB - valA;
        
        const partA = assA > 0 ? a.responses / assA : 0;
        const partB = assB > 0 ? b.responses / assB : 0;
        if (partB !== partA) return partB - partA;
        return assB - assA;
    });
    
    if (window.formaDesglose !== 'barras') {
        window.vistaCuadrosDentro({
            titulo: deptName,
            subtitulo: `${supList.length} supervisores`,
            volver: () => window.pintarDesglose(),
            nodos: window.nodosDeCuadros(data.supervisors),
            alTocar: (supName) => window.verStatsDetalleSupervisor(deptName, supName)
        });
        return;
    }

    const safeDept = window.sanitizeForHTML(deptName);
    
    let html = `
    <div style="margin-bottom:15px; display:flex; flex-direction:column; gap:5px;">
        <div style="display:flex; align-items:center; gap:10px;">
            <button onclick="window.pintarDesglose();" style="background:#f1f5f9; border:none; padding:5px 10px; border-radius:6px; cursor:pointer; font-size:0.8rem; color:#475569; font-weight:bold;">Volver</button>
            <span style="font-weight:bold; color:#1e293b; font-size:1rem;">${safeDept}</span>
        </div>
        <div style="font-size:0.75rem; color:#64748b; margin-left:5px;">Supervisores en esta área: ${supList.length}</div>
    </div>
    <div class="stats-barras hide-scrollbar">`;
    
    if (supList.length === 0) {
        html += `<div style="padding:15px; text-align:center; color:#94a3b8; font-style:italic; width:100%;">No se encontraron supervisores.</div>`;
    } else {
        const visibles = supList.filter(sup => (sup.assignedCount || 0) > 0 || (sup.responses || 0) > 0);
        const escala = window.escalaDelNivel(visibles);

        visibles.forEach(sup => {
            const safeSup = window.sanitizeForHTML(sup.name);
            html += window.columnaDeCriterio({
                fila: sup,
                escala: escala,
                atributos: `onclick="verStatsDetalleSupervisor(this.dataset.dept, this.dataset.sup)" data-dept="${safeDept}" data-sup="${safeSup}"`,
                titulo: window.globoDeFila(`Grupo de ${safeSup}`, sup),
                rotulo: `<div class="stats-columna-rotulo">Grupo de ${safeSup}</div>`
            });
        });
    }
    html += `</div>`;
    document.getElementById('desglose-container').innerHTML = html;
};

window.verStatsDetalleSupervisor = (deptName, supName) => {
    window.actualizarRadarDOM(deptName, supName);

    window.nivelDesglose = { tipo: 'supervisor', dept: deptName, sup: supName };

    const data = window.encuestasStatsCacheForDrilldown;
    const allEmps = window.todosLosEmpleadosData;
    const responses = data.cleanResponses || [];
    const activeEvals = data.activeEvalsList || [];
    const getDept = (e) => (e.department || e.departamento || e.dept || "Sin Departamento").trim();
    const getSup = (e) => (e.sup || e.supervisor || e.supervisor_name || "Sin Supervisor").trim();
    
    // Función inteligente para extraer el área del JOIN de Supabase o del objeto directo
    const getArea = (e) => {
        if (e.areas && e.areas.name) return e.areas.name;
        if (e.area && typeof e.area === 'object' && e.area.name) return e.area.name;
        if (e.area && typeof e.area === 'string' && e.area.trim() !== '') return e.area.trim();
        return "Sin Área";
    };
    
    const subordinates = allEmps.filter(e => e.isActive !== false && getDept(e) === deptName && getSup(e) === supName);

    let empStats = subordinates.map(emp => {
        let totalAssigned = 0;
        let obligatoryAssigned = 0;
        let obligatoryCompleted = 0;
        const tieneEquipoEsteEmp = window.tieneEquipoDirecto(emp.id);

        activeEvals.forEach(ev => {
            const isObligatory = (ev.is_obligatory !== false);

            // Con las vacaciones: la relevada no es suya y la que cubre sí
            // (`asignacionesDeStats`, que sale del mismo cálculo que el motor).
            const asignacion = window.asignacionesDeStats
                ? window.asignacionesDeStats(ev, emp, tieneEquipoEsteEmp)
                : { suya: window.leTocaEstaEncuesta(ev, emp, tieneEquipoEsteEmp) ? 1 : 0, cubiertas: 0 };
            totalAssigned += asignacion.cubiertas;

            if (asignacion.suya) {
                totalAssigned++;
                if (isObligatory) {
                    obligatoryAssigned++;
                    const hasResponded = responses.some(r => String(r.employee_id) === String(emp.id) && String(r.evaluation_id) === String(ev.id) && !window.esRespuestaDeApoyo(r));
                    if (hasResponded) obligatoryCompleted++;
                }
            }
        });

        const empResps = responses.filter(r => String(r.employee_id) === String(emp.id));
        const totalResp = empResps.length;
        
        const reviewedResp = empResps.filter(r => r.review_status === 'Revisado');
        const certificadasResp = empResps.filter(r => r.review_status === 'Certificada');
        const falsasResp = empResps.filter(r => r.review_status === 'Falsa');
        const malRevisadasResp = empResps.filter(r => r.review_status === 'Mal Revisada');
        
        const procesadasResp = empResps.filter(r => ['Revisado', 'Certificada', 'Falsa', 'Mal Revisada'].includes(r.review_status));
        const revisadasAltasCount = procesadasResp.filter(r => r.finalScoreCalculated !== null && r.finalScoreCalculated >= 80).length;
        // Las que traen puntaje, que no son todas las procesadas: lo que sólo
        // deja constancia se revisa solo y no puntúa. Es el divisor de
        // «80% Líderes»; ver `cumpleMinimoEnTodas`.
        const puntuadasCount = procesadasResp.filter(r => r.finalScoreCalculated !== null && r.finalScoreCalculated !== undefined).length;

        let sumScore = 0;
        let countScore = 0;
        let sumDias = 0, countDias = 0, sumProntitud = 0, countProntitud = 0;
        empResps.forEach(r => {
        // Sin puntaje no se promedia: `finalScoreCalculated` llega en null
        // cuando la respuesta no tenía nada que calificar.
        if (r.finalScoreCalculated !== null && r.finalScoreCalculated !== undefined
            && (r.review_status === 'Revisado' || r.review_status === 'Certificada')) {
        sumScore += r.finalScoreCalculated;
        countScore++;
        }
        // Los tiempos ya vienen sellados en la respuesta desde el cálculo
        // principal, así que aquí sólo se suman.
        if (r.diasAtencion !== null && r.diasAtencion !== undefined) { sumDias += r.diasAtencion; countDias++; }
        if (r.prontitud !== null && r.prontitud !== undefined) { sumProntitud += r.prontitud; countProntitud++; }
        });

        return {
        name: emp.name || "Sin Nombre",
        job: emp.puesto || "N/A",
        dept: getDept(emp),
        area: getArea(emp),
        totalResp,
        totalAssigned: Math.max(totalAssigned, totalResp),
        reviewedCount: reviewedResp.length,
        certificadasCount: certificadasResp.length,
        falsasCount: falsasResp.length,
        malRevisadasCount: malRevisadasResp.length,
        revisadasAltasCount: revisadasAltasCount,
        puntuadasCount: puntuadasCount,
        sumScore: sumScore,
        countScore: countScore,
        sumDias: sumDias,
        countDias: countDias,
        sumProntitud: sumProntitud,
        countProntitud: countProntitud,
        incompleto: (obligatoryCompleted < obligatoryAssigned)
        };
    }).filter(emp => emp.totalAssigned > 0 || emp.totalResp > 0);

    empStats.sort((a,b) => {
        if (a.incompleto !== b.incompleto) return a.incompleto ? 1 : -1;
        
        const assA = a.totalAssigned || 0;
        const assB = b.totalAssigned || 0;
        const valA = window.valorDeCriterio(a);
        const valB = window.valorDeCriterio(b);

        if (valB !== valA) return valB - valA;
        const partA = assA > 0 ? a.totalResp / assA : 0;
        const partB = assB > 0 ? b.totalResp / assB : 0;
        if (partB !== partA) return partB - partA;
        return assB - assA;
    });

    if (window.formaDesglose !== 'barras') {
        window.vistaCuadrosDentro({
            titulo: `Grupo de ${supName}`,
            subtitulo: `${empStats.length} evaluados`,
            volver: () => window.verStatsDetalleDepto(deptName),
            nodos: window.nodosDeColaboradores(empStats),
            alTocar: null
        });
        return;
    }

    const safeDept = window.sanitizeForHTML(deptName);
    const safeSup = window.sanitizeForHTML(supName);

    let html = `
    <div style="margin-bottom:15px; display:flex; flex-direction:column; gap:5px;">
        <div style="display:flex; align-items:center; gap:10px;">
             <button onclick="verStatsDetalleDepto(this.dataset.dept)" data-dept="${safeDept}" style="background:#f1f5f9; border:none; padding:5px 10px; border-radius:6px; cursor:pointer; font-size:0.8rem; color:#475569; font-weight:bold;">Volver</button>
            <span style="font-weight:bold; color:#1e293b; font-size:1rem;">Grupo de ${safeSup}</span>
        </div>
        <div style="font-size:0.75rem; color:#64748b; margin-left:5px;">Subordinados evaluados: ${empStats.length}</div>
    </div>
    <div class="stats-barras hide-scrollbar">`;

    if (empStats.length === 0) {
        html += `<div style="padding:15px; text-align:center; color:#94a3b8; font-style:italic; width:100%;">No se encontraron subordinados activos en esta categoría.</div>`;
    } else {
        const escala = window.escalaDelNivel(empStats.map(emp => window.filaCanonica(emp)));
        empStats.forEach(emp => { html += window.columnaDeColaborador(emp, escala); });
    }
    html += `</div>`;
    document.getElementById('desglose-container').innerHTML = html;
};

// El nivel de dentro de un corte que no tiene supervisores debajo: el puesto,
// el área y cada encargo. Los tres enseñan lo mismo —los colaboradores de ese
// grupo, uno por cuadro o por columna—, así que sólo se diferencian en qué
// gente cae dentro, y eso lo dice `valores` del catálogo de cortes.
//
// El departamento va aparte (`verStatsDetalleDepto`) porque debajo tiene otro
// nivel, el de los supervisores.
window.verStatsDetalleGrupo = (claveDimension, nombre) => {
    const dimension = window.dimensionStatsPor(claveDimension);
    window.actualizarRadarDOM(null, null, { dimension: dimension, valor: nombre });

    // El nivel es de su corte: se apunta con el que de verdad se está mirando
    // —`dimensionStatsPor` devuelve departamento ante cualquier cosa rara—, o
    // repintarlo lo daría por caducado y volvería a la raíz.
    window.nivelDesglose = { tipo: 'grupo', dimension: dimension.clave, nombre: nombre };

    const data = window.encuestasStatsCacheForDrilldown;
    const allEmps = window.todosLosEmpleadosData;
    const responses = data.cleanResponses || [];
    const activeEvals = data.activeEvalsList || [];
    const getPuesto = window.puestoDeEmpleado;
    const getDept = window.deptDeEmpleado;
    const getArea = window.areaDeEmpleado;

    const employeesInRole = allEmps.filter(e =>
        e.isActive !== false && dimension.valores(e).indexOf(nombre) >= 0);

    let empStats = employeesInRole.map(emp => {
        let totalAssigned = 0;
        let obligatoryAssigned = 0;
        let obligatoryCompleted = 0;
        const tieneEquipoEsteEmp = window.tieneEquipoDirecto(emp.id);

        activeEvals.forEach(ev => {
            const isObligatory = (ev.is_obligatory !== false);

            // Con las vacaciones: la relevada no es suya y la que cubre sí
            // (`asignacionesDeStats`, que sale del mismo cálculo que el motor).
            const asignacion = window.asignacionesDeStats
                ? window.asignacionesDeStats(ev, emp, tieneEquipoEsteEmp)
                : { suya: window.leTocaEstaEncuesta(ev, emp, tieneEquipoEsteEmp) ? 1 : 0, cubiertas: 0 };
            totalAssigned += asignacion.cubiertas;

            if (asignacion.suya) {
                totalAssigned++;
                if (isObligatory) {
                    obligatoryAssigned++;
                    const hasResponded = responses.some(r => String(r.employee_id) === String(emp.id) && String(r.evaluation_id) === String(ev.id) && !window.esRespuestaDeApoyo(r));
                    if (hasResponded) obligatoryCompleted++;
                }
            }
        });

        const empResps = responses.filter(r => String(r.employee_id) === String(emp.id));
        const totalResp = empResps.length;
        
        const reviewedResp = empResps.filter(r => r.review_status === 'Revisado');
        const certificadasResp = empResps.filter(r => r.review_status === 'Certificada');
        const falsasResp = empResps.filter(r => r.review_status === 'Falsa');
        const malRevisadasResp = empResps.filter(r => r.review_status === 'Mal Revisada');
        
        const procesadasResp = empResps.filter(r => ['Revisado', 'Certificada', 'Falsa', 'Mal Revisada'].includes(r.review_status));
        const revisadasAltasCount = procesadasResp.filter(r => r.finalScoreCalculated !== null && r.finalScoreCalculated >= 80).length;
        // Las que traen puntaje, que no son todas las procesadas: lo que sólo
        // deja constancia se revisa solo y no puntúa. Es el divisor de
        // «80% Líderes»; ver `cumpleMinimoEnTodas`.
        const puntuadasCount = procesadasResp.filter(r => r.finalScoreCalculated !== null && r.finalScoreCalculated !== undefined).length;

        let sumScore = 0;
        let countScore = 0;
        let sumDias = 0, countDias = 0, sumProntitud = 0, countProntitud = 0;
        empResps.forEach(r => {
        // Sin puntaje no se promedia: `finalScoreCalculated` llega en null
        // cuando la respuesta no tenía nada que calificar.
        if (r.finalScoreCalculated !== null && r.finalScoreCalculated !== undefined
            && (r.review_status === 'Revisado' || r.review_status === 'Certificada')) {
        sumScore += r.finalScoreCalculated;
        countScore++;
        }
        // Los tiempos ya vienen sellados en la respuesta desde el cálculo
        // principal, así que aquí sólo se suman.
        if (r.diasAtencion !== null && r.diasAtencion !== undefined) { sumDias += r.diasAtencion; countDias++; }
        if (r.prontitud !== null && r.prontitud !== undefined) { sumProntitud += r.prontitud; countProntitud++; }
        });

        return {
        name: emp.name || "Sin Nombre",
        dept: getDept(emp),
        job: getPuesto(emp),
        area: getArea(emp),
        totalResp,
        totalAssigned: Math.max(totalAssigned, totalResp),
        reviewedCount: reviewedResp.length,
        certificadasCount: certificadasResp.length,
        falsasCount: falsasResp.length,
        malRevisadasCount: malRevisadasResp.length,
        revisadasAltasCount: revisadasAltasCount,
        puntuadasCount: puntuadasCount,
        sumScore: sumScore,
        countScore: countScore,
        sumDias: sumDias,
        countDias: countDias,
        sumProntitud: sumProntitud,
        countProntitud: countProntitud,
        incompleto: (obligatoryCompleted < obligatoryAssigned)
        };
    }).filter(emp => emp.totalAssigned > 0 || emp.totalResp > 0);

    empStats.sort((a,b) => {
        if (a.incompleto !== b.incompleto) return a.incompleto ? 1 : -1;
        
        const assA = a.totalAssigned || 0;
        const assB = b.totalAssigned || 0;
        const valA = window.valorDeCriterio(a);
        const valB = window.valorDeCriterio(b);

        if (valB !== valA) return valB - valA;
        const partA = assA > 0 ? a.totalResp / assA : 0;
        const partB = assB > 0 ? b.totalResp / assB : 0;
        if (partB !== partA) return partB - partA;
        return assB - assA;
    });

    if (window.formaDesglose !== 'barras') {
        window.vistaCuadrosDentro({
            titulo: nombre,
            subtitulo: `${empStats.length} evaluados`,
            volver: () => window.pintarDesglose(),
            nodos: window.nodosDeColaboradores(empStats),
            alTocar: null
        });
        return;
    }

    const safePuesto = window.sanitizeForHTML(nombre);

    let html = `
    <div style="margin-bottom:15px; display:flex; flex-direction:column; gap:5px;">
        <div style="display:flex; align-items:center; gap:10px;">
             <button onclick="window.pintarDesglose();" style="background:#f1f5f9; border:none; padding:5px 10px; border-radius:6px; cursor:pointer; font-size:0.8rem; color:#475569; font-weight:bold;">Volver</button>
            <span style="font-weight:bold; color:#1e293b; font-size:1rem;">${safePuesto}</span>
        </div>
        <div style="font-size:0.75rem; color:#64748b; margin-left:5px;">Personal evaluado: ${empStats.length}</div>
    </div>
    <div class="stats-barras hide-scrollbar">`;

    if (empStats.length === 0) {
        html += `<div style="padding:15px; text-align:center; color:#94a3b8; font-style:italic; width:100%;">No se encontraron colaboradores activos en esta categoría.</div>`;
    } else {
        const escala = window.escalaDelNivel(empStats.map(emp => window.filaCanonica(emp)));
        empStats.forEach(emp => { html += window.columnaDeColaborador(emp, escala); });
    }
    html += `</div>`;
    document.getElementById('desglose-container').innerHTML = html;
};

// Las tres puertas a esa pantalla. Van con nombre propio y colgadas de
// `window` porque el gráfico de barras las nombra dentro de un `onclick` del
// marcado, que sólo alcanza a lo que cuelgue de ahí.
window.verStatsDetallePuesto = (nombre) => window.verStatsDetalleGrupo('puesto', nombre);
window.verStatsDetalleArea = (nombre) => window.verStatsDetalleGrupo('area', nombre);
window.verStatsDetalleEncargo = (nombre) => window.verStatsDetalleGrupo('encargos', nombre);

console.log("✅ Evaluaciones Stats v63: BARRA INDEPENDIENTE PARA CERTIFICADAS");
