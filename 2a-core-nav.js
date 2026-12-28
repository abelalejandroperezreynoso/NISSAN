// ==========================================
// 2a-core-nav.js (V17: FIX REAPARICIÓN ENCUESTAS POR FRECUENCIA + EXPIRACIÓN 30 DÍAS)
// ==========================================

// --- SISTEMA DE CACHÉ ---
window.CACHE_DASHBOARD = {
    pendientes: {},
    timestamp: 0,
    TTL: 300000 // 5 minutos
};

// Función para forzar recarga
window.invalidarCacheDashboard = () => {
    console.log("🔄 Caché invalidada: Datos frescos requeridos.");
    window.CACHE_DASHBOARD.timestamp = 0;
    window.CACHE_DASHBOARD.pendientes = {};
    // Y el historial de lo que uno revisa, que se pide una vez por sesión: una
    // respuesta recién calificada mueve el promedio de su periodo.
    window.promesaRespuestasQueReviso = null;
    window.respuestasQueReviso = null;
    // Y lo descargado para las estadísticas: lo que se acaba de escribir desde
    // aquí tiene que verse al volver a abrirlas.
    window.descargaDeStats = null;
};

// Variables Globales
window.statsPendientes = {};
window.currentStatsEmpId = null;
window.radarChartInstances = [];
window.dashboardRadarInstance = null;
window.modoAdminActivo = false;

window.ocultarElementosNav = () => {
    const userHeader = document.getElementById('main-user-header');
    if(userHeader) userHeader.style.display = 'none';
    
    const quickView = document.getElementById('quick-team-view');
    if(quickView) quickView.style.display = 'none';
    
    const topPendientes = document.getElementById('top-pendientes-container');
        if(topPendientes) topPendientes.style.display = 'none';

    };

// --- CURSOS ---
// Lo que queda del sistema viejo de registros: sus capacitaciones. Los
// incidentes, las difusiones y las juntas son hoy encuestas de firma.
window.abrirCursos = () => {
    window.mostrandoPendientes = false;
    const modal = document.getElementById('modal-lista-incidentes');
    if(modal) modal.style.display = 'flex';
    window.recargarListadoCompleto();
};

window.cerrarModalListaIncidentes = () => {
    const modal = document.getElementById('modal-lista-incidentes');
    if(modal) modal.style.display = 'none';
};
// --- EVENT LISTENERS (BOTONES) ---
document.getElementById('btn-ver-evaluaciones').onclick = () => {
    // Solo abrimos el panel flotante, sin ocultar el dashboard de fondo
    if(window.cargarVistaEvaluaciones) window.cargarVistaEvaluaciones();
};

// CÓDIGO NUEVO:
const btnStatsEncuestas = document.getElementById('btn-ver-stats-encuestas');
if(btnStatsEncuestas) {
    btnStatsEncuestas.onclick = () => {
        document.getElementById('modal-stats-encuestas').style.display = 'flex';
        if(window.cargarStatsEncuestasGlobales) window.cargarStatsEncuestasGlobales();
    };
}



// --- BOTONES DE PENDIENTES (INTEGRACIÓN CON 7-PENDIENTES.JS) ---
document.getElementById('btn-ver-pendientes-init').onclick = () => {
    window.ocultarElementosNav();
    document.getElementById('init-load-container').style.display = 'none';
    
    if(window.cargarVistaPendientes) {
        window.cargarVistaPendientes();
    } else {
        alert("Error: Módulo de pendientes no cargado.");
    }
};

// Va colgada de window y se invoca desde el onclick del botón, como el resto.
// Antes se enganchaba al cargarse el archivo con un getElementById sin
// comprobar, así que el botón tenía que existir ya en el marcado: si algún día
// se inyectaba al abrir la hoja de administración, el `.onclick` sobre null
// reventaba aquí y se llevaba por delante todo lo que este archivo declara
// después —el modo administrador, el cierre de sesión, el respaldo—.
window.abrirNuevoCurso = () => {
    if(!window.checkAdmin()) return;
    window.cerrarPanelAdmin();
    window.idEditando=null;
    if(window.abrirModal) window.abrirModal();
};

// --- PANEL DE ADMINISTRACIÓN ---
//
// Se presenta como hoja inferior, igual que el resto de los paneles. Se entra
// por el «+» del encabezado, junto al botón de recargar, que sólo se ve con el
// modo administrador encendido; las acciones viven en `#modal-admin`, en el
// marcado de index.html, porque varias pantallas se enganchan a sus botones
// por id al cargarse.
//
// Antes esa entrada era una barra punteada (`#admin-toolbar`) metida entre las
// tarjetas del panel, que se llevaba una franja de pantalla para decir una
// palabra y que cada vista tenía que acordarse de esconder y de volver a
// enseñar. El botón del encabezado está siempre donde se le dejó y no depende
// de qué pantalla se esté mirando: sólo del modo.
window.pintarBotonAdmin = () => {
    const btn = document.getElementById('btn-admin-encabezado');
    if (btn) btn.hidden = !window.modoAdminActivo;
    // Al apagar el modo, la conversación no se queda a la vista.
    if (!window.modoAdminActivo && window.cerrarAsistente) window.cerrarAsistente();
};

window.abrirPanelAdmin = () => {
    if(!window.checkAdmin()) return;
    const hoja = document.getElementById('modal-admin');
    if(!hoja) return;

    // El estado del modo ahorro llega de la base y puede resolverse después de
    // que se pintara el botón por primera vez.
    const btnAhorro = document.getElementById('btn-toggle-ahorro');
    if(btnAhorro && window.actualizarBotonAhorroVisual) {
        window.actualizarBotonAhorroVisual(btnAhorro);
    }

    hoja.style.display = 'flex';
};

// La llaman también las acciones que abren otra hoja: dos hojas apiladas
// esconden la de abajo y dejan dos tiradores a la vista.
window.cerrarPanelAdmin = () => {
    const hoja = document.getElementById('modal-admin');
    if(hoja) hoja.style.display = 'none';
};

window.volverAlDashboard = () => window.mostrarDashboard(JSON.parse(localStorage.getItem("usuarioLogueado")));

// --- MODO ADMINISTRADOR ---
// La contraseña se pide con la hoja de `1-config.js`, la misma que el panel de
// refacciones. Antes era un `prompt()`, que en iOS capitaliza la primera letra
// —y la contraseña va en minúsculas—, no deja ocultar lo tecleado y se dibuja
// como un aviso del navegador encima de la aplicación instalada.
document.getElementById('app-title').onclick = () => {
    const titleElem = document.getElementById('app-title');

    if(window.modoAdminActivo) {
        window.sostenerModoAdmin(false);
        window.pintarBotonAdmin();
        window.cerrarPanelAdmin();
        titleElem.style.color = '';
        window.volverAlDashboard();
        return;
    }

    window.pedirModoAdmin();
};

// Enciende el modo administrador con su contraseña y sigue con `despues`.
window.pedirModoAdmin = (despues) => {
    const titleElem = document.getElementById('app-title');
    window.abrirClaveAdmin(() => {
        window.sostenerModoAdmin(true);
        window.pintarBotonAdmin();
        titleElem.style.color = '#d32f2f';
        const btnAhorro = document.getElementById('btn-toggle-ahorro');
        if(btnAhorro && window.actualizarBotonAhorroVisual) {
            window.actualizarBotonAhorroVisual(btnAhorro);
        }
        window.volverAlDashboard();
        if (despues) despues();
    });
};

window.checkAdmin = () => { return window.modoAdminActivo ? true : (alert("Requiere permisos de administrador"), false); }

// --- VALIDACIÓN DE SESIÓN (NUEVO) ---
window.verificarExpiracionSesion = () => {
    const userLog = localStorage.getItem("usuarioLogueado");
    
    // Si no hay usuario, no hay nada que verificar
    if (!userLog) return false;

    const loginTimestamp = localStorage.getItem("loginTimestamp");
    
    // Si el usuario está logueado pero NO tiene un timestamp (es un caché viejo), lo sacamos
    if (!loginTimestamp) {
        window.cerrarSesionForzada("Hemos actualizado el sistema. Por favor, inicia sesión nuevamente para sincronizar tus datos.");
        return true;
    }

    // Calcular cuántos días han pasado
    const diasTranscurridos = (Date.now() - parseInt(loginTimestamp)) / (1000 * 60 * 60 * 24);
    
    // Si han pasado más de 30 días, cerramos la sesión
    if (diasTranscurridos > 30) {
        window.cerrarSesionForzada("Tu sesión ha expirado por seguridad. Por favor, inicia sesión de nuevo.");
        return true;
    }

    return false; // La sesión sigue siendo válida
};

// `window.cerrarSesionForzada` vive en `1-config.js`: la necesitan los tres
// documentos y aquí sólo la tenía `index.html`.

// Obliga a toda la plantilla a volver a identificarse. La regla —y por qué es
// un instante y no un interruptor— está en `1-config.js`.
window.forzarInicioDeSesion = async () => {
    if (!window.checkAdmin()) return;

    const aviso = "¿Obligar a todos a iniciar sesión de nuevo?\n\n"
        + "Cada persona volverá a la pantalla de acceso la próxima vez que abra "
        + "la aplicación. Lo que alguien tenga a medio llenar en ese momento y "
        + "no haya enviado se pierde.\n\n"
        + "Tu sesión no se cierra: quien da la orden se queda dentro.";
    if (!confirm(aviso)) return;

    const btn = document.getElementById('btn-forzar-login');
    const antes = window.textoBoton(btn, "Guardando...");
    if (btn) btn.disabled = true;

    try {
        const cuando = await window.ordenarCierreDeSesiones();
        alert("✅ Orden guardada " + cuando.toLocaleString('es-MX') + ".\n\n"
            + "Quien tenga la aplicación abierta ahora mismo saldrá al volver a "
            + "ella; el resto, al abrirla.");
    } catch (e) {
        console.error(e);
        alert("No se pudo guardar la orden: " + (e.message || e));
    } finally {
        if (btn) { btn.disabled = false; window.textoBoton(btn, antes); }
    }
};

// --- LOGIN Y GESTIÓN DE SESIÓN ---
// La pantalla de acceso vive en `19-acceso.js`: número de empleado y PIN,
// comprobados por la base. Aquí se queda sólo el arranque.

window.iniciarApp = () => {
    // 1. Verificamos si la sesión expiró antes de iniciar
    const sesionExpirada = window.verificarExpiracionSesion();

    // 2. Si no ha expirado, procedemos con el arranque normal
    if (!sesionExpirada) {
        if(localStorage.getItem("usuarioLogueado")) {
            window.mostrarDashboard(JSON.parse(localStorage.getItem("usuarioLogueado")));
        } else {
            window.mostrarLogin();
        }
    }
}

// Ya no se baja la plantilla antes de entrar: la comparación la hace la base y
// la lista de nombres y números a la vista de cualquiera era justo lo que había
// que quitar.
window.mostrarLogin = () => {
    document.getElementById('vista-login').classList.remove('hidden');
    document.getElementById('vista-dashboard').classList.add('hidden');
    if (window.prepararPantallaDeAcceso) window.prepararPantallaDeAcceso();
}

document.getElementById('btn-logout').onclick = () => {
    // La sesión de la base se cierra también; si no llega, caduca sola.
    const token = window.tokenDeSesion && window.tokenDeSesion();
    if (token) window.llamarAcceso('acceso_cerrar_sesion', { p_token: token });
    if (window.olvidarTokenDeSesion) window.olvidarTokenDeSesion();
    localStorage.removeItem("usuarioLogueado");
    localStorage.removeItem("loginTimestamp"); // Limpiamos también el timestamp al salir manualmente
    window.sostenerModoAdmin(false);
    window.invalidarCacheDashboard();
    location.reload();
};

// ==========================================
// CONTROL DE AHORRO DE DATOS (ADMIN GLOBAL)
// ==========================================

window.actualizarBotonAhorroVisual = (btn) => {
    if (!btn) return;
    // El emoji vive en su propio <span> dentro del botón y no se toca: aquí
    // sólo se escribe la parte que cambia. Ver window.textoBoton en 1-config.js.
    if (window.MODO_AHORRO_DATOS) {
        window.textoBoton(btn, "Ahorro: ON");
        btn.style.background = "#dcfce7";
        btn.style.color = "#166534";
        btn.style.borderColor = "#22c55e";
    } else {
        window.textoBoton(btn, "Ahorro: OFF");
        btn.style.background = "#fee2e2";
        btn.style.color = "#991b1b";
        btn.style.borderColor = "#ef4444";
    }
};

window.toggleAhorroGlobal = async () => {
    if (!window.checkAdmin()) return;
    const btn = document.getElementById('btn-toggle-ahorro');
    if (!btn) return;
    const estadoAnterior = window.MODO_AHORRO_DATOS;
    const nuevoEstado = !estadoAnterior;
    window.textoBoton(btn, "Guardando..."); btn.disabled = true;

    try {
        const { error } = await sb.from('system_config').upsert({ key: 'ahorro_datos', value: nuevoEstado });
        if (error) throw error;
        window.MODO_AHORRO_DATOS = nuevoEstado;
        window.actualizarBotonAhorroVisual(btn);
        const mensaje = nuevoEstado ? "✅ MODO AHORRO ACTIVADO" : "⚠️ MODO AHORRO DESACTIVADO";
        alert(mensaje);
    } catch (e) {
        console.error(e);
        alert("Error: " + e.message);
        window.MODO_AHORRO_DATOS = estadoAnterior;
        window.actualizarBotonAhorroVisual(btn);
    } finally {
        btn.disabled = false;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-toggle-ahorro');
    if(btn) window.actualizarBotonAhorroVisual(btn);
});

// --- LÓGICA DE PENDIENTES (BADGES Y RESUMEN) ---
//
// Vive en 2b-core-dashboard.js. Aquí había una segunda copia de
// `actualizarResumenPendientesEnModal`, `calcularPendientesBatch`,
// `actualizarBadgeUI` y `actualizarBadgeEquipo`; como index.html carga este
// archivo antes que 2b, las de allá ganaban y éstas no llegaban a ejecutarse.
// Se quedaron atrás —sin el filtro de empleados de baja, entre otras cosas—
// y sólo servían para que un arreglo pareciera hecho por duplicado.

// --- BACKUP Y RESTAURACIÓN ---
//
// Viven en 2b-core-dashboard.js. Aquí había una segunda copia de
// `exportarBaseDatos` e `importarBaseDatos`; como index.html carga este
// archivo antes que 2b, las de allá ganaban y éstas no llegaban a ejecutarse
// nunca. Se quedaron atrás —la restauración no comprobaba el formato del
// archivo ni el error de cada `upsert`, así que un respaldo corrupto se
// aplicaba a medias sin decir nada— y sólo servían para que un arreglo
// pareciera hecho por duplicado. Es la misma historia que la de los badges de
// pendientes, unas líneas más arriba.

console.log("✅ Core Nav Loaded (2a) + FIX Reaparición Encuestas por Frecuencia (V17)");
