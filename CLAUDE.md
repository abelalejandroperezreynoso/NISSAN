# NISSAN — Panel de Mantenimiento

Aplicación web sin framework ni build: HTML, CSS y JavaScript plano servidos
como archivos estáticos. No hay `package.json`, ni bundler, ni pasos de
compilación. Se edita el archivo y se recarga el navegador.

## Flujo de trabajo con git

**Fusiona siempre los cambios a `main` al terminar.** No hay que preguntar ni
esperar aprobación: desarrolla en la rama que corresponda, haz commit, y
enseguida fusiona a `main` y empuja.

```
git checkout main
git merge --ff-only <rama>
git push -u origin main
```

Única excepción: si el merge **no** es limpio porque `main` avanzó por otro
lado, no lo fuerces — avisa primero y resuelve el conflicto de común acuerdo.

No abras pull requests salvo que se pidan explícitamente.

Los mensajes de commit van en español.

## Estructura

`index.html` es el panel principal y carga los módulos en orden numerado:

| Archivo | Contenido |
|---|---|
| `1-config.js` | Credenciales y cliente Supabase (`sb`), constantes globales |
| `2a-core-nav.js` | Navegación y sesión |
| `2b-core-dashboard.js` | Dashboard principal |
| `3-incidentes.js` | Cursos —lo que queda del sistema viejo de registros—, eliminar y migrar un registro, y el visor de imágenes |
| `4-evaluaciones-*.js` | Evaluaciones (base, admin, estadísticas) |
| `6-calendario.js`, `7-pendientes.js` | Calendario y pendientes |
| `10-refacciones.js` | Solo inyecta el botón; la pantalla vive aparte |
| `12-almacenamiento.js` | Consumo de Supabase: archivos por bucket y peso de la base |
| `13-gestion.js` | Gestionar información: personal, departamentos, puestos, encargos, áreas, plantas y líneas, y la cadena de mando |
| `14-vacaciones.js` | La hoja de cargar vacaciones y nombrar relevo; las reglas viven en `1-config.js` |
| `15-presentacion.js` | La presentación semanal y la mensual —una sola, con dos cortes—: la diapositiva del resultado de la planta, en la hoja y en `.pptx` |
| `16-cursos.js` | Las hojas de «Programar curso» (el jefe, para quien no ha tomado el curso de una encuesta) y «Elige a tu jefe inmediato»; las reglas viven en `1-config.js` |
| `17-hoja-excel.js` | Convierte un libro de Excel en páginas de material: dibuja sus celdas, fotos y figuras en un lienzo |
| `18-asistente.js` | El asistente del administrador: una conversación con Claude que lee los datos de la aplicación y, con la confirmación del administrador, los crea, modifica y borra |
| `19-acceso.js` | El acceso con número de empleado y PIN: la pantalla de entrar, la primera vez, cambiar y restablecer el PIN y la hoja «Acceso y PINs»; las reglas viven en la base (`sql/acceso-con-pin.sql`) |
| `20-hoja-reflexion.js` | La hoja de reflexión en PDF que hace el asistente: el dibujo y su tarjeta; las cifras las saca `18-asistente.js` |
| `21-grafica-asistente.js` | La gráfica por meses que hace el asistente: el dibujo en PNG y su tarjeta; las cifras las saca `18-asistente.js` |
| `22-imagen-asistente.js` | La conversación del asistente copiada como imagen |
| `23-resumen-grupo.js` | «Ver Resumen de mi Grupo»: toda la rama de quien tiene gente a su cargo; las cuentas las saca `18-asistente.js` |
| `24-tapar-imagen.js` | Tapar partes de una imagen antes de guardarla: pintar los recuadros y la hoja donde se corrigen |
| `25-carpeta.js` | «Mi carpeta»: los documentos de cada quien, dibujados como hojas impresas, para una auditoría |
| `10-refacciones.html` | Panel de refacciones completo, con su JS inline |
| `11-mapa-activos.html` | Mapa de activos: treemap de refacciones, con tres puntos de vista — activos (planta → línea → equipo), solicitantes (departamento → persona) y atendedores |
| `estilos.css` | Estilos compartidos |
| `manifest.json` | Manifiesto PWA; su `scope` cubre las tres páginas |
| `version.json` | La versión que sirve el servidor; la aplicación compara con la suya |
| `subir-version.sh` | Sube la versión en los cuatro sitios donde vive |

Las pantallas independientes (`10-refacciones.html`, `11-mapa-activos.html`)
cargan `1-config.js` por su cuenta y llevan su propio `<script>` inline.

La carpeta `sql/` guarda los scripts que hay que correr a mano en el editor SQL
de Supabase cuando un cambio necesita una columna o una tabla nueva. La
aplicación no los ejecuta: son un registro de lo que se le pidió a la base.
Conviene que el código aguante mientras el script no se haya corrido todavía.

**Desde el 13 de octubre de 2026 Supabase está conectado a este repositorio**
(Project Settings → Integrations → GitHub, con «Deploy to production» sobre
`main`): lo que entra en `supabase/migrations/` se aplica solo a la base de
producción al fusionar a `main`. Un script nuevo de `sql/` se copia ahí con
nombre `AAAAMMDDHHMMSS_descripcion.sql` y ya no hay que correrlo a mano. Dos
reglas:

- **Sólo van los scripts nuevos.** La base se armó corriendo los de `sql/` a
  mano y no tiene historial de migraciones; meter ahí los viejos los volvería a
  correr todos en producción.
- **Cada migración se puede correr dos veces sin romper nada** (`if not exists`,
  `drop policy if exists` antes de `create policy`), como los de `sql/`: si se
  corrió a mano antes de que llegara la migración, no pasa nada.

Una migración se aplica en cuanto se fusiona, así que **una escritura sobre la
base de producción sale de cada merge a `main`**: se revisa antes, no después.
Revisarla es enseñarle al usuario el SQL y cuántas filas toca, **pero el merge
no espera su respuesta**: lo pidió así, para esta conversación y las que sigan
—los cambios se fusionan siempre—. Lo mismo vale para el SQL que se corre
directamente con el token (abajo): tampoco espera.

**Claude también puede correr SQL directamente en producción.** El entorno de
nube lleva la variable `SUPABASE_ACCESS_TOKEN`, un token personal de Supabase, y
con él la Management API acepta cualquier consulta:

```
POST https://api.supabase.com/v1/projects/gyoyubhftsbihzpivzrf/database/query
Authorization: Bearer $SUPABASE_ACCESS_TOKEN
{ "query": "select …", "read_only": true }
```

Sólo lo tienen las sesiones abiertas después de ponerlo en el entorno. Ese token
da control total sobre la cuenta de Supabase, no sólo sobre esta base, así que
su valor **no se imprime nunca**: ni en la terminal, ni en un archivo, ni en un
commit. Si hace falta comprobarlo, se dice si está puesto y cuánto mide. La
clave `anon` de `1-config.js` es otra cosa: es la de la aplicación, pasa por las
políticas de RLS y no sirve para cambiar la estructura de la base.

Las reglas para usarlo:

- **Las consultas de sólo lectura se corren sin preguntar**, siempre con
  `"read_only": true`: revisar datos, contar, diagnosticar o comprobar que una
  migración se aplicó.
- **Las escrituras se corren sin esperar respuesta**, a petición del usuario:
  `insert`, `update`, `delete`, crear o cambiar tablas, columnas, funciones o
  políticas. Antes se cuentan con un `select` las filas que va a tocar, y se le
  dice al usuario el SQL exacto que se corrió y cuántas filas tocó. Si el conteo
  sale muy distinto de lo que se esperaba —un `delete` o un `update` que
  alcanzaría muchas más filas de las previstas—, eso es señal de que el SQL está
  mal: se para y se revisa antes de correrlo.
- **Los cambios de estructura se guardan además en `supabase/migrations/`**,
  aunque ya se hayan corrido a mano, para que el repositorio lleve el historial
  de lo que se le pidió a la base. Al ser idempotentes, que se vuelvan a aplicar
  al fusionar no hace nada. Las correcciones de datos sueltas no van ahí: correr
  un `update` de limpieza en cada despliegue no tiene sentido.
- **Después de escribir, se comprueba**: se vuelve a consultar y se le dice al
  usuario lo que de verdad quedó, no lo que se esperaba que quedara.

## Convenciones del código

- Las funciones que se invocan desde atributos `onclick` del HTML se declaran
  como `window.nombreFuncion = ...`. Si una función no cuelga de `window`, el
  HTML no la encuentra.
- Los estilos van mayormente inline, en atributos `style`. Los bloques nuevos
  y reutilizables sí conviene ponerlos en el `<style>` del propio archivo o en
  `estilos.css`.
- Textos de interfaz, nombres de variables y comentarios: en español.
- La sesión se guarda en `localStorage` bajo la clave `usuarioLogueado`.
  Quien entró con su PIN lleva además `tokenSesion` (y `tokenSesionDe`, de
  quién es): es lo que la identifica ante la base para restablecer o cambiar
  un PIN. Ver «El acceso es con número de empleado y PIN».

## Trampas conocidas

- **El acceso es con número de empleado y PIN, y el PIN sólo lo ve la base.**
  Se entraba con el nombre y el número, y la comparación la hacía el navegador
  sobre la plantilla entera, que se bajaba **antes** de iniciar sesión: con la
  consola abierta se tenía el «usuario» y la «contraseña» de todo el mundo. Hoy
  el usuario es el número de empleado, la contraseña un PIN de 4 dígitos, y
  todo lo que decide vive en `sql/acceso-con-pin.sql` (también en
  `supabase/migrations/`): las tablas `credenciales`, `sesiones`,
  `credenciales_registro`, `administradores_acceso` y `acceso_ajustes` llevan
  RLS sin políticas y sin permisos para `anon`, y sólo se entra por las
  funciones `security definer`:

  ```
  acceso_iniciar(numero, pin)                 → { ok, token, ficha, temporal, sin_correo } | { motivo }
  acceso_activar(numero, nombre, pin, correo) la primera vez (el nombre ya no se pide)
  acceso_cambiar_pin(token, pin, correo)      el propio
  acceso_restablecer(token, objetivo)         el de otro → { pin } temporal
  acceso_verificar_pin(numero, pin)           sin abrir sesión: el modo prestado
  acceso_resumen(token)  acceso_ajustar(token, abierto)  acceso_cerrar_sesion(token)
  acceso_estado()                             ¿sigue abierta la entrada por número?
  ```

  ```js
  await window.llamarAcceso(funcion, args)   // en 1-config.js; nunca lanza
  window.textoDeAcceso(resultado)            // el mensaje de cada `motivo`
  window.tokenDeSesion(propio)               // `propio`: sólo si es de quien aparece como usuario
  window.restablecerPinDe(empId, nombre, { preguntar, enseñar })
  window.puedeRestablecerPinDe(empId)        // ¿se enseña la fila?
  window.abrirCambiarMiPin()  window.abrirAccesoAdmin()
  ```

  Lo que hay que mantener:

  - **La pantalla de entrar no baja la plantilla ni enseña ningún nombre.**
    `cargarEmpleadosParaLogin` sólo la pide el camino de sin script (abajo).
  - **El PIN se guarda como huella bcrypt** y no se puede leer ni devolver. Lo
    que se le da a quien lo olvidó es un **PIN temporal**, que al entrar
    obliga a crear el suyo (`pin_temporal`).
  - **No hay bloqueo ni PIN prohibidos, a petición del usuario.** Al quinto
    fallo seguido se bloqueaba el número 15 minutos, doblando hasta 24 h, y se
    rechazaban los PIN obvios —0000, 1234, parte del número de empleado—.
    Las dos cosas se quitaron: `acceso_fallo` sólo devuelve el motivo y
    `acceso_pin_debil` sólo comprueba que sean 4 números. **Con eso un PIN de
    cuatro cifras se adivina probando**, y lo sabe quien lo pidió. Las columnas
    `intentos`, `bloqueos` y `bloqueado_hasta` y el texto de `bloqueado` siguen
    ahí por si se vuelve a poner.
  - **La migración**: quien no tiene PIN entra una vez con su número —que era
    la contraseña de antes; el nombre era el usuario y estaba a la vista en la
    lista de sugerencias, así que pedirlo no protege nada— y ahí crea su PIN y
    deja su **correo de la empresa**, o dice «No tengo correo de la empresa» y
    sigue sin él (abajo). Si
    un teléfono con la versión anterior manda el nombre, `acceso_activar` lo
    sigue comprobando. La entrada
    por número la cierra el administrador desde «Acceso y PINs»; cerrada, quien
    falte necesita un PIN temporal. Las sesiones ya abiertas no se cortan: se
    migran al volver a entrar.
  - **Restablecen el administrador y cada jefe a su gente**, y lo decide la
    base: el token dice quién lo pide, y o está en `administradores_acceso`
    —el modo administrador de la aplicación es una contraseña escrita en el
    JavaScript y no puede autorizar esto— o la persona está por debajo en la
    cadena de `supervisor_id`. Nadie se restablece a sí mismo: el propio se
    **cambia**. Queda apuntado en `credenciales_registro`. La fila sale en la
    hoja de cada persona (`abrirStatsEmpleado`), y el asistente lo hace con
    `restablecer_pin`, con su tarjeta de confirmación: **el PIN temporal se
    enseña en la tarjeta y no se le manda al modelo**.
  - **El correo que se pide es el de la empresa, y se puede seguir sin él.** La
    pantalla sólo admite `@nissan.com.mx` y `@nissan.com` (`correoValido`), y
    quien no tiene toca «No tengo correo de la empresa»: a la base le llega
    vacío y lo apunta en `credenciales.sin_correo_empresa`
    (`sql/acceso-sin-correo-de-empresa.sql`), que es lo que evita volver a
    pedírselo en cada entrada. La base sólo comprueba el formato, por los
    teléfonos con la versión anterior; los correos personales ya guardados se
    quedan. Un correo puesto después en «Cambiar mi PIN» quita la marca.
  - **El correo vive en `credenciales.correo`, no en `employees`**, que la
    clave `anon` lee entera. Se ve y se descarga en CSV desde «Acceso y PINs».
  - **Una sesión vieja (sin token) sigue valiendo**, pero no puede restablecer
    ni cambiar PINs: se le pide volver a entrar. Y «Entrar como …» deja el
    token del administrador puesto, por eso «Cambiar mi PIN» pide
    `tokenDeSesion(true)`, que sólo vale si el token es de quien aparece como
    usuario.
  - **Se entra en dos pasos: primero sólo el número.** `acceso_iniciar` con el
    PIN vacío dice qué sigue: a quien ya tiene PIN (`falta_pin`, que **no
    cuenta como intento**) se le pide el PIN sin decir de quién es el número;
    a quien no lo tiene (`sin_pin`) le devuelve su nombre, puesto y
    departamento en `persona` —sólo mientras la entrada por número esté
    abierta— y la pantalla pregunta **«¿Eres tú?»** antes de pedir el correo y
    el PIN. Eso deja ver el nombre de un número sin PIN a quien lo teclee, lo
    mismo que enseñaba la lista de sugerencias de antes, y se acaba al cerrar
    la entrada por número. Después de «Sí, soy yo» van **dos pantallas más,
    una para el correo y otra para el PIN**, y **el
    PIN se escribe una sola vez**, con «Mostrar PIN» para revisarlo
    (`alternarVerPin`). El cambio de un PIN temporal también lo pide una vez;
    «Cambiar mi PIN» del perfil sigue pidiéndolo dos. `acceso_estado()` sigue en
    la base aunque la pantalla ya no lo use.
  - **El PIN se escribe en cuatro cajas** (`window.montarCajasDePin(raiz)`, en
    `19-acceso.js`, sobre todo `input[data-cajas-pin]`). Las cajas sólo pintan:
    el campo de verdad va **invisible encima de ellas**, y es lo que conserva
    el teclado numérico, borrar, pegar y el autollenado del teléfono —cuatro
    campos sueltos rompen las tres cosas—. Su `value` se intercepta para que
    `campo.value = ''` desde cualquier sitio repinte las cajas, que un cambio
    programático no dispara `input`. `data-siguiente` pasa el foco al campo de
    repetir al completar cuatro dígitos y `data-al-completar` llama a una
    función de `window` (el PIN de entrar se envía solo). Un PIN que no sirvió
    sacude las cajas en rojo (`.con-error`). Una hoja que se monte después
    tiene que llamar a `montarCajasDePin` con su raíz.
  - **Sin el script en la base todo sigue en pie**: `acceso_iniciar` devuelve
    `sin_script` y se entra como antes, con el número comparado en el
    navegador.

- **La base sólo contesta con una sesión, y eso se enciende desde «Acceso y PINs»**
  (`sql/cierre-de-la-base.sql`). La clave `anon` está en el JavaScript, así que
  sola no puede abrir nada: el cliente `sb` manda el token en el encabezado
  **`x-sesion`** y una política **restrictiva** (`con_sesion`, con `sesion_ok()`)
  lo exige en cada tabla y en `storage.objects`. Se suma a las que ya había.

  - **`acceso_ajustes.exigir_sesion` es el interruptor**: apagado, todo sigue como
    antes. Lo mueve `acceso_cierre`, sólo un administrador y sólo si su propia
    petición trae el token. «Listas» son las personas cuyo teléfono ya mandó el
    encabezado (`sesiones.lista_en`).
  - **Toda tabla nueva necesita RLS y su `con_sesion`**: volver a correr el script se
    la pone. Y toda función `security definer` que devuelva datos pregunta
    `sesion_ok()`, que se salta las políticas.
  - **Cuando ya todos tienen PIN se le avisa al administrador** (`todos_con_pin` de
    `acceso_sesion`, `window.avisarTodosConPin`): al abrir, una vez al día por
    aparato y mientras quede abierta la base o la entrada por número. Cuenta a los
    activos; un PIN temporal cuenta, como en «Acceso y PINs».
  - **Con el cierre encendido y sin token no hay error: hay cero filas.** Por eso
    `sesionSinToken` lo pregunta al abrir (`acceso_sesion`) y manda a entrar.
  - `system_config` se lee sin sesión, que hace falta antes de entrar.
  - Para probar sin encenderlo, el encabezado `x-sesion-estricta: 1`: aprieta esa
    petición y nunca afloja.
  - **Lo que no cierra**: un empleado con sesión sigue pudiendo leer lo de todos,
    las imágenes se abren por su dirección pública, y un PIN de cuatro cifras sin
    bloqueo se adivina probando.

- **Un teléfono puede llevar semanas con el JavaScript viejo.** No hay service
  worker ni paso de compilación: el navegador se guarda los `.js` y el `.html`
  con su propia caché, y una aplicación instalada en la pantalla de inicio
  puede pasarse semanas abierta sin recargar el documento ni una vez —la sesión
  dura treinta días—. El teléfono sigue ejecutando el código de hace un mes
  contra la base de hoy, y eso **no se nota hasta que algo nuevo pasa de
  largo**: una pregunta de un tipo que ese código no conoce no entra en ninguna
  rama del `if` que dibuja los controles, así que **se dibuja el enunciado y
  nada debajo**, se envía en `null` y la respuesta queda incompleta. Pasó con
  la evidencia fotográfica: se agregó el 25 de agosto y durante semanas
  llegaron respuestas sin foto de gente cuyo teléfono tenía el código de antes
  del 23, que era también anterior a exigir contestarlo todo. Un dispositivo
  con código de entre las dos fechas se queda al revés, sin poder enviar.

  Contra eso hay tres cosas, y las tres tienen que ir juntas:

  - **La versión viaja en la URL de cada archivo** (`1-config.js?v=2026-09-03-1`)
    en las tres pantallas, y también al navegar de una a otra, que por eso se
    hace con **`window.irAPantalla('index.html')`** y nunca con
    `location.href = 'index.html'`: son documentos distintos y ese `.html` lo
    puede servir la caché. Los archivos de un CDN se quedan sin `?v=`.
  - **`version.json` dice qué versión hay en el servidor**, y se pide con
    `cache: 'no-store'` y un parámetro distinto cada vez: es la única petición
    que no puede venir de la caché, así que es la que descubre el desfase. Se
    comprueba al cargar, **al volver a primer plano** —el único momento en que
    se entera una aplicación instalada que no recarga nunca— y al abrir una
    encuesta. Al encontrarlo salta a una URL con `?v=` nueva, que el navegador
    tampoco ha visto y tiene que pedir a la red.

    ```js
    await window.comprobarVersionApp({ forzar: true })  // ¿hay una más nueva?
    window.hayVersionNueva()                            // lo que ya se sabe
    window.versionEnServidor()                          // la última que dijo
    window.avisarVersionNueva({ bloqueante: true })     // la hoja, sin «Ahora no»
    window.actualizarYRecargar()                        // el botón del encabezado
    ```

  - **El salto se da solo, y nadie tiene que tocar el botón.** Abrir la
    aplicación —o volver a ella— basta para quedarse al día: si la pantalla
    está en reposo se recarga sin preguntar. Con **dos frenos**, que son lo que
    lo hace seguro:

    **Con una hoja abierta no se recarga jamás.** Ahí puede haber media
    encuesta llena, un incidente a medio redactar o una foto ya tomada, y nada
    de eso sobrevive a una recarga. Se mira la clase `modal-abierto` que el
    observador deja en `<html>`, que es exactamente donde vive todo formulario
    de la aplicación: si la hay, se avisa con la hoja y decide la persona. Por
    eso el aviso se ve poco — es lo que queda para lo que no se puede hacer
    solo.

    **Y no se salta dos veces a la misma versión.** Si tras el salto seguimos
    desfasados es que el despliegue quedó a medias —`version.json` subido y los
    `.js` todavía viejos, o al revés— y sin este freno la aplicación se
    quedaría recargando en bucle para siempre, que es peor que la versión
    vieja. La marca va en `sessionStorage.versionIntentada` y da un intento por
    arranque; al comprobar que ya se está al día se borra sola. Un navegador
    que no deje escribir ahí no salta nunca: sin red de seguridad, mejor el
    botón.

    **Y hay un botón, a la derecha del título del panel**, para cuando alguien
    quiere quedarse al día sin esperar a nada: `window.actualizarYRecargar()`
    pregunta al servidor sin esperar al intervalo y recarga —a la URL con el
    `?v=` nuevo si lo hay, y a secas si ya se está al día, que es lo que se le
    pide a un botón de recargar—. No lleva el freno de `versionIntentada`, que
    existe para que un salto automático no se repita solo; sí el de la hoja
    abierta, sólo que aquí pregunta en vez de negarse: quien pulsó fue quien lo
    pidió. Va sin texto —con el `<svg>` dentro—, así que lo que hace lo cuentan
    su `title` y su `aria-label`, y mientras busca gira con la clase
    `esta-actualizando`: escribirle el estado con `innerText` borraría el
    `<svg>`. Vive en `.encabezado-acciones`, la fila de botones que va pegada a
    la derecha del título, y comparte con el «+» del panel de administración el
    tamaño y el negro de `.ios-boton-encabezado`; lo suyo es sólo el giro.

  - **`window.responderDirecto` no abre una encuesta con la versión vieja.** Es
    el único sitio de la aplicación donde el aviso no admite un «Ahora no»:
    contestar con el cuestionario incompleto estropea el trabajo de quien la
    llena y no se nota hasta que alguien la revisa. En todo lo demás el aviso
    se puede posponer.

  **Los cuatro sitios donde vive la versión se cambian con
  `./subir-version.sh`** —`version.json`, `window.VERSION_APP` de `1-config.js`
  y el `?v=` de las tres pantallas—. No es un paso de compilación: los archivos
  se siguen sirviendo y editando tal cual, y el script sólo evita el olvido.
  Cambiarlos por separado rompe cosas: si `version.json` y `VERSION_APP` no
  coinciden, la aplicación avisa de una versión nueva que ya tiene y **deja de
  dejar contestar encuestas**; si falta el `?v=`, el HTML nuevo puede acabar
  cargando el JavaScript viejo. **Se sube la versión en cada cambio que tenga
  que llegar a los teléfonos**, y los archivos se despliegan juntos.

  Nada de esto alcanza a un dispositivo que ya arrastra la versión anterior:
  ese código no trae la comprobación. A ésos sólo los rescata una recarga —en
  iOS, cerrar la aplicación del todo desde el conmutador y volver a abrirla—,
  y de ahí en adelante quedan protegidos. Sin `version.json` en el servidor, o
  sin red, todo se comporta como antes: no se avisa ni se bloquea nada.

- **El administrador puede obligar a todos a volver a identificarse, y eso es
  un instante, no un interruptor.** El botón «🔒 Forzar inicio de sesión» del
  panel de administración sella la hora de la orden en `system_config`
  (`cierre_sesion_global`, en la columna `texto`), y toda sesión iniciada antes
  de esa hora deja de valer. La diferencia con un interruptor importa: uno
  encendido y olvidado deja a la plantilla entera fuera para siempre, mientras
  que un instante **se agota solo** —en cuanto cada quien vuelve a entrar, su
  sesión es posterior a la orden y ya no le alcanza—. Volver a darla es
  adelantar el instante, y no hay nada que apagar después.

  ```js
  await window.ordenarCierreDeSesiones()   // el administrador la da
  await window.sesionEstaInvalidada()      // ¿le alcanza a esta sesión?
  window.cerrarSesionForzada(mensaje)      // sacar a quien esté dentro
  ```

  La comparación sale de `loginTimestamp`, que `2a-core-nav.js` guarda en
  `localStorage` junto a la sesión. Una sesión **sin** esa hora es de una
  versión anterior a que se guardara y se cierra igual: no se puede saber si es
  de antes o de después de la orden, y ante la duda se pide entrar de nuevo,
  que es lo que ya hacía la caducidad de treinta días.

  **Quien da la orden no se echa a sí mismo**: `ordenarCierreDeSesiones` renueva
  su propio `loginTimestamp`, o el administrador acabaría en el login a mitad de
  lo que estuviera administrando.

  Se comprueba **al abrir la aplicación** —siempre, que es lo que la función
  promete y ahí no hay nada a medias que perder— y al volver a primer plano,
  esto último con el freno de `modal-abierto`: con una hoja abierta puede haber
  media encuesta llena o una foto ya tomada, y cerrar la sesión de golpe se lo
  llevaría sin enviar. Se deja para la próxima vez que se abra la aplicación,
  que es lo que la orden pedía de todos modos. Es el mismo freno que la
  comprobación de versión y por lo mismo.

  Todo esto vive en `1-config.js` porque lo comprueban los tres documentos, y
  por eso **`cerrarSesionForzada` se mudó ahí desde `2a-core-nav.js`**, que sólo
  lo carga `index.html`. El login vive únicamente en el panel principal, así que
  desde las otras dos pantallas hay que ir hasta allí en vez de recargar la que
  se esté viendo.

  No hace falta ningún script de `sql/`: la tabla `system_config` ya existe y la
  clave es una fila más, como `ahorro_datos`. Lo que sí hace falta es
  **contar las filas del `.select()`** al escribirla —una política de RLS que la
  rechace no da error, sólo afecta a cero filas—, o el panel diría que la orden
  se dio sin que nadie vaya a salir.

- **Cómo se llama cada frecuencia lo dice `1-config.js`.** `window.textoDeFrecuencia(frecuencia)`
  —sobre el mapa `window.NOMBRE_FRECUENCIA`— traduce `weekly` a «Semanal» y
  responde «Única vez» a `once`, a la frecuencia vacía y a cualquier valor que
  no conozca, que es lo que significa no tener ritmo. Había cinco copias de ese
  mapa repartidas por las pantallas y ya habían discrepado —unas decían «Cada 2
  años» y otras «Bienal»—, pero lo que se veía era otra cosa: **ninguna de las
  tres del panel de pendientes traducía `once`**, y como el fallback era el
  valor crudo de la base, la tarjeta de una encuesta de única vez enseñaba
  «⏱️ once». Toda pantalla que escriba una frecuencia pasa por el ayudante, sin
  excepciones: la última que quedaba era el mapa con emoji de
  `4-evaluaciones-base.js` («🈷️ Mensual»), que adornaba el subtítulo de la hoja
  de responder, y ese icono no decía nada que no dijera ya la palabra.

- **Fuente de 16px en los campos de formulario.** Safari en iOS ignora el
  `user-scalable=no` del viewport, así que cualquier `input`, `select` o
  `textarea` con fuente menor a 16px provoca zoom automático al enfocarlo.
  Para compactar un formulario hay que reducir padding y márgenes, nunca el
  tamaño de la fuente de los campos.
- **El manifiesto y las metas de pantalla completa van en todas las páginas.**
  `manifest.json` declara `"scope": "./"` y `"display": "standalone"`. El
  scope es lo que mantiene dentro de la app instalada la navegación entre
  `index.html`, `10-refacciones.html` y `11-mapa-activos.html`, que son
  documentos distintos y no vistas de uno solo: sin scope iOS decide
  documento por documento y acaba abriendo Safari. El `<link rel="manifest">`
  va en las tres páginas porque cualquiera puede ser la que se añada a la
  pantalla de inicio. Las metas `apple-mobile-web-app-capable` y
  `apple-mobile-web-app-status-bar-style` se quedan y toda pantalla nueva las
  lleva: son lo único que entienden las instalaciones hechas antes de que
  existiera el manifiesto. El valor `default` de la barra de estado es el que
  mantiene esa franja fuera del viewport, que es lo que suponen los estilos;
  cambiarlo a `black-translucent` metería el contenido debajo del reloj. El
  manifiesto no lleva `theme_color` a propósito: lo pintaría de un color fijo
  en toda la app y esa franja se pinta hoy con el fondo de `<html>` de cada
  documento. Un cambio en el manifiesto sólo se aplica reinstalando el icono
  desde la pantalla de inicio; iOS congela el que había al añadirlo.

  **El icono vive en `iconos/`** —`icono-180.png` para iOS, `192` y `512`
  para el manifiesto—, sacados de un mismo dibujo: el engrane con la llave,
  opaco y sin redondear, que las esquinas las pone iOS. iOS **no** lee los
  `icons` del manifiesto: lo que pinta en la pantalla de inicio es el
  `<link rel="apple-touch-icon">`, y sin él hace una captura de la página.
  Por eso ese enlace va en las tres pantallas, junto al del manifiesto.
  Cambiar el dibujo es reemplazar los tres archivos con el mismo nombre; quien
  ya la tenga instalada no lo verá hasta quitarla y volver a añadirla.
- **Safari en iOS agranda la letra al girar el teléfono**, y a veces no la
  devuelve al volver a vertical: la lista de clasificaciones del panel salía
  con otra letra después de ver la presentación a pantalla completa, que es lo
  primero que invita a girarlo. Lo corta `-webkit-text-size-adjust: 100%` sobre
  `<html>`, al principio de `estilos.css`, que cargan las tres pantallas. No se
  quita: sin esa regla el tamaño de letra depende de cómo se sostuvo el
  teléfono antes.
- **Safe area del iPhone.** Las páginas llevan `viewport-fit=cover` en el meta
  viewport para que fondos y overlays lleguen al borde físico de la pantalla.
  Como contrapartida, el contenido debe apartarse de la barra de estado y del
  indicador de inicio con `env(safe-area-inset-*)`; las reglas viven al final
  de `estilos.css`. Si se añade una pantalla nueva a pantalla completa, hay
  que darle ese padding o su encabezado quedará bajo el reloj.

  Arriba sí; **abajo, en el contenedor de altura completa, no.** Un
  `padding-bottom: env(safe-area-inset-bottom)` sobre un contenedor de
  `100dvh` con `box-sizing:border-box` le resta 34pt de alto útil y deja una
  franja muerta del color del fondo antes del borde, que es exactamente el
  aspecto de un navegador con su barra. Ninguna de las tres pantallas lo
  lleva: `10-refacciones.html` aparta el indicador desde el padding de su
  lista, que además así puede desplazarse hasta el final, y
  `11-mapa-activos.html` desde el margen del lienzo. El mapa lo llevó un
  tiempo y por eso parecía que no se abría a pantalla completa.

  Por lo mismo, el fondo de `<html>` de cada pantalla tiene que ser el del
  elemento que queda pegado arriba —en el mapa, el blanco del encabezado—.
  Instalada en la pantalla de inicio, iOS pinta con ese color la franja de
  la barra de estado, y un tono distinto del que tiene debajo dibuja una
  costura que se lee como el borde del navegador.
- **La franja de la barra de estado no es alcanzable por CSS.** Con la app
  instalada en la pantalla de inicio, iOS deja esa franja fuera del viewport
  y la pinta con el color de fondo de `<html>`. Ningún overlay puede cubrirla,
  por muy `position:fixed` que sea. Por eso **todos** los paneles flotantes de
  la aplicación se presentan como hoja inferior: al no haber capa oscura a
  pantalla completa, no hay corte que disimular. Ver más abajo.
- **Los paneles son hojas inferiores.** Las clases `.hoja-overlay` (la capa,
  sin atenuado: sólo desenfoque) y `.hoja-contenido` (la hoja blanca, con
  tirador y esquinas de 44px) viven al final de `estilos.css` y las comparten
  todas las pantallas. Un panel nuevo se escribe así:

  ```html
  <div id="modal-ejemplo" class="hoja-overlay" style="z-index:2000;">
      <div class="hoja-contenido" style="max-width:500px; overflow:hidden; padding:12px 0 0;">…</div>
  </div>
  ```

  y se abre con `style.display = 'flex'`. Nada de `position:fixed`,
  `background:rgba(0,0,0,…)`, `border-radius` ni `animation` propios: eso ya
  lo pone la clase. Para un panel con formulario conviene
  `class="form-content hoja-contenido"` con `overflow-y:auto` y padding
  `12px 25px 25px`; para una lista a sangre, `padding: 12px 0 0` con
  `overflow:hidden`.
- **Todas las hojas llevan el mismo encabezado**: título a la izquierda,
  botón de cerrar a la derecha y una línea fina de separación. Las clases
  están en `estilos.css` y no se estilan a mano:

  ```html
  <div class="hoja-encabezado-lista">
      <div style="min-width:0;">
          <h3 class="hoja-titulo">Empleados</h3>
          <div class="hoja-subtitulo">Modo administrador</div>
      </div>
      <button onclick="cerrar()" class="ios-boton-cerrar ios-boton-icono"
              title="Cerrar" aria-label="Cerrar"></button>
  </div>
  ```

  `.hoja-encabezado-lista` es para las hojas a sangre (`padding: 12px 0 0`):
  pone su propio relleno lateral y el separador cruza la hoja entera.
  `.hoja-encabezado` es para las de formulario, que ya traen relleno lateral.
  El `<div>` que envuelve título y subtítulo sólo hace falta si hay
  subtítulo, y necesita `min-width:0` para que un título largo se recorte en
  lugar de empujar al botón fuera de la hoja. Si a la derecha va más de un
  control, se agrupan en un `<div class="hoja-acciones">`.

  **En una hoja con desplegables, la acción principal va en el encabezado**,
  a la izquierda del botón de cerrar y con su mismo `.ios-boton-icono`. Al
  pie del formulario queda debajo del último campo, y ahí es donde la rueda
  de iOS la pone en el camino del dedo: así es como «Agregar nuevo equipo»
  guardaba al ir a elegir la línea. Es la razón de que esa hoja no tenga
  botonera inferior —ni «Cancelar», que sería otro blanco fácil y duplica lo
  que ya hace la cruz—: debajo del último campo no hay nada que pulsar.
  «Solicitar refacciones» y «Editar equipo» siguen el mismo patrón.

  Un botón de icono no tiene texto, así que lo que antes decía hay que
  repartirlo: **la etiqueta va al `aria-label` y al `title`** —en refacciones
  cambia con el modo, que la hoja sirve para solicitar, editar y volver a
  solicitar— y **el estado va al subtítulo del encabezado** («Subiendo
  foto…»), con el botón apagado mientras tanto. Nunca con `innerText`: eso
  borraría el `<svg>` de dentro.

  El botón de cerrar va **vacío**: la cruz la dibuja `.ios-boton-cerrar` con
  pseudoelementos, así que no lleva `✕` ni SVG, pero sí `aria-label`. Para
  otros iconos está `.ios-boton-icono` a secas, con un `<svg>` dentro.

  El teclado de iOS lo resuelve `1-config.js`: publica su altura en
  `--alto-teclado`, que las hojas suman a su margen inferior para apoyarse
  encima en vez de esconderse detrás, y ancla el documento mientras haya una
  hoja abierta.

  **Y el fondo no se desplaza mientras hay una hoja abierta.** La hoja es
  `position:fixed` y hace su propio scroll interno, pero eso no impide que el
  dedo arrastre el documento de detrás: en iOS, en cuanto la lista de la hoja
  llega a su tope, el gesto sigue de largo y lo que se mueve es el panel —se
  sale de la encuesta a otra altura de la que se entró, y a veces con la hoja
  flotando sobre una pantalla que no es la suya—. `overflow:hidden` sobre el
  `<body>` **no basta en iOS**, así que el documento se ancla de verdad: el
  observador de `1-config.js` guarda `scrollY`, lo publica en
  `--desplazamiento-fondo` y marca `<html>` con **`fondo-anclado`**, que en
  `estilos.css` pone el `<body>` en `position:fixed` con ese desplazamiento en
  negativo. Al cerrarse la última hoja se quita la marca y se devuelve el
  scroll: sin guardarlo, cerrar la hoja dejaría el panel arriba del todo.

  La clase es **suya y no `modal-abierto`**: esa otra la llevan también las
  pantallas cuyo documento no se desplaza —refacciones y el mapa viven en un
  contenedor de altura completa— y ahí `position:fixed` sobre el `<body>` sería
  tocarles la maqueta a cambio de nada. Sólo la pone quien comprobó que hay algo
  que anclar (`scrollHeight - innerHeight > 1`).

  La complementa `overscroll-behavior: contain` en `.hoja-overlay`, que es la
  mitad moderna de lo mismo: las dos van juntas porque esa propiedad no la
  entienden todos los Safari en uso. Y el `anclarDocumento` del bloque del
  teclado se queda como red de seguridad: con el cuerpo anclado ya no llega a
  dispararse.

  **Una hoja se cierra deslizándola hacia abajo**, que es el gesto que el dedo
  ya espera en iOS. Vive en `1-config.js`, delegado en `document`, así que lo
  comparten los tres documentos y una hoja nueva lo trae puesto sin hacer nada.

  **Se arrastra por el borde de arriba**: el tirador y el encabezado, que es de
  donde se agarra una hoja —y donde no hay nada que perder—. Valió un tiempo
  desde cualquier punto, y eso se llevaba por delante lo que la hoja tuviera
  dentro: una encuesta que **cabe entera** no tiene nada que desplazar por
  encima, así que el gesto era suyo desde el primer píxel y bajar el dedo por
  ella la cerraba con la firma ya trazada y las respuestas a medias. Hasta dónde
  llega esa franja lo dice `finDelTirador`: el borde de abajo del encabezado
  (`.hoja-encabezado` o `.hoja-encabezado-lista`) y, si no lo hay o se fue por
  arriba, los 56px del tirador.

  Y dentro de esa franja sigue valiendo la regla que lo hace convivir con las
  listas de dentro: **sólo arranca si no hay nada que desplazar por encima**. Si
  el dedo cae sobre un contenedor que se puede desplazar y no está en su tope, el
  gesto es suyo y aquí no se toca nada. **La hoja misma entra en ese recorrido**
  —hay hojas que se desplazan ellas en vez de tener un cuerpo aparte
  (`.form-content` con `overflow-y:auto`), y pararse antes de mirarlas daba por
  bueno el gesto con la lista a media altura—; ahí, además, el encabezado se va
  con el desplazamiento, así que para arrastrar hay que subir primero, que es lo
  que hace cualquier hoja de iOS.

  Cierra a partir de 110px, o de 45 si el gesto va rápido (más de 0.5 px/ms); por
  debajo, la hoja vuelve a su sitio con la misma curva con la que sube.

  Dos cosas que no son evidentes:

  - **Van eventos de toque, no de puntero.** Para arrastrar la hoja hay que
    cancelar el desplazamiento del navegador, y eso sólo se puede en un
    `touchmove` no pasivo: cuando llega un `pointermove`, iOS ya decidió que el
    gesto era un scroll y no deja pararlo. Los eventos de ratón están para poder
    probarlo en un escritorio.
  - **Al cerrar se pulsa la cruz de la hoja, no se le pone `display:none`.**
    Cada hoja limpia lo suyo al cerrarse —la de evaluaciones vacía su
    contenedor, la de refacciones olvida la foto a medio subir— y saltarse su
    función dejaría esa basura dentro. Cuando el botón del encabezado no es la
    cruz sino la flecha de volver, la hoja deja dicho cómo se cierra en
    `overlay.__cerrarHoja`: es lo que hace `montarHojaEvaluaciones`, porque
    deslizar hacia abajo cierra la hoja —lo que hace ese gesto en iOS— y no
    retrocede.

  Y la marca de «aquí hubo un arrastre», que existe para que soltar sobre un
  botón no lo dispare, **caduca a los 400 ms**: dejándola puesta hasta el
  siguiente click, un arrastre que no acabó en click se comía el toque de
  después, que puede llegar mucho más tarde y a otra cosa. El click con el que
  el propio gesto pulsa la cruz se hace con la marca ya levantada, o se lo
  tragaría a sí mismo.

  Sólo cuenta el teclado de texto. La rueda de un `<select>` y la de los
  campos de fecha y hora encogen el viewport visual exactamente igual, pero
  ahí `--alto-teclado` se deja en cero a propósito: iOS ya deja el campo
  enfocado a la vista, y si además subimos la hoja el formulario entero se
  recoloca mientras la rueda está abierta. Al cerrarse, la hoja baja
  animada y el dedo que iba al siguiente campo se encuentra el botón de
  guardar pasando por esa posición. En una pantalla de 375×667, elegir la
  planta en «Agregar nuevo equipo» movía la hoja 198 px y el botón
  «Guardar Equipo» cruzaba justo por donde estaba el desplegable de línea.
  Todo campo nuevo que abra una rueda en vez de un teclado va en la lista
  `TIPOS_SIN_TECLADO` de `1-config.js`.

  Como red de seguridad hay un segundo bloque en `1-config.js` que descarta
  el *toque fantasma*: al cerrarse una rueda, iOS sintetiza un click en las
  coordenadas del dedo sin el `pointerdown` que trae cualquier toque real.
  Se filtran sólo los clicks sobre `<button>` y sólo en los 700 ms
  siguientes a haber usado una rueda; el `.click()` programático sobre un
  `<input type="file">` escondido tras una etiqueta tampoco trae
  `pointerdown` y por eso el filtro no toca a los `input`.

  Los paneles de responder y calificar encuestas son un caso aparte: el
  contenedor `#modal-responder-eval` de `index.html` va vacío y lleva sólo la
  clase; `4-evaluaciones-base.js` y `4-evaluaciones-admin.js` le meten su
  propia `.hoja-contenido` con `innerHTML` y lo vacían al cerrar. Si se toca
  ese marcado hay que mantener el `<div class="hoja-contenido">` envolviendo
  a `#simple-form-container`, o la hoja pierde tirador, esquinas y tope de
  altura.

  El panel de administración es otro caso. Se entra por el **«+» del
  encabezado**, a la izquierda del botón de recargar, que abre la hoja
  `#modal-admin` (`window.abrirPanelAdmin` y `window.cerrarPanelAdmin`, en
  `2a-core-nav.js`). Un botón nuevo se le añade al marcado de `index.html` y
  **no necesita nada más**: llama a su función de `window` desde el `onclick`,
  como el resto de la aplicación, y si abre otra hoja el observador de
  `1-config.js` aparta ésta al ver dos abiertas a la vez —los botones actuales
  llaman además a `cerrarPanelAdmin()` ellos mismos, que es lo que evita el
  fotograma con las dos a la vista, pero olvidarlo ya no rompe nada—.

  Ese «+» lo enseña y lo esconde **`window.pintarBotonAdmin()`**, y no hay
  ningún otro sitio que lo toque: lo llaman `mostrarDashboard` y el conmutador
  del título. Antes la entrada era una barra punteada (`#admin-toolbar`) metida
  entre las tarjetas del panel, que se llevaba una franja de pantalla para
  decir una palabra y que **cada vista tenía que acordarse de esconder y de
  volver a enseñar** —`3-incidentes.js` la reponía, `5-objetivos.js` y
  `6-calendario.js` la escondían—; el botón del encabezado está siempre donde
  se le dejó y sólo depende del modo. Con la barra se fueron sus reglas
  `.admin-toolbar`, `.admin-label` y `.admin-actions-group`; `.admin-btn` se
  queda, que es la de los botones de dentro de la hoja.

  Se esconde con el atributo `hidden` y por eso `estilos.css` lleva
  `.ios-boton-icono[hidden] { display: none }`: `.ios-boton-icono` es un flex y
  un `display` de autor le gana al `[hidden]` de la hoja del navegador, así que
  sin esa regla el «+» se vería también sin el modo encendido. Es la misma
  trampa de `.tipos-pregunta`, y la regla vale para todo botón de icono que se
  esconda —también el lápiz de la hoja de una encuesta—.

  Esto no siempre fue así, y las tres reglas que sostenían el panel se
  quitaron de raíz:

  - `2a-core-nav.js` enganchaba `btn-nuevo` con un `getElementById(…).onclick`
    sin comprobar, nada más cargarse. Un botón que no estuviera ya en el
    marcado no dejaba sin manejador a ese botón: reventaba ahí y se llevaba
    por delante las seis funciones que el archivo declara después —el modo
    administrador, `checkAdmin`, el cierre de sesión—. Hoy la acción es
    `window.abrirNuevoCurso()` y el enganche por id no existe; igual con
    `btn-nueva-eval`, que era `window.abrirNuevaEvaluacion()`.
  - El z-index de `#modal-admin` (1700) sigue por debajo del de las hojas que
    abre, pero ya sólo como red de seguridad: el que las separa es el
    observador.
  - `btn-toggle-ahorro` y `btn-backup-download` cambiaban su texto con
    `innerText`, que borra todo lo que hubiera dentro del botón. Ahora lo
    escriben con **`window.textoBoton(btn, texto)`** (en `1-config.js`), que
    apunta al `<span data-texto>` de dentro y deja en paz al emoji; sin
    segundo argumento sólo lee, y al escribir devuelve el texto anterior para
    poder restaurarlo. Todo botón que anuncie su estado va así.

  **Un formulario que no cabe de una vez desplaza su cuerpo, no la hoja.** La
  hoja pasa a `overflow:hidden; padding:12px 0 0` y el formulario va dentro de
  un `<div class="hoja-cuerpo-formulario">`, que pone el relleno lateral, el
  fondo gris y el hueco del indicador de inicio. Así el encabezado —con el
  botón de guardar— se queda a la vista en lugar de irse por arriba al primer
  arrastre. Dentro, los campos se agrupan en tarjetas `.hoja-grupo` bajo un
  rótulo `.hoja-grupo-titulo`, las casillas con explicación son filas
  `.eval-opcion` y lo opcional se pliega con `<details class="hoja-plegable">`.
  Es lo que se hizo con «Nueva evaluación», que eran doce bloques seguidos,
  cada uno de un color, dentro de una hoja que se desplazaba entera.

  **Y cada sección se pliega y dice en su renglón lo que hay elegido dentro.**
  Al editar una encuesta se entra a cambiar una cosa, y con las cinco tarjetas
  desplegadas encontrar la frecuencia era recorrer media pantalla de casillas;
  plegadas, la hoja entera cabe de un vistazo —478px de cuerpo en un iPhone de
  375— y se abre sólo lo que se va a tocar. Son `<details class="hoja-plegable
  grupo-eval">`, el mismo patrón que ya tenía «Escala de puntajes», que por eso
  se quedó como estaba y sólo ganó su resumen.

  ```js
  window.RESUMEN_DE_GRUPO        // { datos, destinatarios, revisores, opciones, escala, preguntas }
  window.pintarResumenGrupos()   // los rellena todos
  window.abrirGrupoEval(id)      // abre uno y lo lleva a la vista
  window.plegarGruposEval(editando)
  ```

  El resumen sale **de los propios campos** y no de la encuesta que se cargó:
  tiene que decir lo que hay puesto ahora mismo, incluido lo que se acaba de
  cambiar sin guardar. Se rehace con los tres eventos de la hoja —`input` para
  lo que se escribe, `change` para casillas y desplegables y **`click` para los
  selectores de personas**, que cambian su lista desde el `onclick` de un botón
  y no disparan ninguno de los otros dos—. Y a mano en los **tres** sitios que
  enseñan la hoja, porque `prepararEncabezadoEval` corre antes de que se escriba
  ningún campo y las preguntas llegan de una consulta posterior: sin ese último
  repintado el resumen diría «Ninguna todavía».

  La frecuencia y el modo se dicen **sin el emoji del desplegable** —«Mensual ·
  Autoevaluación», no «🈷️ 1 vez al mes · 👤 Autoevaluación»—, y la gente por su
  nombre de pila (`window.nombresCortos`): tres nombres completos se comen el
  renglón entero. Lo completo se sigue leyendo dentro de la sección.

  **Al editar arrancan todas plegadas; al crear se abren «Datos» y
  «Preguntas»**, que son las que hay que llenar sí o sí —una hoja nueva toda
  cerrada no dice por dónde se empieza—.

  Dos cosas que hay que mantener:

  - **El guardado abre la sección que impide guardar.** Con todo plegado,
    «Faltan datos» no dice dónde faltan: cada aviso llama antes a
    `abrirGrupoEval`, y por eso «Faltan datos» se partió en dos mensajes, uno
    para el título y otro para las preguntas.
  - **El modo restringido del revisor esconde el `<summary>`, no la sección.**
    `aplicarModoSoloDestinatarios` escondía `grupo-destinatarios` porque era
    sólo el rótulo; desde que ese id es el `<details>` entero, esconderlo
    dejaría la hoja en blanco. Se le quita el renglón —repetiría el título de
    la hoja— y se abre a mano, que sin renglón no queda quién la despliegue.

  El `<summary>` es un flex con `gap`, así que el título y su valor van
  envueltos en un solo `<span class="grupo-eval-titulo">` o el chevron se
  metería entre los dos: es la misma trampa de `.hoja-plegable-resumen` de
  siempre. El valor va de una línea y recortado con «…» —lo elegido puede ser
  largo y partirlo en tres renglones deja el encabezado más alto que la sección
  que resume—, y vacío no se dibuja.

  Ojo con las rejillas de tarjetas ahí dentro: `flex-wrap` con
  `min-width:150px` **no** da dos columnas en un teléfono —dos de 150 más el
  hueco pasan de los 309px útiles—, así que las cinco tarjetas de destinatarios
  se apilaban de una en una y se llevaban 800px de alto. Como filas de una
  lista ocupan la mitad y se leen mejor.

  Los campos que un módulo arma con `innerHTML` fuera de un `.form-group` —los
  de cada pregunta, en `window.agregarCampoPregunta`— no heredan el
  `box-sizing: border-box` de aquella regla y con `width:100%` más su padding
  se salen de su tarjeta; y un `<select>` dentro de un flex necesita
  `min-width:0` o se niega a encoger por debajo de su opción más larga. Las dos
  reglas viven en `estilos.css` bajo `.pregunta-wrapper`.

  Quedan a pantalla completa, y a propósito, el visor de imágenes
  (`#modal-visor`), la presentación (`#modal-presentacion-completa`) y el
  asistente (`#modal-asistente`, se cuenta con él).

  Un observador en `1-config.js` marca `<html>` con la clase `modal-abierto`
  mientras haya algún overlay visible (id que empiece por `modal-` y
  `position:fixed`). Ya no sirve para atenuar nada —las hojas no atenúan—,
  pero sigue disponible si una pantalla necesita teñir esa franja: es lo que
  hace `10-refacciones.html`, cuyo fondo no es el del panel principal.
- **El visor de imágenes se lee sobre gris y se amplía con los dedos.** Desde
  que el material de una encuesta son imágenes, el visor (`#modal-visor`, en
  `3-incidentes.js`) dejó de ser el sitio donde se mira una foto de un
  incidente para ser **donde se lee un documento**, y eso pedía dos cosas:

  - **El fondo es `#f0f2f5`, el del panel, y no blanco.** Casi todo lo que se
    lee ahí es blanco —diapositivas, páginas escaneadas—, y sobre blanco no se
    sabía dónde acaba la página: una diapositiva de 16:9 en un teléfono deja
    media pantalla de blanco arriba y abajo que se lee como parte del
    documento. Sobre el gris la página se recorta sola, y además es el color
    con el que `html.modal-abierto` pinta la franja de la barra de estado, así
    que instalada en la pantalla de inicio no queda costura arriba. La sombra
    de `.visor-img-item` es lo que la separa cuando la imagen llega justo a los
    bordes.
  - **Y se puede ampliar**, que una diapositiva en 375px deja la letra del
    cuerpo en 6px. No se delega en el zoom del navegador: `user-scalable=no` y
    la aplicación instalada lo dejan fuera, y aunque no lo hicieran, ampliar el
    documento entero movería también el botón de cerrar y el desplazamiento
    entre páginas.

  ```js
  window.zoomVisor                 // { img, escala, x, y }: la página ampliada y por dónde va
  window.ponerZoomVisor(escala, punto, conTransicion)
  window.alternarZoomVisor(punto)  // el doble toque y el doble click
  window.acotarZoomVisor()  window.aplicarZoomVisor(conTransicion)
  window.reiniciarZoomVisor()      // al abrir y al cerrar
  window.imagenActualDelVisor()    // la del contenedor más cerca del centro
  ```

  Se amplía con **dos dedos**, con **doble toque** —que amplía donde se tocó y
  vuelve al tamaño—, y en un escritorio con **ctrl (o ⌘) y la rueda** —que es
  también el pellizco del trackpad—, **doble click** y **arrastrando**. La
  rueda a secas se queda para pasar de página, que es de lo que vive un
  documento de veinte.

  **Y sin ningún botón.** Hubo dos, de más y de menos, en la esquina de enfrente
  de la cruz, y encima de un documento son dos discos flotando sobre lo que se
  está leyendo para decir lo que los dedos ya saben hacer. El doble toque —y el
  doble click, que un ratón sin rueda de pellizco también tiene— llega a todo lo
  que llegaban ellos, incluido volver al tamaño.

  **El de cerrar es el mismo botón flotante que lleva la portada de una hoja**:
  disco oscuro translúcido con desenfoque y la cruz en blanco, apartado 12px de
  la esquina más la safe area. Debajo puede haber una diapositiva clara, el gris
  del fondo o una foto oscura, y el círculo blanco con borde gris que llevaba
  —de antes de que la aplicación tuviera este lenguaje— desaparecía sobre la
  primera. Va vacío, que la cruz la dibuja `.ios-boton-cerrar`, y lo que hace lo
  cuentan su `title` y su `aria-label`.

  Seis cosas que hay que mantener:

  - **El zoom es de una página, no del visor.** Sin zoom puesto,
    `ponerZoomVisor` vuelve a preguntar cuál se está mirando: lo apuntado es de
    la última vez y entre medias se pudo pasar de página, así que ampliar en la
    segunda ampliaba la primera —fuera de la pantalla, o sea sin que pasara
    nada—. Con el zoom puesto no hay que preguntar: la lista está quieta.
  - **Con el zoom puesto se apaga el desplazamiento** (`.esta-ampliado` pone
    `overflow:hidden` y `touch-action:none` en `#visor-content`): ahí el dedo
    mueve la imagen. `aplicarZoomVisor` guarda por dónde iba la lista y lo
    devuelve al volver al tamaño, o cerrar el zoom dejaría el documento en la
    primera página.
  - **La imagen no se sale de su marco** (`acotarZoomVisor`): ampliada 2× sólo
    puede moverse la mitad de lo que le sobra por cada lado. Sin eso se pierde
    de vista y no hay manera de traerla de vuelta. Se cuenta con `offsetWidth`,
    que es la medida de maqueta, o sea la de antes de escalar.
  - **El punto que se tiene debajo del dedo se queda donde está**, que es lo que
    hace que ampliar sobre una palabra la deje debajo del dedo en vez de
    llevarse la vista al centro. La cuenta supone `transform-origin: center`, de
    ahí esa regla en `.visor-img-item`.
  - **Van eventos de toque y no de puntero**, y el `touchmove` es no pasivo: es
    la única manera de cancelar el desplazamiento del navegador a media
    pellizcada. Es la misma razón que en el gesto de las hojas. El doble click
    se descarta si llega pegado a un toque: el doble toque de un teléfono
    sintetiza uno detrás y ampliaría y reduciría en el mismo gesto.
  - **El visor está excluido del relleno de los overlays.** La regla
    `[id^="modal-"]…` le pone 20px arriba y abajo con `!important` para apartar
    de la barra de estado el contenido de un modal a pantalla completa; aquí el
    contenido **es** la página que se está leyendo, y con `content-box` eso
    dejaba el visor 40px más alto que la ventana: la imagen se dibujaba 20px
    por debajo del centro, la última página no llegaba a su tope y los botones
    del zoom se salían por abajo. Lo que se aparta con `env()` son sus dos
    controles, cada uno por su cuenta.
- **La contraseña de administrador se pide con una hoja, nunca con `prompt()`.**
  En iOS, `prompt()` capitaliza la primera letra —y la contraseña va en
  minúsculas—, no deja ocultar lo tecleado y se dibuja como un aviso del
  navegador encima de la aplicación instalada. La hoja `#modal-clave-admin`
  vive entera en `1-config.js`, marcado incluido, porque la comparten dos
  documentos que no tienen más JavaScript en común; se monta la primera vez
  que se pide, así que una pantalla que no la abra no carga con ella. Lo único
  que cambia de una pantalla a otra es qué pasa al acertar, y va en el
  argumento:

  ```js
  window.abrirClaveAdmin(() => { window.modoAdminActivo = true; /* … */ });
  ```

  Es también el sitio donde mirar cómo se hace un campo de contraseña aquí: el
  botón del ojo alterna `type` entre `password` y `text` y cuenta lo que hace
  en su `aria-label` y su `title`, que es lo que le queda a un botón sin
  texto.

  **El modo encendido viaja entre pantallas**, y por eso sólo se pide la
  contraseña una vez: las tres páginas son documentos distintos y al saltar de
  una a otra `window.modoAdminActivo` volvería a false —el mapa de activos ni
  siquiera pide la contraseña en ningún sitio—. Se sostiene en `sessionStorage`,
  que dura lo que la pestaña y no sobrevive a cerrar la aplicación.

  ```js
  window.sostenerModoAdmin(true)   // enciende y deja la marca
  window.sostenerModoAdmin(false)  // apaga y la quita
  window.modoAdminSostenido()      // lo que dejó puesto la pantalla anterior
  ```

  **Nadie toca `sessionStorage.adminSostenido` a mano**: encender por un lado y
  no apagar por el otro es exactamente lo que pasaba antes —refacciones apagaba
  el modo sin quitar la marca, y al volver al panel principal seguías siendo
  administrador—. Cada documento lee el estado al cargar (`index.html` en
  `2b-core-dashboard.js`, que deja las visuales a `mostrarDashboard`) y cerrar
  sesión lo apaga.
- **La hoja de evaluaciones dice en el encabezado en qué pantalla estás.**
  Seis pantallas se dibujan dentro del mismo `#contenido-modal-evaluaciones`
  —la lista, la pantalla de una clasificación, la encuesta abierta, la
  revisión por empleado, el expediente y la certificación por
  clasificación—, así que el
  título de la hoja no puede ser fijo: se pone con
  `window.encabezadoHojaEvaluaciones(titulo, alVolver, idEncuesta, subtitulo,
  resultado)`,
  en `4-evaluaciones-base.js`. Sin argumentos vuelve a «Evaluaciones y
  encuestas» con la cruz, sin subtítulo, sin lápiz y sin resultado. **Toda pantalla que repinte ese contenedor tiene que llamarlo**,
  o se queda con el título de la anterior.

  Al abrir una encuesta el botón del encabezado deja de ser la cruz y pasa a
  ser la flecha de volver: dentro de una encuesta lo que busca el dedo es
  retroceder, no cerrarlo todo. Como la cruz la dibuja `.ios-boton-cerrar` con
  pseudoelementos, cambiar de icono es quitar esa clase y meter el `<svg>`
  dentro —y al revés, vaciarlo y devolvérsela—.

  **Pero sólo si se llegó por la lista.** A la hoja de una encuesta se entra por
  dos caminos, y desde el panel de inicio se entra derecho
  (`abrirEncuestaDesdeInicio`, que ya no monta la lista): ahí la flecha llevaba a
  una pantalla por la que nadie había pasado, así que se queda la cruz. Lo decide
  el camino y no la pantalla que se dibuja, de modo que la marca la pone cada
  puerta de entrada y la leen las demás:

  ```js
  window.vengoDeLaListaDeEncuestas        // la pone la lista al dibujarse; el inicio la quita
  window.grupoDeLaListaAbierto            // el grupo cuya pantalla se está mirando, o null
  window.volverALaListaDeEncuestas()      // el «volver», o null si no hay a dónde
  ```

  Hoy son **tres** caminos, no dos: el tercero es la pantalla de una
  clasificación de la propia lista, y de ahí el segundo marcador —se explica
  más abajo, con esa pantalla—. El ayudante los mira en orden de lo más
  cercano a lo más lejano, así que quien entró por una clasificación vuelve a
  ella y no a la lista.

  `abrirHistorialEvaluacion` —la de `4-evaluaciones-admin.js`, que es la que
  manda— pasa lo que devuelva ese ayudante, así que hereda el camino sin saber
  cuál fue: cualquier cosa que vuelva a abrir la encuesta desde dentro de la
  hoja conserva el botón que ya tenía.

  **En modo administrador va además el lápiz de editar la encuesta**, a la
  izquierda de ese botón y agrupado con él en `.hoja-acciones`, como cualquier
  encabezado de hoja con más de un control. Hace lo mismo que el lápiz de la
  tarjeta de la lista —`cerrarModalEvaluaciones()` y `editarEvaluacion(id)`—,
  sólo que sin bajar a buscarla: se llega a la encuesta desde el inicio y desde
  la lista, y desde el inicio la tarjeta ni siquiera existe.

  Es el **tercer argumento** de `encabezadoHojaEvaluaciones(titulo, alVolver,
  idEncuesta)`, y va así porque el lápiz necesita saber **cuál** editar: sólo la
  pantalla de una encuesta lo sabe. Las otras cinco llaman sin él y ahí el lápiz
  se esconde, que es lo que evita que se quede el de la encuesta anterior. El
  `onclick` se engancha desde JavaScript y no desde el marcado, que ahí el id
  cambia con cada encuesta.

  Ojo con esconderlo: se hace con el atributo `hidden`, y `.ios-boton-icono` es
  un flex, así que hace falta la regla `.ios-boton-icono[hidden] { display:
  none }` de `estilos.css` —la misma que ya tapaba el «+» del encabezado del
  panel, generalizada— o el lápiz se vería siempre. Es la trampa de
  `.tipos-pregunta`.

  **Y debajo del título va la frecuencia**, en el `.hoja-subtitulo` del
  encabezado —**cuarto** argumento, `subtitulo`—: es de la encuesta entera y de
  las que se leen de un vistazo, así que ahí se dice sin gastar un recuadro. Va
  **sin la palabra «Frecuencia»**, que al lado del nombre de la encuesta no
  añade nada: «Semanal» ya es una frecuencia. Antes encabezaba el recuadro gris
  de información del cuerpo, y **ese recuadro ya no se dibuja si se queda
  vacío** —la frecuencia era lo único que siempre traía, así que sin ella la
  condición pasó a mirar lo que de verdad le queda dentro: la descripción y
  «Mide por Área»—.

  El subtítulo **se escribe siempre, aunque sea para vaciarlo**, igual que el
  título y por lo mismo: es del título que tiene encima, y heredar el de la
  pantalla anterior sería peor que no tener ninguno. Vacío no se dibuja
  (`#subtitulo-hoja-evaluaciones:empty`), que si no su margen separaría el
  título de la línea del encabezado sin decir nada.

  **Y a la derecha del título va el resultado** —**quinto** argumento,
  `{ texto, color, etiqueta, alTocar }`—, que es la cifra que antes encabezaba
  el cuerpo en un recuadro de 60px con su rótulo y su fecha, justo encima del
  botón que es a lo que se entra. La cifra se lee igual arriba; **el rótulo se
  fue al `title` y al `aria-label`** —lo que le queda a un número sin renglón,
  como a un botón de icono— y **la fecha al subtítulo, detrás de la
  frecuencia**: «Anual · 18/04/2026», y administrando «Anual · 23/40 respuestas
  · este mes». Con eso la hoja empieza en el botón.

  Se escribe siempre, aunque sea para esconderlo, igual que el lápiz y por lo
  mismo: sólo lo tiene la pantalla de una encuesta, y sin vaciarlo se quedaría
  el de la anterior. Se esconde con `hidden`, así que depende de la regla
  `.hoja-resultado[hidden]` de `estilos.css` —es un flex y un `display` de autor
  le gana al del navegador, la trampa de `.tipos-pregunta`—. **Pulsable sólo el
  propio**, que lleva a su respuesta (`alTocar`); el de la empresa no va a
  ningún sitio, que la lista de respuestas está justo debajo. Y el título encoge
  y se recorta con «…» mientras la cifra no: al revés, un nombre largo la echaría
  fuera de la hoja.

  **Y los botones van sueltos, sin tarjeta.** La acción principal
  —«Responder», «Volver a Responder», «Evaluar a un Colaborador…»—, el
  aviso de «Te toca revisar esta encuesta» y «Editar a quién va dirigida» vivían
  dentro de un recuadro blanco con borde y sombra, que es un marco alrededor de
  un bloque de color a todo lo ancho: el elemento más visible de la pantalla
  enmarcado por el que menos dice. Hoy lo único que hay entre ellos es el hueco
  de `.eval-acciones`, y sus estilos están en `estilos.css` (`.eval-accion`,
  `.eval-accion--responder`, `.eval-accion--jefe`, `.eval-accion-secundaria`,
  `.eval-aviso-revisar`) y no en atributos `style`.

  **En `.eval-acciones` queda hoy sólo la acción principal**: «Editar a quién va
  dirigida» se fue al plegable de «Respuestas», con la fila de revisores —se
  cuenta más abajo—, así que ese contenedor se dibuja o no según haya acción
  principal y nada más. Su clase `.eval-accion-secundaria` se queda: es la del
  botón, que sigue siendo el mismo allí donde esté.

  **La gráfica sí conserva el suyo** (`.eval-grafica`): es un dibujo y necesita
  un fondo blanco detrás, al revés que los botones. Sin gráfica y sin botones no
  se escribe ningún contenedor, que uno vacío deja su margen.

  **La pantalla de una encuesta va sin emoji y sin adornos**, y eso se fue
  quitando a propósito:

  - **No pregunta «¿Deseas registrar una nueva respuesta para esta
    evaluación?»**. Debajo estaba el botón que lo dice —«Volver a Responder»,
    «Responder», «Evaluar a un Colaborador…»—, así que era el rótulo
    del botón contado dos veces y en forma de pregunta.
  - **«Tu último resultado» no lleva la etiqueta del estado** («⭐ Certificada»,
    «✓ Revisada», «⚠️ Mal revisada»…), que era una chapa de color por encima de
    una cifra que ya va coloreada con `getColorScore`. Con ella se fue el mapa
    `estados`. Lo que se pierde es la explicación del «—» de una respuesta
    todavía sin calificar; el estado se sigue diciendo en su renglón de la
    lista de respuestas y al abrirla.
  - **Ningún emoji**: ni en los tres botones, ni en el aviso de «Te toca
    revisar esta encuesta», ni en el recuadro de información («Encuesta
    Opcional», «Mide resultados por Área»), ni en el rótulo «Respuestas (N)» ni
    en su buscador. La flecha de «entra aquí» que llevaban las filas es hoy un
    «›» gris claro, que es lo que hace ese trabajo en iOS. El texto de cada
    estado se queda —«Certificada», «Mal Revisada»—: lo que se quitó fue el
    dibujo de delante.

  **Y administrando, esa pantalla tampoco es la de quien inició sesión.**
  «Tu último resultado» ponía ahí el 100% del administrador como si fuera el de
  la encuesta, y el botón de responder salía en **todas** —ese `if` llevaba un
  `window.modoAdminActivo ||` delante de `leTocaEstaEncuesta`—, o sea invitaba a
  contestar por alguien a quien no le tocaba. Con el modo encendido:

  - La cifra del encabezado es la **de la empresa** —lo dice su `title`—, con el
    mismo número de la tarjeta del panel y sacado de la misma función
    (`resumenDeEncuestaAdmin`), que si no las dos pantallas discreparían: el
    promedio repartido sobre el padrón —**más quien contestó y ya no está en
    él**, que es lo que impide un «126/95 respuestas · 104%»—; y el subtítulo
    lleva detrás de la frecuencia «23/40 respuestas · este mes». Una de «única
    vez» no lleva esa última palabra —`periodoDeEncuesta` la resuelve como
    «alguna vez», que ahí no se lee, y la frecuencia ya lo dice—. No es
    pulsable: la lista de respuestas está justo debajo.
  - **El botón de responder se decide con la regla de siempre.** Al
    administrador al que la encuesta sí le toca le sale igual; al que no, ya no.

  Sin la ficha de la encuesta (`evalData` en null) no se escribe **ninguna
  cifra** en lugar de caer al resultado personal, que es lo que se vino a quitar.

  **Y debajo va la línea de cómo se ha comportado.** La cifra de arriba
  dice dónde está hoy y la gráfica, si va a mejor: es la misma `graficaDeLinea`
  de la tarjeta del panel con el mismo `historialDeRevision` que la alimenta
  —`{ filas: [{ ev }] }` y `{ sobrePadron: true }`—, así que el último punto es,
  por construcción, la cifra que se lee encima. Tocar un punto abre su globo y
  nada más: aquí no hay una lista debajo que cambiar, que es lo que hace el
  segundo argumento de `graficaDeLinea` en la tarjeta.

  **El eje es el de esta encuesta, y el de meses cuando no tiene ninguno**
  (`window.ritmoDelEjeDeEncuesta`). En la tarjeta se mezclan trece frecuencias y
  por eso se fuerza a meses; aquí hay una sola, así que una semanal se lee por
  semanas y una trimestral por trimestres.

  **Y una de «única vez» también se dibuja**, aunque no tenga periodos que
  recorrer. Se probó a dejarla sin gráfica —da un solo punto, y con menos de dos
  no se dibuja nada— con el argumento de que esa encuesta no tiene tendencia, y
  es falso: se contesta a lo largo de meses, y cada mes dice cuánta gente la
  llevaba contestada, así que la línea sube según la va contestando la plantilla.
  Lo que hace que cada punto cuente sólo hasta su fecha es el tope de «nada de lo
  enviado después del instante que se mira», que ya estaba puesto para esto
  mismo en la tarjeta. En este proyecto casi todas las respuestas son de
  encuestas de «única vez», así que sin ese ritmo prestado la mayoría de las
  pantallas se quedaba sin gráfica —«Autoevaluación 5RGSM SV», con 321
  respuestas repartidas en meses, no enseñaba ninguna—.

  El ritmo se decide **una sola vez** y va a los dos sitios: a la consulta y a
  `historialDeRevision`. Si el eje y el `gte` no hablaran del mismo tramo de
  tiempo, los puntos de atrás saldrían a medias.

  **Y debajo de la línea, el resultado de cada pregunta en el periodo que se
  mira** (`window.bloqueDePreguntasDelPeriodo`, en `4-evaluaciones-admin.js`):
  el de ahora al abrir y el de cualquier punto al tocarlo
  (`verPreguntasDelPeriodo`, el `alElegir` de esa gráfica). Es lo que dice en
  qué pregunta se pierden los puntos. Cuenta la misma respuesta que la cifra
  —`ultimaDeCadaUnoEnPeriodo`— y **reparte sobre el mismo padrón: quien no
  contestó cuenta como 0** en cada pregunta, con el divisor de
  `resumenDeEncuestaAdmin` —lo calificado más lo que falta por contestar, sin lo
  contestado y sin calificar—. Lo que sacaron quienes sí contestaron va en el
  `title` de cada fila, y el rótulo dice «N/M respuestas». El padrón se calcula
  una vez al abrir la hoja (`preguntasDeLaGrafica.padron`), no en cada toque. La nota de cada pregunta sale de
  `grades_json` con la regla de `calcularScoreRespuesta`
  (`window.pctDeCalificacion`), las de constancia no se listan y **no consulta
  nada**: las respuestas de la gráfica ya traen `grades_json`.

  **Y salen de su propia consulta, que alimenta también el recuadro.** Las
  respuestas que esta pantalla ya tiene a mano se piden con un `select('*')` sin
  acotar, así que PostgREST las corta en mil: de una encuesta con casi tres mil
  respuestas al mes el recuadro decía «1000/3237» mientras la tarjeta del panel
  decía «2887/3237» de la misma. Hoy las dos salen de
  `respuestasDelPeriodoDeTodos([ev], ahora, ritmoDelEje)`, acotada y paginada, y
  **no se dibuja la gráfica si llegó al tope** —las respuestas vienen de la más
  nueva, así que lo que falta son los periodos de atrás y la línea subiría desde
  un suelo falso—, que es la regla de la tarjeta.

  Ese **tercer argumento es nuevo**: es el ritmo del eje que se va a dibujar y
  no el de las encuestas. La tarjeta no lo pasa —su eje va en meses a la
  fuerza—, pero sin él una trimestral traía seis meses para un eje de seis
  trimestres y los cuatro puntos de atrás salían vacíos o a medias.

  Dos cosas que hay que mantener:

  - **La consulta se lanza arriba y se espera abajo.** Esta pantalla se pinta
    entera al final, así que en serie sería una espera más antes del primer
    fotograma; lanzada en cuanto se sabe la encuesta, corre en paralelo con el
    material y con las respuestas y no cuesta nada. Lleva su `.catch(() => null)`
    **desde el lanzamiento**: una promesa que pasa un rato sin nadie que la
    atienda se lleva por delante la pantalla entera si la red falla ahí, y sin
    ella esa hoja se dibujaba igual. Al caer, el recuadro vuelve a las
    respuestas que la pantalla ya tiene, que es lo de antes.
  - **La plantilla se carga también en modo administrador.** De ella sale el
    padrón sobre el que se reparten el recuadro y cada punto; sin ella el divisor
    es cero, el recuadro cae a promediar sólo lo calificado y la línea no se
    dibuja. Antes sólo se pedía si la encuesta pasaba lista.

  **Quién la revisa se enseña con `window.filaDeRevisores`**, la misma fila de
  caras con el nombre de pila debajo que la hoja de detalle de una
  clasificación. Era un renglón de texto dentro del recuadro gris —«La revisa
  Pérez Reynoso Abel Alejandro»— y es el mismo dato: leerlo de dos maneras en
  dos pantallas de la misma aplicación no lo hacía más claro, una cara se
  reconoce antes que un nombre completo y tres revisores se comían tres
  renglones. El ayudante habla de un grupo de encuestas, así que aquí se le pasa
  el grupo de una sola (`{ filas: [{ ev }] }`) y su `title` dice «revisa esta
  encuesta».

  **Y va dentro de «Respuestas», no encima del botón de responder.** Quien abre
  una encuesta viene a contestarla, y ahí la fila de caras se llevaba un
  recuadro entero por encima de la acción principal —entre el recuadro gris y el
  botón— para decir algo que sólo importa cuando ya hay respuestas: quién las
  califica. Plegada con ellas, se lee al desplegar la lista y no antes. Va la
  primera del `.hoja-plegable-cuerpo`, encima del buscador y con su propio
  margen de arriba: ese cuerpo no tiene relleno superior, sólo la línea que lo
  separa del renglón.

  **Y con ella se fue «Editar a quién va dirigida»**, que iba debajo del botón
  de responder y era lo segundo que se veía al abrir la encuesta. Habla de lo
  mismo que el plegable —a quién le toca, quién ha contestado, quién califica—,
  es de quien la imparte y no de quien la contesta, y arriba se llevaba un
  bloque a todo lo ancho justo debajo de la acción principal. Va detrás de las
  caras, dentro del mismo `<div>` de margen, así que el hueco de arriba se pone
  una sola vez y lo escriba quien lo escriba —puede haber botón sin revisores,
  y revisores sin botón— el plegable empieza igual.

  Lo que **no** cambió es quién lo ve: sigue siendo `puedeEditarDestinatarios`
  —el administrador y quien revisa la encuesta—, y sigue sin colgar de cuál de
  las acciones de arriba haya salido. Lo que cambia es que ahora hay que
  desplegar «Respuestas» para llegar a él, que es donde se va a mirar la lista
  que se viene a corregir.

  Debajo de las caras estuvo un renglón que contaba que con destinatarios
  asignados cada revisor califica a los suyos, y se quitó: eran dos líneas de
  letra pequeña explicando un reparto que quien revisa ya ve —le salen unas
  respuestas y no otras—, y las caras de encima no lo necesitan para leerse. Con
  él se fue el segundo argumento que se le había añadido al ayudante, que vuelve
  a recibir sólo el grupo.

  Y con los revisores fuera del recuadro gris, ése **puede quedarse sin nada que
  decir**: la condición que lo dibuja mira ya sólo la descripción y «Mide por
  Área».

  **Ahí iba además «Encuesta Opcional», en verde, y se quitó.** Es un rótulo de
  color que le dice a quien viene a contestarla que **no hace falta**, justo
  encima del botón de responder: no es un dato de la encuesta, es una
  invitación a saltársela. Lo que `is_obligatory` significa se sigue leyendo
  donde decide algo —en las estadísticas, con el aviso de «¡Faltan
  Obligatorias!»— y donde se pone, en el renglón del grupo «Opciones» de la
  hoja de edición. Con él se fue `obligHtml`, y una encuesta opcional sin
  descripción y sin área deja hoy la hoja empezando en el botón.

  La lista de respuestas de una encuesta va plegada en un
  `<details class="hoja-plegable">`, y se abre sola sólo si hay algo esperando
  la calificación de quien mira. Arriba, en cambio, sale siempre el último
  resultado propio, que es a lo que entra la mayoría. Ojo con
  `.hoja-plegable-resumen`, que es un flex con `gap`: cada nodo suelto del
  `<summary>` cuenta como elemento, así que el rótulo y su contador van
  envueltos en un solo `<span>` o el «(3)» se separa del texto.
- **La hoja de responder no explica lo que ya se ve.** Encima de las preguntas
  hubo dos renglones —«Responde las siguientes preguntas.» y «Todas las
  preguntas son obligatorias.»— y los dos se quitaron: debajo estaban las
  preguntas y el botón de enviar, así que el primero decía en voz alta lo que
  se está viendo, y el segundo una regla que **se cumple sola** —el envío no
  deja mandar nada en blanco, lo dice todo junto y señala en rojo lo que
  falta—. Del bloque de arriba queda sólo lo que escribió quien creó la
  encuesta (`description`) y, en modo jefe, el renglón que dice cuál se está
  contestando: ahí el título de la hoja es la persona a la que se evalúa.

  Ese bloque **no se dibuja si se queda vacío** (`introHtml`): sin descripción
  y sin área dejaba un hueco de 25px por encima de la primera pregunta. Es la
  misma regla que el recuadro gris de la pantalla de una encuesta.

  Y el subtítulo del encabezado va **sin emoji**, por `textoDeFrecuencia`: ahí
  vivía la última copia del mapa de frecuencias adornadas (ver más arriba).

- **El área que se evalúa es una fila de ajustes de iOS, no una chapa.** Una
  encuesta `evaluates_area` dice arriba a cuál se refiere y deja cambiarla ahí
  mismo. Era una chapa rosa con un 📍, el nombre subrayado y un lápiz al lado
  —un enlace disfrazado, con un `<select>` de 0.8rem que además hacía **zoom al
  enfocarlo** en Safari—. Hoy es lo que el dedo espera en iOS: rótulo gris a la
  izquierda, el área a la derecha en negrita y el chevron que dice que se toca.
  Las clases están en `estilos.css` (`.area-eval`, `.area-eval-fila`,
  `.area-eval-valor`, `.area-eval-editor`…) y no se estilan a mano.

  ```js
  window.abrirSelectorDeArea()        // la fila abre y cierra el desplegable
  window.pintarAreaElegida(nombre)    // la deja puesta, en un solo sitio
  ```

  Cinco cosas que hay que mantener:

  - **La fila entera es el blanco del dedo**, con los 44px que pide iOS, y
    **vuelve a cerrar** al tocarla otra vez: por eso no hay botón de cancelar
    —era otro blanco fácil al lado del que sí importa—.
  - **El desplegable sale dentro de la misma tarjeta**, debajo de la fila.
    Apilar una hoja por un solo campo deja dos tiradores a la vista, que es la
    razón de la lista de tipos de pregunta y de la de clasificaciones.
  - **16px clavados en el `<select>`**: por debajo de eso Safari en iOS hace
    zoom al enfocar, y ése era el defecto de la chapa vieja.
  - **Se esconde con `hidden`**, así que `.area-eval-editor` y
    `.area-eval-estado` llevan su propia regla `[hidden] { display: none }`:
    tienen `display` de autor y eso le gana al `[hidden]` del navegador. Es la
    trampa de `.tipos-pregunta`.
  - **Sin área elegida la fila lo pide en rojo** («Selecciona un área», con
    `.area-eval--falta`) y sin emoji; el envío sigue plantándose igual, que es
    quien de verdad lo exige.

  Los ids se quedaron como estaban —`area-badge-container`,
  `area-display-text`, `area-edit-container`, `eval-inline-area-select`,
  `area-save-indicator`—, que son los que busca `guardarAreaEnEvaluacion`; lo
  que cambió es que esa función ya no escribe estilos a mano ni le pega un
  lápiz al nombre: llama a `pintarAreaElegida`, y el «Guardando el área…» va en
  su renglón de estado con el desplegable apagado mientras tanto.

- **La lista de encuestas de la hoja va como la tarjeta del panel de inicio:
  una clasificación por renglón, plegada, y sus encuestas dentro.** Era una
  rejilla de cuadros de 64px con el título recortado a dos renglones debajo
  —un menú de aplicaciones de iOS—, y ahí cada encuesta se veía por un cuadro
  gris idéntico al de al lado: lo único que la distinguía eran tres palabras
  de título, y no decía **ni cómo va la propia, ni qué sacó, ni qué le falta**.
  Eso vivía dos toques más adentro, en la pantalla de cada encuesta, mientras
  el panel de inicio ya lo enseñaba de un vistazo en el mismo teléfono.

  Comparte con esa tarjeta todo lo que se puede compartir: el
  `<details class="grupo-asignadas">` con su `<summary>`, el icono de estado
  (`iconoDeAsignada`), el pie con la cuenta y el promedio, y la sangría de los
  renglones de dentro. Lo que cambia es de qué habla, porque esta lista **no
  es sólo de quien mira**: trae también las encuestas que sólo revisa y, en
  modo administrador, las de todo el mundo.

  ```js
  window.estadoDeEncuestaEnLista(ev, { leToca, revisor, respuestas, porCalificar,
                                      decidir, descartada })
  // → { estado, pendiente, peso }
  ```

  Ese ayudante **no decide nada**: sólo elige cuál de las dos reglas de siempre
  habla de cada renglón —`esEvaluacionPendiente` contado con
  `estadoDeAsignada` si la encuesta le toca, `estadoDeRevision` si no le toca
  pero la revisa— y devuelve además el `peso` con el que se ordena. Así la
  lista no puede discrepar del badge del panel ni del panel de pendientes, que
  es lo mismo que promete la tarjeta del inicio.

  Sus dos estados propios son los que allí no existen, y los dos son el
  **neutro** —un círculo a rayas, que se distingue por la forma y no sólo por
  el gris—:

  - **La encuesta que no es de quien mira**, que es lo que ve el administrador
    de casi todas: una palomita verde diría que está «al día» de algo que no le
    toca, y un círculo rojo, peor. Va al final de su clasificación.
  - **La encuesta apagada**, que sólo llega hasta ahí en modo administrador:
    `esEvaluacionPendiente` no sabe de `active` —lo filtran quienes la llaman—,
    así que sin esto una encuesta retirada pedía «Sin contestar» en rojo, o sea
    reclamaba una respuesta que ya no se puede dar. Que está apagada lo sigue
    diciendo su etiqueta «INACTIVA», y su renglón se va al final del grupo.

  Los otros dos son de la encuesta que pregunta antes si le aplica —se cuenta
  más abajo, con esa casilla— y son los únicos que no salen de las respuestas
  sino de lo que dijo esa persona: **«Falta decir si te aplica»** es un pendiente
  y se cuenta como tal, y **«Marcaste que no te aplica»** va con el neutro y al
  final. Ese segundo es la razón de que la lista siga enseñando una encuesta que
  ya no le toca a nadie: es la única puerta de vuelta, que desde su pantalla se
  puede desdecir. En modo administrador no se dibujan ninguno de los dos —ahí la
  lista es la de todo el mundo y no habla de quien mira—.

  Cinco cosas que hay que mantener:

  - **Se piden antes las ventanas de asistencia.** Cada renglón dice ahora en
    qué estado está, y `esEvaluacionPendiente` consulta la ventana de las
    encuestas que pasan lista **sin poder esperar**: por eso
    `cargarVistaEvaluaciones` llama a `cargarVentanasDeAsistencia()` con las
    otras dos cachés. Sin ella no hay ventana y todo se comporta como antes.
  - **El grupo se agrupa por la clasificación normalizada**
    (`normalizarClasificacion`), que es quien decide si dos nombres son el
    mismo: por el texto crudo, «Seguridad» y «seguridad » se dibujaban como dos
    clasificaciones, cada una con su propia insignia de certificación.
  - **Lo que espera calificación va en el globo rojo de la derecha, no en el
    pie.** Es la misma cuenta que llevaba el globo sobre el cuadro de la
    rejilla, y ahora está en los dos renglones —el de la encuesta y el de su
    clasificación—. En el pie era un cuarto trozo y lo partía en dos líneas,
    dejando el encabezado de la clasificación más alto que sus encuestas.

    **Y no se dibuja en modo administrador**, ni él ni su «N por calificar» del
    renglón de resumen: ahí la lista es la de todo el mundo y un globo rojo por
    encuesta se lee como una bandeja de trabajo que no es la suya. Lo que el
    administrador tiene que calificar le sale igual en su panel de inicio y en
    «Revisar por Empleado», que es la pantalla que habla de eso.

    De paso se quitó lo que inflaba esa cuenta: el mapa se armaba con
    `window.modoAdminActivo || leTocaRevisar(…)`, así que en ese modo contaba
    las respuestas sin calificar de la empresa entera —51 en una pantalla donde
    ninguna era suya— mientras su propio `title` decía «esperan **tu**
    calificación». Con la cuenta inflada, además, una encuesta que no le toca ni
    revisa se dibujaba con el icono de «por calificar» en vez del neutro que
    promete `estadoDeEncuestaEnLista`. Hoy la cuenta significa lo mismo para
    todos.
  - **La insignia de certificación va en su propio renglón** del encabezado
    (`.grupo-eval-chapa`) y no al lado del nombre: «📉 1 por debajo de 80%» no
    cabe en lo que queda del ancho de un teléfono.
  - **El renglón del administrador no lleva ningún botón.** Hubo tres, y los
    tres se fueron a la hoja de editar la encuesta, que está a un toque del
    renglón —se abre con el lápiz del encabezado de su pantalla—: el lápiz de
    **editar** repetía ese mismo lápiz, el bote de basura de **eliminar** es hoy
    el del encabezado de esa hoja (más abajo) y **encender y apagar** ya era la
    casilla «Activa» de su grupo «Opciones», así que el botón del renglón era el
    mismo interruptor por otra puerta. Que una encuesta está apagada lo sigue
    diciendo su etiqueta «INACTIVA», que es lo que hay que ver desde una lista.

    Con ellos se fue la regla que los mandaba a su propia fila en un teléfono
    (`.encuesta-acciones` con `flex: 1 1 100%`), que existía porque tres se
    llevaban la mitad del ancho y dejaban el título en una columna de dos
    palabras. `.encuesta-fila-texto` sigue necesitando `min-width: 0` o no
    encoge por debajo de su palabra más larga.

    El lápiz del revisor —«Editar a quién va dirigida», que no es el mismo
    botón— se queda: esa hoja restringida es lo único que puede abrir desde la
    lista quien no es administrador.

  - **Eliminar una encuesta vive en el encabezado de la hoja de edición**
    (`#btn-borrar-eval`, con `window.borrarEvaluacionEditada`), no en su
    renglón: se lleva por delante lo que contestó todo el mundo, y ése no es un
    botón que deba estar a un toque de distancia en una lista, al lado de otros
    dos y del que abre la encuesta. Lo enseña y lo esconde
    `prepararEncabezadoEval` —sólo al editar una que ya existe: al crear no hay
    nada que borrar, una copia todavía no es ninguna fila y el revisor que
    corrige a quién va dirigida no puede eliminar nada—, con `hidden` y la regla
    `.ios-boton-icono[hidden]` de siempre.

    `window.borrarEvaluacion(id)` **dice cuántas respuestas se van con ella**
    —con `head` y `count`, así que no viaja ninguna fila— y pregunta dos veces
    cuando hay algo que perder, como el borrado de un empleado y por lo mismo.
    **Cuenta las filas del `.select()`**: PostgREST responde con éxito a un
    delete que las políticas de RLS rechazan y la pantalla decía «Evaluación
    eliminada» mientras la encuesta seguía ahí. Y si la base se planta con un
    23503 —sus respuestas o sus preguntas la tienen declarada sin borrado en
    cascada— el aviso manda a **desmarcar «Activa»** en el grupo «Opciones» de
    esa misma hoja, que es la salida que conserva lo contestado.

  **Y encima de la lista ya no hay ninguna fila de botones para el usuario.**
  Ahí estuvo «🗂️ Ver Historial Global (Todas)», lo único de esa fila que veía
  todo el mundo, y se quitó con su `window.abrirHistorialGlobal`: mezclaba en
  un solo listado las respuestas de todas las encuestas —de la plantilla
  entera en modo administrador— cuando el historial de una se lee entrando en
  ella, que es donde tiene contexto y donde además está su gráfica. La fila
  **sólo se dibuja en modo administrador**, con «Revisar por Empleado» y
  «Certificar por Clasificación»: vacía se llevaba sus 20px de margen por
  encima de la lista.

  **Las dos que quedan son dos filas de ajustes de iOS**, en la misma
  `.lista-ios` que usa la hoja de gestión: cada una abre una pantalla, así que
  es exactamente lo que hace una fila con su icono, su renglón de qué es y su
  chevron. Eran dos pastillas de colores con emoji —«🔎 Revisar por Empleado»,
  «⭐ Certificar por Clasificación»— de antes de que la aplicación tuviera ese
  lenguaje.

  El icono va en un cuadrado redondeado del color de la acción con el glifo en
  blanco (`.fila-ios-icono--tinta`), que es el ajuste de iOS de hoy, y es un
  `<svg>` y no un emoji: cada sistema dibuja el suyo a su manera y aquí hacen
  falta dos que se vean del mismo tamaño y del mismo trazo. El renglón de debajo
  del título **se deja envolver** aquí (`.fila-ios-detalle--envuelve`), que en
  una fila de acción es una frase y no un dato corto: recortar «Resuelve juntas
  las evaluaciones de una persona» a mitad de palabra no dice nada.

  Y con ellas **se fue la chapa de «⚙️ Modo Admin Activo»**: que el modo está
  encendido lo dicen el título del panel en rojo y el «+» de su encabezado, así
  que ahí era un rótulo de color que no llevaba a ningún sitio, justo al lado de
  los dos que sí.

  Con la pantalla se fue la marca `window.isGlobalHistory`, que sólo servía
  para que cada renglón de `renderizarListaRespuestas` dijera además de qué
  encuesta era la respuesta. Esa función se queda —la usa la lista de
  «Respuestas (N)» de cada encuesta, con los mismos ids
  (`buscador-historial`, `lista-respuestas-historial`, `contador-respuestas`)—
  y ahí el nombre de la encuesta lo dice el encabezado de la hoja.

  El grupo **nace abierto si hay algo esperando a quien mira** —lo suyo
  pendiente, o algo que le toque calificar—, como la lista de respuestas de una
  encuesta y por lo mismo. En modo administrador no: ahí se listan las
  encuestas de todo el mundo y casi todas tienen algo pendiente de alguien, así
  que abrirlas todas es no plegar nada.

  **Y el renglón de una clasificación hace las mismas dos cosas que en el
  inicio**: tocarlo abre la **pantalla de la clasificación** —cómo va, su
  gráfica de periodos, quién la revisa y sus encuestas— y la flecha de la
  derecha despliega ahí mismo la lista de sus encuestas. Las dos no caben en el
  mismo toque, así que la flecha es un botón suyo (`alternarGrupoAsignadas`,
  con su `stopPropagation` y su `preventDefault`) y el `<summary>` hace
  `preventDefault` para que el navegador no despliegue por su cuenta lo que ya
  decide el botón.

  ```js
  window.clasificacionesDeLaLista   // los grupos ya calculados, por índice
  window.respuestasDeLaLista        // las respuestas enteras, para la gráfica
  window.abrirClasificacionDeLaLista(indice)
  ```

  **Esa pantalla va dentro de la hoja, no como una hoja encima.** Es la
  séptima que se dibuja en `#contenido-modal-evaluaciones`, con la flecha de
  volver a la lista en el encabezado. Apilar `#modal-detalle-clasificacion`
  sobre la hoja de evaluaciones dejaría dos tiradores a la vista y esconderría
  la de abajo —lo que esta aplicación no hace en ningún sitio, y lo que el
  observador de `1-config.js` sólo desdobla para el panel de administración—;
  y como las dos llevan el mismo z-index y la de evaluaciones se inserta al
  final del `<body>`, taparía a la otra. Aquí ya hay una hoja abierta, así que
  lo que toca es cambiar de pantalla, como al abrir una encuesta.

  **El cuerpo es el mismo que el de la hoja del inicio, y por eso se extrajo**
  a `window.cuerpoDetalleClasificacion(grupo, respuestas, abridor)` (en
  `2b-core-dashboard.js`): el resultado del último periodo, la línea de los
  anteriores, la fila de quién revisa y las encuestas con su fecha y su
  puntaje. `abrirDetalleClasificacion` —la hoja del panel— pasa por ahí
  también, así que las dos pantallas no pueden divergir. Lo que cambia es lo
  que cada una escribe alrededor:

  - **El `abridor`**, que es lo que se llama al tocar una encuesta. Desde el
    panel hay que cerrar esa hoja antes de entrar
    (`cerrarDetalleClasificacion(); abrirEncuestaDesdeInicio`); desde la lista
    es `abrirHistorialEvaluacion` a secas, que dibuja la encuesta en la misma
    hoja y conserva la flecha de volver.
  - **El título y el subtítulo**, que no dicen lo mismo: en el panel, «N
    encuestas asignadas»; en la lista, la cuenta con lo pendiente y lo que
    espera calificación —y en texto pelado, que lo escribe `innerText` y el
    pie del renglón lleva el promedio con su color—.
  - **Las respuestas**, que son de cada pantalla: `historialDeClasificacion`
    admite un tercer argumento en vez de leer sólo `respuestasAsignadas`.
  - **Los dos botones del encabezado** —el ojo y el «+»—, que son los mismos
    (`botonesDeClasificacion`) con **otros ids y otro cierre**: la hoja de
    evaluaciones tiene los suyos (`btn-revisores-hoja-eval`,
    `btn-nueva-encuesta-hoja-eval`) y cierra ella misma antes de abrir la que
    ellos abren. Los esconde `encabezadoHojaEvaluaciones`, como al lápiz y por
    lo mismo, así que la pantalla de la clasificación los repone **después** de
    llamarlo.

  **Y el «volver» de una encuesta sabe por dónde se entró.** A la pantalla de
  una encuesta se llega ya por tres caminos, y el botón del encabezado no puede
  llevar a una pantalla por la que nadie pasó: además de
  `vengoDeLaListaDeEncuestas` está `window.grupoDeLaListaAbierto`, el índice
  del grupo cuya pantalla se está mirando —o null—. Lo pone
  `abrirClasificacionDeLaLista` y lo quitan las otras dos puertas: la lista, que
  vuelve a ella misma, y `abrirEncuestaDesdeInicio`, que se queda con la cruz.
  `volverALaListaDeEncuestas()` mira primero esa marca, de modo que desde una
  encuesta abierta en la pantalla de su clasificación se vuelve a ella y no dos
  pasos atrás.
- **El `id_interno` identifica al equipo y el nombre va pegado a él.** La
  misma máquina suele estar dada de alta varias veces en `equipos`, una fila
  por línea, todas con el mismo `id_interno`. La base no tiene restricción de
  unicidad: la regla la sostiene la aplicación, y quien la rompe deja el
  catálogo con un mismo ID repartido en nombres distintos. Por eso el
  renombrado del mapa de activos actualiza de golpe todas las filas que
  comparten ese `id_interno`, igual que ya hacía el renombrado en lote de
  `10-refacciones.html`. Cualquier código nuevo que escriba `equipos.nombre`
  tiene que respetarlo. El mapa dibuja un cuadro por máquina y no por fila:
  agrupa las altas de la línea por `id_interno` y, cuando falta, por nombre,
  ambos normalizados sin espacios y en mayúsculas. Sin eso, una máquina dada
  de alta dos veces en la misma línea partía su carga en dos cuadros.

  Lo que edita esa máquina —el ID interno, el nombre y la unión de altas
  repetidas— vive en `#modal-editar-equipo`, una hoja aparte que se abre con
  el lápiz del encabezado del detalle. El detalle (`#modal-detalle-activo`)
  es sólo de consulta. El cuerpo de la hoja de edición se arma con
  `innerHTML` al abrirla y se vacía al cerrarla, así que los ids de sus
  campos (`inp-detalle-id`, `inp-detalle-nombre`, `lista-altas`…) existen
  sólo mientras está a la vista; funciones como `idInternoElegido()` los
  buscan por id y devuelven vacío si no están. `cerrarDetalleActivo()`
  cierra también la de edición: la hija no puede sobrevivir a la madre.
- **Y una escritura cuyo error nadie mira miente igual.** Es la otra mitad de
  la trampa de aquí debajo y se confunde con ella: ahí la base responde con
  éxito y cero filas, y aquí un rechazo **sí** viene con su error. El `insert`
  de `evaluation_questions` de `publicarEncuestaDeLaHoja` iba sin comprobar
  nada, así que cualquier cosa que la base rechazara se perdería mientras la
  pantalla decía «Guardado correctamente»: no hay manera de que nadie averigüe
  eso desde la aplicación. Hoy las dos escrituras de preguntas lanzan con el
  mensaje de la base, que es lo que el `catch` del guardado ya sabía decir.
  **Toda escritura nueva comprueba su `error`**, y además cuenta las filas del
  `.select()` donde importe: son dos comprobaciones distintas y hacen falta las
  dos.

- **Una escritura que la base no permite no da error.** PostgREST responde
  con éxito a un `update` o un `delete` que las políticas de RLS rechazan:
  simplemente afecta a cero filas. Comprobar `error` no basta, y el código
  que da por hecho que la escritura ocurrió deja la pantalla mintiendo hasta
  la siguiente recarga. Donde importe, hay que encadenar `.select()` a la
  escritura y contar las filas que devuelve, que es lo que hacen la unión de
  altas repetidas del mapa de activos y `guardarEmpleado()` en
  `10-refacciones.html`. Las políticas van por operación, así que una tabla
  puede dejar actualizar y no borrar.
- **Eliminar un empleado borra también su historial.** La baja —desmarcar
  «Activo»— es el camino normal y lo conserva todo; el bote de basura del
  encabezado de la ficha —la de «Gestionar información» del panel y la de
  «Editar empleado» de `10-refacciones.html`, que son la misma cosa desde dos
  pantallas— borra la ficha y todo lo que esa persona dejó registrado, sin
  papelera ni vuelta atrás.

  La base no lo hace sola. Las firmas, las respuestas de encuestas, los
  objetivos, los hallazgos, las encuestas programadas y las solicitudes de
  refacciones guardan a la persona por su número —unas veces el `id` numérico
  de la fila y otras el `employee_id` de texto, según la antigüedad del
  registro— y esas columnas no son llaves foráneas: borrar la ficha no borra
  en cascada ni se queja, dejaba el registro apuntando a alguien que ya no
  existe y un alta futura con ese mismo número lo heredaba. El barrido lo hace
  `window.eliminarEmpleadoConHistorial(emp, avisar)`, tabla por tabla, según la
  lista `window.RASTROS_DEL_EMPLEADO`. **Las dos viven en `1-config.js`**, que
  es lo único que comparten los dos documentos que borran gente: dos copias de
  esa lista dejarían historial sin dueño en cuanto una se quedara atrás. Lo que
  pone cada pantalla es sólo a quién se está editando, cómo cuenta en qué va
  —`avisar`, que le escribe el subtítulo de su encabezado— y qué recargar
  después.

  Esa lista separa **lo suyo de lo ajeno**, que no es lo mismo: las columnas
  `suyas` dicen que la fila ES suya —la solicitud que pidió, la encuesta que
  contestó— y la fila entera se borra; las columnas `menciones` son donde
  aparece dentro de la fila de otro —la solicitud que atendió, el hallazgo que
  le asignaron, el acta que firmó, sus subordinados— y ahí sólo se le desliga
  poniendo la columna a null, porque borrar esa fila destruiría el registro de
  un tercero. **Toda tabla nueva que guarde a una persona por su número se
  añade a esa lista**, en la mitad que le toque, o su historial sobrevivirá al
  borrado sin dueño que lo reclame.

  **Y si no tiene columna `id`, lo dice en `llave`.** Cada borrado y cada
  desligado encadena `.select(...)` para contar las filas, y pedirle a PostgREST
  una columna que no existe no devuelve cero filas: revienta con un 42703 y la
  escritura entera se deshace. `cursos_previos` y `evaluaciones_aplica` tienen
  llave compuesta (encuesta + empleado) y entraron a la lista sin decirlo, así
  que al eliminar a alguien su historial ahí se quedaba siempre, y el resumen
  final lo daba por pendiente de limpiar desde el editor SQL. Llevan hoy
  `llave: 'evaluation_id'`, y la usan el conteo previo y las dos escrituras.

  **El orden lo manda lo que no tiene vuelta atrás: primero la ficha, después
  el historial.** Si la base rechaza el borrado —una política de RLS sin
  DELETE, y van por operación, así que una tabla puede dejar actualizar y no
  borrar— no se ha perdido nada; al revés, el historial se habría barrido para
  dejar la ficha en pie. La única excepción es `certificado_por` de
  `certificaciones_clasificacion`, que sí es llave foránea contra
  `employees(id)` y sin poner a null impide borrar a quien haya certificado
  algo: ahí la base responde 23503, se desliga y se reintenta **una** vez. Por
  ser llaves foráneas, las dos columnas de esa tabla se filtran sólo por el
  `id` numérico (`soloIdNumerico`): el `employee_id` de texto es otro número y
  podría casar con la fila de otra persona.

  El aviso previo enseña lo que se va a borrar y lo que se va a desligar, con
  una consulta por tabla y columna —`or` con `{ count: 'exact', head: true }`,
  así no viaja ninguna fila—. Una tabla que todavía no exista devuelve null y
  el resumen dice «no se pudo comprobar», que no es lo mismo que decir que no
  hay nada, y no detiene el borrado: lo que falle después de que la ficha ya
  no esté se informa al final como pendiente de limpiar desde el editor SQL,
  porque no habrá otra ficha desde la que reintentarlo.

  Nadie borra su propia ficha —la sesión dura treinta días y seguiría abierta
  sin nada detrás—. Lo que **no** se toca son los archivos de los buckets (el
  avatar, las imágenes de firma) ni los arreglos `target_employees` y
  `reviewer_employees` de las encuestas, que son asignación y no historial.

- **Eliminar un registro de incidentes lo borra entero, archivos incluidos.**
  Un registro —incidente, difusión o capacitación, que es la columna `tipo` de
  `incidents`— deja su fila, las de sus firmas (`incident_signatures`) y su
  galería (`incident_gallery`) y, sobre todo, **los archivos**: una imagen por
  firma en el bucket `signatures` (unas 450 por registro, ~1 MB) y sus fotos en
  `incident-images`. El espacio está ahí, así que borrar sólo la fila no libera
  casi nada y deja los archivos sin dueño para siempre: «Consumo» no busca
  huérfanos en esos dos buckets.

  ```js
  await window.resumenDeBorradoIncidente(ids)   // { firmas, fotos, vinculados }, contados sin traer filas
  window.textoDeBorradoIncidente(resumen)       // lo que se enseña al confirmar
  await window.eliminarIncidenteCompleto(id, avisar)   // nunca lanza; dice lo que de verdad pasó
  window.textoDeIncidenteEliminado(resultado)
  await window.storageDejaBorrar(bucket)        // true | false | null, una vez por sesión
  ```

  Lo usan **el bote de basura de la tarjeta** (`window.borrar`) y **el
  asistente** (`borrar_registros` sobre `incidents`), y por eso es una sola
  función: dos maneras de borrar acabarían borrando cosas distintas. El borrado
  de antes listaba las carpetas con `list()` sin límite —que devuelve 100— y se
  dejaba ~350 firmas de cada registro.

  Cinco cosas que hay que mantener:

  - **Las rutas salen de las filas, no del listado.** El bucket `signatures` no
    se deja listar desde la aplicación (devuelve vacío sin error), así que las
    rutas de las firmas se sacan de `signature_data`; listar la carpeta sólo
    suma lo que se dejó atrás antes —borrar una firma suelta se lleva la fila y
    no el archivo—. Todo paginado de mil en mil.
  - **Sólo se borra lo suyo** (`signatures/<id>/`, `gallery/<id>/` y, en los
    registros más viejos, la foto suelta `migrated/<id>_….jpg`, que durante un
    tiempo se quedaba atrás).
    Una difusión sin fotos propias guarda en `image_url` la primera foto del
    registro al que está vinculada, y borrarla dejaría a aquél sin foto.
  - **Antes de tocar nada se prueba que Storage deje borrar**
    (`storageDejaBorrar`: sube un archivo de un byte a `_sonda/` y lo borra).
    Una política que no deje borrar no da error, sólo devuelve una lista vacía,
    y descubrirlo después de borrar la fila es haber perdido las rutas para
    reintentarlo. Sin permiso no se borra nada y se dice qué bucket falta; el
    permiso es `sql/borrado-archivos-incidentes.sql`.
  - **Primero la fila, después los archivos**, que es el orden de lo que no
    tiene vuelta atrás. Si la base responde 23503 —firmas o galería sin borrado
    en cascada—, se quita lo que la sujeta y se reintenta una vez; después se
    borran las filas que hubieran quedado, que con cascada no tocan nada.
  - **Los registros vinculados no se borran: se quedan sin vínculo**, y sin la
    foto que tomaban prestada de su carpeta. Se dice al confirmar.

  Todo cuenta lo que de verdad pasó —filas del `.select()`, archivos que
  devolvió `remove()`— y el texto final lo dice: «1202 de 1202 archivos
  liberados». El asistente sabe además qué es una difusión (lo dicen sus
  instrucciones): antes la buscaba entre las encuestas.

- **Un registro de incidentes viejo se migra a encuesta, y lo hace el
  asistente.** El sistema de incidentes es obsoleto: hoy se cargan como
  encuestas de firma en una clasificación propia. Migrar uno es dejarlo como si
  se hubiera cargado así desde el principio, y se pide al asistente, que ayuda
  a elegir la clasificación (`clasificaciones_de_encuestas`: cuántas encuestas
  tiene cada una, cuántas con firma y la más reciente) y después llama a
  `migrar_incidente_a_encuesta`, que enseña su tarjeta y espera el «Confirmar».

  ```js
  await window.previaDeMigracion(id, clasificacion, modeloId)   // lo que dice la tarjeta; lanza si no se puede
  await window.migrarIncidenteAEncuesta(previa, avisar)          // todo o nada
  window.textoDeMigracion(resultado)
  await window.modeloDeClasificacion(clasificacion, modeloId)    // la más reciente, o la pedida
  ```

  Las instrucciones le dicen que «evaluación» y «encuesta» son lo mismo y que,
  habiendo una sola clasificación de incidentes, llame a la herramienta sin
  preguntar: «transfiere el 1 a evaluación» lo tomaba por el nombre de una
  clasificación y preguntaba lo que la tarjeta ya deja confirmar.

  Lo que hace, en este orden:

  1. **Crea la encuesta copiando el «modelo»** —la más reciente de la
     clasificación, o la que se pida—: a quién va dirigida, sus revisores y sus
     opciones. De «única vez», con el título y la fecha del registro
     (`tituloDeCopia`) y su fecha en «Aplica desde». No se copia lo que es de
     aquella encuesta y no de su forma (`COLUMNAS_QUE_NO_SE_COPIAN`: el id, el
     alta, el relanzamiento, el apunte de quién asignó a quién, la vigencia y los
     **enlaces**, que son el reporte de aquel incidente).
  2. **Una sola pregunta, la de firma del modelo** (o «Firmo de enterado» si no
     la tiene): las demás preguntas no se pueden contestar por quien firmó
     hace meses.
  3. **Las fotos pasan al material**: se bajan, se encogen con
     `paginasDeArchivo` como lo subido a mano y se suben con su miniatura. Una
     difusión sin fotos propias toma las del registro al que está vinculada,
     que es lo que enseñaba.
  4. **Cada firma de alguien que sigue en la organización, una respuesta ya
     revisada** de esa persona —la primera si firmó dos veces—, con su fecha y
     su misma imagen: el archivo no se mueve, la respuesta nombra la url de
     siempre. **Las de gente dada de baja o que ya no está en la plantilla no
     pasan**: se eliminan con el registro, fila y archivo. Lo decide
     `empleadoActivo` sobre `todosLosEmpleadosData`, que por eso hace falta
     cargada —sin ella la previa no deja migrar, que borraría firmas de gente
     que sí está—.
  5. **El registro viejo se elimina** con `eliminarIncidenteCompleto(id, avisar,
     { conservarRutas })`, que borra sus filas y sus fotos —ya copiadas— y de
     las firmas deja sólo los archivos que nombran las respuestas nuevas
     (`previa.rutasConservar`): los de quien ya no está y los repetidos se
     borran. Con eso deja de salir en el listado.

  **Todo o nada**: si algo falla antes del paso 5, se deshace lo creado —las
  respuestas, el material con sus archivos, la pregunta y la encuesta— y el
  registro se queda como estaba. La tarjeta dice además a cuánta gente va a
  tocar con la regla de siempre (`padronDeLaEncuesta`) y cuántos de ellos, sin
  firmar, quedarán pendientes, y avisa si hay registros vinculados: **las
  difusiones se migran antes que su incidente**, o se quedan sin las fotos que
  tomaban de él.

  **Las firmas migradas siguen en el bucket `signatures`**, y por eso el
  registro se borra conservándolas: borrarlo por el bote de basura después se
  las llevaría y dejaría las respuestas sin imagen. Lo que libera espacio son
  las fotos duplicadas y las firmas de quien ya no está.

  **Y antes de crear nada se prueba que Storage deje borrar firmas**
  (`storageDejaBorrar`), si hay alguna que borrar: sin permiso no se migra,
  que esos archivos se quedarían sin ninguna fila que dijera dónde están —el
  bucket no se deja listar—. La tarjeta dice cuántas se eliminan, cuántas de
  baja y cuántas fuera de la plantilla.

- **Un incidente no se le pide a quien se dio de alta después**
  (`window.esAnteriorASuAlta(ev, quien)`, en `1-config.js`): es la regla de
  firmas del sistema viejo, que se había perdido al pasar los incidentes a encuestas, y
  al migrar los de 2025 le cargó hasta 81 pendientes a gente recién entrada.
  Alcanza a toda clasificación que empiece por «Incidente», compara el alta en
  la plataforma con `fechaDeEncuesta` y no toca a quien esté nombrado a mano en
  los destinatarios. Vive dentro de `esCandidataDeEncuesta`; las cuatro copias
  del filtro que no pasan por ahí (el badge y «Mis Pendientes», lo propio y lo
  del equipo) la llaman aparte. Quien ya lo firmó sigue contando, como `ajeno`.
  **Toda consulta que decida a quién le toca trae `title`, `category`,
  `created_at` y `vigente_desde`**, o no se sabe de cuándo es.

- **Una encuesta nueva se la pide al asistente copiando otra**
  (`crear_encuesta_copiando`, en `18-asistente.js`): toma el modelo de la
  clasificación con `modeloDeClasificacion` —la más reciente, o la que se
  pida—, copia todo menos `COLUMNAS_QUE_NO_SE_COPIAN` y sus preguntas, le pone el
  título con su fecha (`tituloDeCopia`) y, si se le dan, los `enlaces`
  (validados con `urlDeEnlaceValida`). Es la difusión de un incidente nuevo, que
  va en la clasificación de incidentes con su pregunta de firma. Enseña su
  tarjeta y espera el «Confirmar»; si las preguntas no entran, borra la encuesta.
  **Las imágenes que se le pegaron pueden quedar como material**
  (`imagenes_material`, por su número en el último mensaje que las trae): el
  reporte del incidente es lo que hay que leer antes de firmar, y sin él la
  encuesta pedía la firma de algo que no se veía. La tarjeta las enseña enteras y
  suben con `subirFotosComoMaterial`, la misma de la migración; si fallan se quita
  la encuesta. **Los datos personales o confidenciales se tapan antes**
  (`ocultar`, recuadros en **píxeles absolutos** de la imagen, que por eso viaja
  con su medida: el modelo falla con coordenadas de 0 a 1000). Lo tapado se difumina
  dentro de la imagen (`taparImagen`) dejando sólo el color medio de unos pocos
  bloques con ruido —un desenfoque corriente deja adivinar un número—, la tarjeta enseña exactamente lo que sube —en grande con «Ver cómo queda», que abre el visor— y
  quien confirma lo corrige con «Corregir lo tapado» (`editarPartesTapadas`): el
  modelo se equivoca de sitio y se deja cosas, así que **eso no se quita**. Un
  rótulo como «Nissan Internal» no se tapa: se avisa. La imagen sin tapar sí llega
  a Anthropic, que es quien la lee. Lo que se sube desde la hoja no pasa por aquí,
  pero lo ya guardado se revisa y se tapa después: `ver_material_de_encuesta` le
  manda las páginas (como imágenes dentro del `tool_result`), que salen también en la conversación
  (`turno.paginas(id)`, haya o no algo que tapar), y
  `tapar_material_de_encuesta` sube el documento **en otra carpeta**, cambia las
  fichas y borra la de antes; con el mismo nombre, el CDN seguiría sirviendo lo
  que se quería tapar.
  Un PDF o una presentación se agregan desde la hoja. El modelo es la
  más reciente **por la fecha de su título** (`porEncuestaMasReciente`), y de una
  de «única vez» no se copia la descripción, que cuenta otro evento. Sus instrucciones le dicen que use esta
  herramienta y no `crear_registros`, que tendría que copiar a mano los
  destinatarios y los revisores.

- **Todo cambio del asistente se confirma en una ficha.** La tarjeta
  (`contextoDeEscritura` en `18-asistente.js`, estilos `.asistente-cambio*`)
  lleva el título —el nombre del registro entre comillas, sin su id—, cada dato
  como «Rótulo: **valor**» (`campos`, pares de texto) y los dos botones a la
  derecha, «Cancelar» con borde y «Confirmar» en negro —«Eliminar» en rojo al
  borrar—. Las columnas se dicen en palabras (`ROTULO_DE_COLUMNA_ASISTENTE`) y
  los valores también (`valorLegible`: «Sí», la frecuencia, el tipo de
  pregunta). Toda herramienta nueva que escriba pasa por ahí, con sus `campos`.

- **El sistema viejo de incidentes, difusiones y juntas ya no existe.** Hoy son
  encuestas de firma, así que en diciembre de 2026 se quitaron sus botones
  («Incidentes», «Difusiones», «Stats Difusión»), la hoja de firmar de enterado,
  el módulo `9-estadisticas.js`, la regla `leTocaFirmar` y las firmas pendientes
  del badge, de «Mis Pendientes», de la hoja de una persona y de los resúmenes
  del asistente. **De la tabla `incidents` quedan sus capacitaciones**, que en la
  pantalla son **«Cursos»** (`window.abrirCursos`, `cargarIncidentes`,
  `abrirDetalleCurso`): título, fecha e imágenes, sin firmas; el administrador
  crea (`abrirNuevoCurso`), edita y borra. Si un día se pasan a encuestas, se va
  también eso y la tabla.

  Lo que no se puede quitar con ello: **el visor de imágenes** vive en
  `3-incidentes.js` y lo usan las encuestas; **el bucket `signatures`** guarda
  las firmas de los incidentes migrados; y las funciones de la base
  (`incidentes_sin_firmar`, `get_pending_incidents`) las llama todavía un
  teléfono con el JavaScript viejo. **No es la clasificación «Incidentes» de las
  encuestas**, que sigue viva.

  Al editar un curso, **«Guardar» espera a que lleguen sus imágenes**: guardar
  reescribe la galería entera, y hacerlo antes la dejaría vacía.

- **Las bajas y las fechas se preguntan con un ayudante.**
  `window.empleadoActivo(emp)` acepta tanto `isActive` (cachés del navegador)
  como `is_active` (la base) y ante la duda da por activo;
  `window.esPuestoExentoDeFirmar(puesto)` (`JR. MANAGER`, `SR MANAGER`) dice hoy
  a quién no se le pide elegir jefe; y `window.fechaDeRegistro` arma a mano un
  `'YYYY-MM-DD'`, porque `new Date('2026-01-31')` se lee en UTC y la zona horaria
  lo corre un día hacia atrás.

  Un empleado dado de baja no cuenta **en ningún lado**: ni como pendiente
  suyo ni como encuesta atrasada de su jefe. La baja no cierra la sesión que ya estaba abierta, así
  que las pantallas que deciden sobre el usuario actual miran su ficha en
  `window.todosLosEmpleadosData` y no en `usuarioLogueado`, que no trae el
  campo.
- **La evidencia fotográfica es un tipo de pregunta más.** Al crear la encuesta
  se elige «📷 Evidencia fotográfica» en el desplegable de tipo; el enunciado
  pasa a ser lo que se pide fotografiar («Foto del extintor con su etiqueta
  vigente») y la respuesta es la URL de lo que se subió. Al ser una pregunta y
  no un ajuste de la encuesta, se ordena, se edita y se borra como las demás, y
  **pedir varias evidencias es agregar varias preguntas**.

  ```js
  window.esPreguntaDeFoto(pregunta)   // en 1-config.js
  ```

  No lleva opciones ni respuesta modelo, y por lo mismo no pide motivo. **Y no
  la califica nadie**: es una de las tres que dejan constancia y no puntúan
  —ver justo debajo—. Llevó un tiempo los botones de correcto e incorrecto de
  las de texto, también fuera del modo jefe, y lo que salía de ahí era un
  veredicto sobre una fotografía que además entraba en el promedio de la
  persona.

  **En modo `boss` la evidencia entra y la encuesta se sigue calificando
  sola.** Esa encuesta se guarda ya como `'Revisado'` al enviarla, así que sólo
  admite lo que se puntúa solo —la escala— y lo que no puntúa nada, que queda
  como constancia de lo que el jefe vio sin diluir el resultado. Un texto o
  unas opciones sí quedarían sin calificar y sin nadie que las revisara, y por
  eso siguen fuera: la lista está en `window.TIPOS_EN_MODO_JEFE`. `verificarRestriccionesModo` apaga las
  opciones que no valen en vez de bloquear el desplegable entero —que es lo que
  antes dejaba «Rango Numérico» como única salida— y devuelve a escala
  cualquier pregunta con un tipo que no cuadre, incluida la recién agregada,
  que nace como texto. Al calificar se ve la
  foto y no la URL: editarla desde ahí no tendría sentido —habría que volver a
  tomarla—, así que ni en modo administrador aparece un campo de texto.

  El encogido y el bucket son los de `window.subirFotoEvaluacion(blob,
  prefijo)`, y la URL acaba bajo el id de su pregunta, que es donde va la
  respuesta de cualquier otra. **Esta pregunta es la que sustituyó a la foto
  del área** de las encuestas `evaluates_area`, que era un recuadro aparte y
  obligatorio: ver más abajo.

- **Cuatro tipos dejan constancia y no puntúan, y a nadie le toca revisarlos.**
  La **evidencia fotográfica**, la **firma**, el **registro de asistencia** y el
  **curso previo** no se aciertan ni se fallan: lo que recogen es la constancia
  de algo —esto es lo que había, ésta es mi firma, yo estuve, este curso ya me
  lo dieron—, y sobre eso no hay veredicto que dar.
  No se puede calificar mal una foto del área ni acertar una firma, así que
  pedirle esa decisión a quien revisa era pedirle una que no existe, y lo que
  salía de ahí entraba en el promedio y movía el puntaje de la persona.

  ```js
  window.TIPOS_DE_CONSTANCIA   // ['photo', 'signature', 'attendance', 'course', …]
  window.esPreguntaDeConstancia(pregunta)
  ```

  La regla es una sola y vale para las cuatro:

  - **No se les escribe calificación** —no entran en `grades_json`—, así que
    `calcularScoreRespuesta`, que promedia lo que hay ahí dentro, ni las ve.
  - **Pero cuentan como resueltas** (`autoGradedCount` al enviar), o dejarían un
    pendiente de revisión donde no hay nada que decidir. Una encuesta hecha sólo
    de éstas se guarda ya `'Revisado'`.
  - **La pantalla de calificar las enseña sin botones**: la insignia dice lo
    único que hay que saber —CON EVIDENCIA, FIRMADA, REGISTRADA, CON CURSO, o su
    negativa—
    y nunca «PENDIENTE», que diría que alguien tiene algo que hacer con ellas.
    Su tarjeta se queda además con el **borde neutro**: ese borde sale del color
    de la insignia, y el verde de una asistencia registrada se leía como un
    acierto.

  La asistencia se apuntaba un «correcto» automático al enviarla, y era un 100%
  regalado por haber ido a la junta: en una encuesta que pasa lista y además
  pregunta algo, ese punto diluía lo que sí se calificaba.

  **La contrapartida es que una encuesta hecha sólo de éstas se guarda con
  `grades_json` vacío**, y ahí `calcularScoreRespuesta` devuelve 0, que es lo
  mismo que devuelve al haberlo fallado todo. Lo tapa
  `window.tieneCalificaciones(resp)`, y **toda pantalla que enseñe o compare un
  puntaje tiene que preguntarlo antes** —sin ese freno, una encuesta de
  asistencia se leería como un cero, se pediría repetirla y su clasificación no
  se certificaría nunca—. Lo preguntan ya `puntajeDeRespuesta`,
  `reintentoDeRespuesta`, `estadoCertificacion`, `motivoNoAplicable`, el
  encabezado y la lista de respuestas de una encuesta y el expediente por
  empleado: sin puntaje no hay mínimo que exigir, igual que cuando la encuesta
  lo trae apagado.

  **Y una encuesta hecha sólo de éstas se mide por la entrega: vale 100.** Ahí
  no hay nada que calificar, así que lo único que se le puede pedir a quien la
  recibe es que la entregue, y eso o se hizo o no se hizo: **entregarla vale
  100 y no entregarla vale 0**, sobre el mismo padrón que las demás. Su
  porcentaje acaba siendo su participación, que es exactamente lo que de ella
  se puede decir, y con eso vuelve a entrar en todas las cifras en lugar de
  quedarse fuera.

  ```js
  window.PUNTAJE_POR_ENTREGAR   // 100, en `1-config.js`
  window.puntajeDeRespuesta(resp)   // la puerta por la que entra en todas las pantallas
  ```

  **La puerta es `puntajeDeRespuesta`**, y por eso el resto del código no
  necesita ningún caso aparte: de ella viven el resumen de la empresa
  (`resumenDeEncuestaAdmin`), su gráfica, la tarjeta del panel de quien la
  contesta, el historial de una clasificación, la cifra del encabezado de la
  hoja de una encuesta y el badge de cada respuesta de su lista. Lo que sigue
  valiendo `null` es lo **entregado y todavía sin calificar** de una encuesta
  que sí puntúa: eso no dice nada de quien la contestó y su cero sería el
  atraso del revisor.

  Antes de esto la encuesta de constancia **salía al 0%** —el divisor era el
  padrón y ninguna de sus respuestas sumaba, así que la junta a la que fue toda
  la plantilla se leía como un cero y hundía el promedio de su clasificación y
  el de la empresa—. El paso intermedio fue dejarla **sin cifra**, y tampoco
  servía: una encuesta que se entrega sí dice algo, y sin cifra no entraba en
  ninguna comparación.

  Lo que se queda de aquel paso, y hace falta igual:

  - **El divisor deja fuera lo contestado y sin calificar**
    (`window.baseDeEncuesta`, en `2b-core-dashboard.js`): la base es lo
    calificado **más lo que falta por contestar**, y no el padrón entero. Es la
    misma regla que `baseDeCalificacion` en las estadísticas.
  - **Y la encuesta sigue diciendo si puntúa** (`window.encuestaPuntua`, en
    `1-config.js`), porque es lo que separa «nadie la ha calificado todavía» de
    «aquí no hay nada que calificar»: las dos llegan con `grades_json` vacío y
    valen cosas distintas. Lo dicen **sus preguntas**, que es lo único que lo
    dice de verdad, y se piden **una sola vez por sesión** en una caché, como
    las ventanas de asistencia y los revisores de una clasificación, porque
    quien pregunta lo hace sin poder esperar.

    ```js
    await window.cargarEncuestasQuePuntuan()   // la llena; `true` la rehace
    window.encuestaPuntua(ev)                  // o su id, sin esperar a nadie
    ```

    **Mientras la caché no esté cargada, toda encuesta puntúa**, que es lo de
    antes: sin ella una de constancia se queda sin cifra, que es preferible a
    inventarle un 100 a algo que sí había que calificar. La piden
    `cargarEncuestasAsignadas`, `abrirHistorialEvaluacion` —para toda la hoja,
    no sólo en modo administrador— y `cargarStatsEncuestasGlobales`, y
    `guardarNuevaEvaluacion` la rehace al guardar, que ahí es donde se escriben
    las preguntas y la encuesta puede haber dejado de puntuar o empezado a
    hacerlo. El tipo se decide en el cliente con `esPreguntaDeConstancia` y no
    con un filtro de la consulta: así hay una sola definición de qué deja
    constancia, y una pregunta antigua con el tipo en null —que un `not.in` de
    PostgREST dejaría fuera— cuenta como lo que es, una de texto que sí se
    califica.

  En las estadísticas la regla es la misma y entra por el motor:
  `finalScoreCalculated` vale **100** cuando la respuesta no traía nada que
  calificar **y su encuesta no puntúa**, y **`null`** cuando sí puntúa —ahí es
  que nadie la ha revisado—. Antes valía 0 en los dos casos, y ese cero entraba
  en el promedio de su departamento como si la hubieran fallado entera.

  Con eso **no hacen falta contadores aparte** para el divisor: una constancia
  entregada entra en `countScore` como cualquier otra y no entregarla cuenta
  como el cero que es, así que `baseDeCalificacion` mira `assignedCount` y
  `responses` a secas. El que sí hace falta es **`puntuadas`** —las procesadas
  que traen puntaje—, que es el divisor de «80% Líderes» en vez de
  `procesadasDe`: sin él, una respuesta entregada y sin calificar contaba como
  una encuesta que nunca llegaba al 80%. **Toda caché que quiera dibujarse ahí
  tiene que traerlo.**

  Lo procesado se sigue contando igual, que de eso vive «Avance de revisión»:
  por eso `totalRevisadas` dice cuántas se procesaron —es lo que lee su pie— y
  el divisor de la «Calificación Promedio» del encabezado es `totalPuntuadas`.

  Dos cosas más que hay que mantener:

  - **El radar las deja fuera sola**: `ejesPorPregunta` no dibuja eje de una
    pregunta sin calificaciones. Lo que sí hubo que tocar es
    `cuestionarioDeReferencia`, que deduce la versión del cuestionario del juego
    de preguntas calificadas: contando éstas, la huella del vigente no casaría
    con ninguna respuesta y el radar avisaría siempre de una mezcla de versiones
    que no existe. Por eso la consulta de preguntas de `4b-evaluaciones-stats.js`
    **se trae `question_type`** —la trampa de la columna que no se pide: llega
    `undefined` y se lee como que sí se califica—.
  - **Lo ya guardado se queda como está.** Las respuestas anteriores traen su
    nota de evidencia o su «correcto» de asistencia dentro de `grades_json` y
    ahí siguen contando: `gradesTemp` parte de lo que había, así que volver a
    guardar una no las borra. Lo que cambia es que no se escriben más.

  **Y el rezago no se cierra solo**, que es lo que hay que saber al desplegarlo:
  `review_status` se escribe **al enviar la respuesta** y nada lo recalcula
  después, así que todo lo que se envió antes del cambio sigue en `'Pendiente'`
  —pidiéndole a alguien que califique una fotografía—. Se cierra abriendo cada
  respuesta y pulsando «Guardar Revisión» una vez, o de golpe con
  `sql/cerrar-pendientes-sin-nada-que-calificar.sql`, que pone en `'Revisado'`
  las que no tienen ni una pregunta por calificar. Ese script **no toca
  `'Mal Revisada'`** —es el veredicto de alguien que miró la respuesta— ni
  `grades_json`, que reescribir puntajes pasados podría tumbar una certificación
  ya dada.
- **La firma es un tipo de pregunta más, y no puntúa.** Recoge **la firma de
  quien contesta** trazada con el dedo, que es el mismo gesto con el que se firma
  de enterado una difusión de incidentes desde siempre; lo que cambia es que
  aquí va dentro de una encuesta, así que se ordena, se edita y se borra como
  cualquier otra pregunta. El enunciado dice de qué se deja constancia
  —«Recibí la capacitación y entendí las reglas»— y debajo sale el renglón donde
  se firma.

  ```js
  window.TIPO_PREGUNTA_FIRMA        // 'signature'
  window.esPreguntaDeFirma(pregunta)
  window.ANCHO_LIENZO_FIRMA  window.ALTO_LIENZO_FIRMA  window.MAX_BYTES_FIRMA
  window.TEXTO_PEDIR_FIRMA          // «No es necesario que utilices tu firma oficial»

  window.trazosDeFirma              // { idPregunta: true } mientras la hoja está abierta
  window.montarFirmasDePreguntas()  // engancha los lienzos ya insertados
  window.marcarFirmaHecha(qid)  window.limpiarFirmaPregunta(qid)
  ```

  **No es la firma oficial de nadie, y el recuadro lo dice con esas palabras.**
  Una rúbrica hecha con el dedo sobre un cristal no se parece a la del documento
  de identidad y no vale como tal; con que se lea y se reconozca quién firmó
  basta para dejar constancia de quién estuvo. El pie del lienzo pone **«No es
  necesario que utilices tu firma oficial»**, que es lo único que hay que
  quitarle de la cabeza a quien va a firmar —quien intenta reproducir la suya
  con el dedo se atasca ahí—.

  Decía «Escribe tu primer nombre con el dedo», que es una instrucción donde
  hacía falta un permiso: mandaba qué escribir sin decir por qué, y con el dedo
  ya encima del cristal eso se lee tarde. Que un nombre a mano se reconoce mejor
  que un garabato sigue siendo verdad y se sigue contando **a quien crea la
  encuesta**, en el `detalle` del tipo de pregunta y en la ayuda de la hoja de
  calificar; lo que cambió es lo que se le dice a quien firma. El texto vive en
  un solo sitio (`TEXTO_PEDIR_FIRMA`) y lo leen los dos extremos: el pie al
  dibujarse y `limpiarFirmaPregunta` al devolverlo tras «Borrar» —firmada, ese
  renglón dice «Firmado»—.

  Cabe en **dos renglones** a 375px sin echar fuera al botón «Borrar»
  (`.firma-ayuda` lleva `min-width: 0`, y el pie es un flex con `gap`), así que
  la tarjeta de la pregunta mide lo mismo que antes.

  **Y no cuenta para la calificación**: es una de las tres que dejan constancia
  y no puntúan —la regla entera está arriba, con la evidencia—. No se le escribe
  nota, así que `calcularScoreRespuesta` ni la ve, pero cuenta como resuelta
  (`autoGradedCount++`) para no dejar un pendiente de revisión donde no hay nada
  que decidir.

  Por eso **sí entra en `TIPOS_EN_MODO_JEFE`**: esa encuesta se guarda ya
  calificada y sólo admite lo que se puntúa solo o no puntúa nada.

  Una encuesta hecha **sólo de firmas** se guarda entonces `'Revisado'` con
  `grades_json` vacío, que es el caso general de las tres: lo tapa
  `tieneCalificaciones` en todas las pantallas que enseñan o comparan un
  puntaje.

  Seis cosas que hay que mantener:

  - **La firma se sube al enviar, no al trazarla**, y por el mismo camino que la
    evidencia: se comprime con `comprimirDibujo` —el único motor de compresión
    de la aplicación, que además pone el blanco debajo porque el lienzo va
    transparente y en JPEG eso sale negro— y se sube con `subirFotoEvaluacion`
    al bucket `fotos-evaluaciones`. **No hay ningún script nuevo que correr**:
    es una imagen más, y pesa menos de 3 KB. Se sube **después** de validar
    toda la encuesta, o cada arrepentimiento dejaría un archivo huérfano.
  - **El lienzo mide siempre 600×240 por dentro y la hoja de estilos lo
    estira.** Así lo dibujado no depende del ancho de la pantalla ni se pierde
    al girar el teléfono, y las coordenadas del dedo se llevan a esas unidades
    con una regla de tres contra el recuadro medido: sin ella la firma sale
    desplazada en cuanto la pantalla no mide 600px.
  - **Y la caja es una sola, la del lienzo.** Fue un recuadro punteado con su
    relleno alrededor de otro recuadro —el del lienzo— dentro de la tarjeta
    blanca de la pregunta: tres marcos anidados encima del control que más
    sitio necesita, porque se escribe con el dedo y no se teclea. El punteado
    se lo quedó `.firma-lienzo`, que es donde dice lo que tenía que decir
    —«escribe aquí»—, y `.firma-pregunta` se queda sin caja: en un iPhone de
    375 el renglón para firmar pasa de 255×103 a **277×112**, un 18% más de
    superficie. El envoltorio no se puede quitar aunque ya no se vea: de él
    cuelga `esta-firmada`, que es lo que ponen y quitan `marcarFirmaHecha` y
    `limpiarFirmaPregunta`, y lo que agrupa el lienzo con su pie.

    **Firmada se dice en el borde del lienzo**, que pasa de punteado a línea
    continua morada, y **el fondo se queda blanco**: teñirlo de morado
    ensuciaría el nombre que se acaba de escribir encima, que es lo que hay que
    ver. El renglón de ayuda lo acompaña diciendo «Firmado».
  - **`touch-action: none` y `preventDefault` van juntos.** Sin ellos el dedo
    desplaza la hoja en lugar de dibujar y el trazo no llega a empezar; los
    oyentes de toque son no pasivos por lo mismo que el gesto de las hojas.
  - **Si hay trazo lo dice `trazosDeFirma`, no el dibujo.** El lienzo tiene
    píxeles igual cuando está vacío, así que no se le puede preguntar. De ahí
    sale «falta contestar» al enviar: una encuesta se entrega entera, y una
    firma sin trazar es una pregunta sin contestar.
  - **Los lienzos se enganchan después de insertar las tarjetas**
    (`montarFirmasDePreguntas`, al final del dibujo de las preguntas): el
    marcado entra de una vez con `insertAdjacentHTML` y un `onclick` no sirve
    para dibujar. El «soltar» del ratón es **uno solo para toda la aplicación**,
    o cada encuesta que se abriera dejaría los suyos muertos detrás.
  - **Al calificar se mira y ya**: la insignia dice **FIRMADA** o **SIN
    FIRMAR** —«PENDIENTE» diría que alguien tiene que hacer algo con ella— y no
    lleva los botones de correcto e incorrecto que llevan las de texto, como
    ninguna de las tres que dejan constancia. Ni en modo administrador se ofrece
    un campo para editarla: lo que se corregiría es quién firmó, y eso se arregla
    borrando la respuesta.

  Es un tipo nuevo, así que **cae de lleno en la trampa del teléfono con el
  JavaScript viejo** (la primera de esta lista): ese código no conoce
  `signature`, no entra en ninguna rama del `if` que dibuja los controles y
  enseña el enunciado con nada debajo. Por eso la versión se sube en el mismo
  cambio.

- **El registro de asistencia no se contesta: se confirma.** Es para pasar
  lista de una junta o una capacitación. La encuesta se dirige a quien tenía
  que ir, el enunciado dice a qué —«Capacitación de seguridad del 4 de
  septiembre»— y quien la recibe sólo marca «Sí, asistí». **Quien no asistió no
  la contesta**, y le sigue saliendo como pendiente: no hay opción de «no fui»
  porque la ausencia ya se ve sola en la lista de quién falta.

  ```js
  window.TIPO_PREGUNTA_ASISTENCIA         // 'attendance'
  window.esPreguntaDeAsistencia(pregunta)
  window.TEXTO_ASISTENCIA                 // 'Asistí', lo que se guarda
  ```

  **Se da por resuelta al enviarla y no la califica nadie**: `enviarRespuestasEval`
  suma a `autoGradedCount` sin escribirle nota, así que una encuesta que sólo
  pasa lista se guarda ya `'Revisado'` con `grades_json` vacío. Es la tercera de
  las que dejan constancia y no puntúan —la regla entera está arriba, con la
  evidencia—.

  Se escribió un tiempo su propio `grades_json` —`status: 'correct'`, con `auto:
  true`—, y era un **100% regalado por haber ido**: en una encuesta que pasa
  lista y además pregunta algo, ese punto diluía lo que sí se calificaba. Existía
  por una razón que ya no vale: sin nota, `calcularScoreRespuesta` da 0 sobre
  cero preguntas y la clasificación no se certificaría nunca. Eso lo tapa hoy
  `tieneCalificaciones` en `estadoCertificacion` y en `motivoNoAplicable` —sin
  puntaje no hay mínimo que exigir—, que es lo que lo resuelve sin inventar una
  nota.

  Sigue **sin entrar en `TIPOS_EN_MODO_JEFE`**, aunque ahora tampoco puntúe y ya
  no sea por el 100 regalado: ahí quien contesta es el jefe, y pasarse lista a sí
  mismo sobre el colaborador al que evalúa no significa nada. Se pasa lista desde
  la encuesta que se dirige a quien tenía que ir.

  No lleva opciones, ni respuesta modelo, ni motivo, y **`guardarNuevaEvaluacion`
  le vacía `correct_answer_text` a propósito**: el campo de «Respuesta Modelo»
  sigue en el marcado aunque esté escondido, así que sin vaciarlo se guardaría
  lo que hubiera quedado escrito antes de cambiar el tipo.

  Al calificar se enseña «🙋 Asistencia registrada · 4 de septiembre de 2026» y
  la insignia dice **REGISTRADA** o **SIN REGISTRAR**, no «CORRECTO»: ahí no se
  acertó nada. **Ni en modo administrador aparece un campo para editarla** —lo
  que se corregiría sería que alguien fue o no fue, y eso se resuelve borrando
  la respuesta—; el valor sobrevive porque `guardarCalificacionAdmin` parte de
  una copia de `answers_json`. La fecha sale de `submitted_at`, así que la
  pregunta no guarda ninguna hora suya.

  **Una asistencia lleva la fecha y la hora del evento, y sólo se registra en
  su hora.** Pasar lista sin hora no sirve de mucho: quien no fue se registra al
  día siguiente. Con fecha, el pendiente **no aparece antes del evento** —no ha
  pasado todavía nada que confirmar— y hay
  `window.MINUTOS_PARA_REGISTRAR_ASISTENCIA` (60) para hacerlo; pasados, ya no
  se puede y **no haberla contestado es la inasistencia**, que es como esta
  aplicación cuenta a quien falta desde siempre.

  ```js
  window.PLAZA_FECHA_EVENTO              // 0: la primera posición de `options`
  window.fechaDelEvento(pregunta)        // Date, o null
  window.ventanaDeLaPregunta(pregunta)   // { inicio, fin }
  window.estadoDeAsistencia(pregunta, ahora)  // 'sin-fecha' | 'antes' | 'abierta' | 'cerrada'
  window.avisoDeAsistencia(pregunta)     // lo que se le dice a quien la mira
  ```

  Viaja en la **primera posición de `options`**, que para este tipo no guardaba
  nada, así que no hay columna nueva ni script que correr: es la misma idea que
  la guía de una escala en la cuarta. Se guarda en **ISO** y no como la hora
  local que da el `datetime-local`, para que el teléfono de quien la conteste
  lea el mismo instante aunque esté en otro huso; `window.valorLocalDeFecha`
  hace el camino de vuelta para el campo, porque `toISOString()` ahí enseñaría
  UTC.

  **La fecha es opcional**: sin ella la pregunta se comporta como antes
  —siempre registrable—, que es lo que deja en pie a las que ya estaban
  creadas.

  **El pendiente es de la encuesta, pero la hora es de la pregunta**, y las
  pantallas que deciden el pendiente —`esEvaluacionPendiente` y el badge del
  panel— parten de `evaluations` y no traen las preguntas. Por eso las ventanas
  se piden **una sola vez por sesión** y se guardan en una caché, como las
  clasificaciones que se certifican, y quien pregunta lo hace sin poder
  esperar:

  ```js
  await window.cargarVentanasDeAsistencia()      // la llena; `true` la rehace
  window.ventanaDeAsistencia(evaluationId)
  window.asistenciaFueraDeHora(evaluationId, ahora)
  ```

  La consulta trae **sólo** las preguntas de asistencia, que son pocas. La
  piden `cargarVistaPendientes` y `calcularPendientesBatch` antes de decidir
  nada, y `guardarNuevaEvaluacion` la rehace al guardar —ahí es donde se
  escriben las preguntas, así que puede haber una asistencia nueva o con la
  hora movida—. **Mientras la caché no esté cargada no hay ventana y todo se
  comporta como antes**: es preferible enseñar un pendiente de más que
  esconderle a la plantilla entera los suyos porque una consulta no respondió.

  Si una encuesta tuviera varias asistencias con fechas distintas —no es para
  lo que está pensada: una encuesta de asistencia es de un evento— la ventana
  de la encuesta va de la primera a la última, para que ninguna se quede sin
  poder registrarse. **Cada pregunta sigue exigiendo la suya al contestarla**,
  que es donde se decide de verdad.

  **Fuera de plazo la casilla se enseña igual, apagada y diciendo por qué**
  (`.asistencia-registro.esta-cerrado`). Esconderla dejaría el enunciado con
  nada debajo, que es exactamente lo que no se distingue de un teléfono con el
  JavaScript viejo.

  Y **el envío lo vuelve a comprobar**, no sólo el formulario: la hoja pudo
  quedarse abierta desde antes del evento, o pasarse la hora con ella abierta, y
  el reloj corre igual. Ese aviso va **antes** que el de lo que falta y por
  separado: no es un descuido de quien la llena, así que decirle «falta
  contestar» sería mentirle.

  Lo que **no** mira la ventana es el calendario: una encuesta programada a una
  persona concreta en `scheduled_evaluations` sigue apareciendo en su día. Es la
  misma excepción que ya tenía con `active`, y por lo mismo — esa programación
  es una asignación explícita.

  **El enunciado de cada tipo lo dice el catálogo** (`enunciado` en
  `TIPOS_DE_PREGUNTA`, leído con `window.enunciadoDeTipo`): casi todos piden
  «Escribe la pregunta», pero una asistencia pide «A qué se asistió…» y una
  evidencia «Qué hay que fotografiar…», que no son preguntas. Se repone en
  `toggleTipoPregunta` y no sólo al montar la tarjeta, que es donde estaba
  antes: al cambiar de tipo, el campo seguía pidiendo una pregunta donde ya no
  se preguntaba nada.

  Es un tipo nuevo, así que **cae de lleno en la trampa del teléfono con el
  JavaScript viejo** (la primera de esta lista): ese código no conoce
  `attendance`, no entra en ninguna rama del `if` que dibuja los controles y
  enseña el enunciado con nada debajo. Por eso la versión se sube en el mismo
  cambio.

  **Y la hoja de la encuesta dice cuántos de cuántos fueron.** «Asistí» se
  guarda una vez por persona, así que la lista de asistencia no está en ninguna
  tabla: hay que armarla cruzando quién registró contra a quién iba dirigida la
  encuesta. Sin eso, saber cómo salió la junta era abrir la lista de respuestas
  y contarlas a mano contra un padrón que no se enseñaba en ningún sitio.

  ```js
  window.padronDeLaEncuesta(ev)                 // a quién le toca, sólo activos
  window.pasoDeLista(ev, pregunta, respuestas)  // { presentes, ausentes, ajenos, cuantos, total, proporcion }
  window.bloqueDePaseDeLista(ev, preguntas, respuestas, verNombres)
  window.listaDePaseDeLista(rotulo, gente, clase)
  ```

  El denominador sale de **`leTocaEstaEncuesta`**, la misma regla que decide a
  quién le toca, y no de otra copia: así el «de 25» no puede discrepar de lo que
  cada quien ve en su panel. `padronDeLaEncuesta` saca de una pasada quiénes
  tienen equipo en vez de preguntárselo a `tieneEquipoDirecto` por cada persona,
  que recorre la plantilla entera y dejaría el padrón en un recorrido al
  cuadrado.

  Cuatro reglas que lo sostienen:

  - **Cuenta sólo la vuelta en curso** (`respuestasTrasRelanzar`). Una encuesta
    que se relanzó en su día nombra otro evento, así que los registros de la
    vuelta anterior son de otra junta. Ya no se relanza ninguna —se copian, más
    abajo—, pero las que lo llevan puesto se siguen respetando.
  - **Cuenta gente, no respuestas**: quien contestó dos veces asistió una.
  - **Quien registró y hoy ya no está en el padrón sigue contando como
    presente** —se dio de baja, o le quitaron la encuesta después del evento—:
    fue, y borrarlo del acta sería falsearla. Por eso el total puede superar al
    padrón de hoy, y esa gente va aparte en `ajenos`.
  - **Antes del evento no se dice «0 de 25»**, que se leería como que no fue
    nadie: se dice que todavía no hay registros. El resto de estados los nombra
    `estadoDeAsistencia`, pero el texto se escribe aquí y no con
    `avisoDeAsistencia`, que está en segunda persona —«Tienes hasta las…»— y
    aquí se habla del evento, no de lo que le toca a nadie.

  **La cifra la ve cualquiera; los nombres, sólo quien la imparte.** Cuánta
  gente fue a la junta no es de nadie en particular, pero la lista de quién
  faltó es el acta: va para el administrador y para quien revisa la encuesta,
  los mismos que pueden corregir a quién va dirigida
  (`puedeEditarDestinatarios`). Y se cuenta sobre **todas** las respuestas y no
  sobre las filtradas por a quién le toca calificar cada una: un pase de lista a
  medias no es un pase de lista.

  El padrón necesita `todosLosEmpleadosData`, y a esta hoja se llega también
  desde el inicio con la plantilla sin cargar: se pide **sólo si la encuesta
  tiene alguna pregunta de asistencia**, para no cobrarle la consulta a quien
  abre una que no pasa lista. Si aun así no hay plantilla, el recuadro no se
  dibuja: un «0 de 0» diría que no fue nadie.

  **Y sin las columnas de destinatarios, `padronDeLaEncuesta` no da padrón.**
  `leTocaEstaEncuesta` lee una columna `undefined` como «no acota nada», que es
  lo correcto para decidir un pendiente —de más antes que de menos—, pero un
  denominador es otra cosa: diría «4 de 455» de una encuesta dirigida a doce
  personas, y eso se lee y se cree. La consulta ya las trae; la guarda está para
  que ningún número salga mal si mañana llega por otra puerta.

  La barra va **de un solo color**: la aplicación no fija ningún mínimo de
  asistencia, así que pintar de rojo un 60% sería inventarse un umbral que nadie
  definió. Las clases (`.pase-tarjeta`, `.pase-cifra`, `.pase-plegable`…) están
  en `estilos.css`, y el `<summary>` de cada lista es un flex con `gap`: el
  rótulo y su contador van envueltos en un solo `<span>` o el «(10)» se separa
  del texto, que es la trampa de `.hoja-plegable-resumen` de siempre.

  **Lo apuntado a mano tampoco lleva nota.** `apuntarAsistencia` escribía el
  mismo «correcto» automático que escribía el envío, y quitarlo sólo de un lado
  habría dejado la misma asistencia valiendo 100% o nada según por qué puerta se
  registró. Al insertar una respuesta nueva va con `grades_json` vacío y ya
  `'Revisado'` —no hay nada que revisar—, y al apuntar sobre una que ya existe
  **no se toca `grades_json`**: la encuesta puede llevar preguntas que sí se
  califican y ésas se quedan como estaban.

  **Y quien la imparte pasa lista a mano.** La casilla que enseña la encuesta es
  de quien asiste y sólo vale dentro de su hora: pasado el plazo, un registro
  que faltó ya no lo arregla nadie, y quien fue sin tener la encuesta asignada
  nunca tuvo dónde apuntarse. El botón «Pasar lista» del recuadro abre
  `#modal-pase-lista`, donde cada persona es una fila que se marca y se
  desmarca.

  ```js
  window.paseDeLista               // { ev, preguntas, respuestas, verNombres, pregunta, huboCambios }
  window.abrirPaseDeLista(idPregunta)
  window.pintarHojaPaseDeLista()
  window.alternarAsistencia(idEmpleado)
  window.apuntarAsistencia(q, emp, respuestaExistente)
  window.borrarAsistencia(q, respuestas)
  ```

  **El plazo no se comprueba aquí, y es a propósito**: existe para que nadie se
  registre solo al día siguiente, no para atarle las manos a quien pasa lista.
  Justo después de cerrarse es cuando hay que corregir el registro.

  Marcar y desmarcar es escribir y borrar la respuesta de esa persona, que es
  donde vive «Asistí»: no hay otra tabla que diga quién fue. Cuatro cosas que
  hay que mantener:

  - **Sólo se toca la llave de esta pregunta.** Una encuesta puede llevar más, y
    borrar la fila entera se llevaría por delante lo que esa persona contestó.
    La fila se borra únicamente cuando lo de asistencia era lo único que tenía,
    y eso se decide mirando si queda alguna llave numérica en `answers_json`:
    las reservadas —`__comentarios`, `__foto_area`— no cuentan como algo
    contestado.
  - **La hora del registro es la del evento, no la de ahora**
    (`fechaDelEvento`): es cuando esa persona asistió, y es lo que deja la
    respuesta en el periodo que le toca. Sin fecha en la pregunta no hay otra
    que el momento en que se apunta.
  - **Las cuatro escrituras cuentan las filas del `.select()`.** Aquí escribe
    alguien que no es administrador y una política de RLS que lo rechace no da
    error, sólo afecta a cero filas; y las políticas van por operación, así que
    una tabla puede dejar actualizar y no borrar.
  - **El estado se corrige en memoria y no se vuelve a consultar**: la tarjeta y
    la hoja dibujan lo mismo desde `window.paseDeLista`. Al cerrar la hoja, si
    hubo cambios, se rehace la hoja de la encuesta entera —la lista de
    «Respuestas (N)» y el último resultado hablan de otra cosa ahora— y se tira
    la caché del panel con `invalidarCacheDashboard`, porque una asistencia
    recién apuntada cierra el pendiente de esa persona.

  **La lista y la asistencia son dos cosas, y se tocan por separado.** Estar en
  la lista es que la encuesta va dirigida a esa persona; haber asistido es otra
  cosa, y por eso se agrega a quien tenía que ir **haya ido o no**. En la
  sección «A quién va dirigida», la fila marca la asistencia y la «×» del final
  saca a esa persona de los destinatarios; en «Otras personas» la fila hace una
  sola cosa, agregar, y su círculo lleva un «+» en vez del hueco de la palomita.

  ```js
  window.agregarAlPadron(idEmpleado)
  window.quitarDelPadron(idEmpleado)
  window.guardarPadron(lista, agregado)   // la escritura de las dos
  window.destinatariosConcretos(ev)       // en 1-config.js: los ids, o null
  window.conApunteDeAsignacion(ev, empleadoId, revisorId)
  ```

  Agregar y quitar es escribir `evaluations.target_employees`, la misma columna
  de «Editar a quién va dirigida»: son dos puertas al mismo dato, y por eso
  **quien agrega se queda con la revisión de esa persona** —`conApunteDeAsignacion`
  aplica las tres reglas de `apuntarQuienAsigno`: no se pisa un apunte anterior,
  nadie se asigna a sí mismo y sólo se queda con él quien sea revisor— y por eso
  el mapa se poda con `asignacionesVigentes`, igual que al guardar la hoja.

  Tres cosas que hay que mantener:

  - **Una encuesta dirigida por puesto o departamento se avisa antes de
    congelarla.** `target_employees` con nombres **manda sobre todo lo demás**,
    así que agregar a una persona concreta a una encuesta de «todo PRODUCCION»
    la convertiría en una lista fija y en silencio: quien cambiara de puesto
    dejaría de tenerla. Se pregunta, diciendo en cuántas personas queda, y sólo
    se escribe si se acepta —es la misma trampa que congelar los revisores
    heredados al guardar—. La «×» de quitar, por lo mismo, **sólo sale cuando la
    encuesta va dirigida por nombre**: si va por puesto, no hay lista de la que
    quitar a nadie.
  - **No se quita al último.** Dejar `target_employees` vacío no acota nada, y
    entonces la encuesta le tocaría a todo el mundo, que es lo contrario de lo
    que pide quien quita a una persona.
  - **La fila lleva dos botones hermanos, no uno dentro de otro** —eso no vale
    en HTML—: `.pase-fila` es el contenedor, `.pase-fila-principal` el blanco
    grande del dedo y `.pase-quitar` la «×».

  Quitar de la lista a alguien que sí asistió **no le borra la asistencia**:
  pasa a ser un `ajeno` de `pasoDeLista` y se sigue contando como presente. Fue,
  y el acta no cambia porque se corrija a quién iba dirigida la encuesta.

  Y **desmarcar la asistencia sigue haciendo dos cosas según quién sea**: a un
  destinatario lo pasa a «Faltaron» —la encuesta le sigue tocando—, y a alguien
  de fuera lo quita de la lista del todo, que es como se elimina a un asistente
  apuntado por error.

  El buscador vive **fuera** del cuerpo que se repinta, como el de la pantalla
  de certificación y por lo mismo: dentro, cada letra se llevaría el foco por
  delante. Y la fila entera es el blanco del dedo —una casilla de 20px no se
  acierta—, con el círculo de la marca a la derecha: lo que distingue a quien
  asistió no puede ser sólo el color del renglón.

- **Una encuesta puede exigir un curso antes de contestarla.** Un examen del
  dojo de mantenimiento hecho por quien no ha ido al dojo no mide lo que esa
  persona sabe: mide que nadie se lo enseñó. El tipo de pregunta **«🎓 Curso
  previo requerido»** lo comprueba antes de empezar y **frena la encuesta** si
  la respuesta es que no.

  El enunciado es **el nombre del curso** —«Dojo de mantenimiento»— y no una
  pregunta; la pregunta la arma la aplicación alrededor: «Esta encuesta
  requiere que hayas tomado el curso de «…». ¿Ya se te impartió?». Debajo van
  dos filas, «Sí, ya lo tomé» y «Todavía no».

  - **Sí** → salen dos campos, **quién lo impartió y cuándo**, y la encuesta
    sigue como cualquier otra.
  - **No** → sale el aviso de **«Tu jefe inmediato te programará el curso»**,
    el resto de las preguntas se apaga, el botón de enviar deja de poder
    pulsarse y **el pendiente pasa a su jefe** (justo aquí debajo).

  ```js
  window.TIPO_PREGUNTA_CURSO      // 'course'
  window.TIPOS_DE_CURSO_PREVIO    // ['course', 'prerequisite']: el de hoy y el que no cupo
  window.TEXTO_SIN_CURSO          // «Tu jefe inmediato te programará el curso»
  window.esPreguntaDeCursoPrevio(pregunta)
  window.cursoDeLaPregunta(pregunta)      // el nombre, o «el curso requerido»
  window.enunciadoDePregunta(pregunta)    // lo que se lee encima de los controles
  window.constanciaDeCurso(valor)         // { tomado, instructor, fecha }, o null
  window.textoDeCursoTomado(valor)        // «Lo impartió Juan Pérez · 04/09/2026»

  window.pintarCursoPrevio(radio)   // el sí y el no
  window.cursosQueFaltan()          // los que se dijeron no tomados
  window.aplicarFrenoDeCurso()      // apaga el examen y el botón
  ```

  **Es la cuarta que deja constancia y no puntúa** —la regla entera está más
  arriba, con la evidencia—: haber tomado el curso no se acierta ni se falla,
  así que no se le escribe nota, cuenta como resuelta (`autoGradedCount`) y la
  pantalla de calificar la enseña sin botones, con la insignia **CON CURSO** o
  **SIN CURSO** y nunca «PENDIENTE».

  **Lo que se guarda no es un «sí»: es la constancia.** «Sí» a secas no lo dice
  nadie después —ni quién lo impartió ni cuándo—, así que sin instructor y sin
  fecha `constanciaDeCurso` devuelve null, la pregunta cuenta como sin contestar
  y el envío la reclama. Va bajo la llave de su pregunta en `answers_json`, como
  objeto: `{ tomado: true, instructor, fecha }`. **No hay columna nueva ni
  script que correr** —`question_type` es texto libre—; lo único que hay que
  tocar a mano es `sql/cerrar-pendientes-sin-nada-que-calificar.sql`, que nombra
  los tipos de constancia uno a uno.

  **Un «no» no llega nunca a `answers_json`**, y por eso la lectura es siempre
  la constancia de quien sí lo tomó: esa encuesta no se puede enviar. Lo que sí
  se guarda es el «no» mismo, en `cursos_previos`, y eso es lo que le pasa el
  pendiente a su jefe —se cuenta justo debajo—.

  Siete cosas que hay que mantener:

  - **El enunciado se escribe en un solo sitio.** Toda pantalla que ponga un
    enunciado pasa por `enunciadoDePregunta` —la de contestar, la de calificar
    y las dos listas de lo que falta al enviar—, o la misma pregunta se leería
    de dos maneras: el nombre del curso pelado en una y la pregunta armada en
    la otra. Para los demás tipos devuelve `question_text` y no cambia nada.
  - **El botón no es el guardia.** `enviarRespuestasEval` vuelve a mirar los
    radios antes de mandar nada, igual que con el plazo de una asistencia y por
    lo mismo: un `disabled` se quita desde la consola y la hoja pudo quedarse
    abierta desde antes de elegir.
  - **Y ese freno va el primero de todos**, antes que el de la asistencia y que
    el de «falta contestar»: lo que se conteste debajo no mide lo que esa
    persona sabe, así que reclamarle además lo que falta sería pedirle que
    termine algo que no debería haber empezado.
  - **La pregunta del curso no se apaga con las demás.** El freno es
    `#dynamic-questions-root.sin-curso .pregunta-card:not(.pregunta-curso)`, y
    esa clase se la pone su propia tarjeta: apagándola también, quien tocó «no»
    por error no tendría desde dónde desdecirse.
  - **Los dos campos y el aviso se dibujan siempre y se esconden con
    `hidden`.** Meterlos al elegir dejaría el enunciado con nada debajo mientras
    no se toca nada, que es exactamente lo que no se distingue de un teléfono
    con el JavaScript viejo. Llevan su propia regla `[hidden] { display: none }`
    porque tienen `display` de autor: es la trampa de `.tipos-pregunta`.
  - **El botón de enviar lleva su color en el atributo `style`**, así que
    apagarlo desde la hoja necesita `!important` (`#btn-enviar-respuestas:disabled`):
    una regla de la hoja no le gana a uno escrito en el marcado.
  - **Queda fuera de `TIPOS_EN_MODO_JEFE`**, como la asistencia y por lo mismo:
    ahí quien contesta es el jefe sobre cada colaborador, y «¿ya se te
    impartió?» no tiene a quién preguntarle —ni al jefe, que la contesta de
    otros, ni al evaluado, que no la contesta—.

  Ni en modo administrador aparece un campo para editar la constancia: lo que
  se corregiría es si esa persona tomó el curso, y eso se arregla borrando la
  respuesta. El valor sobrevive porque `guardarCalificacionAdmin` parte de una
  copia de `answers_json`.

  **El valor del tipo va corto, y `'prerequisite'` se sigue leyendo.** Se llamó
  así —doce letras— y se acortó investigando una pregunta que desaparecía al
  guardarla: parecía que no le cabía a la columna, porque el tipo más largo que
  existía es `'attendance'`, de diez. **Era falso, y queda escrito para que
  nadie vuelva a creerlo**: lo que pasaba es que el enunciado se había dejado en
  blanco y el guardado descartaba toda pregunta sin texto —de ahí la regla del
  título por defecto, justo aquí debajo—. `'course'` se queda porque con seis
  letras esa duda no se puede volver a plantear, y `'prerequisite'` se sigue
  leyendo (`TIPOS_DE_CURSO_PREVIO`) por si alguna fila llegó a guardarse con él:
  cuesta una línea y evita que esa pregunta se quede sin dibujar y, peor,
  puntuando. La hoja de edición no lo ofrece —su `<select>` sólo tiene el de
  hoy—.

  **Y un curso sin nombre se llama como su encuesta.** El curso se llama casi
  siempre igual que la encuesta que lo examina —«Dojo de mantenimiento»—, así
  que escribirlo dos veces es trabajo de más; y dejarlo en blanco **no puede
  significar «aquí no hay pregunta»**, que es lo que hacía el `if (!txt) return`
  de `preguntasDeLaHoja`: la tarjeta estaba puesta en la hoja y se perdía al
  guardar sin decir nada. Los demás tipos siguen igual —sin enunciado no hay
  pregunta que hacer—; sólo el curso cae al título.

  El campo lo dice antes de guardar: su marcador de posición enseña el título
  que hay escrito en ese momento (`window.placeholderDeEnunciado`), y
  `window.pintarPlaceholdersDeCurso` lo repinta con cada letra del título desde
  el mismo oyente que rehace los renglones de resumen —si no, se quedaría
  diciendo el de cuando se montó la tarjeta—.

  **Y decir que no abre una hoja, no un renglón.** Contestar «Todavía no» es
  salirse de la encuesta, y eso no se dice en un aviso que hay que ir a leer: se
  dice delante, con la hoja de siempre (`#modal-sin-curso`), cuya acción
  principal **cierra la encuesta**.

  ```js
  window.montarHojaSinCurso()   window.abrirHojaSinCurso(curso)
  window.cerrarHojaSinCurso()   window.confirmarSinCurso()
  window.salirDeLaEncuesta()    // la cruz que toque: la encuesta, o la previa
  window.enVistaPreviaDeEncuesta
  ```

  Cuatro cosas que hay que mantener:

  - **Se monta la primera vez que se pide**, como la hoja de la contraseña de
    administrador: quien nunca conteste una encuesta con curso previo no carga
    con ella.
  - **Va por encima de la de responder** —que está en 999999— y no la esconde.
    Son dos hojas apiladas, que es lo que esta aplicación evita en general;
    aquí dura lo que un toque y lo que hay debajo es justo la encuesta de la que
    se está hablando, así que esconderla sería quitar el contexto.
  - **Cerrarla no desdice el «no».** Lo que esa persona contestó es un hecho y
    no un estado de la pantalla: al volver se quedan el aviso de la tarjeta y el
    botón de enviar apagado, que es lo mismo que decía la hoja. Para cambiar de
    respuesta está «Sí, ya lo tomé», que es explícito. Y como la hoja no se
    puede reabrir desde un radio que ya está marcado, **la salida se queda a la
    vista en el aviso** (`.curso-aviso-salir`).
  - **Se sale por la puerta que toque.** `salirDeLaEncuesta` mira
    `enVistaPreviaDeEncuesta`: desde la previa se vuelve a la hoja de edición
    con `cerrarVistaPrevia`, y desde una encuesta de verdad con
    `cancelarRespuesta('main')`. Con una sola de las dos, la previa devolvería
    al panel y se perdería lo que hubiera escrito en la hoja.

  Es un tipo nuevo, así que **cae de lleno en la trampa del teléfono con el
  JavaScript viejo** (la primera de esta lista): ese código no conoce `course`,
  no entra en ninguna rama del `if` que dibuja los controles y
  enseña el nombre del curso con nada debajo —y sin el enunciado armado, que
  tampoco conoce—. Por eso la versión se sube en el mismo cambio.

- **Quien no ha tomado el curso no carga con el pendiente: se le pasa a su
  jefe.** Contestar «Todavía no» dejaba la encuesta en rojo en el panel de una
  persona que no podía hacer nada con ella —no depende de ella que le impartan
  el curso—, y nadie más se enteraba. Hoy ese «no» se guarda y **el pendiente
  cambia de dueño**:

  1. **Dice que no** → se guarda al momento (`registrarSinCurso`, desde
     `pintarCursoPrevio`) y la hoja de «Te falta el curso» dice a quién le llegó:
     «Tu jefe inmediato, Fulano, ya lo tiene en sus pendientes». A él la
     encuesta deja de salirle como pendiente; en su tarjeta del inicio y en su
     lista sale con el neutro, «Esperando curso · lo programa tu jefe».
  2. **Su jefe** ve en «Mis Pendientes» una tarjeta **«Programar curso: ‹curso›»
     por encuesta**, con la gente de su equipo directo que espera. La hoja
     `#modal-programar-curso` **sólo le pregunta a quién ya tiene programado y
     para qué día**: se marca a unos cuantos —lo normal es mandarlos en grupos
     de pocos y en días distintos, así que los que no se marquen siguen
     esperando y la tarjeta se queda mientras quede alguno— y se pone la fecha.
     **Sin hora y sin instructor**: los pedía y nadie los llenaba, y lo único
     que hace falta saber es qué día vuelve la encuesta. Se guarda **a la
     medianoche local de ese día** (`fechaDeRegistro`), así que desde que
     empieza ese día la encuesta le sale. Hoy o una fecha pasada valen: es un
     curso que ya se dio y la encuesta sale ya.

     El campo es un `type="date"` con su clase `.curso-fecha-campo`, **sin la
     apariencia nativa**: Safari en iOS le da al de fecha un ancho mínimo propio
     y con `width:100%` se salía de la tarjeta por la derecha. Sin apariencia y
     vacío se queda sin alto, de ahí su `min-height`.
  3. **Con fecha por venir**, la encuesta le vuelve a salir en «Mis Pendientes»
     con «Curso: mar 20 oct», **sin contar** en el círculo ni en el badge
     —todavía no hay nada que pueda hacer—. `textoDeFechaCurso` **no dice la
     hora cuando es medianoche**, que «12:00 a.m.» se leería como una hora de
     verdad; las que se programaron antes con hora la siguen diciendo.
  4. **Llegado el día** es un pendiente como cualquier otro. Al abrirla, la
     tarjeta del curso dice «Tu jefe te lo programó: …» y al decir que sí ya
     viene escrita la fecha. Al enviarla, la fila pasa a
     `tomado` (`marcarCursoTomado`).
  5. **Si vuelve a decir que no**, la fila regresa a «esperando» con el curso
     que no tomó en `fecha_fallida`, y la tarjeta del jefe lo dice: «Ana no lo
     tomó el …».

  ```js
  await window.cargarCursosPrevios(recargar)   // la caché, y las encuestas que piden curso
  window.filaDeCursoPrevio(evId, empId)        // la fila, o null
  window.estadoDeCursoPrevio(evId, empId, respuestas, ahora)
  // → null | { estado: 'esperando', fila } | { estado: 'programado', fila, fecha }
  window.registrarSinCurso(evId, empId)
  window.programarCursoPrevio(evId, empIds, fecha, instructor, programadoPor)
  window.marcarCursoTomado(evId, empId)
  window.textoDeFechaCurso(fecha)              // «jue 15 oct, 7:00 a.m.»
  window.cursoDeEncuesta(evId, ev)             // el nombre del curso
  window.bloqueDeCursoPrevio(ev)               // el recuadro de quien la imparte
  ```

  **No cambia el padrón**, y es a propósito: quien espera el curso sigue
  contando como asignado y sin contestar en las estadísticas, que es lo que mide
  el avance de todos los asignados. Lo único que cambia es a quién se le pide
  hacer algo. Para que quien la imparte sepa por qué no avanza, la hoja de la
  encuesta lleva el recuadro **«Curso previo»** (sólo administrador y revisor)
  con tres listas: quién espera —y qué jefe se lo tiene que programar—, a quién
  ya se le programó y quién lo tomó.

  Seis cosas que hay que mantener:

  - **Se decide en `esEvaluacionPendiente`**, justo detrás de las vacaciones:
    `esperando_curso` y `curso_programado` vuelven con `mostrar: false`, así
    que el badge, las tarjetas del equipo del jefe («Encuesta Atrasada») y la
    tarjeta del inicio se enteran solos. El panel de pendientes es el único que
    además dibuja la de `curso_programado`, como tarjeta **informativa**
    (`item.informativo`), que el círculo de la cuenta no suma.
  - **La caché se rehace en el panel de pendientes y en el badge**
    (`cargarCursosPrevios(true)`): aquí escriben dos personas desde dos
    teléfonos —quien dice que no y su jefe—, y con la de cuando se abrió la
    aplicación la encuesta programada no le volvería a salir a nadie. Mientras
    se rehace se sigue leyendo la anterior. Las demás pantallas la piden sin
    rehacerla.
  - **Una respuesta posterior a la fila manda sobre ella.** Si se contestó
    después del «no», la fila ya no esconde nada aunque no se haya llegado a
    marcar `tomado`: es lo que evita que una fila olvidada le quite a alguien
    el pendiente del periodo siguiente. Y **una encuesta que ya no pide curso
    no mira sus filas** —la caché trae también qué encuestas tienen la
    pregunta—.
  - **Un «no» con un curso ya programado y por venir no borra la fecha.** Abrió
    la encuesta antes del curso, y su «no» es justo lo que se esperaba.
  - **Es por encuesta**, no por curso: dos encuestas que pidan el mismo curso se
    programan cada una por su lado.
  - **La hoja de programar va encima de la de pendientes** (z-index 2000 sobre
    1900), como la de vacaciones: es lo que hay que resolver del pendiente que
    se acaba de tocar. Su acción principal va en el encabezado, que la hoja
    lleva un campo de fecha con rueda.

  La tabla es `cursos_previos` (`sql/curso-previo-programado.sql`, que se corre
  a mano) y está en `RASTROS_DEL_EMPLEADO`: lo suyo se borra con su ficha y lo
  que programó como jefe sólo se desliga. **Sin el script todo se comporta como
  antes**: el «no» no se guarda, la hoja dice «Pídele a tu jefe inmediato que te
  programe el curso» y la encuesta le sigue saliendo.

  Toca lo que decide pendientes, así que **la versión se sube en el mismo
  cambio**: un teléfono con el código viejo no guarda el «no» ni sabe esconder
  la encuesta de quien espera.

- **Quien no tiene jefe inmediato lo elige él mismo, desde un pendiente.** De
  `supervisor_id` cuelga a quién le llega el curso que le falta, quién califica
  sus encuestas y quién ve sus pendientes; sin él todo eso se queda sin nadie.
  Por eso **«Elige a tu jefe inmediato»** sale en «Mis Pendientes» —y suma en el
  badge— a toda persona activa sin jefe o con el jefe dado de baja, y abre la
  hoja `#modal-elegir-jefe`: sin buscar propone a los jefes de su departamento;
  buscando, a cualquiera.

  ```js
  window.jefeInmediatoDe(empId)        // el jefe activo; null sin jefe; undefined sin plantilla
  window.necesitaElegirJefe(emp)
  window.elegirJefeInmediato(empId, jefeId)
  window.abrirHojaElegirJefe()
  ```

  Tres cosas que hay que mantener:

  - **Los puestos exentos de firmar no lo reciben** (`JR. MANAGER`, `SR
    MANAGER`): son la punta de la cadena. Cualquier otro puesto sin jefe sí, y
    si alguien de verdad no tiene a quién reportar en la aplicación, lo resuelve
    el administrador desde «Gestionar información».
  - **La cadena no se muerde la cola**: la hoja no ofrece a nadie que dependa de
    esa persona, y `elegirJefeInmediato` lo vuelve a comprobar antes de
    escribir.
  - **Cuenta las filas del `.select()`**: escribe su propia ficha alguien que no
    es administrador, y una política que no lo deje no da error. La plantilla
    de memoria se corrige en el acto (`supId`), que de ella cuelgan el badge y
    los pendientes de su nuevo jefe.

- **Una foto se encoge antes de subirla, y ya no hay ninguna foto del área.**
  Las encuestas con `evaluates_area` pidieron un tiempo **una fotografía del
  área**, en un recuadro propio encima de las preguntas y obligatoria como el
  área misma. Se quitó cuando la **evidencia fotográfica** pasó a ser un tipo
  de pregunta más: hace lo mismo y mejor —lo que hay que fotografiar lo dice su
  enunciado, se ordena, se edita, se borra y se califica como las demás, y se
  pueden pedir varias—, así que una encuesta por área que necesite foto agrega
  su pregunta de evidencia y ya. Con el recuadro se fueron
  `window.fotoAreaLista`, `window.mostrarFotoArea`, la validación del envío que
  se plantaba sin foto y la subida bajo `__foto_area`.

  **El área sigue igual**: `evaluates_area` no se toca, la chapa «📍 Área a
  evaluar» sigue arriba y elegirla sigue siendo obligatorio para enviar.

  Lo que se queda de aquello, y no se puede quitar:

  ```js
  window.LLAVE_FOTO_AREA   // '__foto_area', sólo para leer lo ya guardado
  window.fotoDeArea(respuesta)
  ```

  Las respuestas de antes traen su foto puesta, y la **pantalla de calificar la
  sigue enseñando** arriba del todo: es la constancia de cómo estaba el área
  ese día, y sin foto ese recuadro no se dibuja. Es la misma idea que
  `fechaDeRelanzamiento` y por lo mismo. La llave importa además porque
  `borrarAsistencia` cuenta como «algo contestado» sólo las llaves numéricas de
  `answers_json`: las que empiezan por `__` son las reservadas.

  **Con ella se fue la foto de las estadísticas.** «Comparativa de desempeño
  por áreas» encabezaba cada tarjeta con la última foto de esa área y su fecha,
  con su propia consulta —`.not('answers_json->>__foto_area', 'is', null)`,
  ordenada de la más reciente y con tope de 400 filas—. No se puede quedar: no
  se va a tomar ninguna foto de área más, así que ese encabezado se habría
  clavado en la última de antes del cambio y se enseñaría durante años como si
  fuera el estado de hoy. Las que ya se subieron siguen en el bucket y en
  `answers_json`; se ven abriendo su respuesta. Con la foto se fueron la quinta
  consulta de `cargarStatsEncuestasGlobales`, el mapa `fotosPorArea` de
  `window.encuestasRawData` y el segundo argumento de `renderAreaStats`.

  **El encogido y el bucket se quedan, que son de la evidencia también.** La
  cuenta de Supabase es gratuita y una foto de teléfono son varios MB, así que
  **ninguna se sube tal cual**: `window.optimizarImagen(file, { maxLado,
  maxBytes })` en `1-config.js` la reescala por su lado más largo y la comprime
  —WebP, y JPEG si el navegador no lo da— hasta caber. Por dentro es
  `window.comprimirDibujo`, que es el mismo motor con el que se comprimen las
  páginas del material de una encuesta (más abajo): ahí se cuenta. Las de evaluación van a
  `window.MAX_LADO_FOTO_EVAL` (600px) y 300 KB de tope; medido con una imagen
  de ruido de 2400×1800 y 4.2 MB, que es el peor caso posible para comprimir,
  salen 600×450 y 66 KB. El ayudante estaba en `10-refacciones.html` y se mudó
  aquí en cuanto lo necesitaron dos documentos.

  Se encoge **al elegirla, no al enviar**: así se ve el tamaño real de lo que
  se va a subir y el envío no se queda pensando. Los blobs esperan en
  `window.fotosPreguntaListas`, por id de pregunta.

  Se suben **después** de validar toda la encuesta, o cada arrepentimiento
  dejaría un archivo huérfano en el bucket. La URL se guarda dentro de
  `answers_json`, bajo el id de su pregunta. El bucket es
  `fotos-evaluaciones` y su script, `sql/fotos-evaluaciones.sql`; sin correrlo
  la foto se toma y se encoge igual pero el envío avisa de que falta. Ese
  script no da permiso de borrado a propósito.

  El campo se abre con un `<label for>` y no con un `.click()` sobre el input
  escondido: en iOS ese click programático es indistinguible del toque fantasma
  de las ruedas (ver más arriba).

  El área de una respuesta se agrupa por nombre normalizado con
  `window.claveDeArea()`: la respuesta guarda el nombre que tenía el empleado
  ese día y la pantalla agrupa por el de su ficha, así que «Planta 1» y
  « planta 1 » tienen que caer en el mismo sitio.
- **La hoja de detalle de una respuesta dice de quién es y de dónde.** El
  título del encabezado **es el nombre de quien contestó** —hasta dos renglones,
  que aquí los nombres son largos— y el subtítulo, su puesto y su departamento
  («Tecnico · M160 MOTOR 2»). Saber de
  quién es la respuesta que se está calificando es media cosa; la otra media es
  de dónde, que es lo que sitúa lo que se lee debajo —una auditoría de
  PRODUCCIÓN no se lee igual que una de CALIDAD—. Decía «Detalle de respuesta»
  con «Empleado: …» debajo, y en un teléfono eran cinco renglones de encabezado
  con la cápsula «Calificando…» al lado.

  **Es el departamento de hoy, no el de aquel día.** La respuesta no lo guarda
  —lo único histórico que guarda es `employee_area`, el área del día—, así que
  sale de la ficha: quien cambió de departamento desde que contestó se lee con
  el nuevo. Se resuelve como el nombre —primero `todosLosEmpleadosData`,
  después `window.employeeDeptMap`—, así que **no consulta nada**.

  **A la derecha del título va sólo la cifra**, como en la pantalla de una
  encuesta (`.hoja-resultado`, del color de `getColorScore`; gris si está
  anulada, morado si está mal revisada). Sin cifra que dar no se dibuja nada.

  **Lo demás es una ficha de Ajustes de iOS** (`.detalle-ficha`, con
  `window.filaDeDetalle(rotulo, valorHtml, clase, globo)`): Encuesta, Fecha,
  Área —la que tiene asignada hoy en su ficha—, Área evaluada —la del día, sólo
  en las encuestas por área—, Estado, Revisó y Calificada, cada una con su rótulo a la izquierda y
  el valor en gris a la derecha, recortado con «…». La fecha era un rótulo suelto
  encima de un `<input type="date">` a todo lo ancho, que en Safari se salía de
  la hoja por su ancho mínimo; el área, una chapa rosa en el subtítulo.

  - **El estado es una fila**, y es lo que dice «Por calificar» o «Sin nada que
    calificar» donde antes lo decía la cápsula del encabezado.
  - **La fecha y el área del administrador son campos dentro de su fila**
    (`.detalle-fila-campo`): la cápsula gris de iOS, del ancho de lo que dice y
    a 16px por el zoom de Safari. Quien califica sin ser administrador las lee.
  - **La fecha se guarda sólo si se cambió, y conservando la hora.** Se
    guardaba siempre con `new Date('2026-10-14')`, que se lee en UTC, y cada
    «Guardar Revisión» del administrador corría la respuesta un día atrás.
  - **Sin revisar, la fila dice quién la tiene que revisar** («Revisa»): los
    revisores de `revisoresDeLaRespuesta` y, sin ellos, el jefe inmediato
    (`jefeInmediatoDe`), que es la regla de `leTocaRevisar`. Varios van por su
    nombre de pila y la fila se parte en renglones; los nombres enteros, en su
    globo. Es lo que sustituyó al aviso amarillo de «Esta encuesta la revisa…»
    que leía quien no podía calificar.
- **El detalle de una respuesta se descarga en Excel.** El botón de la flecha
  hacia abajo del encabezado, entre la cifra y la cruz, baja un `.xlsx` con una
  fila por pregunta —enunciado, lo contestado, la puntuación («3/5», «0/1»), su
  porcentaje, el estado y el comentario— y al final el resultado de la
  respuesta entera. Encima van la encuesta, la persona, su departamento, el
  área, la fecha y el estado.

  ```js
  window.descargarRespuestaExcel()            // el botón
  window.respuestaEnDetalle                   // la respuesta que está a la vista
  window.puntuacionDePregunta(q, nota, valor) // { puntos, pct, estado }
  window.respuestaEnTexto(q, valor)
  window.LIBRERIA_EXCEL                       // SheetJS, del CDN y sin `?v=`
  ```

  Cuatro cosas que hay que mantener:

  - **Sale de lo que se ve**: las preguntas con el mismo filtro de la hoja (las
    agregadas después de contestar y sin respuesta no cuentan) y las notas de
    `gradesTemp`, así que si quien califica cambió algo sin guardar el Excel
    dice lo que tiene delante. El resultado final es `calcularScoreRespuesta`,
    el mismo de la cifra del encabezado, y sin nada calificado dice «Sin
    calificar» en vez de un 0%.
  - **Las cuatro que dejan constancia dicen «No puntúa»** y su estado
    («Firmada», «Con evidencia»…), nunca una puntuación.
  - **SheetJS se pide al pulsar**, con `cargarLibreria`, como pdf.js: son 900 KB
    que no tiene por qué pagar quien sólo mira.
  - **El nombre del archivo va sin acentos**, y el enlace se arma a mano: con
    un acento Chromium descarta el nombre entero y guarda «download». Dentro del
    libro sí van.

- **Una encuesta se entrega completa.** No se puede enviar dejando preguntas en
  blanco: `enviarRespuestasEval` reúne lo que falta —lo sin contestar y los
  motivos sin escribir—, lo dice todo junto en un solo aviso, señala en rojo
  las tarjetas `.pregunta-card` que faltan y lleva la pantalla a la primera. Ir
  descubriendo pega a pega en qué pregunta se quedó uno es lo que hace que se
  abandone a medio llenar.

  A una pregunta sin contestar se le reclama la respuesta y **no** además el
  motivo: pedir las dos cosas a la vez de la misma pregunta se lee como si
  fueran dos fallos. Lo que ya estaba guardado a medias se queda como está;
  esto sólo mira lo que se envía de aquí en adelante.

  `is_obligatory` es otra cosa: dice que la encuesta no se puede dejar sin
  contestar, no que haya que llenar todas sus preguntas.
- **Una pregunta de opciones puede decir cuáles son correctas, y entonces se
  califica sola.** Es lo que convierte una encuesta en un examen: al crearla se
  marca con ✔ la opción —o las opciones— que dan por buena la respuesta, y al
  enviarla queda calificada sin que nadie la revise. Si todas las preguntas son
  así, la respuesta se guarda ya como `'Revisado'` —lo decide `autoGradedCount`,
  el mismo camino de la escala— y quien la contestó ve su resultado al momento.
  Sin marcar ninguna todo sigue como antes: la califica quien revise. Las reglas
  viven en `1-config.js`:

  ```js
  window.opcionesCorrectas(pregunta)             // [] si no se marcó ninguna
  window.seCalificaSola(pregunta)                // si hay alguna marcada
  window.aciertaEnOpciones(pregunta, respuesta)  // si acertó
  ```

  En `multiple` basta con haber elegido **una** de las correctas —marcar varias
  es dar por válidas varias salidas—; en `checklist` hay que marcar
  **exactamente** ésas, ni una de más ni una de menos, que es lo que se está
  preguntando.

  Van **dentro de `correct_answer_text`**, así que no hay columna nueva ni
  script que correr. Ese campo no guardaba aquí nada aprovechable: era el
  arreglo con **todas** las opciones, copiado del propio campo de opciones. Lo
  nuevo se escribe como **objeto** (`{"correctas": [...]}`) precisamente para
  distinguirlo: un arreglo se lee como «no se marcó ninguna», y por eso las
  encuestas de antes se siguen calificando a mano en vez de darse todas por
  correctas de golpe. La pantalla de calificar enseña las marcadas —«Opción
  correcta: ✔ …»— en lugar del JSON crudo que salía antes, y dice «se calificó
  sola» junto a los botones, que siguen ahí para corregirla.

  El envío escribe en `grades_json` la misma forma que pone `setGrade` a mano
  —`{ type: 'standard', status, question }`—, más un `auto: true` que sólo sirve
  para decirlo en pantalla. Quien la recalifique a mano lo pierde, que es lo
  correcto.

- **Una pregunta con opciones pide además el porqué.** Marcar una casilla no
  dice por qué se marcó, y en una encuesta de seguridad eso es justo lo que hay
  que saber: «no» a secas y «no, porque la máquina estaba en paro» son
  hallazgos distintos. Los tipos de `window.PREGUNTAS_CON_MOTIVO` —hoy
  `multiple`, `checklist` y `range`— llevan un campo de texto obligatorio
  debajo de las opciones, y `enviarRespuestasEval` no deja enviar sin él. Fuera
  quedan `text` —que ya es texto libre— y `list_match`, que es una lista de
  elementos y no una elección.

  **El campo se llama «Comentario»**, al contestar y al calificar. Se llamó
  «¿Por qué?», y una pregunta encima de la que se acaba de contestar se lee
  como otra pregunta más; en una escala, además, el tope no pide explicación
  —ver más abajo— y ahí «¿Por qué?» reclamaba el porqué de algo que está bien.
  Lo que se espera sigue diciéndolo el marcador de obligatorio y el
  `placeholder` («Explica el motivo de tu calificación…»). En la pantalla de
  calificar es el mismo rótulo con su 💬.

  **Una pregunta que se califica sola no lleva motivo.** Ahí sí hay una
  respuesta buena y otra mala —se acierta o no se acierta—, y pedir además el
  porqué de cada una convierte un examen de diez preguntas en diez redacciones:
  es la diferencia entre examinar y levantar hallazgos. Lo decide
  `window.llevaMotivo(pregunta)`, que es por donde pasan el formulario, el
  envío y la pantalla de calificar; `pideMotivo` se apoya en él.

  **`range` lleva motivo y sigue calificándose sola.** Un 0 en «existe un
  estándar de 5S» vale como hallazgo sólo si dice qué se encontró, pero eso no
  toca su calificación automática: el estado lo decide `autoGradedCount` al
  enviar, así que una encuesta toda de escala —las de 5S, y las de modo
  `boss`— se sigue guardando ya como `'Revisado'`. Su motivo se lee abriendo la
  respuesta.

  **En una escala, el tope no pide explicación.** Es el «todo bien»: no hay
  hallazgo que contar. Cualquier valor por debajo sí, y ahí está lo que hay que
  corregir. Lo decide `window.pideMotivo(pregunta, valor)`, que para todo lo
  que no sea `range` responde siempre que sí —en una pregunta de opciones
  ninguna respuesta es la buena—. El tope sale de `window.maximoDeEscala()`,
  que también usan el formulario al dibujar los círculos y el envío al
  calificar: tres copias del parseo de `options` acabarían discrepando. El
  rótulo lo dice en cuanto se elige, con el asterisco o un «(opcional)», para
  no reclamar al enviar algo que no hacía falta.

  Se pide **sólo de lo que se contestó**: a lo que aún no tiene opción marcada
  se le reclama antes la respuesta. Al revés sí se guarda —quien escribe el
  motivo y olvida marcar no pierde lo escrito—.

  Los motivos viajan **dentro de `answers_json`**, bajo la llave reservada
  `window.LLAVE_MOTIVOS` (`__comentarios`), no en una columna nueva: así no hay
  otro script que correr a mano. Las demás llaves de ese objeto son ids de
  pregunta, siempre numéricos, de modo que no pueden chocar, y todo lo que ya
  lee `answers_json` lo hace por id y no se entera. Se leen con
  `window.motivoDePregunta(respuesta, idPregunta)`.

  Ojo con `guardarCalificacionAdmin`, que en modo administrador **reescribe
  `answers_json` entero** a partir de los campos de la pantalla: parte de una
  copia de lo que había (`{ ...window.respuestasTempAdmin }`) y por eso el
  motivo sobrevive. Quien toque ese bloque tiene que seguir partiendo de la
  copia, o calificar borraría las explicaciones. El motivo se enseña al
  calificar pero no se edita ahí: lo escribió quien contestó.

  Lo contestado antes de que existiera esta regla no trae motivo, y la pantalla
  de calificar lo dice en lugar de dejar el hueco en blanco.
- **Una escala explica qué significa cada valor, y se escribe recuadro a
  recuadro.** «¿Existe un estándar de 5S?» del 0 al 3 no se contesta igual si
  nadie dice qué es un 2, y dos personas calificando lo mismo ponen números
  distintos. Por eso cada pregunta de tipo `range` lleva su propia guía: **un
  recuadro por cada valor que ofrece la escala** —0, 0.5, 1… hasta el máximo—
  más una nota general para lo que no es de ningún valor en concreto. Sale
  **plegada** entre el enunciado y los círculos, al contestarla y al
  calificarla, que el criterio tiene que ser el mismo para los dos.

  **Al contestar, la guía es además el control.** Cada renglón lleva a la
  izquierda el círculo del valor que explica, así que se elige mientras se lee:
  con explicaciones de un párrafo, leerlas todas, cerrar la guía y buscar el
  número abajo es perder el hilo. Y con la guía abierta **los círculos de abajo
  se esconden** —serían lo mismo dos veces—; cerrada vuelven a salir, que es
  como se contesta rápido una escala que ya se conoce. Lo hace `estilos.css`
  con `.guia-escala--elegible[open] + .range-circulos`, y por eso el contenedor
  de los círculos tiene clase en vez de un `style` en línea: una regla de la
  hoja no le ganaría a un estilo en el atributo.

  Eso es el segundo argumento de `bloqueGuiaEscala(pregunta, elegible)`, que
  pasa sólo la pantalla de contestar; la de calificar la enseña para leerla,
  que allí el control es otro. Lleva un renglón **cada valor que ofrece la
  escala**, también los que nadie explicó: con la guía abierta, si no, no
  habría manera de elegirlos. Los dos sitios comparten el
  `name` del grupo de radios, así que sólo uno puede quedar marcado y el envío
  sigue leyendo un `input[name="range-N"]:checked`; lo que **no** se puede es
  pintar por `checked`, porque marcar el círculo de un sitio desmarca al gemelo
  del otro: `updateRangeVisual` compara por **valor** y repinta los dos.

  **Un medio punto no es un valor sin descripción: es el de arriba cumplido a
  medias.** Nadie escribe una explicación para el 3.5 —lo que significa es que
  lo del 4 se cumple en parte—, así que ese renglón lo dice con esas palabras
  («Se cumple en parte lo del 4») y **se pega al valor que explica**: sin la
  línea que separa un valor del siguiente y con el hueco de la rejilla
  recogido, de modo que 3.5 y 4 se leen como un solo bloque. Antes decía «Sin
  descripción», que en la mitad de los renglones de una escala con medios
  puntos se leía como que a la guía le faltaba la mitad de las explicaciones.
  La marca es `.guia-escala-fila--parcial`, y la regla que le quita el
  separador al renglón de debajo va **después** de la del separador en
  `estilos.css`: las dos tienen la misma especificidad.

  Ese texto sólo sale mientras haya un valor explicado **por encima**: al 4 de
  una escala cuyo último explicado es el 3 no le queda nada que cumplir a
  medias, así que ahí sí se dice «Sin descripción». Y no alcanza a la pantalla
  de calificar, que lista sólo los valores explicados.

  Cuántos recuadros hay lo dicen el «Puntaje máximo» y la casilla de puntos
  medios, que son **de la encuesta entera**: cambiar cualquiera de los dos
  redibuja los de todas las preguntas de escala a la vez
  (`window.renderGuiasDeEscala`). Lo escrito en un recuadro que desaparece al
  bajar el máximo **no se pierde mientras la hoja siga abierta** —se guarda en
  la propia tarjeta, en `wrapper._guiaEscala`, y vuelve al subirlo—, pero
  guardar la encuesta escribe sólo los valores que la escala ofrece en ese
  momento.

  ```js
  window.valoresDeEscala(min, max, paso)     // [0, 0.5, 1 …], redondeados a un decimal
  window.guiaPorValor(pregunta)              // { '0': '…', '2.5': '…' }
  window.textoGuiaDeValor(pregunta, valor)   // lo que dice de un valor
  window.guiaDeEscala(pregunta)              // la nota general, '' si no hay
  window.bloqueGuiaEscala(pregunta)          // el <details>, o '' si no hay nada que decir
  ```

  Es **de la pregunta**, y no hay que confundirla con las etiquetas de
  `evaluations.range_labels`, que son **de la encuesta entera** y caben en dos
  palabras debajo de cada círculo. Las dos pueden convivir.

  Viaja en la **cuarta posición de `options`** —que para una escala es
  `[min, max, paso, guía]`— y no en una columna nueva, así que no hay ningún
  script que correr: todo lo que ya lee `options` de una escala mira sólo las
  tres primeras. El índice está en `window.PLAZA_GUIA_ESCALA` y el parseo del
  campo, que llega unas veces como arreglo y otras como el texto JSON de
  PostgREST, se hace en un solo sitio: `window.opcionesDePregunta()`.

  Esa cuarta posición tiene **dos formas, y las dos se leen**: el objeto de hoy
  —`{ '0': '…', '2.5': '…', __nota: '…' }`, con la nota bajo
  `window.LLAVE_NOTA_GUIA`— y el texto libre de antes, que es lo que hay
  guardado en las encuestas viejas. Al abrir una de ésas para editarla,
  `window.guiaDesdeTextoLibre` reparte en recuadros los renglones que empiezan
  por un número y un separador («0 = no existe», «1: a medias») y deja el resto
  en la nota general: sin eso, el texto se quedaría en un campo que ya no
  existe y se perdería al guardar. Las llaves se normalizan a un decimal
  (`window.claveDeValorEscala`), que es como las nombra `valoresDeEscala`, o un
  '1.0' guardado a mano no casaría con ningún círculo.

  Los recuadros están en la tarjeta de la pregunta, dentro del bloque que ya
  sólo salía para las escalas (`.range-info-container`), así que aparecen y
  desaparecen al cambiar el tipo como el resto de los campos —y se redibujan al
  volver a `range`, por si el máximo cambió mientras estaban escondidos—.
  Cambiar una pregunta de escala a otro tipo **pierde la guía**, igual que se
  pierden las opciones: `guardarNuevaEvaluacion` rearma `options` desde cero
  según el tipo.

  **El «Puntaje máximo» de la hoja sale de las preguntas, no sólo de las
  etiquetas.** `range_labels` es opcional, así que al editar una encuesta del 0
  al 8 sin etiquetas el campo se quedaba en 5 y guardar la encogía sin avisar
  —y ahora, además, dejaría fuera los recuadros de los valores perdidos—.
  `editarEvaluacion` lo toma de `options[1]` de la primera pregunta de escala y
  lo pone con `window.ajustarMaximoDeEscala`, que devuelve a su sitio las
  etiquetas ya escritas: `renderConfiguracionEscala` rehace esos campos vacíos.

- **Y quién la revisó queda firmado en la respuesta.** Una respuesta calificada
  decía qué sacó y en qué estado quedó, pero no quién dio ese veredicto: un «Mal
  Revisada» acusaba a alguien sin decir a quién, y con varios revisores
  nombrados no había manera de saber cuál de ellos la calificó. Son dos columnas
  de `evaluation_responses` —`reviewed_by` y `reviewed_at`— que escribe
  «Guardar Revisión», y su script es `sql/quien-reviso.sql`, que se corre a mano.

  ```js
  window.selloDeRevision(resp)      // { estado, id, nombre, fecha }
  window.textoDeRevision(resp, conFecha)
  window.respuestaSeCalificoSola(resp)
  await window.selloParaGuardar(revisorId)   // lo que se le escribe; {} sin la columna
  window.hayColumnaRevisor()  window.camposConRevisor(campos)
  ```

  **Una columna nula significa algo, y hay tres cosas distintas que la dejan
  así.** De ahí que `selloDeRevision` no devuelva un nombre o `null` sino un
  `estado`, que es lo que separa los casos que cada pantalla tiene que decir con
  palabras distintas:

  - **`'firmada'`** — la revisó alguien y quedó apuntado. Es la única que dice un
    nombre.
  - **`'sola'`** — se calificó sola. Lo dicen **sus propias notas**: el envío las
    escribe con `auto: true` cuando la pregunta se puntúa sola —una escala, unas
    opciones con su respuesta marcada—, y una hecha sólo de las que dejan
    constancia llega sin ninguna nota, que es el mismo caso. Ahí no hay revisor
    que apuntar y por eso el envío **no sella**.
  - **`'sin-apunte'`** — la revisó una persona antes de que existiera la columna,
    que es **todo lo que hay guardado hoy**. Sin este caso, cada respuesta
    anterior al cambio diría «Se calificó sola», que es falso y además borra el
    trabajo de quien sí la revisó. Se distingue mirando si alguna de sus notas
    **no** trae `auto`.
  - **`'sin-revisar'`** — nadie la ha revisado todavía, y eso ya lo dice su
    `review_status`: aquí no se dibuja nada.

  Cinco cosas que hay que mantener:

  - **Cambiar el estado no toca la firma.** «Mal Revisada» significa que quien
    la calificó lo hizo mal, así que borrar ahí su nombre sería quitar justo el
    dato que le da sentido al estado; y anular o certificar es otro veredicto, no
    una revisión —certificar ya deja su propia acta, con su `certificado_por`—.
    Por eso `cambiarEstadoRespuesta` y el cierre en lote de una certificación no
    escriben estas dos columnas.
  - **Se sella en un solo sitio** (`selloParaGuardar`), y es a propósito: lo
    escribe quien guarda la revisión y nadie más, así que no hay dos maneras de
    apuntar lo mismo. Sin la columna devuelve `{}` y el guardado sigue como
    antes.
  - **Las dos columnas viajan juntas** (`camposConRevisor`), como la lista de
    revisores y su apunte: una firma sin fecha no dice cuándo se dio el veredicto
    y una fecha sin firma no dice de quién es. La encadenan las dos consultas de
    pendientes de revisión de `7-pendientes.js` —es desde donde se abre una «Mal
    Revisada», que llega a esa lista precisamente para ver quién la calificó
    mal—; las de la hoja de una encuesta van con `select('*')` y ya la traen.
  - **`reviewed_by` va en la mitad de `menciones` de `RASTROS_DEL_EMPLEADO`**, no
    en `suyas`: la respuesta es de quien la contestó, así que borrar la ficha del
    revisor sólo le desliga la firma y no se lleva por delante el trabajo de un
    tercero.
  - **Un revisor dado de baja se enseña por su id** —«ID 123»— en vez de
    desaparecer, igual que en `nombresDeEmpleados`: esa firma es el registro de
    quien dio el veredicto y vale aunque esa persona ya no esté.

  **Se enseña en dos sitios y de dos maneras.** En la hoja de detalle de la
  respuesta son **dos filas de su ficha**, debajo de la fecha: «Revisó» y
  «Calificada» —la fecha aparte, que detrás de un nombre largo se perdía en el
  «…»—. Ahí salen los tres estados; los que no son una firma, en un gris más
  claro. En el **renglón de la lista de respuestas** va detrás
  del estado y **sólo la firmada**: en una lista, «Se calificó sola» y «Sin
  registro» no ayudan a encontrar nada y se llevarían el renglón entero. Por el
  nombre de pila, que ahí no sobra ancho.

  **`reviewed_at` no es `submitted_at`**, y por eso se guarda: el plazo de
  reintento se cuenta hoy desde el envío precisamente porque la base no guardaba
  cuándo se calificó (se cuenta más arriba, con `retry_days`). Con esta columna
  ya existe el dato, aunque el plazo siga contándose como antes —cambiarlo
  movería de sitio los pendientes de todo el mundo—.

  Sin correr el script todo se comporta como antes: no se apunta a nadie, las
  consultas no piden las columnas y las respuestas ya revisadas caen en
  `'sin-apunte'`, que lo dice con esas palabras.

- **Quién califica una respuesta.** Tampoco lo dice ninguna tabla por defecto:
  la califica el **jefe inmediato** de quien contestó, y esa regla la sostiene
  el código. Una encuesta puede en cambio nombrar a sus propios revisores en
  `reviewer_employees`, y entonces deja de ser cosa del jefe. La regla vive en
  `1-config.js` porque la usan cinco pantallas —la lista de encuestas, el
  historial, el detalle de una respuesta, los pendientes y el badge del panel—
  y cinco copias acabarían discrepando:

  ```js
  window.leTocaRevisar(ev, empleadoQueContesto, revisorId)
  window.revisoresDeEncuesta(ev)        // los efectivos: propios, o los de su clasificación
  window.revisoresPropiosDeEncuesta(ev) // sólo lo que dice `reviewer_employees`
  window.encuestasQueRevisa(encuestas, revisorId)
  ```

  **Y los revisores se pueden nombrar de una clasificación entera.** Hacerlo
  encuesta por encuesta obliga a repetir la misma lista en todas las de
  «Seguridad» y a acordarse de ponerla en la siguiente que se cree; quien
  imparte una clasificación la imparte entera. La precedencia va de lo
  particular a lo general y es la que ya suponía el resto del código: **los
  revisores propios de la encuesta mandan**, después los de su clasificación, y
  sin unos ni otros el jefe inmediato.

  ```js
  await window.cargarRevisoresDeClasificaciones()   // llena la caché; `true` la rehace
  window.revisoresDeClasificacion(nombre)           // sin esperar a nadie
  await window.guardarRevisoresDeClasificacion(nombre, ids)
  ```

  Viven en la tabla `clasificaciones_revisores`, con el nombre normalizado por
  llave, y el script es `sql/clasificaciones-revisores.sql`, que se corre a
  mano. Es el mismo molde que `clasificaciones_certificacion`, y por lo mismo:
  `revisoresDeEncuesta` se llama **sin poder esperar** desde el badge del panel
  y desde los pendientes, así que la caché se llena una vez por sesión —se
  guarda la promesa, no el resultado— antes de que nadie pregunte.
  **Mientras no esté cargada no hay revisores heredados y todo se comporta como
  antes**: equivocarse hacia el jefe inmediato es preferible a esconderle el
  pendiente a quien sí le toca. La piden `cargarVistaEvaluaciones`,
  `encuestaDeLaRespuesta`, `cargarVistaPendientes`, `calcularPendientesBatch` y
  `cargarEncuestasQueReviso`.

  **Y hay que traerse `category` en la consulta**, que es de donde sale la
  herencia: una columna que no se pidió llega `undefined` y la encuesta vuelve
  al jefe inmediato sin decir nada. Es la trampa de `requires_min_score`, otra
  vez. La piden las tres consultas que deciden un pendiente de revisión.

  Se configuran desde **«Revisores por clasificación»** del panel de
  administración, una hoja con dos pantallas —la lista de clasificaciones y el
  editor de una— que comparten cuerpo, como la de evaluaciones. La lista sale
  de las clasificaciones que hay en `evaluations`, más las que tienen revisores
  guardados y ya no tienen encuestas: si no, esa fila se quedaría sin manera de
  verla ni de vaciarla. El selector de personas es el mismo de la hoja de crear
  encuesta —un tercer juego de ids en `window.SELECTORES_PERSONAS`,
  `revisoresClasif`—, y sus ids viven en el cuerpo que se arma con `innerHTML`,
  así que existen sólo mientras la hoja está a la vista.

  **Al editor se entra por dos caminos**, y como en la hoja de evaluaciones lo
  que decide el botón del encabezado es el camino y no la pantalla que se
  dibuja: por la lista de esta misma hoja, y entonces va la flecha de volver; o
  derecho a una clasificación desde el **ojo del detalle de la clasificación**
  del panel de inicio, y entonces se queda la cruz, que por ahí no se pasó por
  ninguna lista.

  ```js
  window.vengoDeLaListaDeClasificaciones   // la pone la lista al dibujarse; la entrada directa la quita
  window.volverAListaDeRevisores()         // el «volver», o null si no hay a dónde
  window.abrirRevisoresDeClasificacion(nombre, encuestas)   // la entrada directa
  window.pintarEditorRevisoresClasif(c)    // la pantalla, común a los dos
  ```

  Por eso **guardar hace dos cosas distintas**: con lista detrás vuelve a ella
  con lo nuevo ya puesto —la caché se corrigió sola, no se vuelve a preguntar—,
  y sin ella cierra la hoja, que lo que se venía a hacer ya está hecho. La
  entrada directa **no monta la lista**, así que ni la consulta: se le pasa el
  nombre de la clasificación y cuántas encuestas tiene, que es todo lo que el
  editor enseña.

  **Ojo con la hoja de crear y editar una encuesta: ahí van los revisores
  propios, no los efectivos.** `editarEvaluacion` llena el selector con
  `revisoresPropiosDeEncuesta`, y tiene que seguir haciéndolo: con los
  efectivos, abrir una encuesta que heredaba y guardarla le escribiría en su
  columna los de la clasificación, congelándolos —dejaría de seguirla sin que
  nadie lo pidiera—. Lo que sí se le dice a quien mira es de quién hereda, en
  el `#nota-revisores-clasificacion` del bloque de revisores
  (`window.pintarNotaRevisoresClasificacion`, que se repinta con la casilla y
  con cada letra de la clasificación): sin eso, la hoja diría «la revisa el
  jefe inmediato» mientras la califica otro.

  **Y entre varios revisores, la respuesta es de quien asignó a esa persona.**
  Con dos o tres revisores nombrados, la respuesta de cualquier destinatario le
  aparecía como pendiente a todos a la vez, y ninguno sabía si le tocaba a él o
  ya la había calificado otro. Como esos mismos revisores son quienes corrigen
  a quién va dirigida —más abajo—, la aplicación apunta **quién dirigió la
  encuesta a cada persona** y le deja a él la revisión: a los demás deja de
  salirles el pendiente.

  ```js
  window.asignacionesDeEncuesta(ev)     // { idEmpleado: idRevisor }
  window.revisorQueAsigno(ev, empId)    // '' si no hay apunte
  window.asignacionesVigentes(mapa, targetEmployees, revisores)  // la poda al guardar
  ```

  El apunte vive en `evaluations.assigned_by`, una columna nueva cuyo script se
  corre a mano (`sql/asignador-por-encuesta.sql`); sin ella todo se comporta
  como antes —el pendiente se reparte entre todos los revisores— y la hoja lo
  avisa. Como `leTocaRevisar` mira las dos columnas, **viajan juntas**:
  `window.camposConRevisores` encadena `camposConAsignador`, de modo que
  ninguna consulta puede traerse la lista de revisores y olvidarse del apunte,
  que es justo lo que volvería a repartir el pendiente entre todos.

  Un apunte que deja de tener sentido **se cae solo**, sin limpiar nada: si
  quien asignó ya no es revisor de la encuesta, o resulta ser quien contestó,
  se vuelve al reparto entre todos. Dejar la respuesta sin nadie que pueda
  calificarla sería peor que repartirla de más.

  Se sella **al agregar a la persona en la hoja**, no al guardar: al guardar no
  hay forma de saber cuál de los destinatarios acaba de poner quien está
  mirando, y se quedarían todos a su nombre —incluidos los que puso otro
  revisor, o el administrador que creó la encuesta—. Sólo se queda con ellos
  quien sea revisor de esa encuesta (`window.apuntarQuienAsigno`), así que un
  administrador que no lo sea sigue repartiendo como siempre; y nadie se asigna
  a sí mismo. La ficha del destinatario lo dice —«· 👁️ Ana»
  (`window.selloDeAsignacion`)—, y quitarlo y volver a agregarlo desde una
  cuenta que no sea revisora es cómo se devuelve al reparto común.

  Al guardar, `asignacionesVigentes` poda: se van los que ya no están entre los
  destinatarios, los que asignó alguien que ya no revisa y todo el mapa si se
  marcó «todos los colaboradores», que ahí no hay a quién apuntar.

  Los dos conteos del panel que contaban **de un plumazo** —el badge de
  `calcularPendientesBatch` y la tarjeta de `cargarEncuestasQueReviso`— ya no
  pueden: se traen `employee_id` y pasan respuesta por respuesta por
  `leTocaRevisar`, como hacía el panel de pendientes. Lo que sí sigue viéndolo
  todo es el historial de la encuesta: un revisor tiene que poder mirar cómo va
  la que imparte aunque no le toque calificar cada respuesta.

  **Nadie califica su propia respuesta.** La de un revisor se la quedan los
  demás revisores; si no hay más, la lista sale vacía y vuelve a su jefe
  inmediato, que es preferible a dejarla sin nadie que pueda tocarla. Por eso
  las consultas **no** filtran por encuesta —`.in('evaluation_id', …)` no sabe
  de ese caso—: se traen las respuestas del equipo directo como siempre y es
  `leTocaRevisar` quien decide, con lo que la lista de pendientes y el badge no
  pueden separarse de la regla.

  El nombramiento **no depende de ser jefe de nadie**, así que quien revisa una
  encuesta la ve en su lista aunque no le toque contestarla —si no, no tendría
  por dónde entrar una vez resuelto el pendiente— y ahí no le sale el botón de
  responder, sino el aviso de que le toca revisarla. La insignia de
  clasificación certificada sigue contando sólo lo que le tocaría contestar:
  habla de otra cosa.

  El modo `boss` es aparte: esa encuesta la contesta el jefe y
  `4-evaluaciones-base.js` la guarda ya como `'Revisado'`, así que no hay nada
  que repartir y el bloque de revisores se esconde en la hoja.

  **Quien revisa una clasificación puede además crear encuestas en ella**, que
  es la otra mitad de lo mismo: quien imparte «Seguridad» es quien sabe qué
  falta por medir, y tener que pedírselo al administrador cada vez es lo que
  hace que no se cree. Sólo en las suyas.

  ```js
  window.puedeCrearEnClasificacion(clasificacion, empleadoId, encuestas)
  ```

  Cuenta ser revisor **de la clasificación entera** y también **de alguna de
  sus encuestas**: en los dos casos le sale en «Encuestas que revisas», que es
  desde donde se crea. Por eso el ayudante admite la lista de encuestas del
  grupo, que es lo que la hoja tiene a mano.

  Es el mismo **«+»** del encabezado de la hoja de detalle
  (`window.botonesDeClasificacion`), y el **ojo de al lado se queda sólo para
  el administrador**: nombrar revisores es repartir quién califica a quién —un
  revisor podría quitarse a sí mismo o quedarse con la clasificación entera—,
  mientras que crear una encuesta sólo se añade trabajo a sí mismo.

  **Y la clasificación queda fijada**, o el permiso sería decorativo: la hoja
  de crear llega con el campo bloqueado y diciendo por qué
  (`#nota-clasificacion-fija`). La marca es `window.clasificacionFijaParaCrear`,
  la pone `abrirNuevaEvaluacion(categoria, fijar)` —la única puerta que crea— y
  la quita `editarEvaluacion` al abrir una encuesta que ya existe; **una copia
  la conserva**, que copiar también es crear. Un `disabled` se quita desde la
  consola, así que **quien decide de verdad es `guardarNuevaEvaluacion`**, que
  compara la clasificación escrita con la fijada —normalizadas— antes de tocar
  la base.

  El resto de la hoja va entero: un revisor que crea puede nombrar revisores,
  y si no se pone a sí mismo ni la clasificación se los da, la encuesta acabará
  volviendo al jefe inmediato de cada quien. La nota de herencia del bloque de
  revisores dice quién va a calificarla, que es donde se ve.

  **Quien revisa una encuesta la edita entera**, sin ser administrador: es el
  instructor que la imparte, y es quien descubre que una pregunta está mal
  redactada, que falta una evidencia o que la escala no se entiende. Tener que
  pedírselo al administrador cada vez es lo que hace que no se corrija, y la
  encuesta se sigue contestando mal durante meses. Es además lo coherente con lo
  que ya podía hacer: **crearlas** en la clasificación que revisa, donde escribe
  el cuestionario entero desde cero, así que negarle cambiarle una palabra a la
  que ya existe no protegía nada.

  ```js
  window.puedeEditarEncuesta(ev, empleadoId)   // el administrador, y quien la revisa
  window.puedeEditarDestinatarios(ev, empleadoId)   // sólo revisor; la usa el modo restringido
  ```

  Le sale el mismo **lápiz** que al administrador, en los dos sitios: el del
  renglón de la lista —donde antes abría la hoja restringida— y el del
  encabezado de la pantalla de la encuesta. Ese segundo necesita la ficha para
  saber si quien mira la revisa, y `encabezadoHojaEvaluaciones` sólo recibe el
  **id**: la saca de `encuestaEnCache`, que para cuando se dibuja esa pantalla ya
  la tiene —`abrirHistorialEvaluacion` la pide antes con `encuestaDeLaRespuesta`,
  que es quien la deja ahí con sus revisores—. **Sin ficha manda el modo
  administrador**, que es lo de siempre: es preferible no enseñar el lápiz que
  enseñárselo a quien al guardar se lo van a negar.

  **Dos cosas no entran, y se quedan sólo para el administrador**:

  - **Eliminar la encuesta.** Se lleva por delante lo que contestó todo el mundo
    y no tiene vuelta atrás. El bote de basura ya se escondía sin el modo
    encendido (`prepararEncabezadoEval`), pero desde que la hoja la abre también
    quien revisa **esconderlo no basta**: `borrarEvaluacionEditada` lo comprueba
    y, en vez de callarse, manda a **desmarcar «Activa»** en el grupo
    «Opciones», que retira la encuesta conservando lo contestado —la misma
    salida que ya se ofrece cuando la base se niega a borrarla—.
  - **Los revisores de una clasificación entera**, el ojo del detalle: eso es
    repartir quién califica a quién en todas sus encuestas, las que todavía no
    existen incluidas. Los revisores **de esta encuesta** sí los toca, que es lo
    mismo que ya hacía al crearla.

  **Y quien decide de verdad es el guardado**, como siempre: el lápiz es la
  pantalla, y un `disabled` se quita desde la consola. `publicarEncuestaDeLaHoja`
  vuelve a comprobarlo cuando hay `idEditandoEval` —la hoja pudo quedarse abierta
  desde antes de dejar de revisar la encuesta—, y `editarEvaluacion` lo comprueba
  al abrirla. Las dos **esperan a `cargarRevisoresDeClasificaciones()`**: quien
  revisa por herencia no sale en `reviewer_employees`, y sin esa caché se le
  negaría la hoja a quien sí puede abrirla. Copiar no pasa por ahí —eso es crear,
  y lo decide `clasificacionFijaParaCrear`—.

  **Y quien revisa una encuesta puede anular sus respuestas.** En la hoja de
  detalle de una respuesta, «Anular respuesta» —y «Quitar la anulación» sobre
  una ya anulada— le sale también a quien revisa esa encuesta, no sólo al
  administrador: es quien la tiene delante al calificarla y quien ve que la foto
  no es del área o que se contestó a ciegas.

  ```js
  window.puedeAnularRespuesta(ev, resp, empleadoId)   // en 1-config.js
  ```

  Tres cosas que hay que mantener:

  - **Sólo esas dos.** Certificar, «Mal Revisada», restaurar una certificada y
    eliminar la respuesta siguen siendo del administrador.
  - **Nadie anula la suya**, igual que nadie califica la suya.
  - **El botón no es el guardia**: `cambiarEstadoRespuesta`, sin el modo
    administrador, vuelve a comprobar la encuesta y el cambio pedido antes de
    escribir, y **cuenta las filas del `.select()`**, que aquí escribe quien no
    es administrador.

  **Y anular le devuelve el pendiente a quien la contestó.** Una anulada
  contaba como cualquier respuesta entregada: cerraba el pendiente —para
  siempre en una de «única vez»— y en una de «una sola respuesta» además
  cerraba la puerta, así que esa persona no tenía nada que hacer y nadie le
  pedía reponerla. Hoy `esEvaluacionPendiente` la trata como a «Mal Revisada»:
  si la última respuesta está anulada, el pendiente vuelve con `tipoAviso:
  'anulada'`, que la tarjeta dice como **«Anulada · vuelve a contestarla»** y la
  lista de encuestas como «Anulada», en rojo. Tres cosas que hay que mantener:

  - **Sólo la del periodo que corre.** Una anulada de un periodo ya cerrado
    deja que decida el periodo —el de ahora también hay que contestarlo— y la
    racha se cuenta como siempre.
  - **`respuestaQueYaCuenta` no la cuenta**, o el pendiente saldría y
    `responderDirecto` se negaría a abrir la encuesta. Por eso la consulta de
    ese freno se trae `review_status`.
  - **Toda consulta de respuestas que decida un pendiente trae
    `review_status`**, también la de «Encuesta Atrasada» del equipo, que no lo
    traía: sin la columna, la anulada se lee como contestada y el jefe no se
    entera de que hay que reponerla.

  **Y anular desde «Mis Pendientes» rehace esa lista.** `cambiarEstadoRespuesta`
  sólo repintaba la lista de respuestas de la encuesta, así que quien abría un
  «Revisión: …» y lo anulaba volvía a una hoja de pendientes que seguía
  enseñando esa tarjeta —ya no esperaba calificación de nadie— hasta cerrarla y
  volver a abrirla. Hoy hace lo mismo que «Guardar Revisión»: si la hoja de
  pendientes está abierta (`mostrandoPendientes`)
  la vuelve a cargar, y recalcula el badge de quien mira con
  `calcularPendientesBatch`.

  **El modo restringido se queda**, y sigue siendo la puerta del botón «Editar a
  quién va dirigida» de la pantalla de la encuesta: es el atajo que lleva
  derecho a la sección que se viene a corregir, sin la hoja entera delante. Lo
  abre `window.editarDestinatariosEncuesta(id)`, que comprueba el permiso con
  `window.puedeEditarDestinatarios(ev, empleadoId)` (en `1-config.js`, junto a
  las demás reglas de revisión).

  Ese botón **no cuelga de cuál sea la acción principal de la pantalla**.
  Colgaba del aviso de «te toca revisar esta encuesta», que sale sólo cuando la
  encuesta **no** va dirigida a quien mira; al revisor al que además le tocaba
  contestarla —que es lo normal— le salía el botón de responder y nunca el
  otro. Hoy se decide aparte, con el permiso y nada más.

  Es **la misma hoja** `#modal-crear-eval` con todo lo demás escondido, no una
  segunda: así el selector de puestos, departamentos y personas sigue siendo
  uno solo. Lo esconde `window.aplicarModoSoloDestinatarios(activo)` a partir
  de la lista `window.SECCIONES_FUERA_DE_DESTINATARIOS`, y por eso **cada
  bloque de esa hoja lleva id** —`grupo-datos`, `grupo-opciones`,
  `grupo-preguntas`…—: un bloque nuevo que no sea de destinatarios hay que
  añadirlo a esa lista o se le quedará a la vista al revisor. El título de la
  encuesta se va con el bloque «Datos», así que en este modo lo dice el
  subtítulo del encabezado.

  **Y la pantalla de inicio dice de cuáles es revisor**, en la tarjeta que
  llena `window.cargarEncuestasQueReviso(userId)` (`2b-core-dashboard.js`)
  dentro de `#container-encuestas-reviso`. Hacía falta porque revisar no
  depende de ser jefe de nadie y no se notaba en ninguna parte: la encuesta
  puede no tocarle a él —así que no le sale como pendiente— y el badge sólo se
  enciende cuando alguien ya contestó. Cada renglón lleva lo que espera su
  calificación, con el mismo filtro del badge de `calcularPendientesBatch`
  —`'Pendiente'` y `'Mal Revisada'`, sin las respuestas propias, que vuelven al
  jefe inmediato—, y abre la encuesta con `window.abrirEncuestaQueReviso`. Sin
  encuestas que revisar la tarjeta no se dibuja: quien no sea revisor no ve
  nada nuevo en su inicio.

  **Va agrupada por clasificación y con hoja de detalle, como la de las
  asignadas**, y comparte con ella todo lo que se puede compartir: el
  `<details class="grupo-asignadas">` y su botón (`alternarGrupoAsignadas`), el
  icono de estado (`iconoDeAsignada`, al que
  `window.estadoDeRevision(porCalificar)` le da la misma forma que
  `estadoDeAsignada`: la palomita cuando no hay nada esperando y el círculo
  abierto cuando sí), la fila de quién revisa (`filaDeRevisores`), los dos
  botones de administrador del encabezado (`window.botonesDeClasificacion`) y
  la misma hoja `#modal-detalle-clasificacion`, que es la de evaluaciones otra
  vez: **dos pantallas en un solo overlay**, `abrirDetalleClasificacion` para
  las que le tocan a uno y `window.abrirDetalleClasificacionRevision` para las
  que revisa.

  Lo que cambia es de qué habla cada una: ahí, cómo va uno; aquí, cómo va la
  gente a la que uno califica —el promedio de **todas** las respuestas del
  periodo, no la de uno (`window.historialDeRevision`)— y qué le queda por
  calificar, que va en el tercer renglón del recuadro del resultado porque es
  lo único de ese bloque que es suyo.

  **Y ésta sí consulta**, al revés que la de las asignadas. La tarjeta de
  revisión sólo se trae la cuenta de lo que espera calificación, así que el
  historial no lo dejó calculado nadie; traérselo en cada carga del panel sería
  cobrárselo a todo el que revise algo por una hoja que puede no abrir. Lo pide
  `window.cargarRespuestasQueReviso()` **una sola vez por sesión** —la promesa,
  no el resultado—, acotado con un `gte` al inicio del periodo más antiguo que
  la gráfica va a enseñar y filtrado con `leTocaRevisar`, que es la misma regla
  que cuenta los pendientes. `invalidarCacheDashboard` lo tira: una respuesta
  recién calificada mueve el promedio de su periodo.

  Por eso la hoja **se dibuja en dos tiempos** —el encabezado, la fila de
  revisores y las encuestas en el primer fotograma; el resultado y la gráfica
  cuando llegan— y comprueba que el hueco siga siendo el suyo antes de
  escribir: la hoja pudo cerrarse, o abrirse otra clasificación, mientras la
  consulta iba de camino.

  El guardado es otro: `window.guardarNuevaEvaluacion` desvía a
  `window.guardarDestinatariosEncuesta` en cuanto ve `editandoSoloDestinatarios`,
  porque el guardado entero lee el título, la escala y las preguntas —campos
  escondidos, que escribiría con lo que hubiera quedado dentro—. Sólo escribe
  las tres columnas de destinatarios, que arma
  `window.destinatariosDeLaHoja()` para los dos. Y **cuenta las filas que
  devuelve el `update`**: aquí escribe alguien que no es administrador y una
  política de RLS que lo rechace no da error, simplemente no afecta a ninguna
  fila.

  **La columna es nueva y el script se corre a mano** (`sql/revisores-por-encuesta.sql`).
  Pedirle a PostgREST una columna que no existe no devuelve la fila sin ese
  campo: revienta la consulta entera. Por eso toda consulta que la pida arma su
  lista de columnas con `window.camposConRevisores(campos)`, que se apoya en
  `window.hayColumna(tabla, columna)` —una sola pregunta por columna y por
  sesión, guardada como promesa—. Ése es el molde de todas las columnas que
  añade un script de `sql/`: `window.camposConColumna(campos, tabla, columna)`
  y un envoltorio con nombre. Sin la columna todo se comporta como antes, la
  casilla se queda apagada y la hoja dice qué script falta.
- **Una encuesta puede llevar material, y el material son imágenes.** Una que
  imparte una capacitación —un dojo de mantenimiento, una junta de seguridad— no
  se entiende sola: quien la contesta necesita antes lo que se dio. Eso viajaba
  por WhatsApp y no quedaba pegado a la encuesta, así que quien la abría un mes
  después no tenía de dónde sacarlo.

  **Se agrega y se quita desde la hoja de escribir la encuesta**, en el grupo
  «Datos» y **encima del título** (`#campo-material`, con el hueco
  `#material-edicion`); en la hoja de la encuesta **sólo se lee**. Subir un
  documento es escribir la encuesta —como sus preguntas o a quién va dirigida—,
  no contestarla, y en la hoja de la encuesta ese recuadro se llevaba media
  pantalla por encima del pase de lista para enseñarle a quien sólo lee la misma
  portada que ya tiene arriba.

  **Y va encima del título porque ése es el orden en que se lee la encuesta**: su
  primera página es la portada de la hoja y debajo va el nombre, así que
  escribirla empieza igual. Tuvo un tiempo su propia sección plegable
  (`#grupo-material`), y eso la dejaba a cinco renglones de distancia de todo lo
  demás que se escribe de la encuesta, con un `<details>` entero y un renglón de
  resumen gastados en decir «1 documento». Hoy es un `.form-group` más, como
  «Descripción», y por lo mismo **no aparece en el renglón de «Datos»**: ese
  renglón dice lo que la encuesta **es** —título, clasificación, frecuencia,
  modo—, no lo que hay en cada campo. Con la sección se fueron
  `RESUMEN_DE_GRUPO.material`, su hueco `data-resumen` y sus dos ids de
  `plegarGruposEval` y `SECCIONES_FUERA_DE_DESTINATARIOS` —ahí ya lo esconde
  `grupo-datos`, que lo envuelve—.

  **El rótulo «Material» es del marcado y no del recuadro**, así que se esconde
  con él: `pintarMaterialEncuesta` pone `hidden` en `#campo-material` cuando el
  bloque vuelve vacío —sin la tabla `materiales_encuesta`—, o quedaría una
  etiqueta sola encima del título prometiendo un campo que no existe. El camino
  que no repinta —la hoja restringida del revisor— lo esconde desde
  `prepararMaterialEnEdicion`, o se quedaría puesto el estado de la hoja
  anterior. `.form-group` no lleva `display` de autor, así que el `[hidden]` del
  navegador basta y no hace falta ninguna regla nueva.

  ```js
  window.materialEnEdicion                        // { id } mientras la hoja está a la vista; id null = todavía sin fila
  window.prepararMaterialEnEdicion(id, permitirPendiente)
  ```

  **Y también se agrega desde la hoja de la encuesta**, sin abrir la de
  edición: al administrador y a quien la revisa —el mismo `imparte` que ve los
  nombres del pase de lista— el recuadro de esa hoja les sale con «Agregar
  material» y con la previa de lo convertido y su «Guardar»
  (`bloqueDeMaterial(id, false, { soloAgregar: true })`, que dibuja
  `window.bloqueDeMaterialParaAgregar`). Es subir la presentación de la junta
  desde donde se está mirando la junta. **Quitar no**: sigue siendo cosa de la
  hoja de edición, que un documento borrado de un toque desde aquí es uno que se
  pierde sin querer; por eso ese recuadro no lleva ✕ y sigue sin repetir lo que
  ya enseña la portada.

  Tres cosas que hay que mantener:

  - **El campo lleva su propio id** (`inp-material-hoja`): las dos hojas siguen
    en el documento a la vez —cerrar sólo esconde— y un `<label for>` que apunte
    a un id repetido abre el campo de la otra.
  - **Abrir la hoja de la encuesta suelta `materialEnEdicion` y vacía
    `#material-edicion`.** Nadie la soltaba al cerrar la de edición, y con esa
    marca puesta `pintarMaterialEncuesta` se saltaba el recuadro de esta hoja:
    lo recién subido no se habría visto. El hueco se vacía para que su
    `nota-conversion` escondida no se lleve los avisos de esta conversión.
  - **Lo primero que se sube monta la portada** —`pintarMaterialEncuesta` la
    pide si todavía no la hay— antes de repintar el recuadro, que la mira para
    no repetirla abajo.

  **Y se agrega también al crear una, aunque todavía no haya fila.** Un archivo
  cuelga de su encuesta —la carpeta del bucket lleva su id y cada fila la
  nombra—, así que hasta que no se publica no hay a qué colgarlo; durante un
  tiempo eso fue la sección vacía diciendo «publica la encuesta y vuelve a
  abrirla para agregarle material», o sea dos viajes por el mismo documento y
  acordarse del segundo. Pero **el material ya se convertía antes de subirlo**:
  las páginas esperan en `materialPorGuardar` hasta que se pulsa «Guardar», así
  que lo único que faltaba era esperar un poco más —hasta el `insert`— y subirlas
  con el id recién nacido. Se convierte mientras se escribe la encuesta y se sube
  al publicarla, en el mismo gesto.

  La marca de que todavía no hay fila es **`materialEnEdicion.id` en null**: la
  sección se dibuja igual y la puerta de «Agregar material» funciona. Lo que
  cambia son tres cosas, y las tres tienen que ir juntas:

  - **El pie de lo convertido no lleva botón de guardar**, y no es que esté
    apagado: no hay a qué colgar el archivo. «Descartar» se queda, que
    arrepentirse se puede en cualquier momento.
  - **Cuándo se sube lo dice el renglón de debajo del recuadro**
    (`#aviso-material-sin-guardar`, «Se sube al publicar la encuesta.»), que en
    ese estado está puesto desde antes de agregar nada —que es cuando responde a
    la pregunta— y por eso no se repite dentro de la previa: serían la misma
    frase dos veces en dos líneas.
  - **Y `guardarMaterialPendiente` se planta sin `evalId`**, que es la guarda de
    quien llame desde fuera: el botón ni siquiera se dibuja.

  **Guardar la hoja guarda también su material.** La subida va en
  `publicarEncuestaDeLaHoja`, **después de las preguntas y antes del aviso de
  guardado**, que es donde la encuesta ya existe entera, y vale para los dos
  casos y no sólo para la creación: desde que el material es un campo de «Datos»
  y no una sección con su renglón de resumen, un documento convertido y sin
  guardar no se ve con el grupo plegado, y cerrar la hoja lo perdía sin decir
  nada. El botón «Guardar N páginas» se queda como atajo para subirlo sin
  guardar el resto.

  Si falla, la encuesta se queda igual de guardada: lo que se pierde es el
  material, así que se dice con esas palabras —«Vuelve a abrirla para
  agregárselo»— en vez de dar el guardado por bueno, y se descarta después de
  avisar, o sus miniaturas se quedarían en la hoja siguiente.

  **Una copia entra por aquí también** —copiar es crear—, así que puede llevar
  material propio desde el principio; lo que sigue sin heredar es el de la
  original, igual que su fecha de vigencia y por lo mismo: es la vuelta de este
  mes.

  El **tercer estado** es la hoja restringida del revisor, que no enseña esta
  sección: ahí no se admite nada pendiente (`permitirPendiente` en false), o se
  quedaría un documento a medio convertir dentro de un grupo escondido, sin nadie
  que lo pudiera guardar ni descartar.

  Ahí el recuadro va **desnudo** (`opciones.desnudo`, la clase
  `.material-tarjeta--desnuda`): sin su tarjeta blanca ni su rótulo «Material»,
  que los pone el campo que lo envuelve, y una tarjeta dentro de otra no se lee
  como nada.

  **Y son dos huecos, así que `pintarMaterialEncuesta` repinta los dos**:
  `cerrarModalEvaluaciones` sólo esconde la hoja de la encuesta, de modo que su
  `#material-encuesta` sigue en el documento mientras se edita. Con un solo id,
  `getElementById` habría devuelto el de la hoja escondida y lo recién subido no
  se vería en la que está delante. El de la hoja de la encuesta **no se repinta
  mientras hay una edición delante** (`materialEnEdicion`): ahí
  `hayPortadaEnLaHoja` está en false para que el recuadro de edición los enseñe
  todos, y con eso puesto se le metería a la hoja escondida el documento que ya
  tiene de portada. Se rehace entero al volver a abrirla, que es por donde se
  pasa siempre.

  Y **lo que está a medio convertir no sale en el recuadro de sólo lectura**: es
  de quien lo subió, y sin eso una conversión dejada a medias en la hoja de
  edición le sacaba a quien sólo lee unas miniaturas con sus botones de guardar
  y descartar.

  **Nada se guarda como PDF ni como presentación.** Se guardó un tiempo —el
  archivo tal cual, hasta 25 MB— y eso se llevaba el bucket por delante: la
  cuenta de Supabase es gratuita y da **1 GB para toda la aplicación**, así que
  tres presentaciones con fotos y un par de manuales escaneados y ya no cabe la
  siguiente firma. Hoy el archivo se convierte **en el teléfono, página a
  página**, y lo que sube son imágenes que han pasado por el mismo encogido que
  las fotos: el mismo manual que ocupaba 8 MB ocupa 300 KB.

  De paso se lee mejor donde se lee: un `.pptx` en un iPhone abre otra
  aplicación —y sólo si está instalada—, mientras que unas imágenes se ven
  dentro de la encuesta, en el visor a pantalla completa y una debajo de otra,
  sin salir de ella.

  **Son cuatro puertas y un solo camino** (`window.paginasDeArchivo`):

  - **Imágenes**, que ya son lo que se guarda: se comprimen y ya.
  - **PDF**, que se abre con **pdf.js** y se pinta página por página.
  - **PowerPoint `.pptx`**, que se dibuja con **pptx-preview** y se rasteriza
    con **html2canvas**, diapositiva por diapositiva.
  - **Excel `.xlsx` y `.xlsm`**, que se dibuja **a mano** en un lienzo
    (`window.paginasDeHojaDeCalculo`, en `17-hoja-excel.js`) —se cuenta justo
    aquí abajo—.

  **Un Excel no tiene librería que lo dibuje, y por eso el dibujo es nuestro.**
  SheetJS lee los valores pero no las fotos ni las figuras, y el material típico
  de aquí —el reporte FR1 de un incidente— es justamente eso: fotos, círculos
  verdes, cruces rojas y recuadros con texto encima de una rejilla de celdas
  combinadas. De SheetJS se usan sólo `CFB` para abrir el zip y `SSF` para
  formatear números; es la misma `xlsx@0.18.5` de la descarga del Excel de una
  respuesta, así que no se carga nada nuevo. Lo demás se lee del XML del libro:
  anchos y altos, combinadas, fuentes, rellenos, bordes, alineación y ajuste,
  las imágenes con su recorte y las figuras (rectángulos, redondeados, elipses,
  anillos, cruces, flechas y líneas) con su relleno, su contorno y su texto. Una
  figura desconocida se dibuja como su rectángulo. **No** se dibujan gráficos,
  formato condicional ni comentarios, y el aviso de la previa lo dice.

  Cinco cosas que hay que mantener:

  - **La hoja se corta en páginas de carta vertical**
    (`PROPORCION_PAGINA_EXCEL`), por los bordes de fila y sin partir una foto
    si se puede: una hoja de Excel no tiene páginas, y entera saldría tan
    alargada que a 1400 px no se leería nada. El reporte FR1 sale en tres.
  - **El área de impresión no se mira.** La del FR1 dejaba fuera la mitad de
    arriba —justo la de las fotos—. Lo que se dibuja es lo que tiene algo: un
    valor, un relleno de color o una figura; los bordes y los rellenos blancos
    sólo ensanchan la hoja si están pegados a eso, que el formato arrastra
    celdas sueltas con un borde punteado diez columnas a la derecha.
  - **Una figura girada de lado se ancla por la caja que se ve**, no por la
    suya: se le cambian los lados antes de girarla, o la barra vertical de
    «Método» sale acostada. Y `upright="1"` deja su texto derecho aunque la
    figura esté girada.
  - **Dentro de una combinada no hay bordes**: sólo su contorno, aunque las
    celdas de dentro traigan los de cuando no lo estaban.
  - **Sólo lo carga `index.html`**, que es desde donde se sube material;
    `paginasDeArchivo` dice que no sabe si se le pide desde otra pantalla.

  ```js
  window.BUCKET_MATERIALES      // 'materiales-evaluaciones'
  window.MAX_MB_MATERIAL        // 25, lo que se admite LEER del teléfono
  window.MAX_LADO_MATERIAL      // 1400px, y MAX_BYTES_MATERIAL 400 KB por página
  window.MAX_PAGINAS_MATERIAL   // 60
  window.TIPOS_DE_MATERIAL      // [{ ext, icono, nombre, via }, …]
  window.puertaDeMaterial(nombre)   // 'imagen' | 'pdf' | 'presentacion' | ''

  window.cargarLibreria(url)                  // el CDN, una sola vez y cuando hace falta
  window.paginasDeArchivo(file, avisar)       // → [blob, …] ya comprimidos
  window.paginasDePdf(file, decir)  window.paginasDePresentacion(file, decir)

  window.carpetaDeMaterial(evaluationId, nombre)   window.rutaDePagina(carpeta, i, ext)
  window.documentoDeRuta(archivo)  window.numeroDePagina(archivo)
  window.subirPaginaMaterial(blob, ruta)      // → { archivo, url }

  window.documentosDeMaterial(materiales)     // las filas, agrupadas en documentos
  window.materialPorGuardar                   // lo convertido y todavía sin subir
  window.bloqueDeConversion()  window.guardarMaterialPendiente()
  window.descartarMaterialPendiente()  window.quitarPaginaPendiente(i)
  window.abrirDocumentoMaterial(clave)  window.quitarMaterial(clave)
  ```

  **Una fila de `materiales_encuesta` es una página, no un archivo**, y las
  páginas de un mismo documento se agrupan **por su carpeta en el bucket**
  (`<encuesta>/<documento-y-la-hora>/001.webp`). De ahí sale la agrupación de la
  pantalla, así que **no hizo falta ninguna columna nueva** ni volver a correr
  ningún script: el número va con ceros delante para que el orden alfabético sea
  el orden de lectura. La tabla y el bucket siguen siendo los de
  `sql/materiales-encuesta.sql`, y sin correrlo el recuadro no se dibuja.

  **Lo que se subió antes de esto se queda como estaba**: son archivos sueltos,
  sin carpeta, y `documentoDeRuta` los reconoce por eso —dos tramos en la ruta y
  no tres—. Cada uno es su propio documento y se sigue enseñando como el enlace
  con `target="_blank"` que era; ni se convierten solos ni se borran solos. Ahí
  se ve de un vistazo de qué iba todo esto: «Manual de la prensa.pdf · 8.0 MB»
  encima de «procedimiento.pdf · 3 páginas · 30 KB».

  **Subir y quitar es de quien la imparte** —el administrador y quien la revisa,
  el mismo `puedeEditarDestinatarios` que decide los nombres del pase de lista,
  que son los dos que abren la hoja de edición—; **leerlo lo puede cualquiera**
  que abra la encuesta, que es para lo que está.

  **Y entre elegir el archivo y guardarlo hay un paso**, que no es un adorno:
  lo convertido se enseña en el propio recuadro —las páginas en miniatura, con
  su número y su peso total— y no se sube nada hasta que se pulsa «Guardar». Son
  tres razones y las tres pasan:

  - Una presentación se dibuja **de manera aproximada** (ver más abajo), así que
    quien la sube tiene que ver cómo quedó antes de que sea lo que lea la
    plantilla entera.
  - Un PDF de veinte páginas son veinte imágenes: aquí se dice cuánto va a
    ocupar **antes** de ocuparlo, que es de lo que iba todo esto.
  - Y se puede quitar la portada en blanco, la diapositiva de «Gracias» o la
    página que no venía al caso.

  Va **dentro del recuadro y no en otra hoja**, que apilar una hoja sobre la de
  la encuesta dejaría dos tiradores a la vista. Las miniaturas son
  `URL.createObjectURL` de los blobs ya comprimidos —lo que se ve es exactamente
  lo que se va a subir— y se sueltan con `revokeObjectURL` al guardar, al
  descartar y al abrir otra encuesta (`cargarMaterialesEncuesta`, que es por
  donde se pasa siempre).

  Ocho cosas que hay que mantener:

  - **El encogido es uno solo.** `window.comprimirDibujo(fuente, { maxLado,
    maxBytes })` en `1-config.js` comprime lo mismo la `<img>` de una foto que
    el `<canvas>` donde se acaba de pintar una página: las dos se dibujan con
    `drawImage` y las dos dicen su ancho y su alto. `optimizarImagen` es hoy
    leer el archivo a una `<img>` y llamarlo, así que **no hay dos maneras de
    comprimir en la aplicación** y lo que se ajuste aquí vale para las fotos de
    evaluación, las de refacciones y el material. **Safari en iOS no sabe hacer
    WebP y `toBlob` no devuelve null: devuelve un PNG**, así que la caída a
    JPEG mira el tipo del blob y no sólo si lo hubo. Sin eso el PNG ignoraba la
    calidad, el bucle sólo podía encoger las medidas —el material subido desde
    un iPhone salía borroso— y se guardaba como `.webp` siendo PNG. Y
    `subirPaginaMaterial` **reintenta tres veces**: en 4G una página de varias
    se cae a mitad de subida, y un «ya existe» de un intento anterior es éxito.
    Cada intento se dibuja **desde el original**: encoger lo ya encogido acumula pérdida, y en el texto pequeño
    de una diapositiva eso se lee.
  - **Las librerías se piden cuando hacen falta.** Son 1.5 MB entre las dos, así
    que no van en el `<head>`: `cargarLibreria` las cuelga del `<body>` la
    primera vez que alguien sube un PDF o una presentación, guardando **la
    promesa** —dos archivos seguidos no la piden dos veces— y **sin `?v=`**,
    como todo lo de un CDN. Un fallo **no** se guarda: sin red la primera vez,
    la segunda puede funcionar. De pdf.js va la versión **`legacy`**, que es la
    que trae UMD (`window.pdfjsLib`) y aguanta los Safari viejos; de la 4 en
    adelante sólo hay módulos ES, que aquí no se pueden cargar sin un paso de
    compilación.
  - **El PDF se pinta al doble y se encoge después.** Rasterizar justo al tamaño
    final deja el texto pequeño sucio; pintar al doble sólo cuesta memoria un
    instante. Y el lienzo de cada página **se suelta** (`width = height = 0`)
    antes de pintar la siguiente, o un PDF largo tumba el navegador del teléfono
    a media conversión.
  - **Una presentación queda aproximada, y se dice donde se está mirando.** La
    librería coloca el texto y las imágenes, pero no es PowerPoint: las fuentes
    de la empresa se sustituyen, las tablas pierden sus líneas y un gráfico o un
    SmartArt pueden salir a medias. El recuadro de revisión lo avisa en ámbar y
    manda a **exportar a PDF desde PowerPoint**, que es el camino que sale
    exacto. El `.ppt` de hace veinte años no lo lee ninguna librería del
    navegador y su aviso lo dice aparte.
  - **La presentación se dibuja fuera de la pantalla, pero dentro del
    documento.** html2canvas mide lo que hay en la maqueta, así que no vale
    `display:none`: el taller va en un `position:fixed` a −20000px que se quita
    en el `finally`. Y hay una espera de 400 ms antes de rasterizar, porque la
    librería termina de colocar sus imágenes un instante después de resolver.
  - **Se puede cancelar a media conversión, y se cancela por el avisador.** El
    botón deja `materialPorGuardar` en null, y la función que escribe «página 3
    de 20» —que la conversión llama antes de cada página— revienta a propósito
    con un error marcado `cancelada`, que el `catch` se traga sin decir nada. Es
    la única manera de parar el bucle sin meterle una bandera a cada conversor.
  - **Al subir van primero los archivos y después las filas**; al quitar,
    primero las filas y después los archivos, que es el orden de lo que no tiene
    vuelta atrás —el mismo de `eliminarEmpleado`—. Se quita el **documento
    entero**: todas las filas de su carpeta y todos sus archivos. Las escrituras
    cuentan las filas del `.select()`, que aquí escribe alguien que no es
    administrador. Un archivo que se quede sin ficha se retira desde
    **«Consumo»**, que reconoce a los huérfanos de este bucket comparando rutas
    completas.
  - **El campo se abre con un `<label for>`**, nunca con un `.click()` sobre el
    input escondido: en iOS ese click programático es indistinguible del toque
    fantasma de las ruedas. El estado de la conversión va en la nota de debajo y
    no en el rótulo del `<label>`: escribirle dentro se llevaría por delante su
    `for`, que es lo que lo hace pulsable. Y con algo esperando a guardarse la
    puerta se cierra —un solo `materialPorGuardar` no puede con dos documentos a
    la vez, y convertir es lento—.

  **La primera página del material es la portada de la hoja.** Lo primero que se
  ve al abrir una encuesta, a sangre y recortada por las esquinas de arriba, con
  el botón de cerrar flotando en su esquina y el título y la frecuencia debajo.
  El material estaba en un recuadro a media hoja y ahí se lo saltaba todo el
  mundo, que es justo lo que hay que mirar **antes** de contestarla.

  ```js
  window.hayPortadaEnLaHoja          // ¿la hay? lo mira el recuadro de abajo
  window.documentosConPortada(materiales)   // los convertidos, los que tienen página
  window.paginasDeLaPortada()        // todas las páginas de todos ellos
  window.pintarPortadaDeLaHoja()  window.quitarPortadaDeLaHoja()
  window.abrirPortadaMaterial()   window.portadaDeLaHojaRota()
  ```

  **Y es la puerta a todo lo demás**: tocarla abre el visor
  (`window.abrirVisorImagenes`, en `3-incidentes.js`, que es el de los
  incidentes generalizado a una lista de urls) con **todas** las páginas de
  **todos** los documentos convertidos, una debajo de otra y a pantalla completa
  —que es como se lee un documento y lo único de esta aplicación que va a
  pantalla completa a propósito—.

  Cinco cosas que hay que mantener:

  - **Va antes del encabezado y no dentro del cuerpo.** Es lo que la deja pegada
    al borde de arriba; dentro del cuerpo quedaría por debajo del encabezado y
    sin las esquinas de la hoja. El título y la frecuencia se quedan **debajo**,
    sobre blanco: encima de la imagen dependerían de un degradado y de qué
    portada toque, y aquí se leen siempre.
  - **El botón de cerrar es el mismo nodo, prestado.** Se mueve a la esquina de
    la portada en vez de dibujar otro, porque lo que hace cambia con la pantalla
    —la cruz cierra y la flecha retrocede— y dos botones serían dos sitios donde
    acordarse. Va sobre un disco oscuro: el azul de iOS sobre una diapositiva
    clara no se ve.
  - **La quita `encabezadoHojaEvaluaciones`**, que es por donde pasan las siete
    pantallas de la hoja, y no cada una: es lo mismo que hace con el lápiz y con
    los dos botones de una clasificación, y por lo mismo —si no, la portada de la
    encuesta anterior se quedaría encima de la lista—. Por eso
    `pintarPortadaDeLaHoja` se llama **al final** de la pantalla de la encuesta:
    puesta antes, el encabezado se la llevaría por delante.
  - **El tirador pasa a flotar sobre la imagen** y el relleno de arriba de la
    hoja se va a cero. Ese relleno lo pone cada hoja en su atributo `style`, así
    que la regla lleva `!important`: sin él quedarían 12px de blanco entre el
    borde y la imagen, que es justo lo que se vino a quitar.
  - **Si la portada no carga, `portadaDeLaHojaRota` rehace además el recuadro de
    abajo** —con `pintarMaterialEncuesta`, que ya sabe cuál es cada hueco—. Sin
    ese segundo paso, quien sólo lee se quedaría sin portada y sin recuadro, o
    sea sin ninguna manera de abrir el material.

  **Y abajo no se repite lo que ya está arriba.** La portada abre el visor con
  todo lo convertido, así que en la hoja de la encuesta el recuadro se queda con
  los **archivos sueltos** y nada más, que ésos no entran en el visor; sin
  ninguno no se dibuja. Donde hacen falta todos es en la hoja de edición, que es
  donde se agregan y se quitan: ahí no hay portada de la que sea copia ninguno.

  **Los demás documentos sí son una tarjeta con su portada a todo lo ancho y el
  pie debajo**, que es como se enseña un documento compartido en cualquier
  aplicación de mensajería. Eran un renglón con una miniatura de 34px al lado del
  nombre, y ahí la portada no llegaba a decir de qué iba: a ese tamaño una
  diapositiva es un cuadrito gris y todo el peso de reconocer el documento se lo
  llevaba su nombre de archivo, que es justo lo que menos se lee de él.

  Cuatro cosas que hay que mantener:

  - **La proporción de la portada es 16:9 y no otra.** Casi todo el material de
    aquí es una presentación, que es exactamente 16:9: así una diapositiva entra
    entera y no se le recortan los lados —a 16:10, el título de la plática de
    seguridad perdía la primera palabra—. Va con `object-fit: cover` y proporción
    fija porque sin eso una diapositiva apaisada y una página vertical dan dos
    tarjetas de alturas muy distintas y la lista deja de leerse; lo que se
    recorta de una página vertical es su pie, que es por lo que se ancla
    **arriba** (`object-position: center top`): el título es lo que la hace
    reconocible.
  - **La «✕» va encima de la portada**, en su esquina y sobre un disco oscuro:
    es el único sitio donde no le quita ancho al nombre, y debajo puede haber
    cualquier cosa —un ✕ gris sobre una diapositiva clara no se ve—. Sigue
    siendo **hermana** del enlace y no va dentro, que un botón dentro de un
    enlace no vale en HTML.
  - **Sin portada que enseñar se vuelve al renglón compacto**, con la clase
    `sin-portada`: lo subido antes de que el material se convirtiera en imágenes
    son archivos sueltos y no tienen página, y ahí una caja de proporción fija
    con un emoji centrado dentro no se lee como nada. A esa misma clase cae
    `window.portadaRota` cuando la imagen no carga —sin red, o borrada desde
    Storage—, que además cambia la portada por el emoji de siempre, y el
    documento que está de portada de la hoja. En ese renglón la imagen vuelve a
    ser miniatura de 34px, y su renglón de detalle a una sola línea.
  - **El nombre se deja llegar a dos renglones** en la tarjeta y se queda en uno
    en el renglón compacto: debajo de la portada hay ancho de sobra y
    «Presentación dojo de mantenimiento línea E3.pptx» cabe entero, que es lo que
    se perdía recortándolo siempre a una línea.

  Un formato nuevo se agrega a `TIPOS_DE_MATERIAL` con su `via`, que es lo único
  que decide por qué puerta entra. Un Word no entra por ninguna, ni el `.xls`
  antiguo: se exportan a PDF —o se guardan como `.xlsx`— y el aviso lo dice con
  esas palabras.

- **Una encuesta puede llevar enlaces, y la aplicación no copia lo que hay
  detrás.** Hay información que no puede salir de la empresa y vive en
  SharePoint, que Microsoft sólo abre desde los equipos de la empresa (Acceso
  Condicional de Entra ID). La encuesta guarda el **enlace** y nada más: desde un
  equipo de la empresa se abre, desde un teléfono personal Microsoft lo niega, y
  esa decisión no la toma esta aplicación. Se eligió así frente a leer
  SharePoint con Microsoft Graph, que habría pedido registrar la app con
  Sistemas.

  ```js
  window.enlacesDeEncuesta(ev)        // [{ titulo, url }], sólo http(s)
  window.bloqueDeEnlaces(enlaces)     // la lista de iOS, o '' sin enlaces
  window.urlDeEnlaceValida(url)  window.sitioDeEnlace(url)   // «SharePoint» o el dominio
  window.hayColumnaEnlaces()  window.camposConEnlaces(campos)
  window.pintarEnlacesEval(lista)  window.leerEnlacesEval()  // la hoja de edición → { enlaces, error }
  ```

  Cuatro cosas que hay que mantener:

  - **Nunca se copia a Supabase el contenido de un enlace protegido**: lo que
    se guarda ahí lo lee cualquiera con la clave `anon`, desde cualquier aparato.
  - **Sólo `http` y `https`** (`urlDeEnlaceValida`): un `javascript:` en un `href`
    sería código que corre al tocarlo. Sin «https://» delante se le pone, que es
    como se pega desde el teléfono.
  - **Se escriben en el campo «Enlaces» del grupo «Datos»**, debajo del material,
    y se leen en la hoja de la encuesta (debajo del material) y en la de
    contestar (encima de las preguntas; en la previa, los de la hoja de
    edición). Una copia los hereda: son los documentos de referencia, no de una
    vuelta. Una dirección inválida detiene el guardado y se marca en rojo.
  - **Un enlace no lleva miniatura, y se probó.** Se intentó pedir la del
    archivo desde el navegador de quien mira, con su sesión de Microsoft:
    `getpreview.ashx` responde 403 en este tenant y la API
    `_api/v2.1/shares/u!…/driveItem/thumbnails` responde «unauthenticated» aun
    abierta a mano en un equipo de la empresa con sesión —sólo acepta un token
    de OAuth, no la cookie—. Conseguir ese token es registrar la aplicación en
    Entra ID con Sistemas, así que se quitó en vez de dejarla haciendo
    peticiones que fallan en cada encuesta.
  - **La columna es `evaluations.enlaces`** (`sql/enlaces-de-encuesta.sql`,
    también en `supabase/migrations/`), y las consultas que no van con
    `select('*')` la encadenan con `camposConEnlaces`
    (`encuestaDeLaRespuesta`, `responderDirecto`). Sin ella el campo se esconde
    y no hay enlaces.

- **Cuánto ocupa todo esto en Supabase.** La cuenta es gratuita y tiene un tope
  —1 GB de archivos y 500 MB de base—, y hasta ahora no había manera de saber
  por dónde iba sin entrar al panel de Supabase, que es justo lo que no se hace
  hasta que algo deja de subir. Se entra por **«💾 Consumo»** del panel de
  administración y vive en `12-almacenamiento.js`, en la hoja
  `#modal-almacenamiento`.

  ```js
  window.BUCKETS_DE_LA_APP        // en 1-config.js: [{ id, nombre, borrable }, …]
  window.CUOTA_ARCHIVOS  window.CUOTA_BASE
  window.archivosDelBucket(bucket, tope)
  window.pedirALaBase(funcion, args)   // una rpc que puede no existir; null si no está
  window.SCRIPT_DE_FUNCION        // de qué script de sql/ es cada una
  window.falloDeLaBase            // { funcion: por qué no respondió }
  window.notaDeFallo(funcion)     // lo que se le dice a quien mira
  window.tomarMedidaDeConsumo()   // la medida entera, sin guardarla
  window.medirAlmacenamiento(forzar)   // la puerta: mide una vez y se la queda
  window.consumoAlmacenamiento    // lo medido; window.medicionDeConsumo, lo de camino
  window.medirEgreso(forzar)      // la otra puerta: el tráfico del ciclo, que es barato
  window.consumoDelCiclo          // lo pedido; window.medicionDeEgreso, lo de camino
  window.abrirConsumoAlmacenamiento(forzar)  window.cerrarConsumoAlmacenamiento()
  window.pantallaEnReposo()       // lo que se ve antes de medir: el botón y nada más
  window.remedirConsumo()         // lo que hacen los dos botones que miden
  window.antiguedadDeLaMedida(fecha)   // «hace 46 min», o '' si es de ahora
  window.pintarConsumo(html)      // sin argumento, la pantalla que toque
  window.abrirBucket(i)  window.volverAConsumo()
  window.limpiarHuerfanos()
  ```

  **Abrir la hoja no mide nada.** Medir es lo más caro que hace esta pantalla
  —cuatro funciones de la base, los listados de seis buckets y, para saber qué
  archivos no reclama nadie, hasta cuarenta páginas de respuestas—, y hacerlo al
  abrir obligaba a esperarlo entero antes de ver una sola cifra. Abrir es querer
  mirar, no pedir una medición:

  - **Con una medida tomada**, la pantalla sale entera en el primer fotograma y
    sin spinner; la medida sobrevive a cerrar la hoja, así que entrar a un
    bucket, salir y volver a entrar ya no cuesta dos mediciones completas para
    leer el mismo número. Lo listado de cada bucket va dentro de esa misma
    medida, de modo que tampoco se vuelve a pedir.
  - **Sin ninguna**, se queda en reposo (`window.pantallaEnReposo`) con el botón
    que la empieza. El del encabezado hace lo mismo, así que hay dos puertas a lo
    mismo y **ninguna se dispara sola**.

  Tres cosas que hay que mantener:

  - **El botón del encabezado no puede decir «volver a medir» antes de la
    primera medición.** Es un botón de icono, así que lo que hace lo cuentan su
    `title` y su `aria-label` y nada más; los escribe `pintarConsumo`, que es por
    donde pasan las dos pantallas.
  - **El aviso de un fallo lleva su botón debajo.** Sin él, la hoja se queda
    muerta hasta cerrarla y volver a abrirla.
  - **La pantalla en reposo no lleva rótulo**: lo diría por segunda vez, que el
    título de la hoja ya pone «Consumo» dos centímetros más arriba.

  **Pero el tráfico sí se pide al abrir, porque no cuesta nada.** «Datos
  descargados» salía dentro de la misma medida, así que para ver el gráfico del
  ciclo había que pagar antes los seis listados de buckets y el barrido de
  huérfanos —y con la hoja en reposo no se veía en absoluto—, cuando lo suyo es
  **una consulta** (`consumo_por_dia`) que devuelve treinta filas. Son dos
  medidas de dos cosas distintas y cada una tiene su puerta: `medirEgreso` la
  del ciclo y `medirAlmacenamiento` la de los archivos y la base, cada una con
  su caché y su promesa de camino, con las mismas reglas de arriba. La tarjeta
  del ciclo va siempre la primera y debajo lo que toque: lo medido, o la
  pantalla en reposo.

  Tres cosas que hay que mantener:

  - **`tomarMedidaDeConsumo` no pregunta por el tráfico.** Si vuelve a hacerlo,
    el gráfico del ciclo se queda otra vez detrás de la parte cara.
  - **Los dos botones fuerzan las dos**, que es lo que su nombre promete: quien
    pulsa «Volver a medir» quiere el número de ahora, y el del ciclo es el más
    barato de refrescar.
  - **Mientras la consulta va, la tarjeta dice «Midiendo el ciclo…»** en vez de
    no dibujarse: apareciendo de golpe un segundo después, empuja hacia abajo el
    botón de medir justo cuando el dedo va hacia él.

  Volver a preguntarle a la base son los dos botones —el del encabezado y el de
  la pantalla en reposo, que llaman al mismo `remedirConsumo`—, lo único que pasa
  `forzar` y lo que su nombre promete desde
  siempre; mientras lo hace **gira con `esta-actualizando` y se apaga**, como el
  botón de recargar del panel y por lo mismo —sin eso se ve igual que antes de
  pulsarlo, que es lo que lleva a pulsarlo otra vez—. Lo escribe
  `remedirConsumo`, nunca con `innerText`: eso le borraría el `<svg>`.

  Cuatro cosas que hay que mantener:

  - **De camino se guarda la promesa y no el resultado**, como las demás cachés
    de la aplicación: cerrar la hoja y volver a abrirla mientras se mide se
    engancha a la que ya va. **Una medición en curso se comparte también al
    forzar** —la que va es tan fresca como la que se lanzaría— y se suelta en un
    `finally`, o un fallo de red dejaría la pantalla devolviendo para siempre
    aquella promesa rota y sin manera de volver a medir.
  - **Cuándo se midió va en el subtítulo, y con su antigüedad detrás**: «Medido a
    las 07:24 a.m. · hace 46 min». La hora sola obliga a restarla contra el reloj
    de arriba para darse cuenta de que lo que se lee es de hace rato, y eso sólo
    empezó a pasar desde que la medida se guarda. Recién medida no se dice nada:
    un «hace 0 min» es ruido donde no hay ninguna duda.
  - **Después de quitar los huérfanos se vuelve a medir forzando.** La medida
    guardada cuenta los archivos que se acaban de borrar, así que dibujarla otra
    vez enseñaría el mismo total y los mismos huérfanos que ya no están.
  - **Dura lo que la pantalla**: vive en memoria y recargar el documento la tira,
    que es lo que tiene que pasar con una medida —es el dato de un instante, no
    un ajuste—.

  **Lo que se enseña es lo que cobra Supabase, y por eso se lo pregunta a la
  base.** La primera versión medía los archivos listándolos desde el cliente y
  la base sumando las tablas de `public`, y las dos cifras discrepaban de la
  página de uso de Supabase —decía 58 MB de base donde Supabase decía 366, y 425
  MB de archivos donde Supabase decía cero—. Una pantalla de consumo que no
  coincide con la factura no sirve para lo que está: para saber cuánto queda.

  Lo dan las cuatro funciones de `sql/consumo-almacenamiento.sql`, todas
  `security definer`, con el `search_path` fijado y de sólo lectura:

  ```
  tamano_base()       pg_database_size: el proyecto entero
  tamano_esquemas()   dónde está ese peso: public, storage, auth, realtime…
  tamano_tablas()     las tablas de public, una por una
  tamano_buckets()    los archivos, contados sobre storage.objects
  ```

  Y en `sql/consumo-datos.sql`, aparte, las dos del tráfico del mes
  —`sumar_consumo` y `consumo_por_dia`—, que se cuentan más abajo.

  **La base no es la suma de sus tablas.** Supabase cobra el archivo de base
  entero: los esquemas de sistema —`storage`, `auth`, `realtime`—, los catálogos
  y el espacio que las filas borradas dejan sin devolver, que en un proyecto con
  mucha escritura es la mayor parte. Sumar `public` daba una fracción y se leía
  como el total. Hoy la cifra es `pg_database_size` y **debajo va el desglose por
  esquema**, que es lo que explica que `public` sea una parte: sin él, ver un
  número cuatro veces mayor que la suma de las tablas parece un error.

  **Y los archivos se cuentan sobre `storage.objects`**, que es la fila de la que
  sale el `metadata.size` que devuelve la API al listar y la misma que suma
  Supabase. Es además una consulta en lugar de nueve vueltas de listado, y
  resuelve lo que desde el cliente no tiene arreglo: **un bucket cuya política no
  deje listarlo devuelve una lista vacía sin error**, indistinguible de un bucket
  vacío, así que salía en cero y se llevaba su peso del total sin decirlo. Desde
  la base sí se ve, y la pantalla de ese bucket dice que no lo puede listar en
  lugar de enseñar una lista vacía. **Si las dos cuentas no cuadran, manda ésta.**

  Un bucket que la base conozca y que no esté en `BUCKETS_DE_LA_APP` **entra
  igual en el total**, con su id por nombre: uno que nadie agregó a la lista
  seguiría ocupando sitio y quedándose fuera. La lista se sigue escribiendo a
  mano —`listBuckets()` no siempre está al alcance de la clave `anon`— pero ya
  no es lo que decide qué se cuenta, sólo cómo se llama cada uno.

  **Sin el script todo sigue en pie**: los archivos se listan desde el cliente
  como antes —el camino de `archivosDelBucket`— y la mitad de la base dice qué
  falta. El pie de la tarjeta de archivos **dice siempre de dónde salió la
  cifra**, que no es un adorno: es la diferencia entre un total corto y un total
  corto que además se cree.

  **Y contando desde el cliente el total se dibuja como un suelo**, con un
  **«Al menos»** en ámbar encima de la cifra (`.consumo-incierto`). Aquí es donde
  pasó de verdad: la pantalla decía «425.1 MB · 42% de 1.00 GB» con toda
  confianza mientras el bucket `signatures` —148.475 firmas, 343 MB— salía en
  cero porque su política no deja listarlo desde la aplicación. La cuota real iba
  por el **75%**. El aviso estaba en el pie desde el principio y no sirvió de
  nada, porque **lo que se lee es el número gordo**: la duda tiene que ir pegada a
  la cifra o no está en ningún sitio. Con la base contando, la tarjeta vuelve a ir
  a secas.

  Va en **su propio renglón y no dentro de la cifra**: el primer intento le metía
  un «≥» al número y un «al menos» al porcentaje, y en un iPhone de 375 partía a
  los dos en dos renglones —la cifra va a 1.9rem y en esa fila no sobra ancho—.
  Medido con «1000.0 MB · 100% de 1.00 GB», que es el peor caso, ninguno de los
  dos se parte; la tarjeta crece 12px, que es lo que ocupa el renglón.

  **Y dice el porqué, no «corre el script».** Ese consejo es correcto cuando el
  script no se ha corrido y una mentira cuando sí: pasó con `tamano_buckets`, que
  existía y fallaba por otra cosa, y la pantalla mandaba a correr un script ya
  corrido mientras las otras tres funciones respondían al lado —con el desglose
  por esquema dibujado justo debajo—. `pedirALaBase` se queda con el mensaje de
  la base en `window.falloDeLaBase` y `notaDeFallo` lo reparte en dos consejos,
  que es lo que son: **falta la función** —PostgREST lo dice con su propio código,
  «could not find … in the schema cache»— se arregla corriendo el script;
  cualquier otra cosa —una política que no deja leer `storage.objects`, un valor
  que no convierte— no, y decirlo así ahorra la vuelta entera.

  **Dos trampas de las funciones mismas**, las dos aprendidas del mismo par de
  capturas:

  - **`pg_total_relation_size` de una tabla ya incluye sus índices y su TOAST**,
    así que darle además su propio renglón a cada índice (`i`) y a cada tabla
    toast (`t`) los cuenta dos veces. `tamano_esquemas` lo hacía y su suma daba
    **527 MB dentro de una base de 334.8** —un desglose cuya suma pasa del total
    no es un desglose, y `public` decía 70.3 MB mientras sus propias tablas
    sumaban 58.2, que es exactamente el hueco de sus índices—. Hoy mira sólo
    `r`, `p` y `m`; con eso desaparece de la lista el esquema `pg_toast`, que
    nunca fue un sitio aparte donde se guarde nada.
  - **Un `::bigint` sobre un jsonb libre no se lleva por delante esa fila sino la
    consulta entera.** `metadata->>'size'` viene de Storage y basta un valor que
    no sea un entero para que `tamano_buckets` falle del todo y la pantalla se
    quede sin la cifra de **todos** los buckets por culpa de un archivo. Se
    comprueba con `~ '^[0-9]+$'` antes de convertir y lo que no lo sea cuenta
    como sin medida, que es lo que de verdad es.

  **Y `tamano_buckets` se cancela por tiempo agotado**, que no es ni un permiso
  ni un script que falte: PostgREST le pone plazo a cada consulta y recorrer
  `storage.objects` entero no cabe en él. `notaDeFallo` reconoce el caso y manda
  a mirar cuántas filas tiene esa tabla en la lista de abajo. Mientras tanto la
  pantalla cae al listado desde el cliente, que en este proyecto sí funciona.

  **Ese mensaje culpó primero al hinchado, y era falso.** La sospecha venía de
  que `storage` se lleva 264 MB de una base de 334.8; pero en cuanto la lista de
  tablas enseñó las filas, salió que `objects` tiene **150.210** y que eso son
  1.80 KB por fila, que es lo que pesa una fila de `storage.objects` —ruta,
  `metadata` jsonb, los tokens del camino—. La tabla no está hinchada: es que de
  verdad tiene ciento cincuenta mil filas, y por eso no cabe en el plazo. El
  aviso de hinchazón **no** salió, que es exactamente lo que su umbral promete.

  Es la lección de la investigación entera: **la pantalla dice el dato y quien
  mira saca la conclusión**. Un mensaje que aventura la causa manda a buscar un
  problema que puede no existir, así que hoy dice cuántas filas hay y dónde
  mirarlas, y nada más.

  **Y de dónde salían esas 150 mil filas:** 148.475 son del bucket `signatures`
  —una imagen de 2.4 KB por firma, 343 MB—, que es justo el bucket que la
  aplicación no puede listar. Así que las dos mitades del problema eran la misma:
  la consulta que podía ver ese bucket se cancelaba **por el tamaño de ese
  bucket**. Por eso el `case` de `tamano_buckets` pasó del regex a
  `jsonb_typeof`, que mira la etiqueta que el jsonb ya lleva en vez de convertir a
  texto y recorrerlo: no garantiza que quepa —el recorrido es el que es— pero es
  lo que se puede abaratar sin dejar de comprobar nada. Si aun así se cancela,
  queda subirle el plazo al rol `anon`, que es cosa de la cuenta y no del código.

  **Y las tablas son todas, no sólo las de `public`.** Ahí estaba el resto del
  problema: la pantalla enseñaba 58.5 MB de tablas debajo de una base de 334.8
  sin decir dónde estaban los otros 276. Los tres cuartos del peso de este
  proyecto viven en `storage`, que es de Supabase y no aparecía en ninguna lista;
  el desglose por esquema decía cuál, pero no qué tabla. `tamano_tablas` mira hoy
  todos los esquemas y cada fila dice **de dónde es y cuántas filas tiene**, que
  hacen falta las dos: sin el esquema no se sabe que `objects` no es de esta
  aplicación, y sin las filas un número grande no dice si es mucho. «264 MB ·
  1735 filas» se lee solo.

  ```js
  window.MIN_BYTES_HINCHAZON  window.MIN_MUERTAS
  window.estaHinchada(tabla)        // ¿más filas muertas que vivas?
  window.avisoDeHinchazon(tablas)   // el recuadro, o '' si no hay ninguna
  ```

  **Una tabla hinchada es la que tiene más filas muertas que vivas**, y eso lo
  dicen `n_live_tup` y `n_dead_tup` del recolector de estadísticas, que no
  cuestan ningún recorrido. Es lo que separa una tabla grande de una que sobra:
  una fila borrada no devuelve su sitio hasta que alguien lo recoge y el archivo
  de la tabla no encoge solo, así que se puede acabar con cientos de MB para
  describir unos miles de registros —y con una consulta que ya no cabe en su
  plazo, que es de donde salió todo esto—.

  **El umbral es conservador a propósito**: tiene que pesar de verdad y las
  muertas tienen que ser muchas y ganarle a las vivas. Este aviso manda a alguien
  a correr un `VACUUM FULL`, que bloquea la tabla mientras corre, así que **no
  puede equivocarse**. Por eso se compara con las filas vivas y no con el peso
  por fila, que es justo lo que habría fallado aquí: `objects` pesa 264 MB y
  parecía el caso de libro, y son 150.210 filas legítimas. En este proyecto **no
  se señala ninguna tabla**, y está bien: `incident_signatures` son 145.355 filas
  de 361 bytes —una fila de cruce por empleado y registro, 455 × 319, sin ninguna
  imagen dentro— y `lineas` con doce filas y nueve mil muertas no es un problema
  de nadie.

  `sql/diagnostico-storage.sql` se queda para mirarlo desde el editor SQL con más
  detalle —datos contra índices, la última vez que pasó el autovacuum—, y **sólo
  mira**.

  **Cada función se borra antes de crearse, y hace falta.** `create or replace`
  sólo sirve mientras la función no cambie de forma: en cuanto se le añade una
  columna al `returns table`, Postgres responde «42P13: cannot change return type
  of existing function» y **el script entero se queda sin correr**, porque el
  editor de Supabase lo envuelve en una transacción. Pasó al añadirle el esquema
  y las filas a `tamano_tablas`, y con un `drop … if exists` delante da igual
  cuántas veces se corra y cuánto haya cambiado. Los `grant` van al final por lo
  mismo: un `drop` se lleva los permisos por delante.

  `archivosDelBucket` se queda, porque los archivos de un bucket se siguen
  listando **al entrar a él** —con la cuenta ya hecha por la base, traerse mil
  setecientos nombres para dibujar cincuenta es cobrarle a todo el mundo lo que
  mira uno—, y hace las dos cosas que `list()` no hace solo: **pagina de mil en
  mil** —el tope de PostgREST, y fotos de refacciones lo pasa de largo— y **baja
  a las subcarpetas**, que llegan como entradas sin `id` y sin metadata; el
  material vive bajo el id de su encuesta, así que sin recorrerlas ese bucket
  parecería vacío. El `.emptyFolderPlaceholder` que Supabase deja en una carpeta
  vacía no cuenta. Va **bucket por bucket y no en paralelo** cuando le toca medir
  entero: son seis listados de hasta miles de filas, y desde un teléfono en 4G
  lanzarlos a la vez es la manera de que alguno se caiga por tiempo. Lo listado
  se queda en el nodo del bucket, así que volver a entrar no lo vuelve a pedir.

  **Es de consulta, con una sola excepción: los huérfanos.** Un huérfano es un
  archivo que está en un bucket y que **ninguna fila de la base nombra**: no lo
  enseña ninguna pantalla, no lo reclama nadie y sólo ocupa sitio. Ésos sí se
  retiran desde aquí, y es lo único que impide que esos buckets crezcan para
  siempre.

  Son **dos**, cada uno con su propio dueño:

  - **`materiales-evaluaciones`**, cuyas fichas son las filas de
    `materiales_encuesta` (la columna `archivo`).
  - **`fotos-evaluaciones`** —las evidencias y las firmas—, cuyas fichas son las
    URL que viven dentro de `answers_json`.

  ```js
  window.GRACIA_HUERFANOS_MS        // 24 h: lo que tiene que llevar subido
  window.MAX_PAGINAS_COMPROBACION   // 40, o sea 40.000 respuestas
  window.rutaDeUrlDeBucket(url, bucket)
  window.rutasDeFotosEnRespuesta(valor, bucket, donde)
  await window.fotosUsadasEnRespuestas()   // Set de rutas, o null si no se pudo
  ```

  **De dónde salen.** Los deja el camino de error de una subida —el archivo sube
  y la fila no llega a guardarse, que es el orden a propósito— y, sobre todo,
  **todo lo que se borra**: una respuesta eliminada, una encuesta borrada con
  todas las suyas o el barrido del historial de una persona se llevan la fila y
  dejan el archivo dentro. Con una firma por persona y por capacitación eso son
  miles de archivos al año en una cuenta de 1 GB, y antes no había manera de
  recuperarlos: el bucket de las fotos ni siquiera daba permiso de borrado.

  **Tres cosas tienen que cumplirse a la vez para retirar un archivo**, y las
  tres son la diferencia entre limpiar y destruir una constancia:

  - **Haber leído entero lo que podría nombrarlo.** Si la consulta falla o se
    agotan las páginas, `fotosUsadasEnRespuestas` devuelve **null** y ese bucket
    **no ofrece ningún huérfano**: un archivo que no se llegó a mirar parecería
    no tener dueño. La pantalla lo dice en su propio aviso —«Sin comprobar»— y
    lo dice **aunque no haya nada que ofrecer**, que callarlo dejaría creer que
    ahí está todo revisado.
  - **Que no lo nombre nadie.** No se recorren todas las respuestas de la
    empresa: sólo las de las encuestas que pueden guardar una URL ahí —las que
    llevan alguna pregunta de evidencia o de firma, más las «por área», que es
    donde vivió la vieja `__foto_area`—. El recorrido entra en los objetos de
    dentro, que `__comentarios` es uno y lo que venga mañana puede serlo.
  - **Que lleve subido más de un día.** El archivo se sube **antes** que la fila
    que lo nombra, así que durante unos segundos uno legítimo es indistinguible
    de uno sin dueño: sin esta espera, limpiar justo mientras alguien envía una
    encuesta le borraría la firma que acaba de trazar. Un archivo **sin fecha
    tampoco se toca** —la comparación con `NaN` es falsa, que es lo que hay que
    hacer ante la duda—.

  **El borrado va bucket a bucket** (`remove` es de uno solo) y **cuenta las
  filas que devuelve**: una política que lo rechace no da error, simplemente no
  borra nada, y entonces se dice **qué bucket se resistió y qué script le
  falta**. Es la trampa de RLS de siempre.

  **La política de borrado de `fotos-evaluaciones` es nueva** y su script se
  corre a mano (`sql/fotos-evaluaciones.sql`, que se puede correr las veces que
  haga falta). Ahí no hubo borrado durante mucho tiempo y la razón era buena
  —una foto es constancia—; lo que se vio después es que sin él el bucket sólo
  puede crecer. **Lo que protege hoy a una foto con dueño no es la política sino
  la aplicación**, con las tres reglas de arriba; quien prefiera el trato de
  antes no corre ese bloque y la limpieza dirá que no la dejan borrar.

  Lo que tiene dueño **no se borra desde esta pantalla**, y no por timidez: un
  material se quita **desde su encuesta**, que además se lleva su ficha
  —borrarlo aquí dejaría la fila apuntando al vacío—, y una foto o una firma se
  van con la respuesta que las nombra. Los otros cuatro buckets no dan permiso
  de borrado en su script y ahí no se toca nada. La pantalla dice dónde está el
  peso; quitar lo que tiene dueño se hace donde vive.

  Aquí **sí hay umbrales de color** —verde hasta el 70%, ámbar hasta el 90, rojo
  de ahí—, al revés que la barra del pase de lista: una cuota es un tope de
  verdad, y pintar de rojo el 60% de asistencia sería inventarse uno que nadie
  definió.

  Son **dos pantallas en un solo overlay**, como la hoja de evaluaciones: el
  resumen y los archivos de un bucket, con el botón de volver del encabezado
  escondido en la primera —con `hidden`, así que depende de la regla
  `.ios-boton-icono[hidden]` de `estilos.css`—. La lista de un bucket enseña los
  **cincuenta más pesados**: de ahí para abajo lo que queda no mueve la aguja, y
  dibujar mil doscientas filas sí se nota.

- **Toda la información de la plantilla se gestiona desde el panel.** El
  personal, los departamentos, los puestos, los encargos, las áreas, las plantas
  con sus líneas y la cadena de mando: todo eso decide a quién le toca una
  encuesta, quién la califica y quién firma un registro, y hasta ahora sólo se
  editaba —cuando se podía— desde el panel de refacciones, que es otro
  documento. Un departamento mal escrito partía en dos las estadísticas y la
  única salida era el editor SQL de Supabase. Se entra por **«👥 Gestionar
  información»** del panel de administración y vive en `13-gestion.js`, en la
  hoja `#modal-gestion`.

  ```js
  window.gestionDatos        // { empleados, areas, plantas, lineas }, se lee sin consultar
  window.rutaGestion         // la pila de pantallas; la última es la que se ve
  window.PANTALLAS_GESTION   // { menu, personal, ficha, catalogo, valor, areas, area,
                             //   lineas, planta, linea, supervisores, equipo }
  window.irAGestion(p)  window.volverEnGestion()  window.pintarGestion(html)
  window.escribirGestion(consulta, queEs)   // cuenta las filas del .select()
  window.hacerEnGestion(queEs, trabajo)     // apaga botones, recarga y vuelve
  ```

  **Son once pantallas en un solo overlay**, como la hoja de evaluaciones y la
  de consumo: apilar hojas dejaría dos tiradores a la vista. Todas se dibujan en
  `#cuerpo-gestion` con `innerHTML`, así que los ids de dentro existen sólo
  mientras la que los usa está a la vista. Por dónde se pasó lo lleva la pila
  `rutaGestion`, y de ahí sale la flecha de volver del encabezado; una pantalla
  nueva se añade a `PANTALLAS_GESTION` y devuelve `{ titulo, subtitulo, html,
  buscar, contador, mas, guardar, borrar }` —los tres últimos son los botones
  del encabezado, que se enganchan desde JavaScript porque cambian con la
  pantalla—.

  Siete cosas que hay que mantener:

  - **Lo compartido con refacciones vive en `1-config.js`.** Aquella pantalla
    tuvo la primera ficha de empleado y ésta es otro documento, así que
    `consultarEmpleados`, `COLUMNAS_OPCIONALES_EMPLEADO`, `normalizarIdsLineas`,
    `RASTROS_DEL_EMPLEADO` y el borrado entero
    (`window.eliminarEmpleadoConHistorial(emp, avisar)`) se mudaron allí. Dos
    copias de esa lista de rastros es lo que dejaría historial sin dueño en
    cuanto una se quedara atrás: **toda tabla nueva que guarde a una persona por
    su número se añade a la de `1-config.js` y a ninguna otra**.
  - **Toda escritura cuenta las filas del `.select()`**, con
    `window.escribirGestion`: PostgREST responde con éxito a un update o un
    delete que las políticas de RLS rechazan —afecta a cero filas— y sin ese
    conteo la pantalla diría «guardado» mientras el cambio nunca llegó.
  - **Los chips se repintan solos, no la ficha entera.** Los encargos y las
    líneas son listas y viven en `window.fichaGestion` mientras la ficha está a
    la vista (`pintarEncargosFicha`, `pintarLineasFicha`): rehacer el formulario
    a cada toque se llevaría por delante lo escrito y sin guardar. Y a una ficha
    se puede volver desde más adentro —su equipo, y de ahí la ficha de otro—,
    así que `pintarGestion` repone ese estado si es de otra persona.
  - **El buscador vive fuera del cuerpo que se repinta**, como el de la pantalla
    de certificación y por lo mismo: dentro, cada letra se llevaría el foco por
    delante.
  - **La fila de esta hoja no es suya: es `.lista-ios` / `.fila-ios`**, la
    tarjeta blanca con sus renglones, su icono, su detalle y su chevron. Se
    llamaba `.gestion-*` mientras la usó sólo aquí; desde que las dos acciones
    del administrador de la hoja de evaluaciones se dibujan igual, el nombre no
    es de ninguna pantalla. Una lista nueva la reusa en vez de copiarla.
  - **Los catálogos de texto libre no tienen tabla detrás.** El departamento, el
    puesto y el encargo viajan en la ficha de cada persona, así que renombrar
    uno es reescribir todas las que lo llevan —los encargos, uno a uno, que son
    una lista dentro de la fila— y sólo salen los que alguien lleva puestos. La
    aplicación los compara **letra por letra**, así que al renombrar se avisa de
    los dos casos: si el nombre nuevo ya existe clavado, los dos quedan
    fusionados; si sólo se escribe **casi** igual —«PRODUCCION» y «Producción»—,
    quedarán como dos, que es justo lo que parte en dos las estadísticas.
  - **Lo que tiene tabla se apaga antes que borrarse.** Un área con gente dentro
    no ofrece el bote de basura —se apaga, y así deja de ofrecerse sin tocar de
    dónde salió cada respuesta—; una planta con líneas y una línea con gente,
    tampoco. Lo que no lleva a nadie sí se borra.
  - **La cadena de mando no se muerde la cola.** `supervisor_id` guarda el
    `employee_id` de texto, y al guardar la ficha se comprueba que el jefe
    elegido no dependa ya de esa persona: media aplicación recorre esa cadena.
    La pantalla de supervisores avisa además de lo que ya está torcido —ciclos,
    jefes de baja con gente a cargo y fichas que apuntan a un número que no está
    en la plantilla—.

  **Un departamento entero se da de baja de un toque**, desde su pantalla
  («Estado», `window.estadoDepartamentoGestion(activar)`): es la misma baja de
  la casilla «Activo» de la ficha —`is_active` en false, con todo el historial
  intacto— aplicada a toda su gente, y «Reactivar a todo el departamento» la
  deshace. Sólo existe para departamentos, que es lo que se cierra (una línea
  que se desmonta, un turno que desaparece); un puesto o un encargo no. **Quien
  la da no se da de baja a sí mismo** —se compara con el `id` de
  `usuarioLogueado`, que es el `employee_id`—, y el aviso previo cuenta a la
  gente de **otros** departamentos que se quedaría con su jefe de baja, que es
  lo que la pantalla de supervisores señala después. La escritura es una sola
  (`in('id', …)`) y compara las filas devueltas con las pedidas: una política
  puede dejar pasar unas y no otras.

  El área que se escribe a mano en una ficha **se da de alta antes de guardarla**:
  la columna guarda su id y no su nombre. Y al terminar cualquier escritura se
  rehace la caché del panel de detrás (`cargarDatosEmpleados`,
  `invalidarCacheDashboard` y `empleadosLoginCache` vacío): la plantilla decide
  quién ve qué, y dejarla vieja es enseñar el organigrama de antes hasta la
  próxima recarga.

- **Ya no se relanza ninguna encuesta, pero lo relanzado sigue contando como se
  relanzó.** Hubo una hoja —«Relanzar encuesta», en el panel de detalles— que
  volvía a pedir una encuesta a todo el que la tuviera asignada sellando el
  instante en `evaluations.relaunched_at`: toda respuesta anterior dejaba de
  cerrar el pendiente sin dejar de existir. Se quitó cuando el **«+» del detalle
  de una clasificación** aprendió a crear una encuesta **copiando otra** —con la
  fecha de hoy en el título—, que es mejor manera de repetir una junta o una
  auditoría: cada vuelta queda con su propia lista, su propio pase de lista y su
  propio historial, en vez de mezclar dos eventos en una encuesta. Con la hoja
  se fueron `window.puedeRelanzarEncuesta`, `#modal-relanzar-encuesta` y las
  tres funciones que la abrían, la llenaban y la guardaban.

  **Lo que se queda es la lectura**, en `1-config.js`, y no se puede quitar:

  ```js
  window.fechaDeRelanzamiento(ev)            // Date, o null
  window.respuestaTrasRelanzar(ev, resp)     // ¿esta respuesta todavía cuenta?
  window.respuestasTrasRelanzar(ev, respuestas)
  window.camposConRelanzamiento(campos)      // la columna, en las consultas
  ```

  Las encuestas que ya se relanzaron llevan su instante puesto en la base, y
  dejar de mirarlo **cerraría de golpe los pendientes que ese relanzamiento
  abrió**. Lo siguen mirando `esEvaluacionPendiente` —de donde lo heredan la
  pantalla de pendientes, el badge del panel y las tarjetas del equipo— y el
  pase de lista, que por eso cuenta sólo la vuelta en curso. Las consultas que
  deciden un pendiente siguen encadenando `camposConRelanzamiento`
  (`7-pendientes.js` y `2b-core-dashboard.js`): sin la columna todo se comporta
  como si nunca se hubiera relanzado nada, que es lo de siempre.

  Su script, `sql/relanzar-encuesta.sql`, se queda por lo mismo: documenta una
  columna que se sigue leyendo.

  **La rama `'relanzada'` de `esEvaluacionPendiente` también se queda**, y sigue
  haciendo dos cosas. A quien ya la había contestado no le dice «Nunca
  contestada» —sería mentirle: la contestó, y la racha de periodos omitidos no
  es suya— y le apaga la etiqueta roja de «cuándo apareció el pendiente», que
  diría «Hoy» en el rojo de lo urgente. No puede desaparecer aunque haga tan
  poco: sin ella el pendiente cae al `else` que anuncia el vencimiento, y una
  encuesta de «única vez» no tiene periodo, así que diría «Vence en 0 días».

- **Quién manda en las refacciones.** El permiso para ver todas las
  solicitudes de la empresa —y para repartirlas entre atendedores desde el
  mapa— no va por puesto sino por **encargo extra**: en «Configurar permisos»
  se marcan los encargos que autorizan y los tiene quien los lleve en su ficha.
  La regla vive en `1-config.js` porque la usan dos documentos distintos,
  `10-refacciones.html` y `11-mapa-activos.html`, que no comparten más
  JavaScript que ese archivo:

  ```js
  await window.tienePermisoRefacciones()            // se los pregunta a la base
  await window.tienePermisoRefacciones(misEncargos) // si ya se tienen a mano
  ```

  Los encargos del usuario **no se leen de `usuarioLogueado`**: la sesión dura
  treinta días y un encargo asignado después no aparecería ahí. El panel los
  saca de su caché de empleados y se los pasa al helper; el mapa, que no tiene
  esa caché, deja que el helper los consulte. El modo administrador es aparte:
  viaja en `sessionStorage` y sigue valiendo al pasar de una pantalla a la
  otra (ver más arriba).
- **No toda clasificación se certifica, y eso se decide por clasificación.**
  Certificar es de una clasificación entera —se da fe de lo que alguien
  contestó en «Seguridad» ese periodo—, así que la decisión no vive en la
  encuesta sino en la tabla `clasificaciones_certificacion`, con el nombre
  normalizado por llave. La que no tiene fila se certifica, que es lo de
  siempre: sólo hacen falta filas para las que se apaguen.

  ```js
  await window.cargarCertificacionDeClasificaciones()   // llena la caché
  window.clasificacionSeCertifica(nombre)               // sin esperar a nadie
  await window.guardarCertificacionDeClasificacion(nombre, requiere)
  ```

  Se enciende y se apaga desde el conmutador que sale al elegir una
  clasificación en **«⭐ Certificar por Clasificación»**; apagada, la pantalla
  no lista a nadie y lo dice. Las encuestas de esa clasificación se siguen
  contestando, calificando y contando en las estadísticas.

  `estadoCertificacion` lo pregunta **sin poder esperar**, así que la caché se
  llena antes: `cargarVistaEvaluaciones` y `abrirExpedienteEmpleado` la piden
  al entrar, y la pantalla de certificar la relee de la base cada vez que se
  abre, porque es la que la cambia. Mientras no esté cargada, todo se
  certifica: es lo que hacía antes y lo que deja la aplicación en pie sin la
  tabla.

  El script es `sql/clasificaciones-certificacion.sql`. Hubo antes una columna
  `evaluations.requires_certification` que hacía esto por encuesta; ya no la
  lee nadie y se puede borrar.

  **El puntaje mínimo es cosa aparte**, y lo dice `requires_min_score` con la
  misma forma: nula o `true` es lo de siempre, `false` quita el mínimo. Las dos
  banderas son **independientes** y así se presentan: una encuesta puede no
  certificarse y aun así exigir el 80% —de ahí sale el plazo para repetirla—, y
  al revés, certificarse con el puntaje que sea porque se contesta para dejar
  constancia y no para aprobar. Ninguna casilla apaga a la otra; lo único que
  las ata es que la columna llega en el mismo script.

  ```js
  window.exigeMinimo(ev)   // sin encuesta a mano, exige
  ```

  Se mira en tres sitios: al resumir la certificación (`estadoCertificacion`,
  que manda la respuesta a `certificables` o a `bajoUmbral`), en la puerta de
  una respuesta suelta (`motivoNoAplicable`, por donde pasan tanto certificar
  de una en una como el lote) y en el plazo de reintento. En los dos primeros
  la encuesta se busca en `window.encuestaEnCache`, y si no aparece se exige el
  mínimo: es preferible no dar por buena una respuesta que dar por buena la que
  no se debía.

  **Y cuánto tiempo hay para reponerla** lo dice `retry_days`, en días. En 0
  —el valor por defecto— no pasa nada. Con un número, una respuesta ya
  calificada por debajo del mínimo vuelve a salir en los pendientes de quien la
  contestó, con la insignia «Repetir en 3 días»:

  ```js
  window.reintentoDeRespuesta(ev, resp, fecha)   // null si no hay nada que reponer
  ```

  Se engancha en `esEvaluacionPendiente`, justo detrás de «mal revisada» y por
  las mismas razones: la contestó, pero no cuenta. Con eso lo heredan la
  pantalla de pendientes, el badge del panel y el calendario sin tocarlos; lo
  que sí hubo que hacer es pasarle la encuesta —quinto argumento— y traerse
  `review_status` y `grades_json` en las dos consultas de respuestas, porque
  sin el puntaje no se sabe si hay que reponerla.

  **Y el plazo no sobrevive a su periodo.** Ir por encima del periodo significa
  que mientras corre **esconde** al del periodo que toque, y eso sólo vale
  dentro del suyo: una mensual reprobada en agosto se seguía pidiendo en
  septiembre —y tapaba la de septiembre—, cuando lo que quedaba por hacer ya no
  era reponer aquélla sino contestar la de este mes, que es la misma encuesta
  otra vez y ya con las contramedidas puestas. Por eso `reintentoDeRespuesta`
  mira además si la respuesta sigue siendo del periodo vigente de la encuesta
  (`periodoDeEncuesta`) y, si no, devuelve null: el plazo **se apaga solo** al
  cambiar el periodo y el pendiente vuelve a ser el del periodo, sin nada que
  limpiar ni ninguna fecha que sellar. Lo que sacó aquella respuesta se sigue
  leyendo en su historial.

  Las de **«única vez» no tienen periodo siguiente** que lo sustituya, y
  `periodoDeEncuesta` las resuelve como «alguna vez» —desde el origen del
  tiempo—, así que ahí el plazo corre hasta agotarse, que es lo de siempre. Lo
  decide `ev.frequency`, y es la trampa de la columna que no se pidió: llega
  `undefined`, la encuesta se lee como de «única vez» y el plazo vuelve a
  sobrevivir al periodo. Las tres consultas que deciden un pendiente ya la
  traen —es de donde sale el tercer argumento de `esEvaluacionPendiente`—, y
  ahí se degrada igual que el periodo, que sin frecuencia tampoco se calcula.

  **Tres cosas tienen que llegarle o el plazo se dispara donde no debe**, y las
  tres se colaron alguna vez:

  - **`requires_min_score`, en la consulta.** `exigeMinimo` lo lee del objeto
    de la encuesta, así que una columna que no se pidió llega `undefined` y eso
    no es `false`: se pedía repetir hasta las encuestas que tienen apagado el
    mínimo. Toda consulta que vaya a decidir un pendiente arma sus columnas con
    `window.camposConMinimo(...)`, encadenado con `camposConReintento` —lo
    hacen `7-pendientes.js` y `2b-core-dashboard.js`—.
  - **Alguna pregunta calificada.** `calcularScoreRespuesta` devuelve 0 tanto
    cuando se falló todo como cuando no hay nada que calificar, y las dos cosas
    no son lo mismo: una encuesta de modo jefe hecha sólo de evidencias
    fotográficas se guarda ya `'Revisado'` con `grades_json` vacío y pedía
    repetirse para siempre. Lo tapa `window.tieneCalificaciones(resp)`, en
    `1-config.js`, antes de mirar el puntaje.
  - **Que quien mira sea quien la contesta**, que es el sexto argumento de
    `esEvaluacionPendiente` (`contestaQuienMira`). Reponer una respuesta le
    toca a quien la contesta, y en una encuesta de modo jefe no es el evaluado
    sino su jefe: al evaluado le salía «Esperando evaluación» con la insignia
    de repetir y un botón que no resuelve nada, y del lado del jefe no aparecía
    porque su consulta de respuestas del equipo no traía `review_status` ni
    `grades_json`. Nadie podía quitarlo. Hoy la de modo jefe se repone desde
    «Evaluar a …», con la nota en tercera persona, y la de modo `self` desde el
    panel del propio interesado. Lo demás —el periodo, la racha, «mal
    revisada»— no depende de quién mire y se decide igual para los dos.

  **Un pendiente de reintento se explica solo.** «Vuelve a contestarla» no le
  dice nada a quien ya la contestó, así que la tarjeta sustituye el bloque del
  periodo por el de `window.bloqueDeReintento(reintento, vencida, persona)`, en
  `7-pendientes.js`, que dice las cuatro cosas que faltan: **que el pendiente
  se reactivó** —y no que falte contestarla—, por qué —qué sacó contra qué se
  pide—, hasta cuándo hay —o desde cuándo venció, y entonces en rojo— y **qué
  se espera que haga**, que es generar contramedidas para lo que salió mal y
  volver a evaluar, no repetir la misma respuesta. Esa última línea va aparte,
  en `.pendiente-nota-accion`. El puntaje salió de la insignia porque ahí sólo
  cabe el plazo, y el botón dice «Repetir» en vez de «Responder».

  Con `persona` el mismo bloque habla de un tercero —«Se reactivó por la baja
  puntuación de Luis», «acuerda con Luis las contramedidas»—: es la encuesta de
  modo jefe, que la repone quien evalúa y no el evaluado. Lo pasa la tarjeta
  «Evaluar a …» con el nombre de pila del colaborador.

  Ese bloque es `.pendiente-nota` —en `estilos.css`, con su variante
  `.vencida`— y va como **una fila más del `.card-header`**, nunca dentro de
  `.card-info`. Cualquier explicación nueva que se le quiera poner a un
  pendiente va igual.

  **El plazo se cuenta desde que se envió, no desde que se calificó**: la base
  no guarda cuándo se calificó. Si la revisión tarda más que el plazo, el
  pendiente sale igual pero ya vencido —visible y accionable—; lo que no puede
  pasar es que no salga. Para contarlo desde la calificación haría falta una
  columna `reviewed_at` sellada al calificar.

  Las tres columnas van en `sql/certificacion-por-encuesta.sql`, que se puede
  correr las veces que haga falta —cada una se crea sólo si no está—. Sin
  correrlo, todas las encuestas se consideran certificables y con mínimo, sin
  plazo de reintento —como hasta ahora— y los controles se quedan apagados
  avisando de qué falta.
- **Cada clasificación puede llevar un objetivo, y lo pone el administrador.**
  Es lo que se le pide a la clasificación en el periodo, y es de uno de cuatro
  tipos —uno o ninguno por clasificación—:

  - **Participación**: qué parte de la gente a la que le tocan sus encuestas las
    contestó (p. ej. 100%).
  - **Resultado mínimo**: el resultado de la clasificación, con lo no contestado
    en cero —la misma cifra de la tarjeta— (p. ej. 80%).
  - **Una persona por grupo**: en cada grupo de jefe inmediato, al menos una
    persona llega al mínimo (p. ej. 80%).
  - **Licencias obtenidas**: cada encuesta es una licencia —«Trabajo en
    alturas»— y la obtiene quien la contesta con la calificación mínima o más
    (p. ej. 80%). No es una meta: se cuenta cuántas hay.

  Se pone con la **diana** del encabezado de la hoja de detalle de una
  clasificación (`#btn-objetivo-clasif`, y `#btn-objetivo-hoja-eval` en la
  pantalla de una clasificación de la hoja de evaluaciones), que abre la hoja
  `#modal-objetivo-clasif` —montada la primera vez que se pide—. La engancha
  `botonesDeClasificacion`, como al ojo y al «+», y sólo en modo administrador;
  al guardar o cerrar se vuelve a la hoja de detalle con `opciones.volver`.

  ```js
  window.TIPOS_DE_OBJETIVO  window.tipoDeObjetivo(valor)
  await window.cargarObjetivosDeClasificaciones()   // la caché; `true` la rehace
  window.objetivoDeClasificacion(nombre)            // { tipo, meta } o null, sin esperar
  await window.guardarObjetivoDeClasificacion(nombre, objetivo)   // null lo quita
  window.textoDeObjetivo(obj)
  window.medirObjetivo(obj, filas, respuestas, referencia, padrones)
  // → { tipo, meta, valor, cumple, texto, faltan }
  window.bloqueDeObjetivo(grupo)   // el recuadro de la hoja de detalle
  window.objetivoDeSemana(i, clave)   // en la presentación, con memoria
  ```

  Vive en `clasificaciones_objetivo`, con el nombre normalizado por llave —el
  molde de `clasificaciones_certificacion`—, y su script es
  `sql/objetivos-por-clasificacion.sql`, que se corre a mano. Sin él ninguna
  clasificación tiene objetivo y la hoja de definirlo lo dice y no deja guardar.
  Las escrituras cuentan las filas del `.select()`.

  **Se mide con las cifras de la tarjeta del administrador**
  (`resumenDeEncuestaAdmin` y `totalDeEncuestasAdmin`, con los padrones de
  `padronesDeLaTarjeta`), así que no puede discrepar de ella. La de grupos mide
  a cada persona con la regla de la planta —su última respuesta de cada
  encuesta en su periodo, cero en lo no contestado, sin contar lo contestado y
  sin calificar—, la agrupa por su `supId` y da por cumplido un grupo en cuanto
  uno de los suyos llega al mínimo; el objetivo se cumple cuando cumplen todos.
  **Quien no tiene jefe no forma grupo** y queda fuera de la cuenta.

  Se enseña en dos sitios, y en los dos sólo administrando, que es cuando se
  tienen las respuestas de toda la empresa: en la **hoja de detalle**, debajo
  del resultado, con su barra, la marca de la meta, si se cumple y —en la de
  grupos— qué jefes tienen el grupo sin nadie al mínimo; y en la **diapositiva
  de la clasificación** de la presentación, en una píldora verde o roja debajo
  de la de la diferencia con el periodo anterior. La hoja mide el periodo
  elegido en la gráfica de la tarjeta, o el de ahora; la presentación, el
  cierre de la semana o el mes que se mira. La caché la piden
  `cargarEncuestasAsignadas` y `abrirPresentacion`.

  **Una clasificación de licencias se lee por cuántas, no por su porcentaje.**
  Su porcentaje —el de la tarjeta, con lo no contestado en cero— sale bajísimo
  por construcción: a casi nadie le toca casi ninguna licencia todavía, y un
  «0 → 0» en la reflexión se leía como un fracaso cuando lo que se quería saber
  era cuántas se habían obtenido. Por eso:

  ```js
  window.esClasificacionDeLicencias(nombre)   // en 1-config.js
  window.bloqueDeLicencias(obj, medida)       // el recuadro de la hoja de detalle
  window.licenciasDeSemana(i, clave)          // la medida en la presentación, o null
  ```

  - **Se cuenta gente por licencia**: quien tiene alguna respuesta calificada
    con el mínimo o más en el periodo de esa encuesta —una de «única vez» es
    desde siempre— y hasta el instante que se mira. La aprobó una vez y la
    tiene, aunque después la reprobara; quien la obtuvo y ya no está en el
    padrón la sigue contando. Las respuestas de apoyo por vacaciones no cuentan:
    una licencia es de quien la sacó. `medirObjetivo` devuelve `valor` (cuántas),
    `total` (padrón más esos ajenos), `cumple` en null y `porEncuesta`.
  - **En la hoja de detalle** va en azul y sin «se cumple»: la cifra, «de N»
    a quienes les aplica, su barra y una fila por licencia.
  - **En la presentación** el anillo de su diapositiva dice cuántas, en azul,
    con la diferencia en licencias contra el periodo anterior; sus filas «Por
    encuesta» y su fila de la diapositiva de la planta dicen «N de M». En la
    reflexión, su fila de «Vs. el periodo anterior» dice «12 → 23» en azul, va
    siempre —al final y sin recortarse— y **no entra en ninguna cuenta de la
    meta**: ni en «Lejos de la meta», ni en cuántas están en la meta, ni en las
    preguntas, ni en las peores clasificaciones del departamento.
  - **Y dice de qué está hecho el «de N»** (`desglose`). «0 de 171» al lado de
    «53 de 171 respuestas» se leía como que 53 ya habían tomado el curso: eran
    53 respuestas **esperando calificación**, que todavía no son licencia de
    nadie. Cada persona del total cae en uno de cinco montones, mirados en este
    orden y ganando el primero —quien reprobó y volvió a contestarla espera su
    calificación—: **obtenidas**, **por calificar**, **bajo el mínimo**,
    **esperan curso** (`estadoDeCursoPrevio`) y **sin contestar**. Suman el
    total; una anulada no cuenta como contestada, y fuera del padrón sólo sigue
    contando quien la obtuvo. Aparte va **`sinDecidir`**
    (`window.sinDecidirSiAplica(ev)`, en `1-config.js`): los candidatos que no
    han dicho si les aplica, que no están en el total pero pueden sumarse.

    En la diapositiva sustituye a «N de M respuestas · N encuestas» al lado del
    anillo, sin los montones vacíos —«obtenidas» va siempre— y con «sin decir si
    aplica» debajo de una raya. El anillo y la barra de cada encuesta llevan
    además, detrás del azul, **lo que espera calificación en naranja claro**,
    que es lo que puede volverse licencia en cuanto se revise: son dos anillos
    apilados, y el de encima va sin pista (`pista: null`, que los dos
    traductores entienden). En la hoja de detalle va en un renglón debajo de la
    barra. `abrirPresentacion` pide la caché de decisiones para lo de aparte.
  - **En la reflexión, cada clasificación con objetivo dice cuál** en un
    renglón gris debajo de su nombre («Objetivo: participación 100%»), con el
    mismo texto corto que la píldora de su diapositiva
    (`window.textoCortoDeObjetivo`): la cifra se lee sabiendo contra qué se mide.
  - **Y la cifra de esa fila es la de su objetivo**
    (`window.cifraDeObjetivoEnReflexion`): «77/90 → 78/90» y «▲ 1» en una de
    «1 por grupo», la participación en una de participación y el resultado, con
    su «%», en una de resultado o sin objetivo. El orden de la columna sale de
    esa diferencia —la de grupos, pasada a porcentaje para poder compararla—;
    las preguntas siguen hablando del resultado (`delta`), que es de lo que
    dicen «caer N puntos».
  - **Lo que no cambia es la cifra de la planta**, que sigue promediando todas
    las clasificaciones como la tarjeta del panel, o las dos discreparían.

- **Certificar es de una persona y de un periodo.** Certificar quiere decir dar
  fe de que las respuestas de alguien son verídicas, así que la unidad es
  **clasificación × empleado × periodo**. Sin el periodo, el sello de enero
  seguiría valiendo en diciembre, que es justo lo que hacía la insignia vieja:
  tomaba la última respuesta calificada que hubiera —`.find()` sobre la lista
  ordenada por fecha— sin mirar en qué periodo caía, así que la certificada de
  julio tapaba la de agosto sin revisar, y una anulada reciente ni siquiera la
  tumbaba porque `.find()` también se la saltaba.

  La regla vive en `1-config.js` porque la usan el panel del usuario y las
  pantallas del administrador:

  ```js
  window.estadoCertificacion(encuestasQueLeTocan, susRespuestas, fecha)
  // → { estado, total, contestadas, certificadas, observadas, calificadas,
  //     bajoUmbral, sinCalificar, sinContestar, periodo, periodoFechas,
  //     certificables }
  window.insigniaCertificacion(resumen)   // el mismo texto en todas las pantallas
  ```

  Una clasificación puede mezclar frecuencias, así que **no hay un periodo de la
  clasificación**: cada encuesta se mira en el suyo con
  `window.periodoDeEncuesta(ev, fecha)`, que se apoya en el `periodoVigente` de
  `7-pendientes.js` —se carga después que `1-config.js`, pero para cuando
  alguien llama ya está puesto—. Las de `once` cuentan «alguna vez». El nombre
  del periodo que se enseña sale de la encuesta más frecuente del grupo, que es
  la que marca el ritmo de revisión.

  Los cinco estados son `vacio`, `proceso`, `lista`, `certificada` y
  `observaciones`. El último manda sobre todos: una anulada o mal revisada hay
  que resolverla antes de dar nada por bueno, y antes se veía igual que
  «todavía no».

  **La verdad sigue en `evaluation_responses.review_status`**, que es lo que
  leen estadísticas, pendientes y dashboard. Certificar una clasificación
  (`window.certificarClasificacionExpediente`) sella esas respuestas una por
  una, con las mismas reglas que `motivoNoAplicable()` —nada que no se pudiera
  hacer respuesta por respuesta, y el umbral de
  `window.UMBRAL_CERTIFICACION`—. Lo que añade la tabla
  `certificaciones_clasificacion` (script en `sql/`) es el **acta**: quién dio
  fe, cuándo y de qué periodo, que antes no quedaba en ningún lado. La insignia
  **no** se lee del acta sino de las respuestas: si mañana se anula una, la
  clasificación deja de estar certificada aunque el acta siga guardada, que es
  lo correcto para una auditoría. Si la tabla todavía no existe porque el
  script no se ha corrido, la certificación se hace igual y sólo se avisa de
  que no hubo constancia.

  La clasificación es texto libre —un `input` con datalist, sin catálogo—, así
  que todo lo que la compare o la guarde pasa por
  `window.normalizarClasificacion()`. Aun así, renombrarla en una sola encuesta
  parte el grupo y deja las actas viejas colgando de un nombre que ya no existe.

  Se certifica desde dos sitios, y los dos son del modo administrador:
  **«⭐ Certificar por Clasificación»** (`abrirCertificacionPorClasificacion`)
  toma una clasificación y enseña a quien la tiene lista; y el **expediente por
  empleado** trae el mismo botón en su bloque de «listas para certificar», para
  resolver a una persona sin salir de ahí.

  Esa pantalla tiene **dos modos**. En reposo lista **sólo a los que están
  listos**, acotables por departamento; los demás estados se cuentan en el
  encabezado pero no se listan, porque se certifica de una persona en una
  persona y ver a los cuarenta que aún no han contestado no ayuda a encontrar
  al que sí. **En cuanto se escribe algo en el buscador aparece cualquiera**,
  en el estado que sea y de cualquier departamento —si escribes un nombre es
  porque quieres ver a esa persona, no que te digan que no califica—, y su
  renglón dice qué le falta con `window.faltaParaCertificar(resumen)`. La
  búsqueda **se salta el filtro de departamento** a propósito y lo avisa en el
  encabezado.

  Tiene además **dos vistas** (`#vista-cert`): «Por certificar», que es lo de
  arriba, y «Certificadas», que lista a quien ya tiene la clasificación cerrada
  en ese periodo. Y un **selector de periodo** para mirar hacia atrás, que sale
  de `window.periodosDeClasificacion(encuestas, cuantos)`: los últimos doce
  periodos del ritmo de la clasificación —el de su encuesta más frecuente,
  `window.encuestaQueMarcaElRitmo()`—, cada uno con la **fecha de referencia**
  que hay que pasarle a `estadoCertificacion`, que es el último instante del
  periodo y no su inicio, para que caiga dentro aunque ya esté cerrado. Los
  periodos pasados se nombran por su fecha (`window.etiquetaDePeriodo`) porque
  `periodoVigente` los llama a todos «este mes».

  Cambiar de periodo **recarga**, porque cambian las respuestas que hay que
  traerse: la consulta lleva `gte` y también `lt`, o mirando atrás se traería
  todo lo posterior para nada. Certificar un periodo cerrado se puede, y el
  aviso de confirmación lo dice.

  La vista de certificadas es la única que lee la tabla de actas
  (`window.actasDeClasificacion`), y sólo para el renglón de «Dio fe Fulano ·
  fecha»: quién sale en la lista se sigue decidiendo por las respuestas. Sin la
  tabla, la lista se dibuja igual y ese renglón dice sólo cuántas encuestas
  cubre.

  A quien no está listo no se le ofrece el botón de certificar ni casilla: se
  entra a su expediente desde «Abrir» y se resuelve allí. El buscador y el
  desplegable viven **fuera** de `#cuerpo-certificacion` porque repintar la
  lista se los llevaría por delante y el foco se perdería a cada letra; el
  desplegable se arma con los departamentos de toda la gente a la que le toca
  la clasificación, no sólo de los listos, para que no se vacíe según se van
  certificando. Nada viene marcado de entrada y «Marcar todas» sólo alcanza a
  los listos que se están viendo: con un filtro puesto, marcar a los que
  quedaron fuera sería marcar a ciegas. `window.certificarSoloA(id)` es el
  atajo de un toque y entra por la misma función que el lote —devolviendo su
  promesa, o nadie podría esperar a que termine ni enterarse de un fallo—. El primero acota la consulta con
  `.in('evaluation_id', …)` y un `.gte('submitted_at', …)` calculado del
  periodo más temprano en juego: sin eso se traería el historial completo de
  toda la empresa. Una encuesta de `once` no se puede acotar —su periodo es
  «desde siempre»— y entonces no se filtra por fecha.

  **A quién le toca una encuesta también vive en `1-config.js`**
  (`window.leTocaEstaEncuesta(ev, empleado, tieneEquipo)`), y por lo mismo: el
  administrador tiene que preguntarlo de otras personas, y dos copias de la
  regla acabarían certificando un juego de encuestas distinto del que ve el
  interesado. Acota por destinatarios concretos (`target_employees`, que manda
  sobre todo lo demás), por puesto y por departamento; una lista vacía o con
  `'ALL'` no acota nada.

  Esa acotación de tres reglas es hoy **`window.esCandidataDeEncuesta`**, y
  `leTocaEstaEncuesta` es eso más lo que esa persona contestó a «¿te aplica esta
  encuesta?» —se cuenta más abajo, con esa casilla—. Toda pantalla siguió
  preguntando por `leTocaEstaEncuesta` y se enteró sola; quien necesite la lista
  de **candidatos** —a quién se le preguntaría, que no es lo mismo que a quién le
  toca— pregunta por la otra.

  **`is_obligatory` no tiene nada que ver con a quién le toca.** Significa que
  no se puede dejar sin contestar —así lo dice la casilla del formulario, «Si
  se desactiva, será opcional»—, y lo usan las estadísticas para el aviso de
  «¡Faltan Obligatorias!». Esta regla llevaba un `if (ev.is_obligatory !==
  false) return true;` que salía **antes** de mirar el puesto, así que una
  encuesta obligatoria dirigida a ciertos puestos se le contaba a todo el
  mundo: de ahí que el avance de una clasificación dijera «6 de 7» a quien
  sólo tenía seis. Era la única regla del proyecto que lo hacía —el dashboard,
  los pendientes y las estadísticas siempre respetaron puesto y
  departamento—, y ya no.

  Quien pregunte por una persona concreta tiene que filtrar con ella: el
  expediente por empleado contaba todas las encuestas de la clasificación sin
  mirar si le tocaban, y por eso su aviso de certificación decía que quedaba
  una sin contestar que esa persona nunca tuvo asignada. Toda consulta que
  vaya a usar esta regla necesita traerse `mode`, `is_obligatory`,
  `target_employees`, `target_positions` y `target_departments`.

  **`encuestaDeLaRespuesta` se traía cuatro columnas y ninguna de ésas**, y es
  la trampa de siempre: una columna que no se pidió llega `undefined`, y
  `leTocaEstaEncuesta` lo lee como «no acota nada». Con la encuesta traída por
  ahí, una dirigida a doce personas le tocaba a la plantilla entera: el pase de
  lista de su hoja decía «4 de 455» y el botón de responder le salía
  a cualquiera que la abriera. **Por la lista no se notaba** —`evalCache` se
  trae la fila entera con `select('*')`—, así que fallaba o no según por dónde
  se hubiera entrado, que es lo que lo hacía parecer cosa de la pantalla.

  **Y le faltaba `frequency`, que es de donde sale el periodo.** Sin ella,
  `periodoDeEncuesta` resuelve la encuesta como de «única vez» —«alguna vez»,
  desde el origen del tiempo—, y esa pantalla se quedaba diciendo tres cosas
  distintas de la misma encuesta: el subtítulo del encabezado ponía «Única vez»
  mientras su renglón de la lista decía «Mensual»; el recuadro de la empresa
  contaba **todas** las respuestas que ha tenido nunca —«126/126 · 78%» donde el
  mes en curso iba por «44/95 · 36%»—, y de paso inflaba el divisor con los
  `ajenos`, que en una encuesta de «alguna vez» son todos los que contestaron
  alguna vez y ya no están en el padrón; y cada punto de su gráfica salía
  acumulado en vez de ser el de su periodo, o sea una línea que sólo puede
  subir. `created_at` va con ella —es lo que decide si la encuesta ya existía en
  el periodo de cada punto—, y `description` y `evaluates_area` van porque son
  el recuadro gris de esa misma pantalla, que sin pedirlas no enseñaba la
  descripción ni decía que mide por área.

  **Las estadísticas usan esta misma regla, en los cinco sitios donde deciden
  qué está asignado**: el conteo de asignadas, el filtro de respuestas, el
  radar y los dos desgloses por colaborador. Antes cada uno miraba sólo puesto
  y departamento, así que una encuesta dirigida a tres personas concretas —o
  una de modo jefe— se le contaba como asignada a la plantilla entera. Eso
  engordaba el denominador y hacía que «Certificadas» del desglose no cuadrara
  con el panel de certificación: con los mismos datos, uno decía 50% y el otro
  100%. `tieneEquipoDirecto` recorre la plantilla, así que se resuelve una vez
  por persona y no una vez por encuesta.

  Queda una diferencia a propósito: en modo administrador las estadísticas
  incluyen las encuestas apagadas y el panel de certificación nunca. Es la
  regla de `active` de más arriba, y por eso un administrador puede ver
  números distintos en las dos pantallas si hay encuestas inactivas.

  `window.sanitizeForHTML` se mudó de `4b-evaluaciones-stats.js` a
  `1-config.js`: lo usan las pantallas del administrador, que se cargan antes,
  y un ayudante de escapado no puede depender del orden de carga.

- **Una encuesta inactiva sigue existiendo, pero sólo para el administrador.**
  La columna `active` de `evaluations` decide quién la ve: apagada, la encuesta
  desaparece de la lista, de los pendientes, de las encuestas atrasadas y de
  las estadísticas de todo el mundo salvo de quien tenga el modo administrador
  encendido. Sus respuestas no se tocan y volver a encenderla la devuelve tal
  cual estaba, que es lo que la separa de borrarla.

  ```js
  window.encuestaActiva(ev)   // en 1-config.js; si el campo no vino, activa
  ```

  **Se apaga y se enciende en un solo sitio: la casilla «Activa» del grupo
  «Opciones» de la hoja de crear y editar**, que `guardarNuevaEvaluacion`
  escribe con el resto del formulario y `editarEvaluacion` carga con
  `encuestaActiva`. Plegado, el renglón del grupo lo dice —«Obligatoria · Exige
  80% · Inactiva»—, así que no hay que abrirlo para saberlo.

  Su renglón de la lista tuvo un botón que lo cambiaba de un toque
  (`alternarEncuestaActiva`), y se quitó: era el mismo interruptor por otra
  puerta, y en cuanto se quedó solo en la fila —fuera el lápiz, fuera el bote de
  basura— pasó a leerse como el de eliminar, primero siendo un 🚫 y después un
  ojo tachado. Con él se fueron sus dos iconos y la regla `.encuesta-boton svg`.
  La contrapartida es que apagarla ya no es un toque sino guardar la hoja; a
  cambio, el único sitio donde se decide quién ve una encuesta es el mismo donde
  se decide todo lo demás de ella.

  Los pendientes salen de dos sitios y hay que apagar los dos. Las consultas
  que preguntan **qué encuesta falta por contestar** parten de `evaluations` y
  ya filtraban por `active` (`2b-core-dashboard.js`, `7-pendientes.js`,
  `6-calendario.js`). Las que preguntan **qué respuesta falta por calificar**
  parten de `evaluation_responses`, que no tiene ese campo: se traen `active`
  en el embebido —`evaluations(title, active)`— y descartan al dibujar
  («Revisión: …» y «Mal Revisada: …» en `7-pendientes.js`), o acotan por
  `evaluation_id` a las encendidas (el badge `countPorCalificar` de
  `2b-core-dashboard.js`). Si el embebido viene vacío porque la encuesta ya no
  existe, el pendiente se deja pasar, que es como estaba antes. **Toda consulta
  nueva que liste encuestas o respuestas a un usuario tiene que filtrar
  igual.**

  La lista de `4-evaluaciones-base.js` es la excepción: se trae también las
  inactivas y las esconde al dibujar. Filtrarlas en la consulta ataría
  `window.evalCache` al modo que hubiera al cargarla, y encender el modo
  administrador no la invalida. La cronología de esa misma pantalla sí recibe
  la lista completa: sólo la usa para saber de qué clasificación era cada
  respuesta ya contestada, y apagar una encuesta no borra el historial de
  nadie.

  Lo que no mira `active` es el calendario: una encuesta programada a una
  persona concreta en `scheduled_evaluations` sigue apareciendo en su día
  aunque después se apague la encuesta. Esa programación es una asignación
  explícita y se cancela desde el propio calendario.
- **Una encuesta puede contestarse una sola vez.** Hay encuestas que se
  contestan **una vez y ya**: una firma de enterado, un pase de lista, un acta
  de capacitación. Ahí volver a contestarla no añade nada y estropea lo que hay
  —quedan dos respuestas de la misma persona y **la que cuenta es la última**,
  así que una segunda vuelta descuidada tapa la buena—. La aplicación, en
  cambio, siempre le ofreció «Volver a Responder» a quien ya había contestado,
  sin manera de impedirlo.

  Es la casilla **«🔒 Una sola respuesta»** del grupo «Opciones» de la hoja de
  crear y editar, y la columna es `evaluations.una_sola_respuesta`, cuyo script
  (`sql/una-sola-respuesta.sql`) se corre a mano.

  ```js
  window.esDeUnaSolaRespuesta(ev)      // nula o false es lo de siempre
  window.respuestaQueYaCuenta(ev, respuestasSuyas, fecha)   // la que cierra la puerta, o null
  window.puedeResponderla(ev, respuestasSuyas, fecha)
  window.hayColumnaUnaRespuesta()  window.camposConUnaRespuesta(campos)
  ```

  **Se cuenta por periodo, no por vida de la encuesta.** Una mensual con esto
  puesto se contesta una vez **al mes**: si no, la frecuencia dejaría de
  significar nada. Una de «única vez» no tiene periodo siguiente
  —`periodoDeEncuesta` la resuelve como «alguna vez»—, así que ahí una es una y
  se acabó, que es el caso para el que se hizo.

  **Y las de antes de un relanzamiento no cuentan**, como en todo lo demás: esa
  vuelta nombra otro evento, así que la puerta se vuelve a abrir.

  Cinco cosas que hay que mantener:

  - **El botón no es el guardia.** La pantalla de la encuesta cambia el botón
    por el aviso de «Ya la contestaste el …», pero quien decide de verdad es
    **`responderDirecto`**, que lo vuelve a preguntar antes de abrir la hoja: un
    `disabled` se quita desde la consola, la hoja pudo quedarse abierta desde
    antes de contestarla y al panel de pendientes se llega por otras puertas.
  - **Esa comprobación sólo consulta si la encuesta lo pide.** La consulta de
    las respuestas propias va **detrás** de mirar la bandera, así que a las
    demás encuestas no se les cobra una vuelta más a la base por un freno que no
    les toca.
  - **En lugar del botón va el aviso, no el botón apagado.** Un bloque de color
    a todo lo ancho que no hace nada es un blanco muerto en el sitio de la
    acción principal. El aviso dice la fecha, y a la respuesta se llega por la
    cifra del encabezado, que ya lleva a ella.
  - **No se pide repetir lo que sólo se contesta una vez.** Las dos casillas son
    independientes y se pueden marcar a la vez sin querer, y entonces se
    contradicen: el pendiente diría «Repetir» y el botón se negaría a abrir la
    encuesta, dejando a esa persona con un pendiente que **nadie puede
    quitarle**. `reintentoDeRespuesta` devuelve null en cuanto ve la bandera:
    manda la que cierra la puerta, que es la que se eligió a sabiendas. Lo que
    sacó se sigue leyendo en su historial y su clasificación sigue sin
    certificarse.
  - **Toda consulta que decida un pendiente encadena `camposConUnaRespuesta`**,
    y `encuestaDeLaRespuesta` también. Es la trampa de `requires_min_score` otra
    vez, y aquí muerde en los dos sentidos: sin la columna, la encuesta cerrada
    se deja contestar otra vez desde la pantalla de la encuesta, y el plazo de
    reintento vuelve a dispararse sobre ella. La encadenan
    `cargarVistaPendientes` (`7-pendientes.js`), `calcularPendientesBatch` y
    `cargarEncuestasAsignadas` (`2b-core-dashboard.js`) y
    `encuestaDeLaRespuesta` (`4-evaluaciones-admin.js`).

  **Una copia sí la hereda**, al revés que la fecha de vigencia: es una forma de
  ser de la encuesta —un acta se contesta una vez, y su copia del mes que viene
  también— y no un instante que se quede viejo al copiarla.

  **El modo jefe se queda fuera**, y es la única pantalla donde el freno no
  aplica: ahí quien contesta es el jefe sobre **cada** colaborador, así que «una
  sola» sería una por colaborador y eso se decide en la pantalla de elegir a
  quién se evalúa, que hoy no lo mira. Marcar la casilla en una encuesta de modo
  jefe no rompe nada; simplemente no hace nada.

  Sin correr el script todo se comporta como antes —se puede volver a contestar
  siempre— y **la casilla se queda apagada y desmarcada** diciendo qué falta
  (`avisarSiFaltaColumnaUnaRespuesta`), que es el mismo molde que la vigencia y
  el umbral.

- **Una encuesta puede preguntar antes si le aplica a quien la recibe.** A quién
  le toca lo deciden tres cosas —el puesto, el departamento y la lista de
  nombres— y hay encuestas donde ninguna de las tres lo sabe: quién trabaja en
  alturas, quién maneja montacargas, quién opera la prensa. Esa lista no la tiene
  el catálogo y sí la tiene cada persona, así que había que preguntárselo por
  fuera y escribirla a mano en «A quién va dirigida», encuesta por encuesta y
  otra vez cada que alguien cambia de trabajo.

  Es la casilla **«🙋 Pregunta si le aplica»** del grupo «Opciones» de la hoja de
  crear y editar. Con ella puesta, la encuesta se dirige como siempre y **eso
  pasa a ser la lista de candidatos**: a cada uno le sale la pregunta en sus
  pendientes, y su respuesta decide.

  - **Sí** → queda asignado, y de ahí en adelante la encuesta se comporta como
    cualquier otra: le sale su pendiente, cuenta en su panel y entra en el padrón.
  - **No** → se le quita el pendiente y la encuesta deja de ser suya: no cuenta
    en su panel, ni en el padrón, ni en sus estadísticas, ni se le exige para
    certificar su clasificación.

  ```js
  window.preguntaSiAplica(ev)                         // ¿esta encuesta pregunta?
  window.esCandidataDeEncuesta(ev, emp, tieneEquipo)  // a quién se le preguntaría (la regla de siempre)
  window.leTocaEstaEncuesta(ev, emp, tieneEquipo)     // a quién le toca de verdad
  window.leTocaDecidirSiAplica(ev, emp, tieneEquipo)  // a quién le falta contestarla
  window.descartoLaEncuesta(ev, emp, tieneEquipo)     // quién dijo que no
  window.pasoDeAplica(ev, empleadoId)                 // 'adelante' | 'preguntar' | 'fuera'

  await window.cargarDecisionesDeAplica()   // la caché; `true` la rehace
  window.decisionDeAplica(evId, empId)      // true | false | null | undefined
  await window.guardarDecisionDeAplica(evId, empId, aplica)
  window.responderSiAplica(evId, aplica)    // los botones, en las dos pantallas
  ```

  **`leTocaEstaEncuesta` se partió en dos, y ahí está todo.** Lo que antes era
  esa función es hoy `esCandidataDeEncuesta` —el puesto, el departamento y la
  lista de nombres, sin tocar una coma— y `leTocaEstaEncuesta` es eso **más** lo
  que contestó esa persona. Por eso no hubo que ir pantalla por pantalla: el
  panel, la lista, el padrón, la certificación, el expediente y los cinco sitios
  donde las estadísticas cuentan asignadas preguntan todos por ahí, y todos se
  enteraron a la vez.

  **Quien no ha contestado todavía no está asignado**, y eso es lo que separa
  esta casilla de un simple filtro: lo suyo es la pregunta, no la encuesta. Si
  contara como asignado, una encuesta dirigida a toda la plantilla arrastraría
  455 personas en el padrón hasta que el último contestara, y su porcentaje no
  diría nada.

  **La decisión va en su propia tabla y no en `target_employees`.** Escribir ahí
  a quien dice que sí parecería lo natural —es la columna de a quién va dirigida,
  y es lo que hace el pase de lista al agregar a alguien— y rompería la encuesta
  por dos lados. Una lista de nombres **manda sobre el puesto y el departamento**,
  así que el primer «sí» de una encuesta dirigida a «todo PRODUCCION» la
  congelaría en esa sola persona y nadie más volvería a verla —es la misma trampa
  que el pase de lista avisa antes de congelar—. Y aquí escribe **cada empleado
  la suya**: una columna de la fila de la encuesta la escriben todos a la vez y
  el último en guardar se lleva por delante lo que contestaron los demás, que es
  la lección de `consumo_por_dia`. Una fila por persona no se pisa.

  **Se pregunta una vez, no por periodo.** Que la encuesta de alturas te aplique
  es cosa de en qué trabajas, no del mes que corre: volver a preguntarlo cada
  periodo sería un pendiente nuevo para repetir la misma respuesta. Por eso la
  tabla no guarda periodo ninguno.

  **Y por eso hay que poder desdecirse**, que es lo que evita el callejón sin
  salida: un toque en «No me aplica» retira la encuesta para siempre, y sin
  vuelta atrás quien se equivocó de botón —o cambió de trabajo— se queda sin
  ella. La vuelta vive en **la pantalla de la encuesta**, y para llegar a ella
  **la lista la sigue enseñando**: con el neutro, el renglón «Marcaste que no te
  aplica» y al final de su clasificación. Al revés también —«Ya no me aplica»,
  debajo del botón de responder— porque la asignación la pidió esa persona y no
  la decidió nadie más. Lo contestado **no se borra**: se queda en su historial.

  Seis cosas que hay que mantener:

  - **La pregunta se dibuja en un solo sitio.** Sale en dos —la tarjeta del panel
    de pendientes y la pantalla de la encuesta— y las dos llaman a
    `window.bloqueDePreguntaAplica`: dos copias acabarían diciendo cosas
    distintas de lo mismo. Sus dos botones **pesan igual** y van en la misma
    fila: una encuesta que no te aplica no es un descuido ni la salida de
    emergencia, es la mitad de lo que se está preguntando.
  - **La caché se pide una vez por sesión** —la promesa, no el resultado—, como
    las ventanas de asistencia y los revisores de una clasificación, porque
    `leTocaEstaEncuesta` es síncrona y la llaman el badge del panel, los
    pendientes y el padrón sin poder esperar. La piden
    `cargarVistaPendientes`, `calcularPendientesBatch`, `cargarEncuestasAsignadas`,
    `cargarVistaEvaluaciones`, `encuestaDeLaRespuesta`, `abrirExpedienteEmpleado`,
    `abrirCertificacionPorClasificacion` y `cargarStatsEncuestasGlobales`.

    **Mientras no esté cargada, la encuesta le toca a todos sus candidatos**, que
    es lo de antes: `decisionDeAplica` devuelve `undefined` y `pasoDeAplica` dice
    'adelante'. Equivocarse hacia enseñar la encuesta es preferible a esconderle
    la suya a la plantilla entera porque una consulta no respondió —y es además
    lo que deja la aplicación en pie sin el script corrido—.
  - **Toda consulta que decida un pendiente encadena `camposConAplica`.** Es la
    trampa de `requires_min_score` otra vez, y aquí muerde de los dos lados: sin
    la columna, la encuesta que pregunta se le asigna a quien ni siquiera ha
    dicho que le aplique, y la que alguien descartó le vuelve a salir. La
    encadenan `cargarVistaPendientes`, `calcularPendientesBatch`,
    `cargarEncuestasAsignadas`, `encuestaDeLaRespuesta`, `responderDirecto`, el
    expediente y la pantalla de certificar.
  - **El botón no es el guardia.** `responderDirecto` vuelve a preguntarlo antes
    de abrir el cuestionario, igual que con «una sola respuesta» y por lo mismo:
    un `disabled` se quita desde la consola, la hoja pudo quedarse abierta desde
    antes y al panel de pendientes se llega por otras puertas.
  - **El badge cuenta la pregunta como el pendiente que es.** Pasa por el mismo
    `pasoDeAplica` que el panel de pendientes, así que las dos cifras no pueden
    discrepar: la de quien no ha decidido suma uno, la de quien dijo que no no
    suma nada.
  - **Y la pregunta va por delante de `is_obligatory`.** Una encuesta opcional no
    se exige, así que ni el badge ni la hoja de pendientes la pedían nunca —y con
    el freno de «¿te aplica?» dentro de ese `if`, tampoco preguntaban—: la
    encuesta de alturas marcada como opcional no le salía a nadie y su recuadro
    «Le aplica a» se quedaba en nadie para siempre, sin ninguna puerta desde la
    que decir que sí. Son dos cosas distintas: la casilla dice **si se puede
    dejar sin contestar** y la pregunta dice **a quién le toca** —de ella viven
    el padrón, «Le aplica a» y el divisor de la certificación—, y eso una
    opcional lo necesita igual. Por eso `cargarVistaPendientes` y
    `calcularPendientesBatch` miran `pasoDeAplica` **antes** del gate de
    obligatoriedad.
  - **Y decir que sí se la asigna, aunque la encuesta sea opcional**
    (`window.seExigeLaEncuesta(ev, empleadoId)`). Con la pregunta ya delante del
    gate quedaba la mitad del camino hecho y se leía peor que antes: salía la
    pregunta, se contestaba «sí, me aplica» y la encuesta **desaparecía sin
    dejar nada** —la pregunta sin consecuencia—. Ese «sí» es más explícito que
    el valor por defecto de una casilla: quien lo dio se asignó la encuesta él
    mismo, así que se le pide contestarla. Es el único sitio donde una encuesta
    opcional genera un pendiente, y por eso la regla vive en un ayudante y no
    repetida: la miran el panel de pendientes y el badge, que no pueden
    discrepar. Los otros dos casos los resuelve antes `pasoDeAplica` —sin
    decidir, el pendiente es la pregunta; con un «no», no hay nada—.

    Lo que **no** cambió es el equipo: «Encuesta Atrasada» y el
    `countPorCalificar` del badge siguen filtrando las obligatorias de un
    plumazo, antes de saber de qué colaborador se habla, así que a un jefe no le
    sale como atraso la opcional que uno de los suyos aceptó. Es coherente con
    lo de arriba —la pregunta tampoco se hereda— y además esa lista nunca tuvo
    encuestas opcionales.
  - **Y el jefe no hereda lo que no es suyo.** Los dos sitios que hablan del
    equipo —«Encuesta Atrasada» del panel de pendientes y el `countPorCalificar`
    del badge— llevan el mismo freno: la encuesta que un colaborador descartó no
    es un atraso de nadie, y la que todavía no ha contestado es pendiente suyo
    —la pregunta— y no algo que su jefe le tenga que recordar. Los dos tienen su
    propia copia del filtro de destinatarios, así que hay que ponérselo a mano:
    no pasan por `leTocaEstaEncuesta`.
  - **El modo jefe se queda fuera**, y lo decide `preguntaSiAplica` de una sola
    línea: ahí quien contesta es el jefe sobre cada uno de sus colaboradores, así
    que «¿te aplica?» no tiene a quién preguntarle —ni al jefe, que la contesta
    de otros, ni al evaluado, que no la contesta—. Marcarla en una encuesta de
    modo jefe no rompe nada; simplemente no pregunta.

  **Y la pantalla de la encuesta dice a cuánta gente le aplica**, en el recuadro
  «Le aplica a» (`window.bloqueDeQuienAplica`), con la misma forma que el pase de
  lista: la cifra, la barra de un solo color —no hay ningún mínimo de «a cuánta
  gente tiene que aplicarle», así que pintar de rojo un 40% sería inventarse un
  umbral que nadie definió— y las tres listas de nombres. Hace falta porque una
  encuesta que pregunta no tiene padrón hasta que la gente conteste: sin ese
  recuadro no habría manera de saber si falta gente por contestar la pregunta o
  es que de verdad le aplica a cuatro personas. **Es de quien la imparte** —el
  administrador y quien la revisa, el mismo `puedeEditarDestinatarios` que decide
  los nombres del pase de lista—, y sólo entonces se carga la plantilla: no se le
  cobra la consulta a quien abre la encuesta a contestarla.

  **Una copia sí hereda la casilla**, como «una sola respuesta» y al revés que la
  fecha de vigencia: es una forma de ser de la encuesta. Lo que no hereda son las
  respuestas —la copia es otra encuesta y vuelve a preguntar, que para eso se
  hizo: quien cambió de trabajo desde la vuelta pasada contesta otra cosa—.

  La tabla es `evaluaciones_aplica` y **está en `RASTROS_DEL_EMPLEADO`**, que es
  lo que impide que un alta futura con el mismo número herede un «no me aplica»
  que nunca dijo. El script es `sql/pregunta-si-aplica.sql` —la columna y la
  tabla van juntas— y se corre a mano; se puede correr las veces que haga falta.
  Sin él todo se comporta como antes y **la casilla se queda apagada y
  desmarcada** diciendo qué falta (`avisarSiFaltaColumnaAplica`), que es el mismo
  molde que la vigencia y el umbral.

- **Desde cuándo aplica una encuesta se puede corregir a mano.** La aplicación
  la hacía empezar el día que se dio de alta, y eso no siempre es verdad. La
  auditoría de septiembre se crea **copiando** la de agosto, así que su
  `created_at` es de hoy aunque la auditoría lleve un año haciéndose: la gráfica
  del panel la desvanecía en todos los periodos de atrás —«Todavía no existía»—
  y el resumen la dejaba fuera, cuando lo que había pasado es que se dio de alta
  tarde. Al revés pasa lo mismo: una encuesta que se prepara en septiembre para
  empezar en octubre ya se está pidiendo el día que se guarda.

  Es el campo **«Aplica desde»** del grupo «Opciones» de la hoja de crear y
  editar, y la columna es `evaluations.vigente_desde`, cuyo script
  (`sql/vigencia-de-encuesta.sql`) se corre a mano.

  ```js
  window.inicioDeEncuesta(ev)        // desde cuándo cuenta: la puesta, o el alta
  window.diaDeInicioDeEncuesta(ev)   // lo mismo en 'YYYY-MM-DD'
  window.hayColumnaVigencia()  window.camposConVigencia(campos)
  ```

  **Nadie vuelve a leer `created_at` para preguntar desde cuándo cuenta una
  encuesta**: se pasa por `inicioDeEncuesta`, que prefiere la fecha puesta a
  mano y se cae en el alta cuando no la hay. Son cuatro sitios, y los cuatro
  decían algo distinto de la misma encuesta:

  - **`encuestaExistiaEn`**, que es lo que decide si un periodo de atrás le
    cobra su padrón o la desvanece —la gráfica de la tarjeta del panel, su
    resumen y la de la pantalla de una encuesta—. Es a lo que se vino.
  - **La racha de «N periodos sin contestar»** de un pendiente nunca contestado,
    que con el alta de una copia empezaba a contar desde cero.
  - **Los días que se tardó en contestarla** (`origenDelPendiente`), donde una
    respuesta anterior al alta daba días negativos.
  - **La fecha con la que sale su tarjeta** en el panel de pendientes.

  **Y una fecha por delante hace lo que dice: hasta que llegue, la encuesta no
  le sale a nadie como pendiente.** Es la misma idea que la ventana de una
  pregunta de asistencia —antes del evento no hay nada que confirmar— y el freno
  vive en `esEvaluacionPendiente`, justo detrás de aquél. Sólo puede saltar con
  una fecha escrita a mano: un `created_at` nunca está en el futuro, así que
  para todo lo que ya existe no cambia nada.

  Cuatro cosas que hay que mantener:

  - **Toda consulta que vaya a decidir un pendiente o a dibujar un periodo
    encadena `camposConVigencia`.** Es la trampa de `requires_min_score` otra
    vez: una columna que no se pidió llega `undefined`, `inicioDeEncuesta` se
    cae al alta y la encuesta vuelve a desvanecerse en los periodos de atrás. La
    encadenan `cargarEncuestasAsignadas` y `calcularPendientesBatch`
    (`2b-core-dashboard.js`), `cargarVistaPendientes` (`7-pendientes.js`) y
    `encuestaDeLaRespuesta` (`4-evaluaciones-admin.js`). Las que van con
    `select('*')` —`evalCache` y las estadísticas— ya la traen.
  - **Y la asistencia de una copia pasa al día nuevo, con su misma hora**
    (`window.opcionesParaCopia`, en la hoja y en el asistente). Arrastraba la
    fecha de la junta anterior, y como el registro se guarda con la hora del
    evento, 59 asistencias de nueve juntas quedaron en un día que no era. En la
    hoja sigue además a la fecha del título (`seguirFechaDelTitulo`) mientras no
    se haya cambiado a mano.
  - **Una copia no hereda la fecha.** Es lo mismo que hace con el título: la
    copia es la vuelta de este mes, no la del año pasado, así que arrastrarle
    aquella fecha la metería en periodos que no son suyos. Vacía vuelve a
    significar «desde que se cree», que para una copia es hoy.
  - **Se guarda en ISO y no como el `'YYYY-MM-DD'` del campo**, que la columna es
    `timestamptz`: la hoja manda la medianoche local de quien la escribe —con
    `fechaDeRegistro`, porque `new Date('2026-03-01')` se lee en UTC y la zona
    horaria lo corre un día— y `valorLocalDeFecha` hace el camino de vuelta.
  - **Sin la columna, el campo se queda vacío y apagado** diciendo qué script
    falta (`avisarSiFaltaColumnaVigencia`), y todo se comporta como antes: manda
    `created_at`. Es el mismo molde que el umbral y los revisores.
- **Un jefe puede prestarle el teléfono a su colaborador para que conteste su
  encuesta.** En los pendientes del jefe salen las encuestas que su gente no ha
  contestado, y lo único que se podía hacer con ellas era un botón «Recordar»
  que **no avisaba a nadie**: era un `alert` diciéndole al jefe que se lo
  dijera él. Como el colaborador suele estar delante —en la línea, en la
  junta— pero sin teléfono a mano o sin la aplicación instalada, ese recado no
  lo cobraba nadie y la encuesta seguía sin contestarse durante meses. Hoy el
  botón dice **«Responder · Fulano»** y le abre la encuesta ahí mismo.

  **La contesta él, de sí mismo, y la respuesta queda a su nombre.** Lo único
  que cambia respecto de contestarla en su propio teléfono es que antes teclea
  su contraseña, que es lo que impide que la conteste el jefe por él.

  ```js
  window.responderPorColaborador(evalId, titulo, empId, empName)  // 4-evaluaciones-base.js
  window.abrirClaveEmpleado(emp, alAcertar)                       // 1-config.js
  window.esModoPrestado()
  window.pendientesDeColaborador  window.responderPendienteDeColaborador(indice)
  ```

  **Es un tercer modo de contestar, y tiene nombre propio.** Había dos —`self`,
  uno sobre sí mismo, y `boss`, el jefe **sobre** un colaborador— y los dos que
  apuntan a otra persona comparten `window.targetUserForEval`, así que el
  código deducía el modo de «¿hay alguien apuntado?». Con un tercero eso deja
  de valer: la de modo jefe se guarda ya calificada (`'Revisado'`) y **la
  prestada no**, que es una respuesta suya como cualquier otra y la califica
  quien le toque. Confundirlos sería dar por revisado lo que nadie ha revisado,
  así que el modo se pregunta por nombre —`evalModeRespondiendo === 'prestado'`,
  vía `esModoPrestado`— y nunca por si hay alguien apuntado.

  Siete cosas que hay que mantener:

  - **Lo que se teclea es su PIN, y lo comprueba la base**
    (`acceso_verificar_pin`, con las mismas reglas que el
    login; ver «El acceso es con número de empleado y PIN»). Mientras la
    entrada por número siga abierta, quien todavía no tiene PIN teclea su
    número, como antes. El número de empleado ya no es secreto —es el
    usuario—, pero el PIN sí, y la hoja no guarda nada: se compara y se borra
    el campo.
  - **Los dos frenos de `responderDirecto` se preguntan del colaborador.** Eran
    `mode === 'self'` y hoy son «todo lo que no sea el modo jefe», contra
    `quienContesta`: es su encuesta, así que si se contesta una sola vez, o si
    tenía que decir antes si le aplica, eso se mira **de él**. Preguntados
    contra quien sostiene el teléfono le negarían al colaborador la encuesta
    que el jefe ya contestó, y le dejarían pasar la que él mismo ya cerró.
  - **Y esos dos avisos hablan en tercera persona** cuando el teléfono es
    prestado: «Marcaste que no te aplica» en la pantalla de otro no se
    entiende, y además la decisión de si le aplica **no se puede tomar aquí**
    —esa se toma desde su propio panel, que es donde la pregunta es suya—.
  - **«Evaluando a: Fulano» es del modo jefe y sólo de él.** Ese encabezado
    colgaba de `targetUserForEval` a secas, así que en prestado ponía
    «Evaluando a: Juan Carlos» encima de una encuesta que está contestando Juan
    Carlos de sí mismo: justo al revés de lo que pasa, y en la pantalla donde
    peor se puede entender. En prestado el título sigue siendo **el de la
    encuesta** —cambiarlo por un nombre escondería qué se está contestando— y
    lo que hace falta decir va en un renglón propio encima de la primera
    pregunta (`.aviso-prestado`, en `estilos.css`): de quién va a ser la
    respuesta y que se guarda a su nombre.
  - **El área que se guarda es la suya.** `employee_area` es el registro
    histórico de dónde estaba quien contestó, y se caía a la de la sesión
    cuando la ficha no traía área: sin la guarda de `laFirmaOtro` —que hoy
    cubre prestado igual que el modo jefe— la respuesta del colaborador se
    archivaba con el área de su jefe y se desplazaba de área en las
    estadísticas. Si no tiene área y la encuesta la pide, la elige en la misma
    hoja: `guardarAreaEnEvaluacion` ya escribe sobre la ficha de quien contesta
    y sólo toca `usuarioLogueado` cuando son la misma persona.
  - **`responderDirecto` limpia a quien quedara apuntado en modo `self`.** A
    quién pertenece la respuesta lo decide `targetUserForEval`, que se queda
    puesto hasta que alguien lo borre —hoy lo borran el envío y el cancelar—.
    Los dos sitios que abren una encuesta propia lo limpiaban a mano desde su
    `onclick`; **el panel de pendientes no**, y desde que desde ahí se contesta
    también la de otro, ese descuido tiene por dónde morder: una hoja cerrada
    por un camino que no pase por esos dos dejaría la siguiente encuesta del
    jefe guardada a nombre del colaborador anterior. Se limpia en la única
    puerta por la que se pasa siempre.
  - **El botón dice de quién es la encuesta.** A un jefe al que le toca la
    misma encuesta le salen dos tarjetas con el mismo título, una encima de
    otra —la suya y la de su colaborador—, y con «Responder» a secas en las dos
    lo único que las separa es el color del botón; lo que se toca es el botón.
    El nombre va con el mismo primer trozo que ya usaba el aviso de esta
    tarjeta (`split(' ')[0]`; aquí los nombres empiezan por los apellidos), que
    basta teniendo el completo dos renglones más arriba.

  **Y el item de la tarjeta lleva `real_eval_id` y `sub_id`.** El `id` de un
  `team_missing_survey` es compuesto (`missing_survey_<ev>_<sub>`), así que de
  ahí no se puede sacar a quién ni de qué encuesta. Los pone el
  sitio que arma esa tarjeta —el del equipo directo, en «Mis Pendientes»—, y sin
  ellos **no se dibuja botón**: uno que no sabe a quién le abre la encuesta es peor que
  ninguno.

  El nombre no viaja en el `onclick`: se guarda por índice en
  `window.pendientesDeColaborador`, como las portadas y por lo mismo —un
  apellido con apóstrofo parte el atributo, que es lo que le pasa a la tarjeta
  del usuario desde siempre—.

  La hoja de la contraseña **se apila sobre la de pendientes**, que es lo que
  esta aplicación evita en general; es la misma excepción que `#modal-sin-curso`
  y por lo mismo: dura lo que un toque y lo que hay debajo es justo el
  pendiente del que se está hablando, así que esconderlo sería quitar el
  contexto.

- **Quien se va de vacaciones deja sus semanales a un relevo.** Cada quien
  carga sus vacaciones —**una o dos semanas completas**, de lunes a domingo— y
  nombra a quien lo releva, **sin que el relevo tenga que aceptar**, y las
  revierte él mismo mientras no hayan terminado. Se entra por el botón
  **«Vacaciones»** del panel, encima de «Cerrar Sesión» —que dice debajo las que
  hay cargadas, «5 – 11 oct · en curso», con `pintarBotonVacaciones`—, y por el
  aviso que sale arriba de «Mis Pendientes» mientras las haya. Va y vuelve con
  el de cerrar sesión: el calendario esconde los dos por id. La hoja vive en `14-vacaciones.js`; las reglas, en `1-config.js`.

  La regla es una sola: **un periodo de encuesta que cae entero dentro de las
  vacaciones no es de quien se fue, es de su relevo.**

  - **A quien se fue no le cuenta**: ni pendiente, ni badge, ni padrón, ni
    promedio, ni certificación, y al volver tampoco le sale «2 semanas sin
    contestar» por las que cubrió otro (`esEvaluacionPendiente` las descuenta de
    la racha). En su tarjeta del inicio y en su lista sale **«Relevada ·
    Fulano»**, con el neutro.
  - **Al relevo sí le cuenta**: le sale en sus pendientes como **«Apoyo por
    vacaciones · Nombre»**, suma una asignación en sus estadísticas y, si no la
    contesta, le baja la participación como cualquier otra. Si los dos tienen la
    misma encuesta, **esa semana la contesta dos veces**, la suya y la que cubre.
  - **Para la empresa, la respuesta del relevo ocupa el hueco de quien se fue**
    (`resumenDeEncuestaAdmin` la cuenta por `relevo_de`): la semana se cubrió.

  Con semanas completas eso son, en la práctica, **las semanales**: una quincena
  dura 15 o 16 días y dos semanas son 14, así que nunca cabe entera. Lo mensual o
  más largo se pone al corriente al volver, y **las revisiones no se relevan**:
  se regularizan al volver. Tampoco las de modo jefe ni las de «única vez». La
  regla es la del periodo y no una lista de frecuencias, así que si cambian las
  duraciones que se ofrecen no hay nada más que tocar.

  ```js
  await window.cargarVacaciones()               // la caché; `true` la rehace
  window.periodoRelevado(ev, empleadoId, fecha) // { vacacion, periodo } o null
  window.periodosRelevadosEntre(ev, empleadoId, desde, hasta)
  window.encuestaRelevadaEnTramo(ev, empleadoId, desde, hasta)  // todo el tramo
  window.apoyosDelRelevo(relevoId, encuestas, desde, hasta)     // lo que cubre
  window.apoyosPendientes(relevoId, encuestas, respuestas, ahora)
  window.respuestasPropias(respuestas)          // sin las de apoyo
  window.camposConApoyo(campos)                 // `relevo_de`, en las consultas
  window.responderApoyo(evalId, titulo, ausenteId, ausenteNombre)
  ```

  **La respuesta del relevo es suya** (`employee_id` es el del relevo) y lleva en
  **`evaluation_responses.relevo_de`** a quién cubría. Es el cuarto modo de
  contestar —`'apoyo'`, junto a `self`, `boss` y `prestado`—, y esa columna es lo
  único que separa esa respuesta de las suyas. Por eso:

  - **Ninguna respuesta de apoyo cierra un pendiente propio**:
    `esEvaluacionPendiente` y `respuestaDelPeriodo` las apartan con
    `respuestasPropias`. Y **toda consulta de respuestas que decida un
    pendiente encadena `camposConApoyo`** —la trampa de `requires_min_score`
    otra vez—: sin la columna, el apoyo llegaría como una respuesta suya más y le
    cerraría al relevo su propia semanal.
  - **`esEvaluacionPendiente` recibe un octavo argumento, `empleadoId`**, de
    quién son las respuestas. Sin él no sabe de vacaciones y no cambia nada; las
    siete llamadas lo pasan. `estadoCertificacion` recibe el suyo en el cuarto.
  - **El envío se planta sin la columna** antes de escribir: guardar el apoyo
    sin `relevo_de` lo dejaría como una respuesta propia.
  - **`responderDirecto` vuelve a comprobar** que las vacaciones sigan en curso y
    que el relevo sea quien mira: la hoja de pendientes pudo quedarse abierta
    desde antes de que se revirtieran.

  **Un apoyo sólo sale como pendiente mientras corre su semana.** Uno que cerró
  sin cubrirse se perdió, como una semanal propia que se dejó pasar, y se queda
  en las estadísticas del relevo como una asignación sin respuesta.

  **En las estadísticas se decide por tramo** (`ventanaStats`): el periodo que
  corre en «Periodo actual», o el mes o el año elegidos mirando atrás. A quien se
  fue se le quita la encuesta **sólo si todo el tramo está relevado** —con una
  semana relevada en un mes, las otras tres las tuvo para contestar—, y en ese
  tramo su propia respuesta no cuenta: el tramo es de su relevo. Los desgloses
  por colaborador cuentan sus asignadas por su cuenta y pasan por
  `window.asignacionesDeStats`, que sale del mismo cálculo.

  **Se cargan antes de tomarlas o mientras duran, nunca después**
  (`window.vacacionesTerminadas`). Cargadas a toro pasado le quitarían a alguien
  encuestas que ya no contestó y se las pasarían a un relevo que ya no puede
  contestarlas. La hoja no ofrece semanas que ya acabaron —con dos semanas sí la
  pasada, porque se está a mitad— y `guardarVacaciones` se planta igual. Lo
  controla sólo la aplicación: la base no lleva ningún freno para esto.

  La caché de vacaciones se pide una vez por sesión, como las decisiones de «¿te
  aplica?», en los mismos sitios. **Sin ella —o sin `sql/vacaciones.sql`, que se
  corre a mano— todo se comporta como antes** y la hoja dice qué script falta.
  La tabla está en `RASTROS_DEL_EMPLEADO`: sus vacaciones se borran con su
  ficha, y donde era relevo o donde lo cubrieron sólo se le desliga.

- **Cada semana tiene su presentación, y nadie la genera.** Al final de la
  tarjeta de encuestas del administrador va «Presentación de la semana», que
  abre `#modal-presentacion` (`15-presentacion.js`) con una diapositiva del
  resultado general de la planta: la cifra grande, las respuestas, la
  diferencia con la semana anterior, la tendencia de los últimos doce meses y
  una barra por clasificación. Se ve en la hoja y se descarga como `.pptx`.

  **Y es la misma presentación por semana o por mes.** Al final de la tarjeta
  van dos renglones, «Presentación de la semana» y «Presentación del mes», y los
  dos abren `abrirPresentacion(modo)` con `'semanal'` o `'mensual'`: la misma
  hoja, las mismas diapositivas y el mismo cálculo. Lo único que cambia es el
  tamaño del periodo que se enseña y cómo se nombra, y eso vive **en un solo
  sitio**:

  ```js
  window.CORTES_PRESENTACION     // { semanal, mensual }: frecuencia, recientes, títulos, textos, archivo
  window.corteDePresentacion()   // el del modo abierto; sin modo, el semanal
  window.nombreDelPeriodo()      // «semana»/«mes», «la semana anterior», «del mes», «Últimos 3 meses»
  window.textoDelPeriodo(p)      // «Semana del 28 sep al 4 oct 2026 · en curso», «Septiembre 2026»
  ```

  **Nada del resto del archivo pregunta por el modo**: toda diapositiva, toda
  cifra y todo texto se escribe una vez y vale para las dos. Un texto nuevo que
  nombre el periodo pasa por `nombreDelPeriodo` —nunca «semana» escrito a
  mano—, y un corte nuevo es una entrada más de `CORTES_PRESENTACION`.

  Cuatro cosas que hay que mantener:

  - **Los nombres dicen «semana» por historia.** `presentacion.semanas`,
    `resultadoDeSemana`, `diapositivasDeSemana`, `evidenciasDeSemana`… hablan del
    periodo de la presentación, que en el corte mensual es un mes. No se
    renombraron para no tocar medio archivo a cambio de nada.
  - **Los puntos pequeños de la tendencia son siempre semanas**, en los dos
    cortes: salen de `presentacion.cierresSemanales`, que `abrirPresentacion`
    calcula aparte, y no de los periodos que se enseñan. Si salieran de ahí, en
    el mensual coincidirían con los puntos grandes y la gráfica dejaría de
    parecerse a la de la tarjeta.
  - **El primer desempate mira `recientes` periodos del corte**: las últimas
    cuatro semanas, o los últimos tres meses. «Resuelve en» sigue mirando las
    últimas cuatro semanas en los dos: es cuánto tarda **últimamente**.
  - **`resultadoDeSemana` comparte memoria con `resultadoEnInstante`**: el
    periodo que se mira y el cierre de la tendencia son el mismo instante y no
    tienen por qué calcularse dos veces.

  **Y la primera es la agenda de la junta** (`window.diapositivaDeAgenda`),
  **con el formato de la agenda que ya se usa en planta**: una tabla con borde,
  encabezado azul marino (`TIEMPO (MIN)`, `AGENDA`, `ATIENDE 1 REPRESENTANTE
  POR TEMA`, `LUGAR`), el texto en mayúsculas y el lugar en una sola celda que
  baja entera (`window.LUGAR_JUNTA`, «Sala Be One», escrito a mano: la
  aplicación no sabe dónde es la junta). Arriba, el periodo y la duración. Va
  sin página ni cámara: la agenda dice los puntos de la junta, no sus
  diapositivas. **No se escribe a mano: sale del mismo mazo que se va a
  enseñar** (`diapositivasDeSemana`, que la pone delante con `id: 'agenda'`).

  **Son tres puntos fijos más los agendados**, no un renglón por
  clasificación:

  - **Explicación de la agenda**, que lleva quien guía.
  - **Resultados de la planta y por clasificación**, que lleva quien guía: la
    diapositiva de la planta, cada clasificación con sus evidencias y «¿Qué nos
    dicen los resultados?», con sus minutos sumados.
  - **Los agendados**: una reflexión por equipo o departamento que eligió el
    corte de la junta pasada —«Reflexión · Equipo de Lozano Jose: Juntas y
    Capacitación»—, que atiende su jefe (el `responsable` del corte, sólo el
    nombre). Sin corte (el primer periodo de la presentación), la reflexión del
    mayor atraso, con sus evidencias en el mismo renglón, que atiende el
    responsable del rezagado.
  - **La minuta**, que lleva quien guía.

  **Cada quien va con su departamento**, debajo y en gris: el de quien guía
  sale de su ficha, el de un equipo del corte (`departamento`) y el de un
  departamento de un corte viejo es él mismo. Con renglones de menos de 40 px
  van en una sola línea, «NOMBRE · DEPARTAMENTO».

  **Quien guía es quien abrió la presentación** (la ficha de
  `usuarioLogueado`), así que otro administrador que la abra o la descargue sale
  él. Los minutos se calculan por diapositiva como siempre —con el ajuste a la
  hora de aquí abajo— y **después** se juntan en los renglones, así que el
  ajuste no cambió. Por dentro sigue armando un renglón por diapositiva
  (`filas`, con `sinResponsable` en los de quien guía y `minuta` en el último) y
  los colapsa en `puntos`.

  ```js
  window.MINUTOS_AGENDA                  // { agenda: 2, planta: 5, clasificacion: 5, evidencias: 3, lectura: 5, acciones: 10, reflexion: 6, minuta: 3 }
  window.LUGAR_JUNTA                     // 'Sala Be One'
  window.nombreDeAgenda(nombre)          // «Pérez Reynoso Abel Alejandro» → «Abel Pérez»
  window.responsableDeDepartamento(nombre)   // su JR. Manager, o quien encabeza su cadena
  ```

  Hubo antes un renglón por clasificación con el departamento más atrasado en
  ella como responsable (`rezagadoDeClasificacion`, que se fue), y después con
  quien guía en cada uno; los temas los lleva quien guía y la lista se hacía
  larga para decir lo mismo. Todo departamento va con su responsable —su JR.
  Manager y, sin él, la cabeza de su cadena con más gente del departamento a
  cargo directo—. Los minutos son sugeridos y lo dice el pie.

  **Y la junta dura una hora** (`DURACION_JUNTA`, `ajustarMinutosAgenda`). Lo
  fijo —la agenda, la planta, la reflexión y la minuta— se queda como está y lo que sobra
  de la hora se reparte entre las clasificaciones en proporción a lo que
  pedirían —con evidencias, más—, sin bajar ninguna de
  `MIN_MINUTOS_CLASIFICACION` (2). Los minutos que se pierden al redondear van a
  las que más perdieron, así que el total es la hora justa, y el pie dice
  «Tiempos ajustados a 60 min». Si caben sin apretar no se estiran: una junta
  corta no tiene por qué alargarse. Con tantas clasificaciones que ni el mínimo
  cabe —más de 17 hoy— se quedan en el mínimo y el total pasa de la hora, que es
  preferible a darle un minuto a cada una.

  Lo que la agenda de planta lleva y ésta no son **los invitados con su
  asistencia a la junta anterior**: la aplicación no sabe de esa junta. Los
  renglones miden entre 34 y 64 px según cuántos haya, y el texto de la
  actividad se parte en dos renglones si cabe.

  Dos cosas que hay que mantener: **lo que no se encuentra al cambiar de semana
  cae en la diapositiva de la planta, no en la agenda** —`pintarPresentacionCompleta`
  busca el `id` vacío antes de quedarse con la primera—, y **la agenda no cuenta
  como clasificación** en el subtítulo de la hoja (`!d.agenda`).

  **Y la última es la minuta** (`window.diapositivaDeMinuta`, con
  `id: 'minuta'`): **quién presenta su reflexión en la próxima junta**. No sale
  del periodo que se mira, que todavía no ha cerrado, sino del **corte del
  periodo anterior**, que es lo que se anuncia en la junta y se presenta en la
  siguiente.

  ```js
  window.corteDeReflexiones(j)      // { estado, seleccion, instante, tomadoEn, semana }, o null
  window.seleccionDeReflexiones(j)  // [{ nombre, planta, promedio, responsable, temas }], calculada hoy
  window.presentadoresDeSemana(i)   // el corte de i − 1; null sin ese periodo
  window.ultimoPeriodoCerrado(semanas)   // dónde se abre: la última semana cerrada
  window.cargarCortesDeReflexion(modo)  window.tomarCortesPendientes()
  window.instanteDelCorte(s)  window.textoDeEstadoDelCorte(c)  window.periodoSiguiente(i)
  window.DIAS_PARA_EL_CORTE  window.DIAS_PARA_TOMAR_EL_CORTE  window.MAX_TEMAS_DE_REFLEXION
  ```

  **La junta es al empezar la semana —lunes, o martes a más tardar— y revisa
  la última semana cerrada**, que es donde se abre la presentación
  (`window.ultimoPeriodoCerrado(semanas)`): el lunes 19 abre en «Semana del 12
  al 18 oct», y la que corre queda a un toque con la flecha. Se abría en la que
  corre, y quien preparaba la junta tenía que adivinar cuál elegir. El corte de
  un periodo se toma **al terminar el martes siguiente** (`DIAS_PARA_EL_CORTE`,
  dos días después de que cierra): para entonces ya pasó la junta y hubo dos
  días para calificar lo del fin de semana. Lo que elige se presenta en la junta
  de la semana siguiente. En índices de la presentación:

  - **la minuta del periodo i** dice el corte de i: los atrasados de la semana
    que se está revisando. Durante la junta sale **provisional**, en naranja, y
    queda fija al terminar el martes;
  - **las reflexiones del periodo i** son el corte de i − 1, o sea lo que dijo
    la minuta de la junta pasada.

  Mirada la semana que corre, la minuta dice «que todavía no cierra» en vez de
  «que ya cerró»: es un adelanto, no lo que se va a anunciar.

  **No presenta todo el que va atrasado: sólo los temas con más atraso**
  (`MAX_TEMAS_DE_REFLEXION`, 3). El primero es el del departamento con menor
  desempeño de la planta —el tema que deba, o su clasificación más baja—, y
  después los rezagados de cada clasificación (`lugaresEnClasificacion`) de la
  cifra más baja a la más alta. Sólo entra lo que está por debajo de la meta, y
  las de licencias no, que no se puntúan. Se agrupan por departamento: uno que
  va el último en dos de los temas elegidos presenta una vez, con los dos.

  **Y el corte se guarda, que es lo que lo deja fijo**: la presentación se
  calcula al vuelo con el padrón de hoy, así que sin guardarlo la lista podría
  cambiar entre la junta en que se anunció y la junta en que se presenta. Va a
  `cortes_reflexion` (`sql/cortes-reflexion.sql`, corrida en producción el 14 de
  octubre de 2026 y también en `supabase/migrations/`), una fila por corte y periodo
  con los departamentos, su responsable y sus temas **con las cifras de ese
  momento**, y la política sólo deja leer e insertar: no se reescribe. Para
  rehacer uno se borra su fila desde el editor SQL. Como no hay servidor, **lo
  toma el primer administrador que abre la presentación** desde el corte y
  durante `DIAS_PARA_TOMAR_EL_CORTE` (7); pasado eso, uno que nadie tomó ya no
  se toma —se calcularía con datos de otra semana— y se enseña calculado hoy.
  Si dos lo toman a la vez, el segundo choca con la llave (23505) y lee el del
  primero. Lo que **no** se congela es el resto de la presentación.

  La minuta dice el estado en su encabezado (`textoDeEstadoDelCorte`): en verde
  si está fijo, en naranja si es provisional —el martes todavía no termina— y
  en gris si se calculó hoy, porque nadie lo tomó o porque falta la tabla. Arriba
  a la derecha, la próxima junta.

  **Y lo que se elige son equipos, no departamentos** (desde la versión 3 del
  corte). Un equipo es la gente a cargo directo de un mismo jefe inmediato
  (`supId`), y **presenta ese jefe**: «el departamento» no es nadie en concreto,
  y su responsable acababa explicando el atraso de un grupo que no lleva él. La
  regla es la misma de antes, sólo que entre equipos: el equipo con el resultado
  general más bajo de la planta (`grupoEnSemana(i)`) y el más bajo de cada
  clasificación debajo de la meta (`lugaresEnClasificacion(i, clave, 'grupo')`).
  Compiten los de `MIN_PERSONAS_GRUPO` (3) personas o más, si hay alguno, y quien
  no tiene jefe —o lo tiene de baja— no forma equipo, como en el objetivo de «una
  persona por grupo».

  ```js
  window.unidadesDeSemana(i, tipo)        // 'departamento' | 'grupo': del peor al mejor, con memoria
  window.gruposDeSemana(i)  window.grupoEnSemana(i, idJefe)  window.unidadEnSemana(i, tipo, llave)
  window.esPresentadorDeGrupo(p)  window.nombreDeUnidad(p)  window.tituloDeUnidad(p)
  window.deUnidad(t)  window.aUnidad(t)   // «del equipo de…», «al equipo de…»
  window.unidadDelPresentador(i, p)  window.evidenciasDelPresentador(i, p)
  window.preguntasDeUnidad(i, unidad, temas, P, nombrar)
  ```

  **Departamentos y equipos se cuentan con el mismo código**
  (`unidadesDeSemana`): la misma media de su gente, la misma cuenta por
  clasificación y el mismo orden. Cada unidad lleva su `llave` —el nombre en un
  departamento, el id del jefe en un equipo, que dos jefes pueden llamarse
  igual— y por ella la buscan `contextoDeTema`, `lugarEnLaPlanta` y
  `lugaresEnClasificacion`, que aceptan el tipo como último argumento y sin él
  siguen siendo de departamentos. **La reflexión de los periodos sin corte sigue
  por departamento**: sólo lo que elige el corte bajó a equipos.

  **Los cortes de antes eran departamentos y se siguen leyendo**: cada entrada de
  un equipo lleva `tipo: 'grupo'`, y la minuta, la reflexión, sus evidencias y la
  agenda preguntan `esPresentadorDeGrupo` para decir «el equipo de Abel Pérez» o
  el nombre del departamento. Las evidencias de un equipo son las fotos de la
  gente cuyo jefe es quien presenta; las de un departamento, las de su gente.

  **Cada departamento —o equipo— se dice en frases, no en columnas**, porque quien presenta
  tiene que entender a la primera por qué lo eligieron. Una tabla con «Último
  lugar en Juntas» y una píldora de 63% dejaba tres dudas sin contestar —¿es el
  más bajo de la planta o de su departamento?, ¿es mi resultado o el de mi
  gente?—, y la peor estaba en M100 ELECTRONICA: «lugar 1 de 8» en la píldora y
  aun así presentando. Hoy cada bloque dice:

  - **Arriba de todo, una sola vez**: «Todas las cifras son del departamento
    completo —toda su gente, con lo no contestado en cero—, no de la persona que
    presenta».
  - **El nombre y, a la derecha, «Resultado general del departamento · lugar N
    de M»** con su píldora: el general, para que no se confunda con el del tema.
  - **Presenta**: «Jose Sanchez (Supervisor General), responsable del
    departamento».
  - **Por qué**, en una frase entera: «Tuvo el resultado general más bajo de toda
    la planta (el último de los 8 departamentos)», en rojo, o «Fue el
    departamento más bajo de la planta en Juntas, de 8 departamentos».
  - **Su tema**: «Juntas: el departamento sacó 0% y la planta 64% · 3 de 3
    encuestas sin contestar». El lugar en el tema se dice sólo en el
    departamento de menor desempeño —ahí el tema es su clasificación más baja y
    no por fuerza la última—; en los demás ya lo dijo «Por qué».

  Con equipos dice lo mismo con sus palabras: «Todas las cifras son del equipo
  completo —la gente a cargo directo de quien presenta…—, no las suyas», el
  nombre es «Equipo de Victor Cruz», «Presenta» dice de cuántas personas es jefe y
  de qué departamento son —«jefe inmediato de las 6 personas del equipo · M140
  FUNDICIÓN»— y los lugares se cuentan entre equipos.

  Al pie, la regla entera: el más bajo de toda la planta y el más bajo de cada
  clasificación debajo de la meta, como mucho tres temas. El alto de cada bloque
  se calcula con sus renglones (`partirEnRenglones`) y lo que sobra o falta se
  reparte en el aire de cada uno.

  ```js
  window.lugaresEnClasificacion(i, clave)   // los departamentos, del peor al mejor
  window.contextoDeTema(j, depto, clave)    // { planta, lugar, de, faltan, asignadas }
  window.lugarEnLaPlanta(j, depto)          // { lugar, de }, contado desde el mejor
  window.puestoDeEmpleadoPorId(id)
  ```

  **Todo eso se guarda en el corte** (`version: 2`, en `seleccionDeReflexiones`),
  con el puesto dentro de `responsable`. **El corte del 5 al 11 de octubre es de
  la primera versión** y no lo trae: de ése se toman hoy la cifra de la planta y
  el puesto, pero no el lugar ni lo sin contestar, que recalculados con lo
  calificado después lo contradecían —un tema elegido por ir el último salía en
  «lugar 3 de 7»—. Ahí se da por el más bajo, que es por lo que se eligió todo
  tema fuera del departamento de menor desempeño.

  **Y cada reflexión es una diapositiva**, «Reflexión de ‹departamento›»
  (`diapositivaDeAcciones` con la entrada del mazo), con sus fotos de evidencia
  del periodo delante si las dejó (`evidenciasDelDepartamento(i, nombre)`).
  Debajo del título, sus temas con la cifra del corte y la de este periodo
  —«Auditoria 5 Reglas 0% → 9%»—, que es lo que dice si ya se movió algo; la
  primera pregunta es por qué quedó así en el corte
  (`preguntasDelDepartamento(i, nombre, temas)`) y las demás, las de siempre
  con las cifras de este periodo (`departamentoEnSemana(i, nombre)`). El rótulo
  «Reflexión · N de M» lo cuentan `partesDeReflexion` y `parteDeReflexion`
  sobre el mazo.

  Sin `sql/cortes-reflexion.sql` todo funciona igual, calculado al vuelo, y la
  minuta lo dice. Como la agenda, **la minuta no cuenta como clasificación**
  (`!d.minuta` en los mismos dos filtros) y su renglón de la agenda va sin
  responsable.

  **Detrás va una diapositiva por clasificación**, con la misma forma: su
  cifra, sus respuestas, su tendencia, una fila por cada una de sus encuestas y
  quién destacó **en ella** —el mejor de «Seguridad» se mide sólo con las
  encuestas de «Seguridad»—. Van por nombre y no por cifra, que en una
  presentación el orden tiene que ser el mismo todas las semanas.

  ```js
  window.diapositivasDeSemana(i)   // [{ clave: '' }, { clave }, …]: la planta y sus clasificaciones
  window.diapositiva(i, clave, numero, cuantas)
  window.vistaDe(resultado, clave) // la misma forma para la planta y para una clasificación
  window.moverDiapositivaPresentacion(paso)
  ```

  **Y cada encuesta dice con iconos qué constancias pide.** A la izquierda de
  su cifra, en gris y a trazo como los SF Symbols —nada de emoji—, va un icono
  por cada tipo que lleva: una cámara la evidencia fotográfica, una firma sobre
  su renglón la firma, una persona con su palomita el registro de asistencia y
  un birrete el curso previo. Así se sabe qué clase de encuesta se está
  leyendo —una junta que pasa lista, un examen con curso previo— sin abrirla.
  Le quitan al nombre el ancho que ocupan, y sólo van en la diapositiva de una
  clasificación: en la de la planta cada fila es una clasificación entera.

  **Si todas sus encuestas piden las mismas, se dicen una sola vez**, a la
  derecha del rótulo «Por encuesta» y un poco más grandes, y las filas van sin
  iconos: una clasificación de juntas donde las cinco pasan lista enseñaba el
  mismo dibujo cinco veces y le quitaba ancho a cada nombre. Se comparan todas
  sus encuestas, también las que no caben y se cuentan en «y N más», y con una
  sola encuesta se quedan en su fila.

  **Y su frecuencia**, con la misma regla: si todas las encuestas de la
  clasificación la comparten se dice una sola vez en el rótulo —«Por encuesta ·
  Mensual»—, y si no, cada fila la lleva en gris y más pequeña a la izquierda de
  sus iconos, quitándole al nombre el ancho que ocupa. Sale de
  `textoDeFrecuencia`, así que una de única vez dice «Única vez». En las filas de
  un solo renglón (más de once encuestas) no cabe y no se dibuja: ahí sólo queda
  la del rótulo, cuando es común. La diapositiva de la planta no la lleva, que
  ahí cada fila es una clasificación entera.

  **Una clasificación donde ninguna encuesta puntúa va de la más reciente a la
  más vieja**, no por su cifra (`vistaDe`). Son las juntas, que sólo pasan lista:
  cada encuesta es un evento —una copia de la anterior con su fecha— y su cifra
  es la participación, así que ordenar por ella mezclaba las fechas. Cuándo es
  cada una lo dice **la fecha que lleva el título** entre paréntesis
  (`window.fechaDeEncuesta`, la de `tituloDeCopia`) y, sin ella,
  `inicioDeEncuesta`: el alta no basta, que la junta del 1 de septiembre se dio
  de alta el 11 y se colaba encima de la del 8. Las que sí puntúan siguen de la
  mejor cifra a la peor.

  **Y al recortar un nombre se conserva su paréntesis del final**
  (`window.nombreDeFila`): todas las juntas empiezan igual, y cortadas por el
  final salían cinco «Junta de seguridad M100…» idénticas. Hoy dicen «Junta de
  seguri… (06/10/26)».

  **Sin evidencias que enseñar, el hueco de abajo lleva el material**
  (`window.materialEnDiapositiva`): la portada de cada encuesta que tenga
  material convertido, en el orden de las filas y con su nombre debajo —el
  paréntesis de la fecha a la vista—. Las encuestas de firma —el acta de
  enterado de un incidente, una junta— no dejan fotos, pero casi siempre llevan
  su presentación, y la portada dice de qué trató mejor que un título recortado.
  Se elige el mayor tamaño al que caben todas; por debajo de 80 px de ancho,
  las que quepan. La evidencia de la semana manda sobre el material, que es de
  siempre y no de esa semana. Las portadas salen de `portadasDeEncuestas`, que
  `abrirPresentacion` pide **una vez y en paralelo con las respuestas**
  (`presentacion.material`); si falla, la diapositiva queda como antes. En el
  PowerPoint van como cualquier `foto`.

  **Y la que pregunta antes si le aplica lleva el suyo**, detrás de las
  constancias: una persona con su interrogación. No es un tipo de pregunta sino
  la casilla «Pregunta si le aplica», así que sale de la fila de la encuesta
  (`preguntaSiAplica`) y no de sus preguntas: es lo que explica que una licencia
  diga «0 de 168» cuando casi nadie ha dicho todavía si le aplica. Su glifo vive
  con los demás (`GLIFOS_DE_PREGUNTA.aplica`) y su nombre, que no está en
  `TIPOS_DE_PREGUNTA`, en `NOMBRE_DE_GLIFO`. Cuenta igual para decidir si los
  iconos se dicen una sola vez junto a «Por encuesta».

  ```js
  window.constanciasDeEncuesta(ev)   // en 1-config.js: ['photo', 'signature', …], o []
  window.iconosDeEncuesta(ev)        // lo que se dibuja: las constancias y, si pregunta, 'aplica'
  window.GLIFOS_DE_PREGUNTA          // en 1-config.js: { tipo: d }, sobre una rejilla de 24
  window.svgDeIcono(e, conTitulo)  window.iconoParaPptx(e)
  ```

  **No consultan nada**: salen de la misma pasada por `evaluation_questions` que
  llena `encuestasQuePuntuan` (`constanciasPorEncuesta`), que
  `abrirPresentacion` pide antes de dibujar. Sin esa caché no hay iconos y la
  fila se dibuja como antes. Son un elemento más, **`icono`**: en el SVG, un
  `<svg>` anidado con su `<title>`; en el PowerPoint, ese mismo SVG pasado a PNG
  en un lienzo (lo hace `fotosParaPptx`, con las fotos), así que los dos dicen lo
  mismo. Un tipo de constancia nuevo necesita su glifo aquí y su lugar en
  `constanciasDeEncuesta`.

  Tres cosas que hay que mantener:

  - **Una sola función dibuja las dos** (`diapositiva`), sobre `vistaDe`, que
    le da a la planta y a una clasificación la misma forma: si no, la de una
    clasificación aprendería algo que la de la planta no. Las cifras de dentro
    de una clasificación pesan por padrón (`totalDeEncuestasAdmin`), que es lo
    que dice su pie; las de la planta, cada clasificación igual.
  - **Con más de catorce filas se cuentan las que sobran** («y 3 más»), y por
    debajo de 30 px de alto la fila pasa a un solo renglón —nombre, cápsula y
    cifra—, que en dos se pisarían.
  - **La memoria va por clave** (`personasDeSemana(i, clave)`,
    `destacadosDeSemana(i, clave)`): sin ella, el desempate de cada una
    recalcularía cuatro semanas de la plantilla entera en cada repintado.

  **Y detrás de cada clasificación, sus evidencias**: si esa semana alguna de
  sus encuestas recibió fotos en una pregunta de evidencia fotográfica, va una
  diapositiva con ellas —hasta ocho en una rejilla de cuatro por dos, o en un
  solo renglón y más grandes con tres o menos—, cada una con lo que se pedía
  fotografiar, quién y cuándo. Sin fotos esa semana no hay diapositiva.

  ```js
  window.cargarEvidenciasDeSemana(i)   // { clave: [foto, …] }, o null si falló
  window.evidenciasDeSemana(i)         // lo que ya llegó, sin esperar
  window.diapositivaDeEvidencias(i, clave, numero, cuantas)
  window.laminaDe(i, entradaDelMazo, numero, cuantas)   // la que toque de las dos
  ```

  Cuatro cosas que hay que mantener:

  - **Se piden aparte y sólo de la semana que se mira.** Las respuestas de la
    tarjeta vienen sin `answers_json`, que es lo que más pesa de una fila; aquí
    se traen las preguntas de foto una vez por sesión y las respuestas de esos
    siete días de las encuestas que las tienen. Mientras llegan la semana se ve
    sin ellas y se repinta al llegar; la descarga las espera. Un fallo no se
    guarda, y la próxima vez que se mire la semana se reintenta.
  - **Cada entrada del mazo lleva su `id`** (`''`, la clave de la
    clasificación, o `evidencias:` + la clave): la clasificación y sus
    evidencias comparten `clave`, así que es por el `id` por lo que se sabe cuál
    se está mirando. Al cambiar a una semana donde esa clasificación no dejó
    fotos se queda en su diapositiva, y si ni existía, en la de la planta.
  - **Cada foto dice de dónde es y cómo salió**: debajo, lo que se pedía, el
    área y el departamento, y quién y cuándo; encima, en una píldora de color
    macizo en su esquina, el resultado de la respuesta (`puntajeDeRespuesta`,
    «Sin calificar» si todavía no lo tiene). El área es la que guardó la
    respuesta (`employee_area`) y sólo si falta la de la ficha; el departamento,
    el de hoy. Por eso la consulta se trae además `grades_json` y
    `employee_area`.
  - **Y la diapositiva de la clasificación aprovecha su hueco**: si debajo de
    sus filas «Por encuesta» cabe una foto de al menos 96 px de alto, va ahí la
    evidencia más reciente de la semana, con el rótulo «Evidencia de la semana».
    Con pocas encuestas la columna quedaba casi vacía; con muchas no se dibuja.
    La foto y su pie los pinta `fotoDeEvidenciaEnDiapositiva`, el mismo que usa
    la diapositiva de evidencias, así que las dos dicen lo mismo de ella.
  - **El administrador mantiene pulsada una foto y se abre su evaluación**, con
    la hoja de detalle de siempre (`verDetalleRespuesta`), en la hoja y a
    pantalla completa; en un escritorio, también con el botón derecho. Es una
    pulsación larga (`MS_PULSACION_EVIDENCIA`, 550 ms) y no un toque, porque el
    toque ya abre la pantalla completa y ahí el dedo pasa de diapositiva y
    amplía. Cada foto lleva encima un elemento `zona` —sólo del SVG, el
    PowerPoint lo salta— con el id de la respuesta, que por eso viene en la
    consulta de evidencias. El click que sigue a la pulsación se traga, con la
    marca de 400 ms que empieza al soltar, como la del monitor de datos.

    **Al cerrar el detalle se vuelve a la presentación**, a la misma
    diapositiva: la pantalla completa se cierra antes de abrirlo —con
    `requestFullscreen` puesto no se vería— y `cancelarRespuesta` la reabre si
    ve `window.volverAPresentacion`. La marca lleva el id de la respuesta y sólo
    vale para ésa: guardar la calificación cierra la hoja por otro camino y la
    deja puesta, y sin esa comprobación la siguiente respuesta que se cerrara
    en cualquier otra pantalla saltaría a la presentación.
  - **Una por persona antes de repetir a nadie** (`evidenciasParaDiapositiva`),
    de la más reciente a la más vieja: ocho fotos del mismo turno dicen menos
    que ocho turnos. Lo que no cabe se cuenta en el pie. **Una respuesta
    anulada (`'Falsa'`) también aporta la suya**: es justo la foto que hay que
    ver para entender por qué se anuló. Su píldora dice «Anulada», en el negro
    del texto y no en un color de resultado, que un rojo se leería como un
    puntaje bajo.
  - **La foto es un elemento más, `foto`**: rectangular, con esquinas redondas
    y rellenando su caja. En el PowerPoint va dentro del archivo, recortada en
    un lienzo al doble de su tamaño y en JPEG sobre blanco
    (`fotoRecortadaParaPptx`); si no carga queda el recuadro gris.

  **Y al final del mazo, dos de reflexión**, que no enseñan ninguna cifra
  nueva: **leen las que ya se enseñaron**. La primera, «¿Qué nos dicen los
  resultados?», dice en una frase cómo quedó la cifra y cuántas clasificaciones
  están en la meta, y debajo tres columnas: de dónde sale la cifra
  (participación, calificación de lo contestado y lo que espera calificación),
  cada clasificación contra el periodo anterior y las que están lejos de la
  meta con lo que las frena. Al pie, a todo lo ancho, **el departamento con
  menor desempeño**: su cifra, su lugar, cómo cambió contra la planta y contra
  el periodo anterior, su participación, **sus tres peores clasificaciones** y
  **su peor persona** —con el mismo orden del menor desempeño de la planta: la
  cifra, después quien más dejó sin contestar—. No dice quién es el mejor
  departamento, ni cuánta gente no contestó nada, ni lo que espera
  calificación: se quitaron a propósito, que la franja es para entender dónde
  está el problema de ese departamento. Detrás van **las reflexiones de los
  departamentos que eligió el corte de la junta pasada** (ver la minuta, más
  arriba). Sólo sin ese corte —el primer periodo de la presentación—
  va la de antes, **la reflexión del mayor atraso** —así se titula; sin
  departamentos, «¿Qué vamos a hacer?»—, que **se enfoca en el rezagado de este
  mismo periodo**: sus hasta cinco preguntas y la tabla vacía de
  compromisos (acción, responsable, fecha) son para él —su clasificación más
  baja, su gente sin contestar, lo que le falta, cómo cayó, el equipo más
  atrasado dentro de él, lo que espera calificación y qué copiarle al mejor—.
  Sin departamentos, las preguntas vuelven a ser las de la planta. En el
  PowerPoint los compromisos se escriben encima.

  **Y delante de cada una, sus evidencias**: si alguien de ese departamento dejó
  fotos de evidencia esa semana —de cualquier clasificación—, va una
  diapositiva «Evidencias de ‹departamento›» con la misma rejilla que las de
  una clasificación (`rejillaDeEvidencias`, que comparten) y **las de peor
  resultado primero**: las anuladas, después de menor a mayor puntaje y lo sin
  calificar antes de lo aprobado, una por persona antes de repetir. Sin fotos
  no hay diapositiva; el rótulo «Reflexión · N de M» lo cuenta
  `partesDeReflexion`. Se reconoce al departamento por el
  `departamento` que ya trae cada foto —el de hoy, con `deptDeEmpleado`, el
  mismo del que sale el rezagado—, así que no hay consulta nueva: viene en
  `cargarEvidenciasDeSemana`, y mantener pulsada una foto abre su evaluación
  como en las demás.

  ```js
  window.evidenciasDelDepartamento(i, nombre)   // las de ese departamento, o las del rezagado; null mientras no llegan
  window.diapositivaDeEvidenciasDelDepartamento(i, numero, cuantas, entrada)
  ```

  ```js
  window.reflexionDeSemana(i)        // la lectura de la planta, con memoria
  window.departamentosDeSemana(i)    // del peor al mejor, con memoria
  window.departamentoRezagado(i)     // el primero, con su lugar, el mejor y su cambio
  window.preguntasDelDepartamento(i)
  window.diapositivaDeLectura(i, numero, cuantas)
  window.diapositivaDeAcciones(i, numero, cuantas)
  ```

  Cuatro cosas que hay que mantener:

  - **El departamento sale de las mismas personas que «quién destacó»**
    (`personasDeSemana(i, '')`) y es la media de su gente, así que no puede
    discrepar de esas tarjetas. Quien sólo entra por su atraso de revisor no
    cuenta, y sólo compiten los de `MIN_PERSONAS_DEPARTAMENTO` (3) o más si hay
    alguno: uno de una persona lo decide un solo resultado. A igual cifra va
    delante el que más dejó sin contestar. Para saber qué se dejó sin contestar
    en cada clasificación, `desempenoDePersonasEn` marca esas filas con
    `sinContestar`.

  - **Las tres cifras de «De dónde sale la cifra» se comparan con el periodo
    anterior**, a la derecha de su renglón de detalle («▲ 3% vs. 61%»), con la
    misma regla para los dos periodos (`cifras` dentro de `reflexionDeSemana`,
    que deja la del anterior en `cifrasAntes`). En «Esperan calificación»
    bajar es lo bueno y va en verde. Para que quepa, el detalle se acortó:
    «Cada clasificación pesa igual» se quitó del renglón de participación.

  - **Las dos mitades de la cifra pesan como ella**: la participación y la
    calificación de lo contestado son la media de las clasificaciones, no la
    suma de respuestas, o la clasificación con más padrón hablaría por todas
    (la trampa de `promedioDeClasificaciones`). Por eso `resultadoDePlantaEn`
    guarda ahora `calificadas` y `deLoContestado` de cada clasificación.
  - **La causa de cada una es la primera que falla**: participación, después
    calificación de lo contestado, después revisión pendiente. El diagnóstico
    de la planta es la causa que más se repite entre las que no llegan, no la
    de los totales.
  - **Su entrada del mazo lleva `reflexion`** y `laminaDe` la despacha antes
    que las evidencias; el subtítulo de la hoja no las cuenta como
    clasificaciones.

  **En la hoja van todas, una debajo de otra**, y tocar una la abre a pantalla
  completa. Ahí **izquierda y derecha pasan de diapositiva** —las flechas,
  deslizar el dedo sin zoom y las del teclado, como en Keynote— y **la semana
  tiene su propio control**, una píldora pequeña: encima de la lámina con el
  teléfono derecho, y de pie en la columna de la izquierda con el teléfono de
  lado, con las flechas hacia arriba y abajo, que son también las del teclado.
  Al cambiar de semana se queda en la misma clasificación, o vuelve a la de la
  planta si en esa semana no existía. La descarga lleva todas las de la semana.

  ```js
  window.semanasDeLaPresentacion()     // las semanas con datos, de la más vieja a la que corre
  window.resultadoDePlantaEn(fecha)    // { promedio, contestaron, total, encuestas, clasificaciones }
  window.diapositivaDePlanta(indice)   // la diapositiva, como lista de elementos
  window.svgDeDiapositiva(elementos)   window.agregarDiapositivaPptx(pptx, elementos)
  window.abrirPresentacion()  window.descargarPresentacion()
  ```

  **Va con el estilo de iOS**: mucho blanco, sin barras ni líneas de adorno,
  la tipografía del sistema, los rótulos de sección en versalitas grises como
  los de una lista de Ajustes y las dos tarjetas de personas sobre el gris de
  las listas agrupadas. La cifra general es un **anillo de actividad** como los
  de Salud, las clasificaciones son cápsulas finas como las de Tiempo en
  pantalla —con una marca gris en la meta— y la diferencia con la semana
  anterior va en una píldora teñida.

  ```js
  window.COLORES_IOS        // los del sistema: texto, secundario, agrupado, verde, naranja, rojo, azul…
  window.colorIOS(valor)    // los cortes de `getColorScore` (80 y 60) con los tonos de iOS
  window.tinteIOS(hex, cuanto)   // el mismo color aclarado sobre blanco
  window.FUENTE_DIAPOSITIVA  window.FUENTE_PPTX
  ```

  Tres cosas que hay que mantener:

  - **Los tintes se mezclan a mano**, no con transparencia: PowerPoint no la
    entiende en todas partes, y la pista del anillo o el fondo de la píldora
    saldrían opacos.
  - **El anillo es un elemento más, `anillo`**, en los dos traductores. En el
    SVG es un círculo con `stroke-dasharray` y extremos redondos; en PowerPoint,
    un `blockArc`, que cuenta los grados desde las tres del reloj —empezar
    arriba es empezar en 270— y no redondea sus extremos, así que lleva un
    círculo encima de cada uno.
  - **La fuente es la del sistema en el SVG** (San Francisco en un iPhone o
    una Mac) **y Helvetica Neue en el PowerPoint**, que sólo admite un nombre:
    en una Mac está, y en Windows PowerPoint la sustituye solo. El texto admite
    `peso` —el grosor numérico— y `espaciado`, que en PowerPoint es
    `charSpacing`.

  **La tendencia es de hasta doce periodos** (`MESES_EN_LA_TENDENCIA`,
  `mesesDeLaTendencia`): los que tengan resultado a partir del primero que lo
  tiene, terminando en el de la semana que se mira. Cada uno es la foto de su
  cierre y el de la semana que se mira, la de su domingo, así que el último
  punto es la cifra grande. Con más de seis los rótulos van alternos.

  **Y se dibuja igual que la gráfica de la tarjeta del panel**: la escala 0 /
  50 / 100, cada periodo con un punto del color de su cifra y, entre periodo y
  periodo, cada semana en pequeño (`puntosSemanalesDeLaTendencia`), con la
  línea pasando por todos y los mismos dientes de sierra. Iba con una línea lisa
  entre los meses y sin escala, y al lado de la tarjeta parecían dos gráficas
  distintas con las mismas cifras. Cada semana sale del resultado de su cierre
  (`resultadoDeSemana`, con su memoria), se coloca por su fecha entre los dos
  periodos que la encierran y no se dibuja con el eje ya en semanas. Lo que
  sigue siendo distinto es el alcance: la tarjeta enseña seis meses y la
  presentación hasta doce.

  **El periodo lo pone el ritmo de cada diapositiva** (`ritmoDeLaTendencia`):
  la de la planta va en meses, como la gráfica de la tarjeta, y la de una
  clasificación **en el de su frecuencia mínima** —la encuesta que se contesta
  menos a menudo, la de `PESO_FRECUENCIA` más bajo—. Con un eje más fino que
  ése los puntos se repetirían o saldrían en dientes de sierra, que una
  mensual vuelve a estar sin contestar cada semana. Las de «única vez» no
  cuentan, y sin ninguna periódica va en meses. El rótulo dice el periodo
  —«Últimas 12 semanas», «Últimos 4 trimestres»— y los del eje salen de
  `etiquetasDeEje`, las mismas de la gráfica del panel (`rotuloDePeriodo`, que
  en meses le pone el año a enero).

  **Doce meses son más de lo que trae la tarjeta**, que se trae seis:

  ```js
  window.cargarRespuestasDeLaPresentacion()   // { respuestas, cubreDesde }, una vez por sesión
  window.desdeDeRespuestasDeTodos(encuestas, ahora, frecuencia, cuantos)   // en 2b-core-dashboard.js
  window.respuestasParaPresentar()
  ```

  Se reusan las de la tarjeta **sólo si ya llegan** —pasa en cuanto hay una
  encuesta de «única vez», que arrastra la consulta hasta el principio— y ella
  no tocó el tope (`window.topeDeLaTarjeta`); si no, la presentación pide las
  suyas al abrirse, con el cuarto argumento de `respuestasDelPeriodoDeTodos`, y
  lo dice en el subtítulo mientras llegan. Para saber si le alcanzan **no
  consulta**: `desdeDeRespuestasDeTodos` es la misma cuenta del `gte` de esa
  consulta, sacada aparte. `cubreDesde` es desde cuándo están enteras —con el
  tope, la más vieja que llegó— y **un mes o una semana que empiece antes no se
  enseña**: saldría a medias, más bajo de lo que fue.

  **Los controles de pantalla completa van en el hueco que deja la lámina,
  nunca encima** (`colocarFlechasPresentacion`): discos pequeños y
  translúcidos, a los lados con el teléfono de lado y, con el teléfono
  derecho, **en los bordes**: la semana arriba, a la altura de la cruz, y las
  flechas de diapositiva con su contador («2 / 9») abajo, sobre el indicador de
  inicio. Pegados a la lámina quedaban a media pantalla, lejos del pulgar y
  apretados contra ella. Fueron una píldora abajo con la
  fecha y, de lado, tapaba la parte de abajo de la diapositiva. El zoom se
  conserva al cambiar de semana —así se compara la misma zona de dos semanas— y
  ampliada, los controles se atenúan, que la lámina puede pasar por debajo.

  **Y a la derecha, quién destacó**: la persona con mejor y con menor
  desempeño de la semana, con su foto, su nombre, su departamento y su puesto.

  ```js
  window.desempenoDePersonasEn(referencia)   // [{ emp, promedio, asignadas, contestadas, calificadas }]
  window.destacadosDeLaSemana(personas)      // { mejor, peor }, cada uno con sus `empates`
  window.ultimaDeCadaUnoEnPeriodo(ev, respuestas, ahora)   // en 2b-core-dashboard.js
  ```

  Cuatro cosas que hay que mantener:

  - **Cada persona se mide con la regla de la planta**: su última respuesta de
    cada encuesta en el periodo de esa encuesta —el mismo
    `ultimaDeCadaUnoEnPeriodo` que usa `resumenDeEncuestaAdmin`, que se extrajo
    de ahí para eso—, cero en lo que no contestó y cada clasificación pesando
    igual (`promedioPorClasificacion`).
  - **El mejor sale de quien tiene algo calificado; el menor desempeño, de
    todos, también de quien no contestó nada**, que entra con un cero. Estuvo
    limitado a lo calificado —para no sortear entre ceros a principio de mes— y
    salía de «menor desempeño» una persona al 100% mientras otras ni habían
    abierto la encuesta: no participar es el peor resultado posible. Entre
    ceros desempata el promedio de las últimas semanas, que ahora también lleva
    el cero de las no contestadas, así que va delante quien repite. Lo
    contestado y sin calificar sigue sin puntuar, y quien sólo tiene eso se
    queda fuera. Sin nadie calificado no sale ninguno de los dos, y el peor
    nunca es el propio mejor. Su tarjeta dice «No contestó ninguna de N» en vez
    de «0/N encuestas calificadas», que se leería como atraso del revisor.
  - **Al revisor le cuenta lo que deja sin calificar, y sólo en contra**
    (`atrasoDeRevision`). Calificar es su trabajo y no un mérito: tenerlo todo
    al día no le suma nada. Tener respuestas esperándolo sí le resta: entra
    como una clasificación más de su promedio
    (`CLASIFICACION_DE_REVISION`), con la parte de lo que le tocaba calificar
    que sí calificó, y sólo cuando hay atraso. A quién le toca cada respuesta
    es la regla de `leTocaRevisar`: sus revisores (`revisoresDeLaRespuesta`) o,
    sin ninguno, el jefe inmediato. Cuenta lo enviado hace más de
    `DIAS_PARA_CALIFICAR` (7) y sin calificar en ese instante —«Pendiente» o
    «Mal Revisada» hoy, o calificado después si hay `reviewed_at`, que por eso
    se trae ahora `respuestasDelPeriodoDeTodos` con `camposConRevisor`—; lo que
    se calificó solo o se anuló no se le pedía a nadie. Un revisor sin encuestas
    propias puede salir de «menor desempeño» por su atraso, pero no de «mejor»,
    y su tarjeta dice «N respuestas sin calificar».

    **Y un revisor atrasado tiene que poder salir de verdad.** Con sólo eso casi
    nunca salía: siempre había alguien que no contestó nada en 0%, y el caso
    más claro —una encuesta con 24 respuestas y ninguna calificada— dejaba las
    dos tarjetas en «Todavía nadie tiene resultados calificados», justo cuando
    quien fallaba era él. Por eso, a igual cifra, el peor es **quien más deja
    sin calificar** —detiene el resultado de todo su grupo—, y **sin nadie
    calificado** no hay mejor pero el peor sale de entre los revisores con
    respuestas esperándolos; quien no contestó no entra ahí, que no hay nadie
    con resultado contra quien compararlo. El plazo de `DIAS_PARA_CALIFICAR`
    sigue valiendo: lo enviado esta semana todavía no es atraso de nadie.
  - **El empate se deshace con un criterio que se pueda explicar**, el mismo
    para los dos y al revés para el peor: primero el **promedio de las últimas
    cuatro semanas** (`SEMANAS_DEL_DESEMPATE`, sólo las que tuvo algo
    calificado), después cuántas tiene calificadas —el peor, cuántas dejó sin
    contestar—, después **quién terminó antes** de contestar la semana
    (`terminoEn`, la más tardía de sus respuestas que cuentan) y, sólo al
    final, el nombre. Con treinta personas al 100%, ordenar por nombre elegía a
    una por el alfabeto. La tarjeta dice siempre ese promedio («Últimas 4
    semanas: 96%»), que es lo que explica por qué salió esa persona, y con
    cuántos empató esa semana.
  - **Entre quienes están en 0%, cuenta cuánto llevan así** (`historialEnCero`).
    El promedio de las últimas cuatro semanas no los separa —todos están en
    cero—, así que después de él el peor es **quien lleva más periodos
    seguidos en 0%** y, a igual racha, **quien tiene peor promedio en todos los
    periodos de la tendencia**. Son los puntos de su gráfica
    (`trayectoriaDePersona`), en el ritmo de esa diapositiva: en «Diagnosis de
    5s», que es mensual, de dieciocho personas sin su foto de octubre salía un
    departamento; hoy sale quien lleva «2 meses seguidos en 0%» con un
    «Promedio de 8 meses: 10%», y la tarjeta lo dice en esas palabras. Un
    periodo en que no le tocaba nada corta la racha y no entra en el promedio.
    Sólo se calcula para quien está en cero, y sólo desempata al peor.
  - **Y si sólo la separa el nombre, no se nombra a nadie: se dice el
    departamento con menor avance** (`departamentoDeMenorAvance`). Cuando el
    peor es igual a otros en todo lo de arriba —la cifra, lo que deja sin
    calificar, el promedio reciente, lo que dejó sin contestar y cuándo
    terminó—, elegirlo era elegir por el alfabeto: en «Capacitación», con 433
    personas en 0%, salía cada semana «Aguilar Flores Luis Enrique», el primer
    empleado activo de la plantilla por orden alfabético. Ahí la tarjeta enseña
    el departamento cuya gente contestó la menor parte de lo asignado
    (`contestadas / asignadas`, sobre las mismas personas que compiten por el
    menor desempeño, y sólo los de `MIN_PERSONAS_DEPARTAMENTO` o más si hay
    alguno); a igual avance, el de peor resultado y después el que más dejó sin
    contestar. Dice su avance en grande, cuántos contestaron, su resultado y su
    lugar, y al pie por qué no hay una persona («Nadie se distingue: 433
    personas en 0%»). **Si los empatados son pocos, se dicen sus nombres**
    —«Empatan 2 personas en 0%:» y debajo «Ana Martínez y Juan Ruiz», con
    `nombreDeAgenda`—: con dos o tres, saber quiénes son es justo lo que se
    viene a buscar. Van todos o ninguno, y sólo si caben en dos renglones por
    nombres enteros; con más no se nombra a nadie, que elegir a unos cuantos de
    cuatrocientos volvería a ser acusarlos por el alfabeto. Llegan en el cuarto
    argumento de `departamentoDeMenorAvance` (`quienes`), y pueden ser de otro
    departamento que el de la tarjeta: son los empatados de la planta, no los
    suyos. Se probó antes a contar el grupo repartido por
    departamento, y era una lista de cifras que no señalaba nada. El «Peor
    desempeño» del departamento rezagado, en la reflexión, cuenta a los
    empatados (`peorEmpatados`): ahí ya se está hablando de un departamento. El
    mejor sigue nombrándose: el alfabeto ahí no acusa a nadie.
  - **Quien no tenía el curso previo no cuenta en las personas**
    (`seLePodiaPedir`). En una encuesta que exige curso, a quien no la contestó
    se le pide según lo que dijo del curso: si su jefe se lo programó para una
    fecha que ya pasó, sí; si dijo «Todavía no» o se lo programaron para
    después, no —el pendiente es de su jefe—; y si **no ha dicho nada**, no
    durante **un mes** (`MESES_PARA_DECIR_SI_TOMO_EL_CURSO`) y sí después, que
    tuvo tiempo de decirlo. Fuera, esa encuesta no le suma ni le resta —y si era
    la única que tenía, no entra—.

    El mes cuenta desde que se desplegó la encuesta (`inicioDeEncuesta`), pero
    **nunca desde antes del 13 de octubre de 2026** (`INICIO_CURSO_PREVIO`), que
    es cuando la aplicación empezó a dejar decir «Todavía no»: antes no había cómo
    contestarlo. Lo calcula `plazoParaDecirSiTomoElCurso(ev)`.

    De dónde salió: el corte del 5 al 11 de octubre mandó a reflexionar al equipo
    de Ernesto Olivares por Capacitación —«10 de 10 sin contestar», con la planta
    en 2%—, y era el DOJO de mantenimiento, que todavía no se había impartido.
    Nadie del equipo había abierto la encuesta, así que contar sólo a quien dijo
    «Todavía no» no lo sacaba; dejar fuera para siempre a quien calla, en cambio,
    dejaba escapar a un equipo que nunca la abriera. El mes es el término medio.

    Como todo sale de aquí, alcanza a los equipos, a los departamentos, a los
    temas de la reflexión. La
    cifra de la planta y la de la clasificación no cambian: el padrón sigue
    contándolo, que es la regla del curso previo. `abrirPresentacion` rehace la
    caché (`cargarCursosPrevios(true)`), que trae también qué encuestas piden
    curso (`ENCUESTAS_CON_CURSO`); sin ella todas se pueden pedir. Los cortes
    tomados con esta regla son la `version: 4`.
  - **Ni lo que le llegó hace poco, por entrar o por cambiar de puesto**
    (`yaSeLePodiaPedir`, el cuarto argumento de `seLePodiaPedir`). El padrón es
    el de hoy, así que a quien se cambiaba de puesto la presentación le cobraba
    la encuesta del puesto nuevo también en los periodos de atrás —«N meses
    seguidos en 0%» por algo que nunca tuvo— y en el que corre desde el primer
    día. Desde cuándo le toca lo dice `window.desdeCuandoLeToca(ev, emp)`, en
    `1-config.js`: el alta y, si la encuesta le llegó con el cambio, el cambio.
    Si eso es posterior al inicio del periodo de la encuesta —o es de «única
    vez», que no tiene inicio—, no se le pide hasta
    `MESES_DE_GRACIA_POR_ASIGNACION` (1) después o hasta que cierre el periodo,
    lo que llegue antes: una mensual que le llega el día 20 se le pide desde el
    mes siguiente, como a todos.

    El cambio lo apunta **un disparador** en `employees.cambio_de_asignacion`
    (`sql/cambio-de-asignacion.sql`, también en `supabase/migrations/`): `{ fecha,
    puesto, departamento }` con lo que tenía **antes**, y sólo el último. Va en la
    base y no en la aplicación porque el puesto se cambia desde dos pantallas y
    desde el panel de Supabase. Con lo de antes se pregunta si la encuesta ya le
    tocaba (`esCandidataDeEncuesta`): si sí, el cambio no le cambió nada y manda
    el alta, o un ascenso le borraría el atraso de verdad. Renombrar un puesto
    desde «Gestionar información» también dispara el apunte. La columna llega en
    la plantilla de memoria como `cambioAsignacion` y está en
    `COLUMNAS_OPCIONALES_EMPLEADO`; sin ella, el alta a secas.
  - **Y dice en cuánto resuelve un pendiente** («Resuelve en 1.8 días»): el
    promedio, sobre **todo lo que contestó en las últimas cuatro semanas**
    (`SEMANAS_DEL_DESEMPATE`), de lo que tardó desde que cada encuesta le
    apareció como pendiente hasta que la contestó. Salía de la última respuesta
    de cada encuesta en su periodo, y en una de «única vez» ésa puede ser de
    hace meses: su retraso de entonces se quedaba pegado a la cifra para
    siempre y la tarjeta decía «Responde en 50 días» de alguien que hoy
    contesta al día. Sin respuestas recientes no se dice nada, y las de apoyo
    por vacaciones no cuentan (`respuestasPropias`). Es la misma medida que
    «Prontitud» de las estadísticas —el origen lo da `origenDelPendiente`: el
    inicio del periodo, o el alta de la encuesta o de la persona si son
    posteriores—, así que las dos pantallas no pueden discrepar. Por debajo de
    un día se dice en horas (`textoDeDias`). Informa y no desempata: el
    desempate ya mira quién terminó antes.
  - **Y cada tarjeta lleva su gráfica**, a la derecha de la cifra: cómo le fue
    a esa persona en los mismos periodos que la tendencia de la diapositiva
    (`trayectoriaDePersona`), con la escala 0–100, la meta a trazos, un punto
    del color de cada cifra y el primer y el último periodo rotulados. Es la
    misma regla de siempre medida en cada cierre —`personasEnInstante`, con
    memoria por instante y clave, que los cierres pasados no cambian de una
    semana a otra— y el último punto es la cifra de al lado. Un periodo en que
    no le tocaba nada corta la línea, y con menos de dos con resultado no se
    dibuja. Para hacerle sitio la foto bajó a 46 px, el departamento y el
    puesto van en un renglón —sólo el departamento si no caben— y los
    renglones de detalle van debajo, juntándose de dos en dos cuando caben.
  - **La foto es un elemento más, `imagen`**: en el SVG va recortada en círculo
    sobre las iniciales, que quedan a la vista si no carga. En el PowerPoint
    tiene que ir dentro del archivo, así que al descargar se pide con
    `crossOrigin` y se recorta redonda en un lienzo (`fotosParaPptx`); si falla,
    salen las iniciales y la descarga sigue.
  - **Los ids de recorte no se repiten** (`contadorRecortesDiapositiva`): la
    hoja repinta la diapositiva en cada cambio de semana.

  **Y se abre a pantalla completa**, con el botón de las cuatro esquinas del
  encabezado o tocando la diapositiva: `#modal-presentacion-completa`, sobre el
  gris del visor y con su mismo botón flotante de cerrar. **No se gira sola**:
  se ajusta a como esté el teléfono, y quien la quiera grande lo pone de lado.
  Se giró un tiempo sola en vertical y dejaba la letra de lado con el teléfono
  derecho. Al girar el teléfono se vuelve a ajustar y el zoom vuelve a 1.

  **Se amplía con los dedos**, como el visor de imágenes: dos dedos, doble
  toque —amplía donde se tocó y vuelve al tamaño— y, en un escritorio, ctrl (o
  ⌘) con la rueda, doble click y arrastrar; ampliada, un dedo la mueve.

  ```js
  window.zoomPresentacion   // { escala, x, y }: x e y en píxeles desde el centro
  window.ponerZoomPresentacion(escala, punto)  window.alternarZoomPresentacion(punto)
  window.reiniciarZoomPresentacion()  window.acotarZoomPresentacion()
  ```

  Tres cosas que hay que mantener:

  - **El zoom cambia el tamaño de la lámina, no le pone un `scale()`.** El SVG
    se vuelve a dibujar a su tamaño y la letra sale nítida en vez de ampliada
    como una foto.
  - **Lo que está debajo del dedo se queda debajo del dedo**, y la lámina no se
    sale de la pantalla (`acotarZoomPresentacion`): ampliada sólo se mueve hasta
    que su borde llega al de la pantalla.
  - **Eventos de toque con `touchmove` no pasivo**, por lo mismo que el visor y
    el gesto de las hojas, y el doble click que sigue a un doble toque se
    descarta.

  Donde el navegador lo permite se pide además `requestFullscreen` —en iOS no
  existe para un `<div>` y basta la capa—, y salir de él con Esc cierra la
  vista; con el teclado, las flechas cambian de semana. Como el visor, está
  excluida de la regla `[id^="modal-"]` que rellena los overlays: aquí el
  contenido es la pantalla entera.

  La nota que explicaba debajo de la diapositiva que se arma sola se quitó.

  **No se guarda en ningún sitio**, y es lo que la hace automática: sale al
  vuelo de las mismas respuestas que ya trajo la tarjeta, así que la de cada
  semana existe sin que nadie la pulse y las pasadas se recorren con las
  flechas. La contrapartida es que **no queda congelada**: se calcula con el
  padrón de hoy, así que una semana vieja puede moverse un poco si cambia la
  plantilla. Congelarla pediría una tabla y alguien —o algo— que la escribiera
  cada semana, y esta aplicación no tiene servidor que lo haga solo.

  Tres cosas que hay que mantener:

  - **Las cifras son las de la tarjeta**: `resumenDeEncuestaAdmin`,
    `totalDeEncuestasAdmin` y `promedioDeClasificaciones`, con los padrones de
    `padronesDeLaTarjeta`. Cada semana es la foto de su cierre —la de los puntos
    pequeños de la gráfica— y la que corre, la de ahora; por eso la primera de
    un mes sale baja.
  - **La diapositiva se describe una sola vez** (`diapositivaDePlanta`) como
    rectángulos, textos, líneas y círculos sobre 960×540, y de ahí salen el SVG
    de la hoja y el PowerPoint. 960 px son las 13.33 pulgadas del panorámico a
    72 por pulgada; un texto de 20 px son 15 pt. Un elemento nuevo se añade a
    los dos traductores o una de las dos salidas dirá menos que la otra.
  - **PptxGenJS se pide al pulsar descargar** (`LIBRERIA_PRESENTACIONES`, con
    `cargarLibreria` y sin `?v=`), como SheetJS, y el nombre del archivo va sin
    acentos por lo mismo que el del Excel.

- **Las dos hojas de contraseña salen de la misma fábrica.** La del modo
  administrador y la de una persona de la plantilla son el mismo control —un
  campo de contraseña con su botón de ojo, su renglón de error y sus dos
  botones—, así que las construye una sola receta en `1-config.js` en vez de
  haber dos copias del marcado: la de una pantalla acabaría aprendiendo algo
  que la otra no. Lo único que cambia lo dice la receta —qué dice el
  encabezado, contra qué se compara lo tecleado y qué pasa al acertar—.

  Las funciones siguen colgando de `window` una por hoja
  (`cerrarClaveAdmin`/`cerrarClaveEmpleado`, `confirmarClave…`,
  `manejarEnterClave…`, `alternarVisibilidadClave…`, `actualizarIconoClave…`)
  porque el marcado es una cadena y sus `onclick` no pueden ver un closure.
  Desde fuera **sólo se llaman las dos puertas**, `abrirClaveAdmin` y
  `abrirClaveEmpleado`, que es lo que ya hacían `2a-core-nav.js` y
  `10-refacciones.html`.

  Ninguna se monta hasta que se pide, así que una pantalla que nunca las abra
  no carga con su marcado. Y como el encabezado lleva ahora subtítulo —la del
  empleado dice qué se le pide—, la regla de «sin subtítulo no hay renglón» de
  `estilos.css` se generalizó de aquel id suelto a **`.hoja-subtitulo:empty`**:
  vale para toda hoja que escriba el suyo siempre, aunque sea para vaciarlo.

- **La hoja de pendientes va sin emojis y con la cuenta en un círculo.**
  El encabezado llevaba tres chapas debajo del título —«Total: 14», «Vencidos /
  Urgentes: 14» y «Anticipados: 0»— que se comían renglón y medio para repartir
  un número que casi siempre cae entero en la segunda: lo normal es que todo lo
  que hay ahí esté vencido, así que las tres decían lo mismo tres veces. Hoy es
  **un círculo con la cifra al lado del título**, como el que lleva la foto del
  panel, en naranja.

  **La hoja es una sola, la de los pendientes propios.** Hubo otra, «Pendientes
  de mi Equipo», con su cuadro «Mi Equipo» en la rejilla del inicio: una tarjeta
  por persona y encuesta de toda la cadena, y se quitó a petición del usuario.
  Lo del equipo directo sigue saliendo en «Mis Pendientes», y cómo va cada quien,
  en el «Mi Equipo» de las fotos (`abrirStatsEquipo`), que es otra pantalla y se
  queda.

  ```js
  window.pintarCuentaPendientes(cuantos)   // el círculo; en cero no se dibuja
  ```

  En cero **no se dibuja**: ahí lo que se lee es el «Todo al día» del cuerpo, y
  un 0 dentro de un globo de color se lee como un pendiente más. Nace escondido
  y sale con la cuenta ya hecha, que un círculo con «...» dentro no dice nada.
  Las clases están en `estilos.css` (`.pendientes-titulo-fila`,
  `.pendientes-cuenta`) y el globo necesita su regla `[hidden]`, que es un flex
  —la trampa de `.tipos-pregunta` de siempre—.

  **Y no queda un solo emoji en la hoja**, que es lo que la separaba del resto
  de la aplicación: ni en el título («⚠️ Mis Pendientes», «👥 Pendientes de mi
  Equipo»), ni en las etiquetas de estado —«⏳ Hace 19 días», «🚨 Vencida», «📅
  Falta este mes», «📉 6 meses sin contestar», «🔁 Repetir en 3 días», «⏱️
  Mensual»—, ni en los botones —«👁️ Ver y Firmar», «🔍 Revisar», «✅
  Enterado»—, ni en los renglones de quién y de cuándo («👤», «🔄», «📝»,
  «📅»), ni en el bloque de reintento («🔁 Se reactivó…», «🛠️ Genera las
  contramedidas…»), ni en el 🎉 de tres cuartos de pulgada del «Todo al día».
  Cada etiqueta se sigue leyendo por su texto y su color, que es lo que de
  verdad la distinguía; el dibujo de delante sólo la hacía más ancha en una
  columna que en un teléfono anda a 233px. Es lo mismo que ya se hizo en la
  pantalla de una encuesta.

- **Un pendiente de encuesta enseña la primera página de su material.** «Incidente»
  no dice cuál: el material sí, y es además lo que hay que mirar **antes** de
  contestarla. Es la misma idea que la portada de la hoja de una encuesta,
  llevada a la tarjeta del panel de pendientes.

  ```js
  await window.portadasDeEncuestas(ids)   // { id: { url, cuantas, paginas } }
  window.portadasDePendientes             // lo que dejó puesto la carga
  window.portadaDePendienteHtml(idEncuesta)   // el botón, o '' si no hay material
  window.paginasDePortadaDePendiente(id)
  window.portadaDePendienteRota(img)
  ```

  **Y lleva al mismo sitio que en la hoja**: tocarla abre el visor con **todas**
  las páginas, no el cuestionario. Por eso es un botón suyo con
  `stopPropagation` —el resto de la tarjeta sí abre la encuesta— y por eso la
  consulta se guarda las urls enteras y no sólo la primera.

  **La llevan las tres tarjetas de encuesta**, y por eso el marcado sale de un
  solo sitio (`window.portadaDePendienteHtml(idEncuesta)`): la encuesta propia,
  la que pregunta si le aplica y la de un colaborador. Estuvo escrito dos veces
  con dos nombres de variable distintos, y una tercera copia es como acaban
  discrepando —una aprende algo que las otras no—. Sin material convertido
  devuelve `''` y no se dibuja nada.

  **En la del colaborador se pide por `real_eval_id`**, no por el `id` de la
  tarjeta, que ahí es compuesto (`missing_survey_<ev>_<sub>`) y no es ninguna
  encuesta. Vale para lo mismo que en la propia —de qué va lo que hay que
  contestar— y de paso es lo que el jefe necesita para saber de qué le está
  hablando a su colaborador cuando se lo recuerda.

  Cinco cosas que hay que mantener:

  - **Una sola consulta, y sólo de lo que hay delante.** `portadasDeEncuestas`
    va con un `in` sobre las encuestas que quedaron en la lista, y se lanza
    **después** de decidirla: pedir la portada de encuestas que se filtraron por
    el camino es cobrar una consulta por nada. La hoja de una encuesta sigue con
    su `cargarMaterialesEncuesta`, que se trae el material entero porque lo va a
    enseñar todo; aquí se traen catorce urls y punto. Los ids repetidos no
    cuestan nada —`portadasDeEncuestas` los quita con un `Set` antes de
    consultar—, que a un jefe al que le toca la misma encuesta le salen dos
    tarjetas con el mismo id de encuesta.
  - **Las páginas enteras vienen de balde.** La consulta ya devuelve todas las
    filas de esas encuestas, así que guardarlas es lo que deja abrir el visor
    con el documento completo sin volver a preguntar. Van en
    `window.portadasDePendientes` y no en el `onclick`: ahí serían catorce urls
    dentro de un atributo.
  - **Ante cualquier problema, `{}`.** Sin la tabla, sin red o sin material, las
    tarjetas se dibujan como siempre: una portada ayuda a reconocer la encuesta,
    no la hace funcionar. Lo mismo si la imagen no carga —`portadaDePendienteRota`
    quita la portada entera en vez de dejar el hueco roto—.
  - **Sólo los documentos convertidos tienen portada.** Lo subido antes de que
    el material fueran imágenes son archivos sueltos, sin carpeta y sin página
    que enseñar: ésos no dibujan nada, que una caja de proporción fija vacía se
    llevaría 160px de la tarjeta para no decir nada.
  - **Va a sangre, y el ancho se calcula.** `.incident-card` tiene
    `overflow:hidden` y sus esquinas de 16px, así que la imagen se recorta sola
    arriba; lo que no es evidente es el ancho: un `<button>` **no se estira por
    ser `display:block`** —se ajusta a su contenido— y un `width:100%` se mide
    contra el hueco que deja el `padding-right: 5px` de la tarjeta. Sin
    `calc(100% + 5px)` con su margen negativo quedaba una franja blanca de 43px
    a la derecha de la imagen y sólo de ella.

  **El alto va topado a 160px** sobre una proporción de 16:9. La proporción es
  la de la hoja y por lo mismo —casi todo lo que se sube aquí es una
  presentación—, pero aquí hay una tarjeta por pendiente y en un teléfono un
  16:9 son 182px: catorce pendientes serían una lista de dos metros. Lo que se
  recorta es el pie de la página, que por eso se ancla **arriba**: el título es
  lo que la hace reconocible.

  La chapa de **«N páginas»** sale sólo si hay más de una, y es lo que dice que
  la portada se abre y que detrás hay más. Va sobre un disco oscuro porque
  debajo puede haber cualquier cosa. Las clases están en `estilos.css`
  (`.pendiente-portada`, `.pendiente-portada-paginas`).

- **La portada de un documento es su miniatura; la página entera es para el
  visor.** La portada se enseña en sitios pequeños —la tarjeta de un pendiente,
  la cabecera de la hoja de una encuesta, las tarjetas del recuadro de material
  y el hueco de una diapositiva de la presentación— y era la página entera, de
  1400 px: la del incidente de octubre pesaba **338 KB** y la bajaron los 148
  que lo firmaron, cada vez que abrían sus pendientes. Medido en el panel de un
  jefe, era más de la mitad de lo que bajaba al abrir «Mis Pendientes». Hoy cada
  documento lleva además una miniatura de **720 px por su lado largo y 80 KB de
  tope** (`MAX_LADO_MINIATURA`, `MAX_BYTES_MINIATURA`), que esa misma portada
  deja en 45 KB.

  ```js
  window.rutaDeMiniatura(carpeta)      // '<carpeta>/miniatura'
  window.urlDeMiniatura(urlPagina)     // la de su documento, o '' si es un archivo suelto
  window.atributosDePortada(urlPagina) // src="miniatura" data-respaldo="página entera"
  window.miniaturaRota(img)            // cambia a la página entera, una vez; true si lo hizo
  window.subirMiniaturaMaterial(primeraPagina, carpeta)
  ```

  Cinco cosas que hay que mantener:

  - **No tiene fila.** Vive en la carpeta del documento con un nombre fijo y
    **sin extensión** —el formato lo dice su `contentType`, que puede ser WebP o
    JPEG según el navegador que la hizo—, así que quien tiene la url de una
    página sabe la suya sin preguntar nada: `portadasDeEncuestas` la devuelve en
    `miniatura` sin consulta de más.
  - **Toda `<img>` de portada lleva la página entera de respaldo**, con
    `onerror="window.miniaturaRota(this) || …"` delante de lo que ya hacía al
    romperse. Lo subido desde un teléfono con el JavaScript viejo no la tiene, y
    ahí lo peor que pasa es lo de antes. En la diapositiva es una `<image>` de
    SVG, que no tiene `src` y por eso `miniaturaRota` le cambia el `href`; el
    PowerPoint prueba la miniatura y después la página.
  - **Se sube con las páginas y antes de las fichas**, y **un fallo no detiene
    nada**: el documento se guarda igual y sus portadas caen a la página entera.
  - **Quitar un documento la borra con sus páginas** (`quitarMaterial`), y
    **«Consumo» la da por reclamada** mientras a su carpeta le quede alguna fila:
    sin eso la retiraría como huérfana a las 24 horas.
  - **El visor sigue abriendo las páginas enteras**, que es donde se leen.

  Las de los trece documentos que ya había se generaron una vez a mano, el 14 de
  octubre de 2026, con este mismo código.

- **Lo que ya va de camino no se vuelve a pedir.** Al cargar el panel,
  `calcularPendientesBatch` se pide desde varios sitios casi a la vez —la foto
  del encabezado y el panel— con la caché todavía vacía, y cada llamada repetía
  todas sus consultas. Hoy cada
  persona se calcula una sola vez (`window.pendientesEnCurso`, una promesa por
  id) y quien llega tarde se engancha a ella; al terminar se pintan los badges
  de quien esperaba, que pudo dibujar los suyos mientras tanto. Lo mismo con
  `cargarDatosEmpleados` (`window.cargaDeEmpleadosEnCurso`), que se pedía dos
  veces por carga para todo el mundo.

  **Sólo se comparte lo que va de camino, no el resultado**: quien llama
  después de que termine vuelve a consultar, que es lo que necesitan las
  pantallas que rehacen la plantilla tras escribir.

- **Las encuestas del inicio van detrás de «Ver Mis Encuestas»**, que
  administrando dice «Ver Encuestas de la Empresa» (`pintarBotonDeEncuestas`).
  Las dos tarjetas —las asignadas, o las de la empresa con sus presentaciones, y
  «Encuestas que revisas»— ocupaban media pantalla y se pedían en cada carga. Hoy
  viven en la hoja `#modal-mis-encuestas` y se piden cada vez que se abre: donde
  este documento dice «la tarjeta del panel» o «del inicio», es ahí.

  - La hoja **no se cierra al abrir otra desde ella**: el observador de
    `1-config.js` le pone `queda-detras` mientras haya otra delante, y al cerrar
    aquélla se vuelve a la lista por donde iba.
  - `refrescarTarjetaDeEncuestas()` no hace nada con la hoja cerrada; enviar una
    respuesta, calificarla o anularla también la llaman sin el modo administrador.

- **El panel no calcula los pendientes del equipo al abrir.** Era una consulta o
  más por colaborador en cada carga, por los globos de sus caras. Se calculan al
  abrir «Mi Equipo», la hoja de una persona o «Ver Resumen de mi Grupo»
  (`renderizarVistaRapidaEquipo` sólo pinta lo ya calculado y sin caducar, con
  `pendientesVigentes`), y el globo de «Mi Equipo» sale **sólo con la cuenta de
  todos**: a medias diría menos de lo que hay. El globo propio sí se calcula, e
  incluye lo que el jefe tiene que hacer por su equipo directo. Las caras van por
  nombre. Por lo mismo, **el radar no se pide hasta desplegar la tarjeta**
  (`radarPendienteDe`), y la plantilla se baja una sola vez.

- **La gráfica de la tarjeta de encuestas se calcula al pedirla**, con «Ver
  gráfica» (`alternarGraficaDeLaTarjeta`), y nace plegada en los dos modos.
  Administrando eran más de un segundo de cuentas en cada carga.
  `periodosDeLaTarjeta` está vacío hasta entonces —por eso `hayPresentacion` mira
  el tope y no los periodos— y plegarla vuelve a hoy.

- **Las respuestas de toda la empresa llegan empaquetadas por la base**, con la
  función `respuestas_resumidas` (`sql/respuestas-resumidas.sql`, también en
  `supabase/migrations/`). El panel del administrador bajaba las 41 000 filas en
  42 páginas, más de 1 MB en cada carga; hoy son unos 200 KB en total.

  ```js
  await window.respuestasResumidas({ idEncuesta: Date }, ultimasHasta)  // filas, o null
  await window.ultimasRespuestasDeTodos(encuestas, ahora)   // lo que trae la tarjeta
  await window.completarRespuestasDeLaTarjeta()   // la historia: gráfica y presentación
  await window.historiaDeClasificacion(grupo)     // la de una clasificación: su hoja
  ```

  - **La base no calcula ningún porcentaje**: elige y empaqueta, y aquí se rearman
    las filas para las reglas de siempre. Llevar una regla a SQL sería tener dos.
  - **La tarjeta nace sólo con la última respuesta de cada quien y sin su fecha**
    (`respuestasDeLaTarjetaCompletas` en false): vale para la cifra de hoy y para
    nada más. Lo que mire hacia atrás espera antes a una de las dos de abajo.
  - `respuestasDelPeriodoDeTodos` pasa por ella, así que la pantalla de una
    encuesta y el asistente también; sin la función, pide por páginas como antes.
  - **Las notas llegan sin `question` ni el texto de los elementos.** Un campo
    nuevo de `grades_json` que entre en una cuenta viaja solo.

- **Las estadísticas se descargan una vez por pantalla.** La hoja se traía
  cada vez que se abría **todas las respuestas de la historia** —siete páginas,
  casi un mega por el cable en modo administrador— aunque se acabara de cerrar.
  Hoy lo descargado se queda en memoria y abrirla otra vez no consulta nada.

  ```js
  window.descargaDeStats          // { modoAdmin, datos, en }, o null
  window.descargarDatosDeStats()  // las tres consultas caras; devuelve los datos
  window.recargarStats()          // el botón del encabezado
  window.pintarSelloDescargaStats()
  ```

  Cuatro cosas que hay que mantener:

  - **No se entera sola de lo que escriben otros.** Lo que califique alguien
    desde otro teléfono sale al pulsar el botón de volver a descargar —el de la
    flecha en círculo, a la izquierda de la cruz, que gira mientras baja— o al
    recargar, y el subtítulo dice de cuándo es lo que se ve («datos de hace 7
    min», con el `antiguedadDeLaMedida` de «Consumo»; recién bajado no dice
    nada). Lo que se escribe **desde este** sí la tira:
    `invalidarCacheDashboard` la pone en null.
  - **Se guarda con el modo en que se bajó**: en modo administrador entran las
    encuestas apagadas, así que cambiar de modo vuelve a descargar.
  - **Las cachés de la sesión se siguen pidiendo** —las decisiones de «¿te
    aplica?», las vacaciones, qué encuestas puntúan, la plantilla—, que si ya
    están no cuestan nada; lo que se salta son las respuestas, las encuestas y
    las preguntas.
  - **No reusa las respuestas de la tarjeta del panel**, que fue lo primero que
    se miró: allí van sólo las encuestas activas, desde el periodo más viejo de
    su gráfica y sin `id` ni `employee_area`, y aquí hace falta la historia
    entera de todas.

- **La tarjeta de un pendiente se parte en filas en el teléfono.** El
  `.card-header` reparte el ancho en tres columnas —el icono, el texto y el
  botón—, y en un iPhone 12 mini la tarjeta mide 329px: descontando los 60 del
  icono, los 90 de `.card-actions` y los rellenos, a la columna del texto le
  quedaban **107px**. El título salía en tres renglones, cada insignia en dos y
  el bloque de detalle en una tira de una palabra por línea.

  Por eso el encabezado lleva `flex-wrap: wrap` y, en `@media (max-width:600px)`,
  el icono baja a 48px, `.card-info` va a `flex: 1 1 0%` y `.card-actions` a
  `flex: 1 1 100%`: con esa base el botón ya no cabe en la primera fila y se va
  solo a la suya, a lo ancho, que además es un blanco mucho más fácil para el
  dedo. La columna del texto pasa de 107 a **233px** y las tarjetas encogen
  —la de reintento, de 342 a 289px—. En pantalla ancha no cambia nada: la
  primera fila sigue cabiendo entera.

  El orden de las filas lo decide `order`, no el marcado: `.pendiente-nota`
  está en el HTML entre el texto y el botón, pero lleva `order: 1` para caer
  **debajo** del botón en pantalla ancha —donde el botón está a la derecha, no
  estorba— y vuelve a `order: 0` en el teléfono, para explicar qué pasó
  **antes** de pedir la acción.

  Y `.card-info` lleva `min-width: 0` —con `flex-shrink: 0` en
  `.card-actions`—: sin eso la columna del texto no encogía por debajo de su
  insignia más ancha («6 meses sin contestar», 150px con su emoji de entonces) y empujaba el botón
  fuera del borde de la tarjeta, cortado por la mitad y sin que el dedo
  llegara.

  Estas cuatro clases —`.card-header`, `.card-info`, `.card-actions`,
  `.thumb-container`— **sólo las usa `7-pendientes.js`**; `.incident-card` a
  secas sí la comparte el detalle de una respuesta, y ésa no se toca aquí.

  **Y la tarjeta dice qué hay que hacer, no qué clase de cosa es.** Llevaba
  encima tres cosas que no decían nada que no estuviera ya escrito al lado, y
  las tres se fueron:

  - **El recuadro con el emoji** (`.thumb-container` con un ✍️, un 👑, un ⚠️…),
    que se llevaba 60px de los 329 de ancho de un teléfono —la columna del
    texto vive de lo que le dejen— para repetir con un dibujo lo que dice el
    borde de color de la izquierda. Se fue de las **seis** tarjetas virtuales;
    el de la tarjeta de un incidente se queda, que ahí no es un emoji sino la
    imagen del registro (`Incidente.png` / `Difusion.png`).
  - **La chapa del tipo** («Encuesta», en azul sobre una tarjeta azul con el
    botón «Responder» debajo).
  - **La frase de estado** («¡Actualiza tu registro!», «¡Vencida!», «¡Por
    vencer!», «¡Vuelve a contestarla!»), que era la etiqueta de tiempo de al
    lado dicha otra vez y con signos de admiración: «📅 Falta este mes» ya es
    el estado, y va con su color. Con ella se fueron `txtEstado` y
    `colorEstado`, que no las leía nadie más.

  Las otras cinco tarjetas conservan su chapa y su frase: ahí no nombran el
  tipo sino lo que pasa —«Falta Contestar», «Pendiente de tu Jefe», «Mal
  Revisada»—, y quitarlas dejaría el pendiente sin decir por qué está ahí.

  **Y la tarjeta de una encuesta propia no dice a quién va dirigida.** Debajo
  de las etiquetas llevaba un recuadro azul a todo lo ancho con «Asignada a tu
  puesto» —o «Correspondiente a: Septiembre», según la frecuencia— y debajo
  «Nunca contestada» o «Última vez: …». Eso es un pendiente **de quien lo está
  mirando**: ya sabe que le toca, que es justamente por lo que lo tiene
  delante, y el segundo renglón era la etiqueta roja de encima dicha otra vez
  —«Nunca contestada» en los dos sitios—. Con el recuadro se fueron
  `textoPeriodo` y `textoUltima`, que ahí no los lee nadie más.

  **Con él se fue la etiqueta de la frecuencia**, que era además la primera de
  la fila: es de la encuesta y no de lo que hay que hacer con ella —se lee en
  su hoja, en el subtítulo del encabezado—, y en una columna de 233px se
  llevaba el sitio de delante de la que sí urge. La tarjeta queda entonces con
  el título, las etiquetas de estado y el botón; con la portada, **61px menos**
  (346 → 285 en un iPhone de 375).

  **Y tampoco dice «Nunca contestada»: en su lugar va la fecha de la vez
  anterior cuando la hay.** No haberla contestado nunca es el estado por
  defecto de un pendiente —está en esa lista precisamente porque falta—, así
  que esa etiqueta roja era la tercera vez que la tarjeta decía lo mismo,
  encima de un título y un botón que ya ponen «Responder». Lo que sí dice algo
  es **desde cuándo**, y eso sólo existe si ya se contestó una vez: ahí va
  «Última vez: 12/03/2026», en gris y detrás de las de estado. Una encuesta que
  nunca se contestó queda entonces con el título, el botón y nada más —263px en
  un iPhone de 375, contra los 346 del recuadro azul—.

  Los demás estados se quedan como estaban —«Vencida», «Falta este mes»,
  «Repetir plazo vencido», la racha de periodos omitidos—: ésos no son el
  estado por defecto, dicen qué pasó con el plazo.

  **Y la tarjeta del equipo acabó igual, con el nombre en la etiqueta.** Se
  quedaron un tiempo ahí las tres —hablaba de un tercero y es desde donde se le
  recuerda un pendiente a un colaborador—, y con la portada encima dejaron de
  caber: «Nunca contestada» salía **dos veces** en la misma tarjeta —la etiqueta
  roja y el renglón gris del recuadro— encima de un botón que ya dice
  «Responder». Hoy va como la propia: la frecuencia fuera, «Nunca contestada»
  fuera —el estado por defecto de un pendiente— y «Última vez» sólo cuando la
  hay. Lo que sí es suyo y no de la propia es **de quién es la encuesta**, y eso
  va en la etiqueta de estado: **«Falta Contestar · Ruiz Gil Juan Carlos»**, que
  es lo primero que se lee debajo del título.

  Va el nombre **completo** y no el primer trozo del botón: ése basta para no
  equivocarse de toque entre dos tarjetas, no para saber de quién se habla. Y
  pasa por `sanitizeForHTML`, que va dentro de un `<span>` y un apellido puede
  traer un apóstrofo.

  **Y con el nombre arriba, el recuadro gris se quedó sin nada que decir.** Lo
  llevaba en negrita y ahí salía **tres veces** en la misma tarjeta —la
  etiqueta, el recuadro y el botón—, así que se fue de él; lo que quedaba
  dentro era el puesto y «Última vez», que es una fecha, o sea una etiqueta más
  en letra pequeña a media tarjeta en vez de en la fila donde se leen las
  demás. Hoy **«Última vez» es la misma pastilla que la tarjeta propia** —y la
  misma función, `window.badgeUltimaVezHtml(fecha)`, que es lo que evita que
  dos copias acaben discrepando— y **el puesto es un renglón gris a secas**: un
  recuadro con borde alrededor de la palabra «Tecnico» es un marco alrededor de
  lo que menos dice de la tarjeta. Son 18px menos en una nunca contestada y
  10px en una que ya se contestó (375px).

  `team_missing_eval` —«Evaluar a …»— no se tocó: ahí el título **es** la
  persona.

  Tres cosas que hay que mantener:

  - **La fila de etiquetas no se dibuja vacía** (`metaHtml`). La frecuencia
    estaba siempre, así que ese `<div>` nunca se quedaba sin nada dentro; sin
    ella, una encuesta relanzada —o una nunca contestada— no lleva ninguna y
    dejaría su margen debajo del título sin decir nada.
  - **Y a la primera etiqueta se le quita su `margin-left`**, que lo traía de
    cuando iba detrás de la frecuencia: sin quitarlo queda sangrada respecto
    del título. El hueco entre etiquetas lo pone el `gap` de la fila.
  - **El estado se mira en `item.vencimiento`, no se le recorta el texto a la
    etiqueta ya armada.** `badgeTiempoHtml` lo arma un bloque de arriba que
    comparten las seis tarjetas, así que esta rama decide con
    `tipoAviso === 'nunca'` si la deja pasar; buscar «Nunca contestada» dentro
    del HTML la ataría a cómo esté escrita esa etiqueta.
- **Lo que se lee por páginas lleva un desempate por `id`.** Las firmas migradas
  comparten `submitted_at` —de 41 537 respuestas sólo 22 389 fechas distintas— y
  ordenando sólo por la fecha PostgREST repite unas entre páginas y pierde otras:
  las estadísticas daban otra cifra en cada descarga. Todo `.range()` en bucle va
  con `.order('id')` detrás.

  **Y el tope de la tarjeta del administrador se vigila.**
  `MAX_PAGINAS_RESPUESTAS` (90 000 filas) se quedó corto dos veces: con 12 000 la
  tarjeta decía 27% de participación donde iba al 99%, y se quedaba sin gráfica
  ni presentación. Una encuesta de «única vez» arrastra la consulta hasta su
  primera respuesta, así que migrar o cargar mucho de golpe lo llena. Las páginas
  van de seis en seis, y `ultimaDeCadaUnoEnPeriodo` reparte la lista por encuesta
  una sola vez (`respuestasDeUnaEncuesta`).
- **El orden de las preguntas es el del documento.** `guardarNuevaEvaluacion`
  recorre los `.pregunta-wrapper` en el orden en que están y escribe su
  posición en `order_index`, así que reordenar es literalmente moverlos de
  sitio: `window.moverPregunta(btn, direccion)` intercambia la tarjeta con su
  vecina y no hay nada más que recalcular. Cualquier cosa que quite o agregue
  una tarjeta tiene que llamar a `window.renumerarPreguntas()`, que es quien
  pone el número y apaga la flecha del primero y la del último.
- **El tipo de pregunta se elige de una lista que explica cada tipo.** Nadie
  adivina en qué se diferencian «Checklist» y «Recall» leyendo dos palabras, y
  equivocarse ahí no se arregla después: cambiar el tipo de una pregunta ya
  contestada parte su historial (más abajo). El desplegable nativo de iOS no
  daba dónde decirlo —enseña una línea por opción y recorta lo que no cabe—,
  así que ya no se usa.

  El catálogo vive en `1-config.js`, con el nombre, el icono y el `detalle` de
  cada tipo:

  ```js
  window.TIPOS_DE_PREGUNTA      // [{ valor, nombre, detalle, enunciado }, …]
  window.tipoDePregunta(valor)  // null si no está
  window.GLIFOS_DE_PREGUNTA     // { valor: d }: el trazo de su icono, sobre 24
  window.svgDeTipoDePregunta(valor, lado)   // el <svg>, en currentColor
  ```

  **El icono de cada tipo es un trazo, no un emoji**, como los SF Symbols: eran
  emoji —un ✍️, un 🧠, un 🔘— y cada sistema los dibuja a su manera, de colores
  y de tamaños distintos, compitiendo con el nombre. Va en gris en la lista y
  en el morado de la hoja en el elegido y en el botón. Los mismos glifos son
  los de las filas «Por encuesta» de la presentación, y por eso viven en
  `1-config.js` y no en cada pantalla: un tipo nuevo necesita su trazo ahí, o
  sale con un círculo vacío.

  Está ahí y no en el marcado porque la hoja lo dibuja **dos veces** —el botón
  que dice el tipo elegido y la lista donde se elige— y dos copias acabarían
  diciendo cosas distintas. El `detalle` cuenta las dos cosas que el nombre no
  dice: **cómo se contesta** y **quién la califica**.

  **El `<select>` sigue siendo la verdad, sólo que escondido.** Lo leen el
  guardado, `editarEvaluacion`, `actualizarMarcasCorrectas` y las restricciones
  del modo jefe, y ninguno tuvo que enterarse del cambio. Lo que se ve es un
  botón (`.tipo-pregunta-boton`) que despliega `.tipos-pregunta` dentro de la
  propia tarjeta.

  ```js
  window.pintarBotonTipo(wrapper)     // el botón dice lo que valga el <select>
  window.listaDeTiposHTML(wrapper)    // las filas, con lo que el modo permita
  window.alternarTiposPregunta(btn)
  window.elegirTipoPregunta(el, valor)
  ```

  **Poner `.value` a mano no dispara el `onchange`**, así que `elegirTipoPregunta`
  llama a `toggleTipoPregunta` ella misma. Y `toggleTipoPregunta` es el embudo
  donde se repinta el botón: por ahí pasan los dos caminos que cambian el tipo
  —la elección de la lista y el «vuelve a escala» que impone
  `verificarRestriccionesModo` en modo jefe—, así que el botón no puede quedarse
  diciendo el tipo anterior.

  **Qué tipos valen no se vuelve a decidir aquí**: la lista mira el `disabled`
  que `verificarRestriccionesModo` ya le puso a cada `<option>`, y por eso se
  rehace cada vez que se abre —el modo se puede haber cambiado desde que se
  montó la tarjeta—. El porqué se dice **una sola vez arriba** y no en cada fila
  apagada: la misma frase cuatro veces tapaba las dos opciones que sí valen.

  **Va desplegada dentro de la tarjeta, no en otra hoja.** Apilar una hoja sobre
  `#modal-crear-eval` deja dos tiradores a la vista, y lo que se elige aquí es
  un campo del formulario que ya está abierto. De paso desaparece una rueda de
  las que descolocan la hoja al cerrarse (ver `TIPOS_SIN_TECLADO`).

  El botón lleva **su propio renglón**, debajo del número y las flechas: ahí
  dentro le quedaban 91px en un iPhone de 375 y «Rango Numérico» se leía «Rango
  N…». Es además el control que manda en la tarjeta —de él dependen todos los
  campos de abajo—, así que ser el más ancho es lo que le toca.

  Ojo con `.tipos-pregunta`, que es un flex y se esconde con el atributo
  `hidden`: un `display` de autor le gana al `[hidden]` de la hoja del
  navegador, así que necesita su propia regla `[hidden] { display: none }` o se
  queda desplegada para siempre.

  Un tipo nuevo se añade al catálogo y aparece solo en la hoja; lo que sí hay
  que tocar aparte es qué campos enseña (`toggleTipoPregunta`) y cómo se
  contesta y se califica.

- **La clasificación se escribe, pero se ven las que ya existen.** No hay
  catálogo —es texto libre, y de ahí que todo lo que la compare pase por
  `normalizarClasificacion`—, así que el campo sigue siendo un `input`. Lo que
  hacía falta es poder mirar las que ya hay antes de escribir: poner «Juntas»
  donde el resto de la empresa puso «Junta» parte el grupo en dos, y ni las
  actas de certificación, ni los revisores heredados, ni el historial de la
  clasificación se enteran.

  Lo enseñaba un `datalist`, que es justo lo que no se ve en el teléfono con el
  que se usa esto: Safari en iOS lo despacha con una tira minúscula sobre el
  teclado, cuando la enseña. Hoy es un botón al lado del campo que despliega la
  lista **dentro del propio formulario**, como la de tipos de pregunta y por lo
  mismo: apilar una hoja sobre `#modal-crear-eval` deja dos tiradores a la
  vista.

  ```js
  window.clasificacionesExistentes   // [{ nombre, cuantas }], por nombre
  window.listaDeClasificacionesHTML()
  window.alternarClasificaciones(abrir)   // sin argumento, la que no esté
  window.pintarListaClasificaciones()     // la rehace si está abierta
  window.elegirClasificacion(boton)
  ```

  Cada una dice **cuántas encuestas lleva**, que es lo que separa la
  clasificación de la casa del error de dedo que alguien dejó una vez. Se
  cuentan por el nombre normalizado —quien decide si dos son la misma— y se
  enseña el de la primera que aparece.

  Tres cosas que hay que mantener:

  - **Se filtra por lo que se teclea, no por lo que hay en el campo.** Al crear
    una encuesta el campo llega con «General» puesto, y eso es una elección y
    no una búsqueda: filtrando por ella, abrir la lista enseñaba una fila o
    ninguna. La marca es `window.filtroClasificaciones`, que se pone en `null`
    al abrir y se llena con la primera letra que se escriba. La búsqueda sí
    ignora acentos —nadie los teclea en un buscador—, y por eso tiene su propia
    `claveDeBusqueda` en vez de `normalizarClasificacion`, que es la que compara
    y no debe quitarlos.
  - **Sin coincidencias no se deja el hueco en blanco**: se dice que ninguna de
    las que hay se llama así y que al guardar se creará como nueva. Es
    exactamente el caso que hay que ver antes de crear un duplicado.
  - **Con la clasificación fijada el botón se esconde.** Quien crea sin ser
    administrador sólo puede hacerlo en la que revisa, y elegir otra de la lista
    sería el mismo permiso decorativo por otra puerta. Se esconde con `hidden`,
    así que depende de la regla `.clasificacion-boton[hidden] { display: none }`
    de `estilos.css`: es un flex y la trampa de `.tipos-pregunta` otra vez.

  Poner el `.value` a mano no dispara ningún evento, así que `elegirClasificacion`
  llama a `pintarNotaRevisoresClasificacion` —de este campo cuelga de quién se
  heredan los revisores—; el renglón del grupo «Datos» sí se rehace solo,
  porque el `click` del botón burbuja hasta el oyente de la hoja.

- **La hoja de edición enseña la encuesta antes de publicarla.** Una encuesta se
  escribe en una hoja de campos y se contesta en una pantalla que no se parece
  en nada, así que hasta publicarla no había manera de saber si la guía de la
  escala se lee, si el enunciado de una evidencia dice qué fotografiar o si una
  pregunta pide comentario. Enterarse después es corregirla cuando ya la
  contestó alguien, y **editarla parte su historial en dos** (justo aquí abajo).
  El ojo del encabezado (`#btn-vista-previa-eval`) la abre tal y como la verá
  quien la conteste.

  ```js
  window.preguntasDeLaHoja()      // el cuestionario que se está escribiendo
  window.vistaPreviaEncuesta()    // el ojo del encabezado
  window.cerrarVistaPrevia()      // la cruz, el botón del pie y el gesto
  ```

  **Sale de los campos de la hoja y no de la base**, que es lo único que sirve:
  lo que se quiere ver es lo que se acaba de escribir y todavía no se ha
  guardado —una encuesta nueva ni siquiera es una fila—. Por eso el cuestionario
  lo lee **`window.preguntasDeLaHoja`**, que es la **misma** lectura con la que
  guarda `guardarNuevaEvaluacion` —se extrajo de ahí, no se copió—: dos lecturas
  distintas dejarían la previa enseñando una encuesta que no es la que se va a
  publicar, que es justo lo contrario de para lo que está.

  **Y se dibuja con `prepararRespuesta`, la pantalla de contestar de verdad**,
  que gana un octavo argumento (`{ vistaPrevia: true }`). Un dibujo propio se
  quedaría atrás en cuanto se tocara un tipo de pregunta, y entonces la previa
  diría que la escala se ve de una manera cuando se ve de otra.

  Cinco cosas que hay que mantener:

  - **La hoja de edición se aparta, no se queda debajo.** Dos hojas apiladas
    dejan dos tiradores a la vista, que es lo que esta aplicación no hace en
    ningún sitio. Se esconde con `display:none` —los campos siguen en el
    documento con lo escrito— y `cerrarVistaPrevia` la devuelve; por dónde iba
    su cuerpo se guarda en `window.desplazamientoHojaEval`, o volver de la
    previa dejaría el formulario arriba del todo.
  - **En la previa no hay nada que enviar.** El botón se queda —el hueco de la
    acción principal es parte de lo que se viene a ver— pero apagado, con su
    renglón diciéndolo y el de volver debajo. No es sólo cosmética: sin botón,
    `enviarRespuestasEval` no tiene desde dónde dispararse.
  - **El área no se guarda.** Una encuesta `evaluates_area` enseña su fila, pero
    sin el desplegable: `guardarAreaEnEvaluacion` le escribiría el área a quien
    esté mirando, y una previa no cambia nada de nadie.
  - **Las preguntas nuevas llevan un id de mentira** (`previa-0`, `previa-1`…).
    La pantalla de contestar usa el id para el `name` de cada grupo de opciones
    y para el id de cada tarjeta, así que sin él dos preguntas nuevas
    compartirían controles. Nunca llegan a la base, y `cerrarVistaPrevia` vacía
    `preguntasCacheActual` para que ese cuestionario no le sobreviva.
  - **La cruz no es `cancelarRespuesta`**, que devuelve el panel de encuestas: de
    aquí se vino de la hoja de edición. El gesto de deslizar hacia abajo pulsa
    esa misma cruz, así que cierra igual.

  El ojo sale al crear, al editar y al copiar —al crear es cuando más falta
  hace— y **no en el modo restringido del revisor**, donde el cuestionario ni se
  le pide a la base y no habría preguntas que enseñar. Se esconde con `hidden`,
  así que depende de la regla `.ios-boton-icono[hidden]` de siempre.

- **El botón de guardar no admite dos pulsaciones, y dice que está guardando.**
  Publicar una encuesta nueva es un `insert`, así que la segunda pulsación no
  repetía el guardado: creaba **otra encuesta**. `idEditandoEval` sigue en null
  mientras el primer insert va de camino, de modo que la segunda vuelta vuelve a
  insertar y quedan dos encuestas iguales, cada una con su lista, su pase de
  lista y su historial.

  Y no hacía falta impaciencia para dar dos veces: antes del insert van varias
  preguntas a la base —`hayColumna…` por cada columna que añadió un script de
  `sql/`, y la ficha de la encuesta en la hoja restringida del revisor— y desde
  un teléfono en 4G eso es un segundo o dos en los que la pantalla no dice nada.
  **Las dos mitades van juntas**: el pestillo impide el duplicado y el estado
  quita la razón de buscarlo.

  ```js
  window.guardandoEncuesta                    // ¿hay un guardado de camino?
  window.marcarGuardandoEncuesta(activo, queVa)
  window.publicarEncuestaDeLaHoja()           // el guardado entero, sin el pestillo
  ```

  `window.guardarNuevaEvaluacion` es hoy el envoltorio: mira el pestillo, lo
  echa, desvía al guardado del revisor o al de la hoja entera —que se llama
  `publicarEncuestaDeLaHoja` y es el mismo de siempre— y lo suelta en un
  `finally`. Eso último no es un detalle: el guardado se planta en media docena
  de sitios —falta el título, no hay preguntas, no hay nadie en la lista, la
  clasificación no es la que se puede crear— y soltarlo sólo por el camino bueno
  dejaría el botón muerto con la hoja todavía abierta.

  Tres cosas que hay que mantener:

  - **El estado va al subtítulo del encabezado** —«Publicando la encuesta…»,
    «Guardando los cambios…», «Guardando a quién va dirigida…»—, nunca con
    `innerText` sobre el botón, que borraría su `<svg>`. Es la regla de todo
    botón de icono, la misma del botón de recargar y la del de refacciones. Se
    apunta el subtítulo que había para devolverlo al terminar, y
    `prepararEncabezadoEval` lo suelta al abrir la hoja: el que escribe ella es
    el bueno.
  - **El bote de basura se apaga también.** Eliminar la encuesta a mitad de
    guardarla es la otra manera de acabar con la hoja diciendo una cosa y la base
    otra.
  - **Un botón de icono apagado tiene que verse apagado** (`.ios-boton-icono:disabled`,
    en `estilos.css`, que le quita además el hundido del toque): no tiene texto
    que atenuar, así que lo único que puede decirlo es él mismo. Sin esa regla se
    veía igual que antes de pulsarlo, que es lo que lleva a pulsarlo otra vez.

  **Y mientras guarda, el botón gira.** La palomita se cambia por el indicador
  de actividad de iOS —ocho aspas grises que se apagan en corro—, que pone
  `window.ponerIndicadorDeActividad(boton, activo)` (en `1-config.js`, con sus
  clases `.indicador-ios` y `.esta-trabajando` en `estilos.css`): esconde el
  `<svg>` en vez de borrarlo y el botón apagado no se atenúa, que el indicador
  tiene que verse entero. Y el subtítulo avanza con lo que más tarda, la subida
  del material —«Subiendo página 2 de 3…», con `window.avanceDelGuardado`, que
  sólo escribe mientras haya un guardado de camino—: «Publicando la encuesta…»
  quieto durante medio minuto en 4G se leía como colgado. Cabe en un renglón a
  375px; con «el material» delante se partía en dos.

  `guardarDestinatariosEncuesta` ya no toca el botón: lo apaga y lo enciende el
  pestillo, que es quien lo tiene apagado desde antes de su primera consulta
  —ella lo hacía después de dos, que es justo el hueco en el que se volvía a
  pulsar—.

- **Editar una encuesta parte su historial en dos.** `answers_json` y
  `grades_json` guardan cada respuesta bajo el **id de la pregunta**
  (`evaluation_questions.id`). Editar el enunciado conserva el id, así que la
  respuesta vieja queda colgada del texto nuevo; borrar la pregunta borra su
  fila pero **deja la calificación dentro de cada respuesta anterior**, y
  agregar una deja a las viejas sin ese dato. Ninguna consulta lo limpia.

  La regla es la del periodo: lo contestado antes de la edición vale para su
  periodo con el cuestionario que había entonces, y del periodo siguiente en
  adelante manda el actualizado. `window.cuestionarioDeReferencia(respuestas,
  preguntasVigentes)` en `4b-evaluaciones-stats.js` decide cuál rige lo que se
  está mirando: si en el periodo hay aunque sea una respuesta con el juego de
  preguntas de hoy, manda el de hoy; si no, el periodo es anterior a la edición
  y manda el suyo, el más repetido. **La versión se deduce del juego de
  preguntas calificadas**, no de ninguna columna: por eso no hace falta tocar
  la base, y por eso un cambio de sólo enunciado no se detecta.

  El radar de una encuesta dibuja un eje por pregunta de ese cuestionario y en
  su orden (`window.ejesPorPregunta`), no uno por cada llave que aparezca en
  las respuestas —así dejó de dibujar preguntas ya borradas—, y las respuestas
  de otra versión se quedan fuera de la gráfica pero siguen contando en
  participación y calificación, que es lo que avisa
  `window.avisoDeVersion`. Una pregunta que nadie ha contestado todavía no
  dibuja eje: valdría cero y se leería como que todos la fallaron.

  Al calificar se copia el enunciado dentro de la calificación
  (`grades_json[idPregunta].question`, en `guardarCalificacionAdmin` y en el
  envío de `4-evaluaciones-base.js`). Es lo que permite rotular el eje de una
  pregunta que ya no existe, y sólo vale de aquí en adelante: lo contestado
  antes no lo trae y cae en «Pregunta N».

  **El rótulo de la punta lo recorta quien la dibuja, no quien la calcula.**
  `ejesPorPregunta` entrega el enunciado entero y «Pregunta N» significa una
  sola cosa: que esa pregunta no tiene enunciado en ningún lado. Partirlo para
  que quepa es de `window.rotuloDeEje(texto, anchoLienzo)`, que reparte por
  ancho —no de tres palabras en tres, que es lo que dejaba salirse a
  «de responsabilidades»— y recorta con «…» lo que pase de
  `window.MAX_LINEAS_ROTULO_RADAR` renglones. El presupuesto por renglón sale
  del ancho real del lienzo, medido al dibujar: en un teléfono, dos rótulos
  anchos a los lados dejan al polígono sin sitio. Una palabra suelta puede
  pasarse hasta un 40% antes de partirse por la mitad.

  Antes ese recorte estaba en `ejesPorPregunta` y era una guillotina: el
  enunciado de más de 40 caracteres se sustituía **entero** por «Pregunta 3»,
  así que una encuesta de 5S enseñaba media gráfica sin decir qué medía. Lo que
  no cabe se lee hoy en el globo, que dice el enunciado completo: es para lo
  que se llenaba `radarFullLabels`, que hasta entonces no lo usaba nadie.
- **Cuánto tardan en contestar sale de la fecha, no de un registro.** La base
  no guarda en ningún sitio el momento en que una encuesta apareció en el panel
  de pendientes de alguien: los pendientes se calculan al vuelo cada vez que se
  abre el panel. No hace falta guardarlo, porque el inicio es determinista —una
  mensual arranca el día 1, una semanal el lunes—, y de eso ya sabe
  `window.periodoVigente(frecuencia, referencia)` en `7-pendientes.js`, que es
  la misma definición con la que el panel decide qué te muestra.

  `window.origenDelPendiente(frecuencia, altaEncuesta, empleado, fecha)` en
  `4b-evaluaciones-stats.js` toma el más tardío de tres fechas: el inicio del
  periodo, el alta de la encuesta —antes no existía— y el alta del empleado
  —antes no estaba para contestarla—. Con eso, cada respuesta queda sellada al
  vuelo con `r.diasAtencion` y `r.prontitud` (la parte del plazo que le quedaba
  sin gastar), igual que ya se sellaba `r.finalScoreCalculated`, y los
  desgloses por colaborador sólo tienen que sumarlos.

  **El sello tiene que calcularse antes de sumarlo**: al ponerlo después del
  bucle de calificaciones, el acumulado del periodo salía `NaN` y la tarjeta
  decía «sin datos» aunque las respuestas estuvieran bien selladas.

  Lo que esta medida **no** dice es cuánto le costó llenarla: la fila de
  respuesta se inserta entera al final, así que no hay rastro de cuándo la
  abrió. Para eso haría falta una columna nueva sellada al abrir, y sólo
  mediría de ahí en adelante. Ojo también con que `submitted_at` se puede
  editar a mano desde el calendario: cualquier medida hereda esa edición.
- **Las rejillas se salen de la hoja en un teléfono.** `repeat(auto-fit,
  minmax(300px, 1fr))` no encoge por debajo de ese mínimo: con 327 px de ancho
  útil la pista sigue midiendo 300 y la tarjeta desborda. El mínimo va siempre
  envuelto, `minmax(min(300px, 100%), 1fr)`. Es lo que partía la pantalla de
  estadísticas de encuestas en un iPhone 12 mini, que con 375 px es el más
  estrecho que se usa en campo.

  Lo mismo con un `width: 250px` fijo dentro de una tarjeta: el recuadro de la
  respuesta modelo y la calificación de la hoja de detalle medía 250 más su
  relleno y su borde, se salía de la tarjeta y, como `#simple-form-container`
  se desplaza en vertical —y con eso también en horizontal—, el dedo arrastraba
  las preguntas de lado al bajar por ellas. Hoy esas dos columnas van con
  `flex: 1 1 250px; min-width: 0; box-sizing: border-box` y el contenedor lleva
  `overflow-x: hidden`, que es la red por si otra cosa se vuelve a salir.

  Un `width` con `!important` tampoco basta cuando el elemento trae
  `min-width`: el mínimo manda siempre, venga de donde venga, así que la regla
  de `estilos.css` gana la pelea del alto y pierde la del ancho y el elemento
  acaba con unas medidas que no quiso nadie. Es lo que le pasaba al radar del
  encabezado del panel: `@media (max-width:600px)` le imponía 220×180 mientras
  el marcado de `window.mostrarDashboard` pedía 450×260 con `min-width`, y el
  resultado era 450 de ancho —desbordando la tarjeta de 313 px, con el sobrante
  izquierdo fuera del alcance del dedo por culpa del `justify-content:center`
  del contenedor desplazable— y 180 de alto, que recortaba por abajo el círculo
  gris de carga, de 190 px y apoyado a 20 px del borde. Las medidas del radar
  viven hoy sólo en el marcado y son fluidas (`width:100%` con `max-width`);
  ese bloque del `@media` ya no lleva ninguna.

  Esa pantalla ya no se estila a mano: sus bloques repetidos —`.stats-filtros`,
  `.stats-resumen`, `.stats-tarjeta`, `.stats-seccion`, `.stats-conmutador`,
  `.stats-columna`— viven al final de `estilos.css` con su variante para
  pantallas de 600 px o menos, donde las tres cifras de cabecera pasan a una
  sola fila y los rellenos se aprietan. Un bloque nuevo se le añade ahí, no en
  un atributo `style`.

  Los dos desplegables van en su propia fila (`#encabezado-filtro-stats`) y no
  dentro del encabezado de la hoja: `.hoja-acciones` no encoge, así que ahí
  estrujaban el título hasta dejarlo en una columna de tres letras. Su fuente
  es de 16px por la trampa de siempre del zoom de Safari.

  Los cortes comparten un solo bloque, «Desglose», con tres conmutadores en su
  encabezado: por dónde se corta —`dimensionDesglose`—, con qué forma se dibuja
  —`formaDesglose`— y qué se mide —`currentStatsSortCriterion`, de la lista
  `window.CRITERIOS_STATS`—. Las tres elecciones viven en `sessionStorage`.
  `window.pintarDesglose()` pinta **la raíz**, que es lo que llaman los botones
  «Volver» para no salirse del modo, y que de paso devuelve el radar a la vista
  general; los tres conmutadores se marcan aparte
  (`window.marcarConmutadoresDesglose`), porque lo elegido se dice igual desde
  la raíz que desde dentro de un departamento.

  **Cambiar qué se mide o cómo se dibuja no es salirse de donde se está.** El
  desglose tiene niveles —la raíz, los supervisores de un departamento, los
  colaboradores de un supervisor o de un puesto—, y los tres conmutadores
  llamaban a `pintarDesglose`, que **es** la raíz: quien había entrado a
  PRODUCCIÓN para ver su participación y pulsaba «Calificación» se encontraba
  otra vez la lista de departamentos y tenía que volver a entrar. Hoy el
  criterio y la forma repintan el nivel que se esté mirando.

  ```js
  window.nivelDesglose          // dónde se está; null es la raíz
  window.nivelDesgloseVigente() // el mismo, o null si ya no existe
  window.repintarNivelDesglose()
  ```

  **El corte sí reinicia, y tiene que hacerlo**: el nivel es de su corte, y
  dentro de un departamento no hay nada que enseñar si ahora se mira por puesto.

  Tres cosas que hay que mantener:

  - **Cada puerta a un nivel apunta cuál es** —`verStatsDetalleDepto`,
    `verStatsDetalleSupervisor` y `verStatsDetalleGrupo`—, y `pintarDesglose` lo
    devuelve a null. Un nivel nuevo que no se apunte se comportará como antes:
    al cambiar de criterio se volverá a la raíz.
  - **Repintar es volver a llamar a la función que lo dibujó**, que lee la caché
    al vuelo y de paso deja el radar en el sitio que le toca
    (`actualizarRadarDOM`): un nivel repintado a mano se quedaría con el radar
    de otra pantalla.
  - **Antes de repintar se comprueba que ese nivel siga existiendo**
    (`nivelDesgloseVigente`). La caché se rehace con cada filtro y el corte se
    puede haber cambiado, así que un departamento que ya no está en
    `statsCache` —o un nivel de departamento con el corte puesto en puesto—
    vuelve a la raíz, que es lo que hacía siempre.

  **Por dónde se corta lo dice `window.DIMENSIONES_DESGLOSE`**, y son cuatro:
  departamento, puesto, área y encargos extra. Cada uno trae su etiqueta, el
  nombre de su caché, la función que abre su nivel de dentro y —lo que de verdad
  lo define— `valores(empleado)`, la lista de filas a las que esa persona suma:

  ```js
  window.DIMENSIONES_DESGLOSE   // [{ clave, etiqueta, cache, alTocar, valores, varias }]
  window.dimensionStats()       // el corte elegido; cualquier cosa rara es departamento
  window.dimensionStatsPor(clave)
  window.filaVaciaStats()       // los contadores de una fila, todos a cero
  window.deptDeEmpleado(e)  window.supDeEmpleado(e)  window.puestoDeEmpleado(e)
  window.areaDeEmpleado(e)  window.encargosDeEmpleado(e)
  ```

  Un corte nuevo se añade a esa lista y **no hay que tocar el motor**: cada
  persona se resuelve una vez en `filasDeGrupo[empId]` —su departamento, su
  supervisor, su puesto, su área, cada uno de sus encargos y el universo— y
  todos los contadores se incrementan recorriendo esa lista. Antes eran cuartetos
  de `if`s repetidos diez veces —uno por contador—, y añadir un corte era tocar
  los diez sin que nada avisara del que se olvidara. Por lo mismo, los
  contadores de una fila salen de `filaVaciaStats()` y no de un literal copiado,
  y los cinco ayudantes de arriba sustituyen a las tres copias que había de
  `getPuesto` y de `getArea`.

  **Los encargos son el primer corte donde una persona cae en varias filas**
  —quien lleva «Seguridad» y «Capacitación» suma sus encuestas en las dos, que es
  lo que se está preguntando—, y eso tiene dos consecuencias que hay que
  mantener:

  - **La cifra del encabezado no se saca sumando las filas.** Sumarlas contaría
    dos veces a quien lleva dos encargos, así que ahí se pasa `universo`, la fila
    que cuenta a cada quien una sola vez (segundo argumento de
    `encabezadoDelGrafico`). En los demás cortes la suma de las filas **es** el
    universo y no hace falta.
  - **Y se dice en su renglón** (`.stats-nota-dimension`), porque los cuadros
    suman más gente que la plantilla a propósito: sin decirlo, el gráfico se lee
    como si sobrara personal.

  Área y encargos **no tienen supervisores debajo**, como el puesto: los tres
  entran a `window.verStatsDetalleGrupo(clave, nombre)`, que filtra la plantilla
  con el `valores` de su corte. El departamento sigue teniendo su propia función,
  que es la única con un nivel intermedio. Los tres desgloses
  —departamento, supervisor y puesto— escriben en el mismo
  `#desglose-container` y respetan la forma elegida: en cuadros, entrar a un
  departamento dibuja los cuadros de sus supervisores y entrar a uno de ellos
  los de sus colaboradores, con `window.vistaCuadrosDentro()` poniendo las
  migas y el «Volver». Las filas por colaborador no usan los nombres de campo
  de las cachés (`totalAssigned`, `totalResp`…), así que pasan por
  `window.nodosDeColaboradores()` antes de dibujarse. Quien repinta al girar
  el teléfono es `window.__redibujarCuadros`, que deja puesto el último
  dibujo: así la rotación no se sale del nivel en el que se esté.

  En barras, los cinco niveles arman su columna con
  `window.columnaDeCriterio()` —o con `window.columnaDeColaborador()`, que le
  pasa la fila por `filaCanonica` y le pone el rótulo de cuatro renglones—.
  Antes cada nivel repetía cuarenta líneas del mismo marcado y un cambio en el
  gráfico había que hacerlo cinco veces; departamento y puesto, que sólo se
  diferencian en a dónde lleva el toque, comparten hoy
  `window.renderCacheDetailed(mapa, funcion)`. El alto sale de
  `window.alturaDeCriterio(fila, escala)` y la escala del nivel de
  `window.escalaDelNivel(filas)`, las mismas dos que usan los cuadros: así
  prontitud se estira igual en las dos formas. Lo que va escrito encima de la
  barra lo decide `window.cifraCortaDelCriterio()`, que parte la cifra en dos
  renglones porque una columna mide 78px en un teléfono; en un cuadro cabe de
  una línea y allí manda `cifraDelCriterio`.

  Todos los desgloses ordenan con `window.valorDeCriterio(fila)`, que mide la
  fila venga de la caché por departamento, por puesto o de las filas por
  colaborador —esas pasan por `window.filaCanonica()`, que traduce sus nombres
  de campo—. Antes cada uno de los cinco niveles repetía la misma cadena de
  ifs y añadir un criterio obligaba a tocar las cinco.

  El criterio antes era una leyenda de colores clicable que sólo ordenaba las
  barras. Ahora es un conmutador más y **manda también en los cuadros**: cada
  criterio de `CRITERIOS_STATS` trae su color y su `valor(fila)`, que es la
  proporción con la que se llena el cuadro. **Un relleno, una medida**: la del
  criterio elegido y nada más, tanto en los cuadros como en las barras.
  Participación llevaba encima una segunda banda con lo ya revisado, y cada
  columna dibujaba dos barras —el flujo de revisión, con cinco colores
  apilados dentro, y la calificación— de cuando eso no se podía ver en ningún
  otro sitio; desde que cada cosa es un criterio con su propio dibujo, todo
  eso sólo estorbaba: dos medidas distintas sobre la misma columna no se
  comparan con las de al lado, que es justo para lo que sirve el gráfico. El
  detalle completo sigue en el globo de cada cuadro y de cada columna
  (`window.globoDeFila`). Un treemap coloca por tamaño y no por medida, así
  que con valores parecidos los rellenos se ven iguales y no hay forma de ver
  quién va peor: para eso cada cuadro lleva su puesto en la tabla (`#3 · 6.5
  días`), que en anuladas y mal revisadas cuenta al revés —el #1 es el que menos
  tiene, y eso es lo que dice `peorEsAlto`—.

  **El encabezado del gráfico dice el total del nivel**, con la misma medida
  del criterio y a la derecha de su nombre: «50% · 40/80 personas» en 80%
  Líderes, «4.4 días» en prontitud. Sale de `window.totalDelNivel(nodos)`, que
  suma en una sola fila los contadores numéricos de todos los cuadros que se
  están viendo —los campos que no son números, la lista de empleados y el mapa
  de supervisores, se quedan fuera— y se la pasa a `cifraDelCriterio`. Así el
  total se lee en las unidades de cada criterio sin tener que contar figuras a
  ojo, y vale igual para las tres formas y para los niveles de dentro.

  **Debajo de esa cifra, en 80% Líderes, van los grupos de supervisor**: «42% ·
  5/12 grupos», alineado con ella a la derecha. Un grupo cuenta en cuanto
  **uno** de los suyos cumple en todas, porque entre un grupo sin nadie y otro
  con uno hay toda la diferencia y el porcentaje de personas no la enseña. El
  renglón va corto y de una sola línea —qué cuenta lo dice su globo—: dos
  cifras que se parten dejan el encabezado más alto que el propio gráfico. Lo
  cuenta
  `window.gruposDelNivel(nodos)`, y sólo para los criterios que traen
  `cuentaAlGrupo` —hoy ése—: en los demás el renglón no se dibuja.

  **Y cada cuadro y cada columna dicen además los suyos**: bajo su cifra, el cuadro
  de un departamento lleva «67% · 2/3 grupos» y la columna de barras, que mide
  78px en un teléfono, la forma corta «2/3 grupos» —el porcentaje de arriba ya
  es el de las personas—. Es lo que separa al departamento donde cumple mucha
  gente de un mismo grupo del que reparte a uno por grupo, que en el porcentaje
  de personas se ven igual. Lo cuenta `window.gruposDeLaFila(fila)`, que es
  `contarGrupos` sobre la gente de esa fila y **calla cuando el cuadro es un
  solo grupo**: «1/1 grupos» no compara nada, y si su gente cumple o no ya lo
  dice el relleno. Por eso el nivel de los supervisores no lo lleva, y el de
  los colaboradores tampoco —ahí las fichas ni siquiera dicen de qué grupo
  son—. Los cuatro sitios que lo escriben pasan por `window.textoGrupos`,
  `window.textoGruposCorto` y `window.lineaGrupos` (la del globo), o acabarían
  diciendo lo mismo de cuatro maneras.

  Dentro de un cuadro es el tercer renglón, así que es el primero que sobra:
  `medidasDelRotulo` lo da por cabido con bastante más sitio que la cifra
  (`hayGrupos`) y en la forma de personas pide además 84px de ancho, porque ahí
  cada renglón de la chapa es una fila de figuras menos. Y como en personas el
  alto del rótulo se **estima** para elegir la altura del lienzo,
  `altoRotuloEstimado` tiene que saber si ese renglón va: se le pasa desde
  `balanceDeReparto`, que lo consulta con `window.gruposDelCuadro(n)` —el mismo
  conteo, guardado en el nodo junto al criterio con el que salió, porque ahí se
  pregunta una vez por cada altura que se prueba—.

  Los grupos se cuentan **desde la gente que se está viendo**, no sumando las
  filas: en el desglose por puesto un mismo grupo aparecería una vez por
  puesto. La clave es el par departamento + supervisor, que «Sin Supervisor»
  existe en más de un departamento y no es el mismo grupo. Donde las fichas no
  dicen de qué grupo es cada quien —el último nivel, donde el cuadro ya es una
  persona— el renglón no sale; en barras, los niveles de dentro arman su propio
  encabezado y tampoco lo llevan.

  Ahí estuvieron antes dos renglones que se quitaron a propósito: una nota que
  describía el dibujo («llena los cuadros», «una figura es una persona») y el
  señalamiento del peor del nivel, con su `window.extremoDelCriterio` y la
  propiedad `extremo` de cada criterio. El total dice más en el mismo sitio.

  Casi todos los criterios miden **sobre las asignadas**, que es lo que hace
  comparables las barras y los cuadros entre sí. Las dos excepciones son
  **80% Líderes**, que mide sobre
  la gente y no sobre las encuestas (más abajo); y **avance de revisión**, que se
  mide sobre las **contestadas**: dice qué parte de lo que ya entregaron lleva
  calificada quien revisa, y meter en el denominador una encuesta que nadie
  contestó volvería a medir participación en lugar del trabajo del revisor.
  Su cifra son las dos cosas —`60% · 12/20`—, porque un porcentaje sobre
  cuatro respuestas no dice lo mismo que sobre cuarenta. Quien no tiene ni una
  respuesta dice «sin contestar»: no hay revisión atrasada que reprocharle. Lo que cuenta como revisado es
  cualquier veredicto —revisada, certificada, falsa o mal revisada—, que es lo
  que reúne `window.procesadasDe(fila)`.

  **Y la calificación se mide sobre las asignadas, no sobre lo que llegó.** Era
  el promedio de lo calificado y nada más, así que un departamento donde una
  persona de cuatro contestó y sacó 89 salía al 89%: el número más visible de la
  pantalla decía lo contrario que el dibujo de debajo, donde tres de sus cuatro
  figuras estaban en gris. Quien no ha contestado va como va, que es cero.

  ```js
  window.baseDeCalificacion(fila)          // el divisor: lo calificado y lo que falta por contestar
  window.calificacionDeLoContestado(fila)  // el promedio de antes, que se queda en el globo
  ```

  Lo que **no** entra en el divisor es lo contestado y todavía sin calificar: eso
  no dice nada de quien lo contestó y su cero sería el atraso del revisor, no el
  suyo. Es la misma regla que sostienen «Avance de revisión» y «80% Líderes», y
  es lo que hace que la cifra suba sola según se va revisando en vez de mezclar
  dos cosas. Una respuesta falsa o mal revisada no puntúa ni ocupa sitio, que es
  lo que ya hacía `countScore`.

  Sin nada calificado y sin nada por contestar no hay divisor, y entonces se dice
  **«sin calificar»** —«—» en la columna, que es estrecha— en lugar de un 0% que
  se leería como haberlo hecho mal.

  **Las dos cifras conviven, y por eso se llaman distinto.** «Cómo les fue a los
  que la hicieron» sigue siendo un dato, y sigue en el globo del cuadro, de la
  columna y de cada figura; lo que no puede es llamarse «Calificación» al lado
  de la del criterio, que mide otra cosa: ahí pone **«⭐ Calificación de lo
  contestado»**. Salía de la misma expresión escrita en cuatro sitios y hoy la da
  `calificacionDeLoContestado`.

  Lo que **no** cambió es la tarjeta «Calificación Promedio» del encabezado de la
  pantalla, que sigue promediando lo calificado (`globalAvgScore`): habla del
  filtro entero y no de un corte, y no se tocó en el mismo cambio.

  **«Revisadas ≥80%» y «80% Líderes» no son el mismo filtro.** El primero
  cuenta encuestas —qué parte de lo asignado se calificó por encima del
  mínimo—, así que quien saca un 100 y un 60 sale a la mitad y quien saca dos
  ochentas sale entero, y un promedio que llega al 80 tapa la encuesta que se
  reprobó. El segundo cuenta **gente**: cuántas de las personas que ya tienen
  algo calificado no bajaron del mínimo en **ninguna** de sus encuestas. Es el
  que responde a «enséñame quién cumple en todas», y su cifra son las dos cosas
  —`60% · 3/5 personas`—.

  ```js
  window.cumpleMinimoEnTodas(fila)   // ¿esta persona no bajó del mínimo en ninguna?
  window.conMinimoEnTodas(fila)      // le pone sus dos contadores y la devuelve
  ```

  Se mira **sobre lo ya calificado**, las mismas respuestas procesadas que
  cuenta `revisadasAltas`: una encuesta que nadie ha revisado todavía no dice
  nada de quien la contestó, y meterla aquí volvería a medir participación en
  lugar de puntaje. Quien no tiene ni una calificada dice «sin calificar»:
  todavía no cumple ni deja de cumplir, igual que en avance de revisión. Por
  eso el total del encabezado dice «40/80 personas» y no «40/120»: el
  denominador es la gente a la que ya se le calificó algo, que es la misma
  cuenta con la que cada cuadro saca su porcentaje —las figuras grises de
  quien no tiene nada calificado se dibujan igual—.

  Los dos contadores —`personasEvaluadas` y `personasAlMinimo`— **no se
  derivan de la fila de un grupo**: ahí no se puede, porque el grupo suma
  respuestas y no gente, y `revisadasAltas === procesadas` diría que todos
  cumplen en todas o que no cumple nadie. Los suma el motor en una pasada
  aparte sobre `porEmpleado`, **después** del bucle de respuestas —dentro
  contaría a la misma persona una vez por encuesta— y una fila que **es** una
  persona (la de un colaborador, cada figura del gráfico de personas) los
  resuelve con lo suyo en `conMinimoEnTodas`. Toda caché nueva que quiera
  dibujarse aquí tiene que traerlos, como trae `personasAsignadas`.

  Donde el cuadro es una persona, la cifra no dice «100% · 1/1 personas» sino
  «cumple en todas» —o «Sí»/«No» en la columna, que es estrecha—: ahí no hay
  proporción que enseñar, se cumple o no se cumple.

  **Todo porcentaje que se imprima pasa por `window.pctTexto()`**, nunca por
  `Math.round` a secas. Con 478 de 480 el redondeo decía 100% —faltando dos— y
  con 1 de 480 decía 0% —habiendo uno—, que son justo las dos cifras que no
  pueden estar mal: el 100% es el cierre total y el 0% es no haber empezado.
  El ayudante reserva los dos extremos para lo exacto y aparca lo de en medio
  en 99 y en 1; en todo lo demás coincide con `Math.round`, así que los cortes
  de color (el ≥80 de `getColorScore`) no se mueven. Admite la proporción ya
  hecha —`pctTexto(0.995)`— o la cuenta y su total —`pctTexto(478, 480)`—.

  Es sólo para el texto: **la geometría se calcula con la proporción sin
  redondear**. El relleno de un cuadro al 99.6% se ve lleno y no pasa nada;
  un rótulo que dice 100% sin serlo da por cerrado lo que no lo está.

  Prontitud además se llena en **escala relativa** (`escalaRelativa` en su
  criterio): en un mes de 31 días, contestar en 6 o en 7 son 81% y 77%, así que
  en absoluto los ocho cuadros salían igual de llenos. Con la escala del nivel,
  el más rápido llena el cuadro y el más lento lo deja vacío; los días y el
  puesto de dentro siguen siendo los absolutos. Si todos van igual —menos de
  dos puntos entre el mejor y el peor— no se estira nada: amplificar ese ruido
  diría que uno va mal cuando no va peor que nadie. El gráfico lleva encima el criterio con su color
  (`.stats-grafico-titulo`): el conmutador también lo marca, pero se desplaza
  y el elegido puede quedar fuera de la vista. Debajo no va nada: el pie que
  explicaba los colores de la barra apilada se quitó a propósito, así que hoy
  esos colores no los nombra ningún texto de la pantalla.

  **El treemap de esta pantalla no usa d3.** El del mapa de activos sí, pero
  ése es un documento aparte que ya carga la librería; traerla al panel
  principal por un solo gráfico serían 280 KB en el arranque de todos los
  días. La geometría la reparte `window.repartirEnCuadros(valores, ancho,
  alto)`, que es el mismo algoritmo *squarify* que hay detrás de
  `d3.treemapSquarify`. Se validó contra d3 con seis repartos: misma área
  exacta, sin solapes y proporciones igual de buenas o mejores. El reparto va
  en píxeles, así que al girar el teléfono hay que rehacerlo — de eso se
  encarga el oyente de `resize` que se registra una sola vez.

  **Y hay una tercera forma, «Personas», donde una figura es una persona.**
  No es un relleno con forma de gente: **el número de figuras de un cuadro es
  el número de personas que hay detrás de él** —las del departamento, las del
  grupo del supervisor, las del puesto— y, en el último nivel, donde el cuadro
  ES una persona, hay exactamente una. Lo que colorea el criterio no son
  figuras enteras: **cada figura se llena por partes**, así que 14.6 personas
  son catorce enteras y una llena hasta las rodillas. Es lo que el relleno liso
  no sabe hacer: un 62% y un 71% dan dos bandas casi iguales, mientras que
  catorce figuras de veinte contra dieciséis se cuentan de un vistazo.

  Hubo antes una versión donde las figuras eran decoración —se dibujaban las
  que cupieran— y no servía: dos cuadros con la misma plantilla enseñaban
  distinta gente según lo grandes que hubieran salido.

  Se cuenta la gente **a la que le toca alguna encuesta del filtro**
  (`personasAsignadas`, que llenan las tres cachés del motor) y no la plantilla
  entera (`employeesCount`, que se escribía y no lo leía nadie): a quien no le
  toca ninguna encuesta no le puede tocar ninguna respuesta, así que su figura
  no podría colorearse nunca y sólo engordaría el gris. Toda caché nueva que
  vaya a dibujarse aquí tiene que llevar ese contador, y `filaCanonica` —la
  fila de un colaborador— lo trae en 1.

  **Y cada figura es alguien con nombre.** El motor arma `porEmpleado`, una
  fila por persona con su ficha —nombre, puesto, departamento, área— y **los
  mismos contadores que su departamento**, incrementados al lado de ellos en la
  pasada de respuestas. Cada fila de caché guarda además la lista de ids de su
  gente (`empleados`), y `window.genteDeLaFila(fila)` cambia esos ids por sus
  fichas —o devuelve las que la fila ya traiga puestas, que es el caso de un
  colaborador, donde la fila **es** una persona (`window.fichaDeColaborador`)—.
  Una caché nueva que quiera dibujarse aquí necesita esa lista, o su cuadro se
  quedará sin figuras que enseñar.

  **Lo que cada figura lleva llena es lo suyo**, no un trozo del promedio del
  grupo (`window.llenadoDeLaPersona`). Es lo que permite que el globo diga un
  nombre y un porcentaje sin contradecir al dibujo: la figura de Luis está
  llena hasta donde llega Luis. Van ordenadas de más llena a menos y se colocan
  de abajo arriba, así que el cuadro se sigue leyendo como el relleno liso —lo
  de arriba es lo que falta— pero ahora enseña **la distribución** y no sólo el
  promedio: se ve si el 64% del grupo es todo el mundo a medias o media
  plantilla al día y la otra media sin empezar.

  De ahí sale una diferencia que hay que conocer: el rótulo del cuadro dice el
  agregado del grupo —lo mismo que las barras y los cuadros— y las figuras
  dicen a cada quien. Coinciden cuando toda la gente del cuadro tiene el mismo
  número de encuestas asignadas, que es lo normal dentro de un puesto, y se
  separan un poco cuando no. No es un descuadre: son el promedio y su reparto.

  Aquí el criterio se mide **siempre en absoluto**, también prontitud, que en
  los cuadros y en las barras se estira con la escala del nivel
  (`escalaRelativa`). Esa escala existe para separar promedios de departamento
  que se parecen demasiado; entre personas no hace falta —varían de sobra— y
  encima aplastaría a media plantilla contra el 0 o el 100 según con quién le
  tocara compartir cuadro.

  **El globo de cada figura es un `<title>` dentro de su `<use>`**, como el
  resto de los globos de la aplicación, y lo arma `window.globoDePersona`. Para
  que el ratón lo alcance, `.stats-cuadro-cuerpo--personas` va con
  `pointer-events: none`: ese cuerpo cubre el cuadro entero por encima de las
  figuras y sin eso el globo no aparecía nunca. El toque sigue llegando al
  cuadro —el manejador está en el padre— y sólo la chapa del rótulo vuelve a
  atender, para que sobre el nombre salga el globo del cuadro y no el de la
  persona que quede detrás. En un teléfono no hay ratón, así que el detalle por
  persona es cosa del escritorio: el toque entra al nivel de abajo, como
  siempre.

  Por eso no es un gráfico aparte sino un valor más de `formaDesglose`
  (`window.FORMAS_DESGLOSE`), y **nadie lee esa variable a pelo**: se pregunta
  con `window.formaDesgloseActual()`, que devuelve cuadros ante cualquier cosa
  que no esté en la lista —`sessionStorage` puede traer la forma de una
  versión anterior—. Los tres niveles de dentro ya entran aquí solos, porque
  preguntan por `!== 'barras'`.

  ```js
  window.celdaDeTodosLosCuadros(cajas)                   // el tamaño común
  window.celdaQueCabe(ancho, alto, personas)             // el mayor que admite una caja
  window.rejillaDePersonas(ancho, alto, celda, personas) // el reparto, o null
  window.lienzoDeGente(rejilla, ancho, alto, gente, color)
  window.genteDeLaFila(fila)                             // las fichas de un nodo
  window.llenadoDeLaPersona(ficha)                       // cuánto lleva, de 0 a 1
  window.globoDePersona(ficha)                           // lo que dice su globo
  ```

  **En esta forma el cuadro mide la gente, no lo asignado.** Es lo único
  coherente con lo que se dibuja dentro: midiendo lo asignado, un departamento
  con muchas encuestas por cabeza salía enorme y medio vacío y el de al lado
  pequeño y a reventar. Midiendo la gente, todos salen igual de llenos y las
  figuras caben más grandes. Son dos repartos distintos y se nota al cambiar de
  forma: son dos gráficos que miden dos cosas, y lo asignado sigue en el globo.

  **Todas las figuras miden lo mismo**, y el tamaño se decide una vez para el
  lienzo entero: es el mayor al que **todos** los cuadros meten a su gente
  entera, o sea el que consiente el cuadro más apretado. Un cuadro que no la
  mete ni a `MIN_ALTO_PERSONA` **queda fuera del acuerdo** y cae al relleno
  liso de siempre —enseñar veinte figuras donde hay treinta personas sería
  mentir—; arrastrar a los demás con él dejaría el gráfico entero en figuras
  diminutas por culpa de uno. `MAX_ALTO_PERSONA` es alto a propósito: en el
  último nivel cada cuadro es una persona, así que el tamaño lo marca el cuadro
  más pequeño y no la cantidad de gente, y con un tope bajo esos cuadros salían
  con un monigote perdido en el centro.

  **El alto de la hoja de estilos es un techo, no una medida: el lienzo puede
  encoger.** Las otras dos formas viven con el alto que les toca; en personas
  no conviene, porque el reparto en cuadros depende de la proporción del lienzo
  y una proporción que no le sienta bien produce cuadros largos y estrechos
  donde la gente no cabe en filas enteras. Con un lienzo más bajo, el mismo
  reparto sale con otras formas y las figuras entran más grandes —o entran, a
  secas, en un cuadro que si no se quedaba con el relleno liso—. En un iPhone
  12 mini, bajar de 330 a 258px es la diferencia entre que un departamento se
  quede sin dibujar y que salgan los diez.

  `window.alturaDeLienzoPersonas` prueba de la más alta a la más baja y se
  queda con la mejor: manda que **nadie se quede sin figuras** y después que
  **las figuras salgan lo más grandes posible**. Como recorre de arriba abajo y
  sólo cambia de campeón ante una mejora clara, en un empate gana la altura
  mayor: encoger sin ganar nada sería quitarle sitio al gráfico por gusto. El
  resultado no es una función suave del alto —el reparto *squarify* salta— y
  por eso se prueba en vez de calcularse.

  **Antes de medir el lienzo hay que quitarle el alto que le puso el dibujo
  anterior** (`lienzo.style.height = ''`). Sin eso, cada repintado —girar el
  teléfono, cambiar de criterio— encogería un poco más sobre lo ya encogido
  hasta dejar el gráfico en nada.

  Para elegir la altura, el rótulo se **estima** (`window.altoRotuloEstimado`);
  para colocar a la gente se **mide**. Son decenas de repartos que todavía no
  existen en el documento y medir cada uno costaría un recálculo de maqueta por
  cada uno; como en personas el título y la cifra van a un renglón cada uno, la
  cuenta se queda muy cerca, y lo único en juego es cuál de dos alturas
  parecidas se elige. Las dos salen de `window.medidasDelRotulo`, que es el
  único sitio donde se decide de qué tamaño va ese rótulo.

  **Los `floor` de `rejillaDePersonas` van con una pizca de holgura**, y hace
  falta: el tamaño común es *exactamente* el que consiente el cuadro más
  apretado, así que ahí la división da 2.0000 y la coma flotante la deja en
  1.9999999. Sin la holgura, el único cuadro que se quedaba sin figuras era
  justamente el que había fijado el tamaño de todos los demás.

  **La figura no se estira, pero el hueco entre figuras sí.** Como el tamaño lo
  manda el cuadro más apretado, a los demás les sobra sitio por definición y
  amontonar la gente contra el suelo dejaba medio cuadro en blanco. El hueco no
  mide nada, así que puede crecer: `rejillaDePersonas` reparte la gente por la
  caja entera y elige el reparto **menos desproporcionado**, el que deja los
  huecos igual de anchos que de altos. Con 64 personas en 205×116, tres
  renglones dejan el doble de aire por arriba que por los lados y cuatro lo
  dejan parejo; los dos llenan la caja igual, pero uno se lee como una rejilla
  y el otro como tres tiras sueltas.

  **La figura a medias se hace con un recorte, nunca con un degradado sobre el
  `<use>`.** Un `<symbol>` con `viewBox` abre su propio sistema de coordenadas,
  así que dentro de él `userSpaceOnUse` se resuelve contra la caja del icono
  (`0 0 10 24`) y no contra la del lienzo: el degradado caía entero fuera de esa
  caja y **la figura salía toda gris pasara lo que pasara con la medida**, que
  es un fallo que no se ve —parece simplemente que a nadie le falta poco—. Lo
  que se hace es dibujar la figura gris entera y encima la de color envuelta en
  un `<g clip-path>`, que sí vive en las coordenadas del lienzo; las dos llevan
  el mismo `<title>`, porque según dónde caiga el cursor se toca una o la otra.
  Como el dibujo ya dice la fracción exacta, no hay que redondear a figuras
  enteras ni reservar los dos extremos como en `pctTexto`; lo único que se
  fuerza es `MINIMO_VISIBLE_PERSONA`, para que quien apenas ha empezado no se
  confunda con quien no ha hecho nada, ni quien va casi al día con quien ya
  terminó.

  La figura vive **una sola vez** en el documento, colgada de `<body>` en un
  `<symbol>` que monta `window.montarIconoPersona()`, y cada cuadro la reusa
  con `<use>`: son cientos por pantalla. Va en `<body>` y no dentro del
  desglose porque ese contenedor se reescribe entero con `innerHTML` a cada
  repintado y se la llevaría por delante.

  **El dibujo va en dos pasadas, y todas las lecturas van juntas antes de las
  escrituras.** La gente se reparte en el hueco que queda por debajo de la
  chapa del título, y esa chapa hay que medirla: la cifra cabe de un renglón en
  un cuadro ancho y de tres en uno estrecho, y por catorce píxeles de más la
  primera fila de figuras se quedaba escondida detrás. Además el tamaño común
  sale de la caja más apretada de todas, así que no se sabe hasta tener medida
  la última. La primera pasada monta todos los cuadros con su rótulo; la
  segunda lee **todos** los `offsetHeight`, decide el tamaño y sólo entonces
  dibuja. Así el navegador recalcula la maqueta una vez y no una por cuadro, y
  quien toque ese bucle tiene que mantener ese orden.

  **Dentro del cuadro el rótulo estorba, así que pesa lo menos posible**: el
  nombre va mucho más pequeño que en cuadros y de un solo renglón, con puntos
  suspensivos —el entero está en el globo—, y el renglón de la cifra la lleva
  **pelada, sin la palabra de detrás** (`window.cifraDesnudaDelCriterio`):
  «#1 · 96%», no «#1 · 96% contestadas». Al lado ya está el nombre del
  departamento y encima el título del gráfico dice qué se mide; en avance de
  revisión, además, el «798/800» de detrás partía el renglón en dos. Eso vale
  para los dos treemaps —cuadros también—; lo que se queda entero es «5.0
  días» y «sin contestar», que no son una palabra de adorno detrás de un
  número sino la medida completa. El encabezado del gráfico y el globo sí
  siguen diciéndolo todo: ahí hay sitio, y en avance de revisión el conteo es
  información y no adorno.

  Una sección que crece con el catálogo no se apila: va en `.stats-carrusel`,
  una fila que se arrastra con el dedo y engancha las tarjetas de una en una.
  El último elemento se recorta a propósito —asomar el siguiente es lo único
  que avisa de que hay más— y las tarjetas no se estiran entre sí. Lo que
  llevan dentro va plegado con `<details class="stats-plegable">`, que guarda
  su estado solo y no necesita ninguna función colgada de `window`; abierta,
  la lista se desplaza dentro de su tarjeta (`.stats-plegable-cuerpo`, tope de
  260px) en vez de estirar la fila. Así es la comparativa por áreas, que con
  todo el personal desplegado se llevaba nueve mil píxeles de la pantalla.
- **La pantalla de inicio dice qué encuestas le tocan a esta persona y cómo va
  con ellas**, en la tarjeta que llena `window.cargarEncuestasAsignadas(userId)`
  (`2b-core-dashboard.js`) dentro de `#container-encuestas-asignadas`, en la
  hoja de «Ver Mis Encuestas». El botón dice cuántas faltan pero no cuáles,
  y la lista de encuestas está dos toques más adentro.

  **Lo que se ve son las clasificaciones, y las encuestas de una salen al
  tocarla.** Se certifica de una clasificación entera y no de una encuesta
  suelta, así que la clasificación es la unidad que se mira; con siete encuestas
  desplegadas la tarjeta se llevaba media pantalla para decir siete veces lo
  mismo. Cada clasificación es un `<details class="grupo-asignadas">`, así que
  abrir y cerrar lo hace el navegador solo —ninguna función colgada de
  `window`, como en los plegables de las hojas y de estadísticas— y **nace
  cerrada**.

  Su renglón dice lo suyo sin abrirla: el icono es el de **la encuesta que peor
  está** —basta una para que la clasificación no esté al día, y por eso se toma
  del primero de sus renglones, que vienen ordenados por lo que urge— y el pie,
  cuántas faltan y el promedio de lo ya calificado. Dentro, cada encuesta lleva
  su puntaje del periodo con el color de `getColorScore`. El encabezado de la
  tarjeta repite la cuenta y el promedio de todo. Sin nada calificado no se
  enseña promedio: un 0% ahí se leería como haberlo hecho mal en vez de no haber
  empezado.

  **Y el promedio de arriba pesa por clasificación, no por encuesta**
  (`window.promedioPorClasificacion`): el promedio de cada clasificación
  primero —plano entre sus encuestas, que ahí miden lo mismo sobre la misma
  persona— y el promedio de ésos después, de modo que cada programa pese igual
  tenga una encuesta o tenga seis. Es la misma regla de
  `promedioDeClasificaciones`, la del administrador, y por la misma razón:
  promediando las ocho encuestas en plano, la clasificación más numerosa se
  disfraza del número de la persona. Con seis encuestas de «Líder 5 reglas» al
  100 de ocho en total, ésas se llevaban seis octavos del renglón y dos
  clasificaciones enteras en rojo —11% y 48%— salían en verde al **82%**;
  pesando por clasificación, (11+48+100)/3 = **53%**.

  El promedio de cada clasificación se **redondea antes de promediarlo**, como
  el del administrador: así la cifra de arriba es la media de las que se leen
  debajo y la cuenta se puede seguir desde la pantalla, que es lo primero que
  hace quien no se cree un número.

  Una clasificación sin nada calificado **no cuenta como cero: no cuenta**, que
  es lo mismo que hace el promedio de una sola.

  El renglón de la clasificación llevó un tiempo la insignia de
  `insigniaCertificacion` —«✅ Lista para certificar», «📉 1 por debajo de
  80%»—, la que enseñan el expediente y el panel de certificación, y aquí
  sobraba: eran chapas de colores por encima de unos renglones que ya dicen, uno
  a uno, lo que a esa clasificación le falta. La insignia sigue en su sitio,
  donde se decide certificar; esta tarjeta ya no consulta `estadoCertificacion`
  ni necesita la caché de `cargarCertificacionDeClasificaciones()`.

  Salen **todas las suyas, también las que ya contestó**: una lista donde todo
  dice «Al día» es lo que deja tranquilo, y una lista vacía no distinguiría
  entre no deber nada y no tener nada asignado. Sin ninguna asignada la tarjeta
  no se dibuja.

  **En modo administrador habla de otra cosa** —de todas las encuestas de la
  empresa y de cómo va cada una—, y se cuenta más abajo, con la tarjeta del
  administrador.

  **No decide nada por su cuenta**, que es lo único importante de esta sección:
  a quién le toca cada encuesta lo dice `leTocaEstaEncuesta` y en qué estado
  está, `esEvaluacionPendiente` —las mismas dos reglas del badge del panel y
  del panel de pendientes—, así que no puede discrepar de lo que ellos digan.
  Lo suyo es sólo cómo se llama cada estado (`window.estadoDeAsignada`, que
  traduce el `tipoAviso` a «Sin contestar», «Vencida», «Mal revisada»,
  «Repetir», «Vence en N días» o «Al día») y el orden: dentro del grupo, lo
  vencido primero, lo que aún tiene plazo después y lo que está al día al final;
  entre grupos, el que peor está, y con el mismo estado por nombre —o la tarjeta
  bailaría de una carga a otra—. A igual estado, **la encuesta más reciente
  primero**, con `window.porEncuestaMasReciente(a, b)` (en `1-config.js`), que
  usan también la lista de la hoja de evaluaciones, «Encuestas que revisas» y la
  hoja de una persona. Va
  por **la fecha de la encuesta y no por su alta** (`window.fechaDeEncuesta`): la
  que lleva el título entre paréntesis y, sin ella, `inicioDeEncuesta`; el alta
  y el `id` sólo desempatan. Por el alta, un incidente de agosto pasado a
  encuesta en diciembre salía el primero de su clasificación.

  **Administrando, dentro del grupo manda la más reciente y nada más**: ahí
  todos los renglones llevan el neutro, así que no hay urgencia que ordenar, y
  una clasificación que se repite cada mes acumula copias —«Choque entre
  unidades (07/09/26)», «Herida en dedo (14/09/26)»…— con la recién lanzada,
  que es la que se viene a mirar, al final. Lo que en el periodo elegido
  todavía no existía sigue yéndose abajo. Y como el primer renglón ya no es
  por fuerza el que peor está, **el orden entre grupos mira el peor de cada
  uno** (`pesoDelGrupo`) y no su primera fila.

  **El estado va como icono a la izquierda del renglón, no como etiqueta a la
  derecha** (`window.iconoDeAsignada`): con siete encuestas al día, siete «Al
  día» en fila son siete veces la misma palabra ocupando la mitad del ancho, y
  lo que se busca de un vistazo es la que **no** lo tiene. Una palomita se lee
  sin leerla. Lo que falta se distingue además **por la forma** —un círculo
  abierto con su admiración— y no sólo por el color, que es lo que hay que hacer
  para no depender de distinguir el verde del rojo. Lo que decía la etiqueta no
  se pierde: va al renglón de abajo en las que faltan —donde no hay puntaje que
  enseñar— y al `title` de la fila siempre.

  Y **la tarjeta no lleva título**: lo que es se ve —clasificaciones con sus
  encuestas—, y en ese sitio el renglón del resumen dice más.

  **Y debajo del resumen va su gráfica: la suya, no la de la empresa.** La
  línea de la tarjeta fue un tiempo sólo del administrador —era
  `historialDeRevision`, que reparte cada periodo sobre el padrón y habla de la
  empresa entera—, así que quien contesta se quedaba con el renglón de hoy y sin
  manera de saber si va a mejor, que es justo lo que la tarjeta viene a decir.
  Hoy la dibujan las dos, cada una con lo suyo:

  - Administrando, `historialDeRevision` sobre el padrón y ponderando por
    clasificación (más abajo, con la tarjeta del administrador).
  - Contestando, **`historialDeClasificacion` sobre sus propias respuestas**,
    que es la misma regla del renglón —una respuesta por encuesta y periodo,
    pesando por clasificación— y por eso el último punto es, por construcción,
    el promedio que se lee encima.

  **Y por eso `historialDeClasificacion` admite `porClasificacion`**, igual que
  `historialDeRevision` y por lo mismo: es la tarjeta la única que habla de
  varias clasificaciones a la vez. Por dentro es el mismo
  `promedioPorClasificacion` del renglón, y **tiene que serlo**: con una regla
  en el renglón y otra en la gráfica, el globo del último punto diría 53% encima
  de un renglón que dice 82%. La gráfica de una clasificación suelta no la pasa
  —ahí sólo hay una y lo que se compara son sus encuestas entre sí—.

  **Con el eje en meses a la fuerza** (`RITMO_GRAFICA_EMPRESA`), y por la misma
  razón que en la tarjeta del administrador: aquí se mezclan todas las
  frecuencias de quien mira, así que una semanal pondría el eje en semanas y
  unas de «única vez» lo dejarían en un solo periodo, o sea sin gráfica. En una
  clasificación suelta el ritmo sigue saliendo de su encuesta más frecuente, que
  es lo de siempre.

  Las dos van en el **cuarto** argumento, que fue la frecuencia a secas y hoy
  admite además un objeto de opciones —`{ frecuencia, porClasificacion }`—,
  igual que el tercero de `historialDeRevision` y por lo mismo: hizo falta una
  segunda cosa que decirle. Una cadena se sigue leyendo como `{ frecuencia }`.

  **Y tocando un punto la tarjeta entera habla de aquel periodo, también la de
  quien contesta.** Fue cosa del administrador mientras `verPeriodoDeLaTarjeta`
  sólo sabía resumir con `resumenDeEncuestaAdmin`, y no por timidez: en la
  tarjeta de quien contesta no basta con reescribirle el puntaje al renglón,
  porque su estado —«Sin contestar», «Vencida», «Al día»— lo decide
  `esEvaluacionPendiente`, y con la fecha de hoy el renglón diría dos periodos a
  la vez: el puntaje de junio con el estado de septiembre. Desde que esa regla
  acepta la fecha del periodo (justo aquí abajo), la lista entera se reescribe y
  `graficaDeLinea` recibe su `alElegir` en los dos modos.

  **De quién es la tarjeta lo deja dicho quien la dibuja**
  (`window.tarjetaDeEncuestasEsAdmin`), y al tocar el punto no se vuelve a
  preguntar por `modoAdminActivo`: las filas se armaron de una manera o de otra
  según ese modo, y reescribirlas con el otro criterio las dejaría a medias —con
  el resumen de la empresa encima de un estado personal—.

  **`esEvaluacionPendiente` acepta un instante**, su **séptimo** argumento, y con
  él la pregunta deja de ser «¿está pendiente hoy?» para ser «¿lo estaba
  entonces?». Hace dos cosas, y las dos hacen falta: decide con esa fecha —el
  periodo vigente, la ventana de asistencia, el plazo de reintento, los días que
  quedaban— y **descarta lo enviado después**, o abril diría que la encuesta
  estaba contestada porque se contestó en septiembre. Es el mismo tope que
  `respuestaDelPeriodo` le pone a las respuestas de un punto. Sin ese argumento
  —que es lo que pasan las cuatro pantallas que deciden pendientes— no cambia
  absolutamente nada.

  **Y un periodo ya cerrado no «vence mañana».** Preguntado en el último instante
  de agosto, lo que quedaba sin contestar salía como `por_vencer` —cierto
  entonces, y una fecha que ya pasó cuando se lee en septiembre—. Mirando atrás,
  `por_vencer` y `falta_periodo` se leen por lo que acabaron siendo: **vencido**.
  La traducción vive en `verPeriodoDeLaTarjeta` y no en `estadoDeAsignada`, que
  es quien nombra los estados y no quien decide desde cuándo se miran.

  **Lo que en aquel periodo todavía no existía se queda en el neutro**, el mismo
  círculo a rayas con el que el administrador ve lo que no es suyo: una palomita
  verde diría que estaba «al día» de algo que no existía. Y lo que se cuenta en
  los renglones de resumen —«N pendientes de M», «M encuestas al día»— son **las
  que existían entonces**, no las de hoy, que es la misma regla del `cuantasAdmin`
  del administrador.

  Por lo mismo **arma sus columnas como el badge** —`camposConRelanzamiento`
  sobre `camposConMinimo` sobre `camposConReintento`, más `mode`,
  `is_obligatory` y los tres destinatarios— y pide antes
  `cargarVentanasDeAsistencia()`: `esEvaluacionPendiente` consulta la ventana de
  las encuestas que pasan lista sin poder esperar. Una columna que no se pida
  llega `undefined`, y eso no es `false`.

  **El renglón de una clasificación hace dos cosas, y por eso la flecha es un
  botón.** Tocar el renglón abre la **hoja de detalle** de esa clasificación
  (`#modal-detalle-clasificacion`, en `index.html`); la flecha de la derecha
  —`.grupo-asignadas-boton`, con `window.alternarGrupoAsignadas`— despliega ahí
  mismo la lista de sus encuestas, que es lo que hacía el renglón entero. Las
  dos acciones no cabían en el mismo toque.

  El `<details>` se queda —de él salen el `[open]` que gira la flecha y el
  esconder y enseñar la lista—, pero **ya no lo abre el navegador**: el
  `onclick` del `<summary>` hace `preventDefault()` y el botón lo abre a mano.
  El botón necesita **las dos cosas**: `stopPropagation` para que no salte
  además el `onclick` del renglón, y `preventDefault` para que el navegador no
  lo despliegue por su cuenta encima de lo que ya hizo el botón.

  **La hoja no consulta nada.** `cargarEncuestasAsignadas` deja en
  `window.clasificacionesAsignadas` los grupos ya calculados y en
  `window.respuestasAsignadas` las respuestas **enteras** —no sólo las del
  periodo que corre, que es de donde sale la gráfica—; la hoja las lee al
  abrirse. Se le pasa **el índice del grupo** y no su nombre, que así no hay que
  escapar la clasificación en un atributo. El cuerpo se arma con `innerHTML` al
  abrirla y se vacía al cerrarla, así que los ids de dentro existen sólo
  mientras está a la vista, y cada fila lleva a su encuesta cerrando antes esta
  hoja: el observador de `1-config.js` apartaría ésta al ver dos abiertas, pero
  así no hay ni el fotograma con las dos a la vista.

  **El encabezado lleva dos botones** a la izquierda de la cruz, agrupados con
  ella en `.hoja-acciones`: el **ojo**, que abre quién revisa las encuestas de
  esta clasificación —la misma hoja de «Revisores por clasificación» del panel
  de administración, entrando derecho a ésta y sin pasar por su lista—, y el
  **«+»**, que crea una encuesta **de esa clasificación**. Los dos se enganchan
  igual, en `window.botonesDeClasificacion`: `hidden` si no hay permiso, el
  `onclick` y la etiqueta desde JavaScript —el nombre cambia con cada
  clasificación— y cerrando ésta antes de abrir la suya. **El ojo es sólo del
  administrador; el «+» lo tiene además quien revisa esa clasificación**, y ahí
  la clasificación va fijada (ver más arriba). La hoja
  de crear nace ya con ella puesta —`abrirNuevaEvaluacion(categoria)` la lleva
  hasta `abrirModalCrearEval`, que es quien llama a `prepararInputCategorias`;
  sin argumento sigue siendo «General», que es lo de siempre—, y ésta se cierra
  antes, como hace todo el que abre otra hoja. El `onclick` se engancha desde
  JavaScript porque el nombre cambia con cada clasificación, y lo mismo su
  `title` y su `aria-label`, que dicen en cuál se va a crear. Se esconde con
  `hidden`, así que depende de la regla `.ios-boton-icono[hidden]` de
  `estilos.css`.

  **Una encuesta nueva sale de dos sitios: de cero o de otra que ya existe.**
  Antes de la hoja de crear se pregunta cuál, en `#modal-origen-encuesta`
  (`window.abrirOrigenDeEncuesta`), y la lista que ofrece es la de la
  clasificación con la que se entró —todas si se entró sin ninguna, que es el
  caso del botón del panel de administración—. Copiar es lo normal en cuanto una
  clasificación ya tiene su forma —la misma escala, las mismas preguntas, la
  misma gente—: volver a escribirla entera es donde se cuelan las diferencias
  que después no cuadran al comparar periodos.

  **Sin ninguna que copiar la hoja se salta ella sola** y se entra derecho a
  crear: dos caminos con uno solo transitable son un toque de más. Las apagadas
  sí entran en la lista —copiar una encuesta retirada es de las razones para
  tenerla guardada— y el filtro por clasificación se hace **aquí y no en la
  consulta**, con `normalizarClasificacion`, que es quien decide si dos nombres
  son el mismo. La clasificación viaja en `window.categoriaParaNuevaEncuesta` y
  no escapada en un atributo: es texto libre y puede traer comillas.

  Copiar es **el tercer argumento de `editarEvaluacion(id, soloDestinatarios,
  comoCopia)`**: llena la hoja con todo lo de la encuesta base pero la deja sin
  estar editando ninguna. Dos cosas lo sostienen y **las dos tienen que ir
  juntas**:

  - `idEditandoEval` se queda en **null**, que es lo que hace que
    `guardarNuevaEvaluacion` inserte en vez de actualizar.
  - **Las preguntas se montan sin su `data-id`**, que es lo que decide lo mismo
    para cada una. Y no es sólo eso: una tarjeta con id lleva el botón «🗑️
    Eliminar», que borra esa pregunta **de la base** —o sea, de la encuesta
    original—. En una copia eso sería destruir lo que se está copiando.

  **El título nace con la fecha de hoy entre paréntesis** —«Junta de seguridad
  (08/09/26)», con `window.tituloDeCopia(titulo, fecha)`—: dos encuestas con el
  mismo nombre en la misma clasificación no hay quien las distinga en ninguna
  lista. Decía «(copia)» y no servía para eso: la auditoría se repite cada mes y
  todas se llamarían igual, y al año siguiente la lista tiene cuatro «(copia)»
  sin decir de cuándo es cada una.

  Si el título ya traía una fecha suya —copiar una copia es lo normal aquí— se
  **sustituye** en vez de encadenarse, o acabaría en «Junta (08/09/26)
  (09/10/26)»; el mismo recorte se lleva el «(copia)» de las que ya se crearon
  así. Otros paréntesis no se tocan: «Encuesta (parte 2)» conserva el suyo.

  **Y entre el resultado y la lista va quién las revisa**, con la miniatura de
  la foto de cada uno (`window.filaDeRevisores`). No es cosa del administrador:
  a quien contesta le sirve saber quién va a calificarle, y una cara se
  reconoce antes que un nombre. Sin foto va el 👤 sobre el mismo azul de las
  listas de gente —`window.miniaturaDeEmpleado(emp, lado)`, que también apaga
  al que esté dado de baja—, y **sin revisores nombrados no se dibuja nada**:
  ahí califica el jefe inmediato de cada quien, que es lo de siempre y no hace
  falta repetirlo en cada clasificación.

  Son la **unión de los efectivos** de sus encuestas —lo que devuelve
  `revisoresDeEncuesta`, que ya resuelve la precedencia— y no sólo los de la
  clasificación: una encuesta que nombra a los suyos también los tiene, y
  esconderlos sería enseñar a quien no califica (`window.revisoresDelGrupo`).

  **Van en una sola fila, la cara con una palabra debajo** —el primer nombre,
  con `split(' ')[0]`, como bajo los avatares del equipo del panel— y la fila se
  arrastra si no caben. Con el nombre completo al lado, cada revisor se llevaba
  un renglón entero y cuatro empujaban la lista de encuestas fuera de la
  pantalla; así el bloque mide lo mismo haya dos o haya seis. Se alinea a la
  izquierda y **nunca centrada**: centrando con `justify-content: center`, en
  cuanto desborda el navegador recorta por la izquierda y a los primeros no se
  llega arrastrando.

  Lo que no cabe se dice en el **`title`**: el nombre completo y de cuántas
  encuestas del grupo es revisor. Quien no las revisa todas lleva además un
  **punto** en su miniatura, que es lo único que separa al revisor de la
  clasificación entera del que lleva una encuesta suelta sin gastar el renglón
  que se acaba de ahorrar.

  Por eso `cargarEncuestasAsignadas` **encadena `camposConRevisores`** y pide
  antes `cargarRevisoresDeClasificaciones()`: sin la columna, una encuesta con
  revisores propios enseñaría los heredados de su clasificación —la trampa de
  `requires_min_score`—, y sin la caché no habría herencia que enseñar.

  **Lo que enseña es cómo va, no cuánto falta**: el resultado del último periodo
  que dejó alguno y la línea de los anteriores. Cuántas hay pendientes y cuántas
  al día ya lo dice el renglón de la tarjeta del panel, y ahí abajo lo dice cada
  encuesta con su estado, su ritmo, la fecha de la respuesta que cuenta en el
  periodo —o la de la última vez— y su puntaje; los tres contadores que hubo
  arriba lo decían por tercera vez.

  ```js
  window.puntajeDeRespuesta(resp)             // el puntaje, o null si no está calificada
  window.historialDeClasificacion(grupo)      // un punto por periodo, del más viejo al más nuevo
  window.graficaDeLinea(puntos)               // el SVG, o '' con menos de dos puntos
  ```

  El historial se apoya en `periodosDeClasificacion` —los periodos los marca la
  encuesta **más frecuente** del grupo, que una clasificación puede mezclar
  frecuencias— y dentro de cada uno mira cada encuesta en el suyo con
  `respuestaDelPeriodo` y la fecha de referencia del periodo. Un periodo sin
  nada calificado devuelve `promedio: null` —no un cero, que se leería como
  haberlo hecho mal— y la gráfica se lo salta: por eso hay periodos sin punto.
  El titular es **el último periodo con resultado y lleva su nombre**, que puede
  no ser el que corre; sin ninguno dice «Todavía sin resultados».

  **La gráfica se dibuja a mano en SVG y no con Chart**, aunque el panel ya lo
  cargue: Chart mide el lienzo al dibujarlo y aquí la hoja está en
  `display:none` hasta el instante anterior, que es la misma trampa del radar
  del panel plegado. Lleva la referencia del 0, el 50 y el 100 y, aparte y a
  trazos, el mínimo de `UMBRAL_CERTIFICACION`, que es contra lo que se lee cada
  punto. Con menos de dos periodos con resultado no se dibuja nada —una línea de
  un punto no es una tendencia—.

  **Se lleva todo el ancho de su contenedor, y lo que se topa es la escala del
  trazo.** Un SVG con `viewBox` no mide nada: se estira con su contenedor y **lo
  escala todo en bloque**, así que el mismo dibujo que en un teléfono sale a 1:1
  —340px de tarjeta contra 320 de lienzo— en la tarjeta del panel de una laptop
  se escalaba 2,7× y con él la letra de 8px, los puntos de radio 4 y los 150px de
  alto: el eje salía con «abr» a 22px y la gráfica se llevaba media pantalla al
  lado de unos renglones de clasificación que seguían a su tamaño de siempre.

  Eso se atajó un tiempo con un **tope de ancho de 520px** sobre la caja, y el
  remedio tenía su propio defecto: por encima de esos 520 la gráfica dejaba de
  crecer pero la tarjeta no, así que en una laptop —donde `.main-container` deja
  890px de lienzo— se quedaba arrinconada a la izquierda con 350px muertos al
  lado, que se lee como un fallo de maqueta.

  Hoy la caja va a lo ancho y lo que se topa es **cuánto crece la tinta**:

  ```js
  window.ANCHO_BASE_GRAFICA   // 320, la talla de un teléfono
  window.MAX_ESCALA_GRAFICA   // 1.6, hasta dónde se deja crecer el trazo
  window.unidadesDeGrafica(anchoCaja)   // cuántas unidades de viewBox caben
  window.dibujoDeGraficaDeLinea(puntos, alElegir, A)   // el <svg>, en A unidades
  ```

  `unidadesDeGrafica` reparte el ancho medido a escala tope y devuelve las
  unidades de `viewBox` que caben dentro: con 890px de caja salen 556 unidades
  dibujadas a 1,6×, así que **la letra, los puntos y el alto miden en pantalla
  exactamente lo que medían con el tope de 520** —el dibujo entero era ahí 1,6×
  la talla de un teléfono— y lo único que crece es lo que tenía que crecer, el
  tramo de eje entre un periodo y el siguiente. Por debajo de 320 no se encoge
  nada: en un teléfono la caja no llega a esa talla y el dibujo se ve
  exactamente igual que siempre.

  **La contrapartida es que ahora sí hay que medir, y por tanto redibujar.**
  `graficaDeLinea` dibuja a la talla base —al devolver la cadena no hay todavía
  nada en el documento que medir—, se apunta en `window.graficasDeLinea` con su
  número en `data-grafica` y pide un barrido:

  ```js
  window.programarAjusteDeGraficas()   // uno por fotograma, no uno por gráfica
  window.ajustarGraficasDeLinea()      // el barrido: pone al día y vigila
  window.ajustarGraficaDeLinea(caja)   // una sola, si cambió de talla
  ```

  El barrido corre en el `requestAnimationFrame` siguiente —los tres sitios que
  la dibujan insertan el HTML en la misma tanda—, deja cada caja vigilada por un
  `ResizeObserver` y tira del registro las que ya no están en el documento, que
  cada repintado crea una caja nueva. De ahí en adelante es el observador quien
  avisa: al girar el teléfono, al cambiar el tamaño de la ventana y **al abrirse
  la hoja que la traía**, que es el caso de las otras dos gráficas —mientras el
  overlay está en `display:none` la caja mide cero y ahí no se toca nada—. El
  `resize` con su temporizador se queda como red de seguridad para los Safari sin
  `ResizeObserver`.

  Tres cosas que hay que mantener:

  - **Se mide el SVG, no la caja.** Va a `width:100%`, así que lo que ocupa es
    justo el hueco disponible, ya descontado el relleno de la caja.
  - **Si la talla sale la misma no se toca nada**, y eso es lo que corta el
    bucle del observador: redibujar cambia el alto, el alto vuelve a avisar al
    observador y ahí se sale.
  - **El globo abierto sobrevive al redibujado.** En la tarjeta del panel no es
    un detalle que se abre y se cierra sino la marca de qué periodo se está
    mirando, y perderlo al girar el teléfono dejaría la lista hablando de un
    periodo sin decir cuál.

  **Va alineada a la izquierda, no centrada.** Hoy ocupa el ancho entero y no se
  nota, pero la regla se queda: una caja más estrecha que su contenedor centrada
  queda flotando con un hueco muerto a cada lado, que se lee como un fallo de
  maqueta; a la izquierda cae a plomo con el renglón del resumen y con los de
  cada clasificación, o sea dentro de la columna de texto a la que pertenece.

  **Y en la tarjeta del panel, entre punto y punto, va cada semana en pequeño**
  (`window.puntosSemanales`, el tercer argumento de `graficaDeLinea`). Es la
  misma pregunta que los puntos grandes —el mismo historial, con la misma regla
  de peso— sólo que con el eje en semanas: cada punto pequeño es **cómo iba la
  cosa al cierre de su semana**. Se colocan por su fecha entre los dos grandes
  que los encierran, que están en el instante con el que se calcularon
  (`referencia`); las semanas de antes del primer punto grande no tienen dónde
  dibujarse y la que corre ya es el punto del mes.

  **Dibujan dientes de sierra, y no es un error**: cada encuesta se mira en su
  periodo, así que al empezar el mes las mensuales vuelven a estar sin contestar
  y la primera semana sale baja —en el administrador, donde quien no contestó
  cuenta como cero—. **La línea pasa por todos**, los del mes y los de cada
  semana, ordenados por su posición en el eje: estuvieron un tiempo sueltos, sin
  línea, y se pidió verlos unidos para leer lo que pasó semana a semana. La
  contrapartida es el zigzag, y la tendencia de fondo la siguen diciendo los
  puntos grandes. Tocar uno abre su globo con
  `window.marcarPuntoSemanal`, que **no cierra el del mes**: ése es la marca del
  periodo que se está mirando, y mirar una semana no cambia la lista de abajo.
  Van dibujados antes que los grandes, así que donde se tocan gana el grande.

  Salen de las mismas respuestas que ya trajo la consulta —su `gte` es el del
  primer mes del eje—, y los padrones se le pasan hechos a `historialDeRevision`
  (`opciones.padrones`): son ~27 semanas y `padronDeLaEncuesta` recorre la
  plantilla entera.

  **El eje rotula todos los periodos, y en una sola talla.**
  `window.etiquetasDeEje(inicio, frecuencia)` da dos: la `corta` («ago», «T3»,
  «2ª ago», «23 ago») y la `minima` para cuando no cabe —la inicial del mes, o
  **el día** en las semanales, que si no las doce semanas de un mes se rotularían
  todas «A»—. Se elige **una para el eje entero** midiendo la más larga contra
  el hueco entre puntos: mezclarlas dejaría un eje que dice «ago» en un sitio y
  «S» en el de al lado. El nombre largo con su año sigue en el titular y en el
  globo. Un periodo **sin resultado se rotula igual y más apagado**: el eje es
  la línea del tiempo, y ahí se ve que ese periodo pasó sin nada.

  Los meses en corto salen de `window.MESES_CORTOS`, en `1-config.js`, que es de
  donde los toma también `etiquetaDePeriodo`: dos copias de ese arreglo
  acabarían discrepando.

  **Al tocar un punto sale su globo** (`window.marcarPuntoGrafica`), con el
  periodo y el resultado; volver a tocarlo lo quita y tocar otro cambia, que
  **sólo hay uno abierto a la vez** —en un teléfono dos globos se tapan—. Tres
  cosas que hacen falta ahí:

  - **El blanco del dedo no es el punto.** Un círculo de radio 4 no se acierta,
    así que quien escucha el toque es otro transparente y mucho más ancho,
    debajo.
  - **Los globos van los últimos del SVG y fuera de sus puntos**, emparejados
    por índice con `data-punto` / `data-globo`: dentro del grupo de su punto, el
    globo de uno quedaba por debajo del punto siguiente.
  - **Se esconden con `style.display` y no con el atributo `hidden`**: ese
    atributo lo entiende la hoja de estilos del navegador para el marcado HTML,
    y esto es un SVG. Es la otra cara de la trampa de `.ios-boton-icono[hidden]`.

  El toque de una encuesta lleva al **detalle de la encuesta** (`window.abrirEncuestaDesdeInicio`,
  que es la función que la tarjeta de revisión ya usaba con el nombre
  `abrirEncuestaQueReviso`, hoy un alias suyo) y no a contestar directamente:
  así es la propia pantalla la que decide qué botón toca —responder, elegir a
  qué colaborador se evalúa en una encuesta de modo jefe, o corregir a quién va
  dirigida—.

  **Y va derecho a esa hoja, sin pasar por la lista.** Antes montaba la lista
  entera y encima pintaba el detalle: dos consultas y un fotograma —a veces más—
  de una lista que nadie había pedido. `abrirHistorialEvaluacion` no la
  necesita, y lo dice su propio código: se trae las preguntas y las respuestas
  de esa encuesta, y `encuestaDeLaRespuesta` consulta la ficha cuando no está en
  caché, precisamente porque «a este panel se llega también desde el inicio». Lo
  único que hacía falta de la lista era la hoja donde dibujar, y eso es
  **`window.montarHojaEvaluaciones()`**, que la monta —su marcado vive ahí, en un
  solo sitio— y la enseña sin traer nada. El encabezado se pone antes de la
  consulta, con el título de la encuesta, así que el primer fotograma ya dice a
  dónde se entró. Y con la cruz, no con la flecha de volver: por aquí no se pasó
  por la lista, y esa flecha llevaba a una pantalla que nadie había pedido —de
  eso va `window.vengoDeLaListaDeEncuestas`, más arriba—.

  La ficha del empleado sale de `window.todosLosEmpleadosData` y no de
  `usuarioLogueado`: la sesión dura treinta días y un cambio de puesto o de
  departamento posterior no aparecería ahí, y de esos dos campos depende qué
  encuestas le tocan.

- **En modo administrador la tarjeta de arriba es otra.** Con el modo
  encendido no se está mirando el panel de nadie en particular —se
  administra—, así que la tarjeta de identidad deja de ser la de quien entró:
  seguir enseñando su foto, su nombre, su badge de pendientes y su radar se lee
  como si encender el modo no hubiera cambiado nada.

  ```js
  window.ESCUDO_ADMIN                          // el <svg>, que se dibuja de dos tamaños
  window.abrirMiPerfil()                       // la hoja de quien inició sesión
  window.tarjetaDeAdministrador(fotoHtml)      // el marcado
  window.pintarTarjetaAdmin(userHeader, foto)  // lo pone y quita `esta-contraido`
  ```

  «Administrador» y un renglón que dice que el modo está activo y **cómo se
  sale** —tocando el título—, que es lo único que hace falta saber ahí. No lleva
  chevron ni `.panel-usuario-detalle`: lo que se plegaba era el radar, y el
  radar es de una persona.

  **Pero su foto se queda, y no como adorno: es una puerta.** Tocar la foto abre
  `abrirStatsEmpleado`, que es la hoja donde se **cambia la foto de perfil** y
  donde se **recorre el equipo** bajando de un subordinado al siguiente. Esa
  hoja no se alcanza desde ningún otro sitio del panel, así que sin foto el
  administrador era el único que no podía hacer ninguna de las dos cosas. Lo que
  no vuelve es el resto del perfil —ni el nombre, ni el badge de pendientes, ni
  el radar—, que es lo que hacía leer el panel como si encender el modo no
  hubiera cambiado nada.

  **El escudo no desaparece: baja a sello en la esquina de la foto**
  (`.tarjeta-admin-sello`), que es lo que sigue diciendo de un vistazo que el
  modo está encendido —y se distingue por la forma, no sólo por el rojo del
  título—. Sin foto, o antes de que llegue la plantilla, se queda el disco rojo
  entero, que es lo que había.

  El `onclick` **no mete el nombre en una cadena dentro del atributo**: llama a
  `window.abrirMiPerfil()`, que lo lee de la sesión. Es lo que evita que un
  apellido con apóstrofo parta el atributo, que es lo que le pasa a la tarjeta
  del usuario desde siempre.

  Se dibuja en **los dos sitios** donde `mostrarDashboard` escribe ese
  encabezado —el esqueleto de carga y la tarjeta de después—, y por lo mismo:
  el esqueleto del perfil enseñaría un instante el hueco de la foto y, cien
  milisegundos después, el nombre de quien entró. **La foto sólo la lleva el
  segundo**, que es donde ya está resuelto el avatar.

  **Los tres estados miden 64px de ancho**, que es lo que mide la foto del
  usuario —60 más su borde de 2px, y ahí no hay `box-sizing`—. El escudo solo
  medía 60 y el panel pegaba un salto de 4px al encender el modo y otro al
  llegar la foto; hoy lo iguala un borde transparente en `.tarjeta-admin-icono`.

  **Lo demás del panel se queda**: sus pendientes, las encuestas que revisa y
  su equipo siguen ahí. Lo único que además no se hace es **pedir el radar**
  (`cargarRadarGeneralDashboard`), que son dos consultas de una persona para un
  lienzo que ya no existe. La tarjeta de las encuestas asignadas sí cambia de
  qué habla, y se cuenta justo aquí abajo.

- **Administrando, la tarjeta de las encuestas es la de la empresa entera.**
  `cargarEncuestasAsignadas` enseña con el modo encendido **todas las encuestas
  activas** —no las que le tocan a quien mira— y los tres renglones dicen lo
  mismo con la misma forma: **cuánta gente la contestó este periodo y cómo va la
  empresa con ella**. «Mensual · 23/40 respuestas · 49%» la encuesta,
  «35/80 respuestas · 35%» su clasificación y «4 encuestas · 53/160 respuestas ·
  25%» la tarjeta entera. Era la misma lista que ve cualquiera, así que el
  administrador tenía delante sus tres encuestas y ninguna manera de saber cómo
  iba la plantilla sin bajar a certificación o a estadísticas.

  ```js
  window.MAX_PAGINAS_RESPUESTAS            // 90, o sea 90000 filas (fueron 6 y 12)
  await window.respuestasDelPeriodoDeTodos(encuestas, ahora, frecuencia)  // { respuestas, tope }
  window.resumenDeEncuestaAdmin(ev, respuestas, ahora)
  // → { contestaron, calificadas, padron, suma, promedio, promedioContestadas }
  window.promedioSobrePadron(suma, calificadas, padron)
  window.totalDeEncuestasAdmin(filas)      // el de un grupo: pondera por padrón
  window.promedioDeClasificaciones(filas)  // el de la tarjeta: cada clasificación pesa igual
  window.textoDeRespuestasAdmin(resumen)   // «23/40 respuestas»
  window.encuestaExistiaEn(ev, referencia) // ¿existía ya en ese periodo?
  window.ritmoDelEjeDeEncuesta(ev)         // el suyo, o meses si no tiene periodos
  window.TEXTO_SIN_EXISTIR                 // «Todavía no existía»
  ```

  **Quien no contestó cuenta como cero**, que es lo que separa «cómo les fue a
  los que la hicieron» de «cómo va la empresa con esta encuesta»: con 23 de 40
  al 86%, el 86% dice que va bien algo que lleva diecisiete personas sin hacer.
  Por eso el divisor es el **padrón** y no las respuestas que llegaron, y por eso
  **la participación va pegada a la cifra en los tres renglones**: un 49% sin el
  «23/40» de al lado no dice si es media plantilla al 100 o la plantilla entera a
  la mitad. Lo que sacaron quienes sí contestaron no se pierde —va en el `title`
  del renglón—, y **el promedio de un periodo recién empezado es 0%**, que es lo
  que significa que todavía no lo ha hecho nadie; se lee bien porque al lado va
  «0/40 respuestas».

  Siete cosas que hay que mantener:

  - **El periodo es el de cada encuesta, no uno común.** Una clasificación
    mezcla frecuencias, así que el resumen de cada una se saca con
    `periodoDeEncuesta(ev, ahora)`: la mensual habla de septiembre y la semanal
    de esta semana. Es la misma regla que decide el pendiente y la que usa
    `estadoCertificacion`, así que las dos pantallas no pueden discrepar.
  - **Cuenta gente, no respuestas**, como el pase de lista: quien contestó dos
    veces cuenta una, y su puntaje es el de la **última** —promediar las dos la
    pondera el doble—.
  - **El denominador es `padronDeLaEncuesta` más quien contestó y ya no está en
    él.** El padrón sale de `leTocaEstaEncuesta` y de los empleados activos, así
    que el «de 40» no puede discrepar de lo que cada quien ve en su panel; pero
    es el de **hoy**, y las respuestas pueden ser de gente que se dio de baja o
    que cambió de puesto —y una de «única vez» cuenta las de todos los años, así
    que ahí ese desfase es lo normal—. Sumándolos sólo arriba, la pantalla decía
    **«126/95 respuestas · 104%»**. Se suman también al divisor
    (`resumen.ajenos`, `resumen.total`), que es exactamente lo que hace
    `pasoDeLista` y por lo mismo: contestó, y borrarlo del acta sería falsearla.
    Con eso la fracción no puede pasar de uno ni el promedio de 100.

    Sin las columnas de destinatarios no hay padrón, y entonces se dice sólo
    cuántas respuestas hay y se promedia lo calificado, que es lo de antes —un
    «de 0» se leería como que no le toca a nadie—.
  - **El periodo lo pone `periodoDeEncuesta`, y una de «única vez» no tiene.**
    La mensual habla de septiembre y la semanal de esta semana; la de «única
    vez» se resuelve como «alguna vez» —desde el origen del tiempo—, así que ahí
    se cuentan **todas** las respuestas que ha tenido nunca. Es lo correcto —esa
    encuesta se contesta una vez y ya— y es de donde salía el «126/95».
  - **Dentro de una clasificación se suman puntajes y padrones; no se
    promedian promedios.** Una encuesta de cuarenta personas y otra de tres no
    pesan igual, y promediar sus dos cifras las iguala. Lo hace
    `totalDeEncuestasAdmin`, que es de donde sale el pie de cada clasificación
    y el de su hoja de detalle.
  - **Pero la cifra de la empresa pesa por clasificación, no por padrón**
    (`promedioDeClasificaciones`). Ponderando también ahí, el número de la
    tarjeta acababa siendo el de la clasificación más grande disfrazado de
    número de la empresa: en abril, LÍDER 5 REGLAS se llevaba 3237 de los 3426
    del padrón —el **94%**—, así que el 65% de arriba era su 67% y AUDITORIA al
    33% y DIAGNOSIS al 29% no movían un punto. La línea salía plana en 65%
    durante seis meses sin decir nada de las otras dos, que son justo las que
    van mal. Con cada clasificación pesando igual, (33+29+67)/3 = **43%**.

    No es una incoherencia con el punto de arriba: **son dos niveles distintos**.
    Dentro de una clasificación sus encuestas miden lo mismo sobre gente
    comparable, así que el tamaño manda; entre clasificaciones, cada una es un
    programa distinto y el indicador de la empresa dice cómo va el programa
    entero, no cómo va su parte más numerosa.

    Una clasificación sin nada calificado —o que en aquel periodo todavía no
    existía— no entra en la media: su promedio es null y un cero ahí se leería
    como haberlo hecho mal en vez de no haber empezado.

    **Lo que no cambia son las cuentas de respuestas.** «2993/3426» son
    personas, y ahí cada una cuenta una vez se pondere como se pondere: ese
    trozo del renglón lo sigue dando `totalDeEncuestasAdmin`. Lo único que sale
    de la media es el porcentaje.
  - **La consulta se acota o se trae el historial de la empresa.** Va con un
    `gte` al inicio del periodo **más temprano** de las encuestas en juego, y
    pagina de mil en mil, que es el tope de PostgREST. El tope de páginas existe
    porque una encuesta anual arrastra ese `gte` hasta enero y con ella el año
    entero; quien lo alcanza **lo dice en pantalla** —«sobre las respuestas más
    recientes»— en vez de enseñar un promedio corto como si fuera el bueno.
  - **El icono es el neutro**, el círculo a rayas de
    `estadoDeEncuestaEnLista`: una palomita verde diría que el administrador
    está «al día» de algo que no le toca, y un círculo rojo, peor.
  - **El renglón de arriba va sin la palabra «activas»**, que es lo que son —las
    apagadas no se listan—: con ella, «13 encuestas activas · 128/455 respuestas
    · 100%» se parte en dos y deja el porcentaje solo en el segundo renglón.
    Medido a 375px, ése es el peor caso y sin la palabra cabe de una línea. Lo
    que decía va en el `title`, que ahí sí cabe.

  **Y debajo del resumen va la línea de cómo vamos.** El renglón dice dónde
  estamos y la gráfica, si vamos a mejor. Es la misma `graficaDeLinea` de la
  hoja de una clasificación y el mismo `historialDeRevision` que la alimenta
  ahí, con las filas de la tarjeta entera en vez de las de un grupo: así el
  último punto es, por construcción, el número que se lee encima. **No se dibuja
  si la consulta llegó al tope** —las respuestas vienen ordenadas de la más
  nueva, así que lo que se queda fuera son los periodos de atrás y la línea
  saldría subiendo desde un suelo falso—, ni con menos de dos periodos con
  resultado, que una línea de un punto no es una tendencia.

  **Y cada punto se calcula con la misma regla que el renglón** —de eso va la
  opción `porClasificacion` de `historialDeRevision`, que sólo pasa esta
  tarjeta—: el último punto **es** la cifra que se lee encima, así que si el
  renglón pesa por clasificación y la gráfica por padrón, el globo diría 43%
  sobre un renglón que dice 65%. La hoja de detalle de una clasificación la
  llama **sin** esa opción, y tiene que ser así: ahí sólo hay una clasificación
  y lo que se compara son sus encuestas entre sí.

  **El eje va en meses y a la fuerza** (`window.RITMO_GRAFICA_EMPRESA`). El
  ritmo de una clasificación lo marca su encuesta más frecuente, pero la tarjeta
  habla de las trece de la empresa a la vez y ahí ese criterio no vale: con una
  semanal dentro, el eje salía en semanas y las cuatro de un mes repetían el
  mismo dato —el `periodoDeEncuesta` de una mensual es el mes entero, se
  pregunte con la semana que se pregunte—, o sea cuatro puntos idénticos. Es el
  **tercer argumento** de `historialDeRevision`, que pasó de ser `sobrePadron` a
  un objeto de opciones (`{ sobrePadron, frecuencia }`); un `true` suelto se
  sigue leyendo como `{ sobrePadron: true }`.

  Y **la consulta tiene que cubrir lo que la gráfica enseña**:
  `respuestasDelPeriodoDeTodos` lleva su `gte` al inicio del periodo más viejo
  del eje y no al del periodo vigente, o con todas las encuestas periódicas
  `desde` sería el día 1 de este mes y la línea tendría un solo punto. Es el
  mismo `gte` acotado de `cargarRespuestasQueReviso`.

  **Y cada punto se toca para ver aquel periodo.** El renglón del resumen y los
  renglones de cada clasificación pasan a decir cuánta gente había contestado
  entonces y cómo iba la empresa; el globo del punto queda abierto como marca de
  qué se está mirando. En la tarjeta de quien contesta es lo mismo con lo suyo
  —su puntaje y su estado de aquel periodo—, y se cuenta arriba, con esa tarjeta.

  ```js
  window.verPeriodoDeLaTarjeta(indice)   // null, o el último punto, vuelve a hoy
  window.cuerpoTarjetaEncuestas(filas, esAdmin, topeRespuestas)  // { resumen, bloques }
  window.periodosDeLaTarjeta  window.filasDeLaTarjeta  window.padronesDeLaTarjeta
  window.tarjetaDeEncuestasEsAdmin   // de quién es la tarjeta que se va a reescribir
  window.referenciaElegidaTarjeta    // el instante elegido, o null
  ```

  **No consulta nada**: las respuestas de los seis periodos ya vinieron en la
  misma consulta, así que elegir un periodo es volver a preguntarle a
  `resumenDeEncuestaAdmin` con otra fecha. Y se le pasa **la `referencia` del
  propio punto** —el instante con el que se dibujó, que por eso lo devuelven
  `historialDeRevision` y `historialDeClasificacion`—, de modo que la lista dice
  exactamente la cifra del globo y no una parecida.

  **Qué periodo se está mirando se apunta como instante y no como índice**, que
  es lo que puede leer la hoja de detalle de una clasificación: su eje es el del
  ritmo de la clasificación y el de la tarjeta va en meses a la fuerza, así que
  el sexto punto de uno no es el sexto del otro y por índice enseñaba el periodo
  equivocado en cuanto la clasificación no era mensual. Con el instante,
  `cuerpoDetalleClasificacion` toma el último de los suyos que ya había terminado
  entonces; si ninguno tenía resultado, no se inventa el de hoy.

  **Y lo que en aquel periodo todavía no existía no vale cero.** Es la misma
  regla que la gráfica ya aplicaba a sus puntos (`encuestaExistiaEn`, extraída
  de ahí para que no haya dos), sólo que la lista no la aplicaba: repartía el
  padrón entero de una encuesta creada en julio entre gente que en abril no
  podía contestarla, así que salía en «0/9 respuestas · 0%» —que se lee como que
  la empresa lo hizo mal, no como que aquello no se preguntaba todavía— y de
  paso **las dos cifras no cuadraban**: el punto de abril se dibujaba sin esas
  encuestas y el renglón de debajo las contaba, de modo que el globo decía 65%
  encima de un resumen que decía 63%.

  Hoy esa encuesta se queda sin resumen y sin puntaje, se va al final de su
  grupo —no tiene nada que decir de aquel periodo— y **el resumen cuenta las que
  había entonces** —«9 encuestas», no las trece de hoy—, que es lo que hace que
  diga la misma cifra que el punto.

  **Y se dice desvaneciéndola, no con palabras.** Llevó un tiempo un «Todavía no
  existía» en el renglón y se quitó: gastaba el sitio donde las demás ponen su
  cifra y metía un texto largo donde el resto de la lista tiene números, así que
  se leía como el dato más importante de la tarjeta siendo el que menos dice. Es
  la clase `.sin-existir` de `estilos.css`, y va en los **tres** sitios: el
  renglón de la encuesta, el `<summary>` de su clasificación —cuando ninguna de
  las suyas existía— y su fila de la hoja de detalle.

  **No se distingue sólo por lo apagado**, que sería pedirle a la vista lo que
  esta aplicación no le pide en ningún otro sitio —es la regla del icono de
  estado, que se distingue por la forma y no sólo por el color—: al renglón le
  faltan además **los números**, y ahí queda su ritmo a secas frente al «0/9
  respuestas · 0%» de una que sí existía. El renglón de la clasificación dice
  **cuántas encuestas tiene** —lo único suyo que no depende del periodo; «0
  respuestas», que es lo que daría `totalDeEncuestasAdmin` sin filas que sumar,
  diría que nadie contestó algo que no se había creado—. Y lo que pasó se dice
  con todas las letras en el `title`, que es donde esta tarjeta pone siempre lo
  que no cabe en un renglón: de eso sigue viviendo `TEXTO_SIN_EXISTIR`.

  **Se compara contra el instante que se mira, que es el fin del periodo que se
  dibuja**: una creada a mitad de agosto existió en agosto, aunque no el día 1.
  Es además el mismo tope con el que `resumenDeEncuestaAdmin` le cuenta las
  respuestas —nada de lo enviado después de esa fecha—, así que las dos mitades
  miran lo mismo: si no se le cuenta ninguna respuesta posterior, tampoco se le
  puede cobrar el padrón de antes de existir.

  **Y el periodo que manda es el del eje, no el de la encuesta.** Esto miraba el
  fin del periodo *de la encuesta* (`periodoDeEncuesta`), y con eso el tope se
  iba más allá del punto que se estaba dibujando en cuanto la encuesta era más
  lenta que el eje. El eje de la tarjeta va en meses a la fuerza, así que al
  preguntarle por agosto a una **semanal** el fin era el domingo 7 de septiembre
  y a una **anual**, el 1 de enero siguiente: una que empieza el 1 de septiembre
  seguía saliendo en agosto con su «0/64 respuestas · 0%», y con ella el punto de
  la gráfica. Sólo cuadraba cuando encuesta y eje iban al mismo ritmo, que es por
  qué pasó desapercibido: las mensuales salían bien.

  El instante que se mira ya **es** el fin del periodo dibujado —lo pasan así los
  dos que preguntan—, de modo que no hay nada que calcular: `alta <= referencia`
  y se acabó. Lo de «única vez» —que no tiene fin de periodo y por eso caía en
  esa rama ya entonces— resultó ser la regla de todas.

  Sin fecha de alta se cuenta. Y un 0% de una encuesta que sí existía se queda
  como está: ahí el cero significa que no la contestó nadie, que es justo lo que
  hay que ver.

  **Y el alta no es la última palabra.** Desde cuándo cuenta la encuesta lo dice
  `window.inicioDeEncuesta`, que prefiere la fecha escrita a mano en «Aplica
  desde» —la copia de una auditoría nace hoy aunque la auditoría lleve un año, y
  sin corregirlo se desvanece en todos los periodos de atrás—. Se cuenta más
  arriba, con las trampas de `active`.

  Seis cosas que hay que mantener:

  - **La tarjeta no se entera sola de lo que se escribe desde la hoja de una
    encuesta.** `cargarEncuestasAsignadas` sólo corre desde `mostrarDashboard`, y
    cerrar la hoja se limita a esconderla: se cambiaba el título, la
    clasificación, «Activa» o la fecha desde la que aplica, se volvía al inicio y
    todo seguía diciendo lo de antes —y al tocar un punto de la gráfica, que no
    consulta nada, lo de antes otra vez— hasta la siguiente recarga. Guardar una
    encuesta, corregir a quién va dirigida y eliminarla llaman hoy a
    **`window.refrescarTarjetaDeEncuestas()`**, que la rehace con lo que hay en la
    base y devuelve el periodo elegido a hoy. Toda escritura nueva sobre
    `evaluations` tiene que llamarla, como llama a `invalidarCacheDashboard`.
  - **El cuerpo de la tarjeta vive fuera de `cargarEncuestasAsignadas`**
    (`cuerpoTarjetaEncuestas`) porque se repinta sin volver a cargar nada, y
    **sólo se repintan el resumen y los bloques** —de ahí sus dos ids—: la
    gráfica es la misma para todos los periodos y redibujarla borraría la marca
    del punto que se acaba de tocar.
  - **El último punto es el periodo que corre**, así que elegirlo es volver a
    hoy: no hay dos maneras de estar al día.
  - **El globo se fuerza abierto**, no se alterna (`marcarPuntoGrafica(nodo,
    siempre)`): aquí no es un detalle que se abre y se cierra sino la marca de
    qué se está mirando, y cerrarlo dejando la lista en junio sería peor que no
    marcarlo. Quién elige lo dice el segundo argumento de `graficaDeLinea`
    (`alElegir`, el nombre de la función); sin él —las gráficas de una
    clasificación— tocar un punto sólo abre su globo, como siempre.
  - **El periodo elegido va en su propio renglón, encima del resumen**, con el
    botón «Hoy». Medido a 375px, «jun 2026 · 13 encuestas · 3350/3587 respuestas
    · 73%» con el botón detrás se parte en dos **siempre**, no sólo en el peor
    caso, y ahí el periodo y su cifra acaban en líneas distintas. Aparte se lee
    además como lo que es: un aviso de que no se está mirando hoy.
  - **Se reescribe sobre las mismas filas** que guarda `clasificacionesAsignadas`,
    así que la hoja de detalle —que las lee al abrirse— habla del mismo periodo
    que la lista. Por lo mismo, `cuerpoDetalleClasificacion` toma su titular del
    punto elegido y no del último: un titular de septiembre encima de unas filas
    de junio es peor que no tener titular. El eje de su gráfica sigue enseñando
    los seis, que es lo que es.

  Dos topes que hacen falta y no son evidentes:

  - **Nada de lo enviado después del instante que se mira.** Con `ahora` en el
    presente no quita nada, pero la gráfica pregunta por periodos de atrás y una
    encuesta de «única vez» **no tiene `fin`**: sin ese tope, su punto de abril
    incluía lo contestado en septiembre y los seis periodos salían iguales. En
    un proyecto donde casi todas las respuestas son de encuestas de «única vez»
    eso es una línea plana en la cifra de hoy; con él, cada punto trae sólo lo
    contestado hasta entonces y la línea sube según la va contestando la gente,
    que es lo que se quiere ver.

    **Y hoy ese tope lo pone también `respuestaDelPeriodo`**, en `1-config.js`,
    que es por donde mira la gráfica de quien contesta y la de una
    clasificación: `resumenDeEncuestaAdmin` lo traía puesto y ellas no, así que
    una encuesta de «única vez» les devolvía su última respuesta en **todos** los
    periodos y la línea salía plana hacia atrás. Alcanza además a
    `estadoCertificacion`, que al certificar un periodo cerrado ya no puede
    tomar una respuesta posterior.
  - **El periodo que corre se pregunta con la hora de ahora**, no con su último
    instante, que todavía no ha llegado. Sólo importa cuando el eje va más
    grueso que alguna encuesta: preguntándole a una semanal por el 30 de
    septiembre, su periodo es la semana del 28 —que aún no empieza— y su punto
    salía vacío, de modo que el último punto de la línea no coincidía con el
    renglón de encima. **Lo hacen las dos**: `historialDeRevision` y
    `historialDeClasificacion`, que lo necesita desde que la tarjeta le fuerza
    un eje más grueso que sus encuestas.

  **Y la hoja de detalle mide igual, o las dos pantallas darían cifras distintas
  del mismo periodo.** `cuerpoDetalleClasificacion` escoge `historialDeRevision`
  cuando el modo está encendido —en vez de `historialDeClasificacion`, que toma
  una respuesta por periodo y enseñaría la de una persona cualquiera como el
  resultado de la empresa— y le pasa `{ sobrePadron: true }`, que reparte cada
  periodo entre toda la gente a la que le tocaba; el eje ahí **sí** sale de su
  encuesta más frecuente, que es la que marca su ritmo de revisión. La tarjeta
  de revisión lo sigue llamando **sin** opciones: ahí se habla de la gente a la
  que uno califica y el padrón es otra pregunta.

  Tres cosas de esa gráfica:

  - **Cada periodo pasa por `resumenDeEncuestaAdmin`**, la misma función que la
    tarjeta y la hoja de una encuesta, con el padrón ya calculado en su cuarto
    argumento —`padronDeLaEncuesta` recorre la plantilla entera y aquí se
    preguntaría doce veces por encuesta—. Calcularlo aquí aparte es lo que
    dejaría el punto del periodo que corre discrepando del número que se lee
    arriba: así cuenta gente y no respuestas y suma los ajenos al divisor sin
    tener que acordarse de hacerlo. De ahí salen `total` —que sin `sobrePadron`
    son respuestas entregadas y con él, gente que contestó— y `divisor`.
  - **Una encuesta que todavía no existía no vale cero en aquel periodo.** Sin
    la guarda de `created_at`, una creada hace tres meses dibujaría nueve puntos
    clavados en el 0 antes de su primer resultado. Un periodo que se queda sin
    divisor no tiene promedio y la gráfica se lo salta, que es lo que ya hacía
    cuando no había nada calificado.
  - **El padrón es el de hoy también para los periodos de atrás**, que es lo
    único que sabe `padronDeLaEncuesta`: quien se dio de baja desde entonces
    entra como ajeno en su propio periodo en vez de como destinatario.

- **La hoja de una persona dice quién es, qué le falta, cómo va y a quién
  tiene a su cargo, en ese orden.** Es la que se abre al tocar una foto —la
  propia o la de alguien del equipo— (`window.abrirStatsEmpleado`, en
  `2b-core-dashboard.js`). Era una foto de 100px suelta, una fila de caras en un
  recuadro punteado y un radar, separados por huecos y sin un rótulo que dijera
  para qué servía cada cosa; que tocar la foto la cambiaba no lo decía nada.

  ```js
  window.fichaDePersona(emp, empId, nombre, puesto)  // foto con su cámara + nombre, puesto, depto, área
  window.listaDePendientesDePersona(stats)           // de `statsPendientes`
  window.listaDeEncuestasDePersona(filas, esYo)      // los grupos de la tarjeta del inicio
  window.cargarEncuestasDePersona(emp, empId, esYo)
  window.pintarEquipoDePersona(empId)  window.abrirSubordinadoDePersona(i)
  window.repintarFotoDePersona(empId)                // la llama `cambiarFotoPerfil`
  ```

  **El radar se quitó porque mentía.** Calculaba con una regla suya —sólo el
  puesto, la última respuesta que hubiera sin mirar el periodo y un 0% en las
  encuestas que sólo dejan constancia— y decía «Incidentes 0%» de la misma
  persona que la tarjeta del inicio daba al 100%. En su lugar van **las
  encuestas con la regla de la tarjeta del inicio**, y por eso se partió
  `cargarEncuestasAsignadas` en tres:

  ```js
  await window.encuestasActivasParaTarjeta()                 // las columnas y las cachés de siempre
  await window.filasDeEncuestasDeEmpleado(emp, encuestas)    // { filas, respuestas } de una persona
  window.dibujarTarjetaDeEncuestas(cont, filas, respuestas, esAdmin, tope, empStrId)
  ```

  La tarjeta y la hoja pasan por las dos primeras, así que **no pueden
  discrepar**. Toda regla nueva sobre a quién le toca una encuesta o en qué
  estado está entra ahí, no en la hoja.

  Cuatro cosas que hay que mantener:

  - **La hoja y su cuerpo los comparte el «Reporte de Equipo»**
    (`abrirStatsEquipo`, el botón «Mi Equipo»): las dos vistas escriben en
    `#stats-persona-cuerpo` con `innerHTML`, así que no hay nada que la otra
    deje insertado ni que limpiar.
  - **La foto es un `<label for>`** sobre `#inp-avatar-persona`, nunca un
    `.click()`, por el toque fantasma de iOS. De baja no se cambia nada.
  - **Las encuestas no se tocan.** Abrirían la encuesta de quien mira, no la de
    esta persona; los grupos se despliegan solos (el `<details>` sin
    `preventDefault`) y no hay hoja de detalle de una clasificación a la que ir.
    Los estados en segunda persona —«lo programa tu jefe»— se dicen «su jefe»
    cuando no es uno mismo.
  - **Lo que llega tarde comprueba que la hoja siga siendo de esa persona**
    (`currentStatsEmpId`): se puede bajar a un subordinado mientras la consulta
    de encuestas va de camino.

  **La hoja no se desplaza: lo hace su cuerpo** (`.stats-cuerpo-desplazable`),
  o el encabezado se iba por arriba al primer arrastre.

  La flecha del encabezado lleva, en modo administrador, al jefe inmediato; si
  no, por donde se vino (`statsHistoryStack`). Y «Entrar como …» es una fila del
  final, sólo administrando y nunca de uno mismo: era una llave suelta al pie.

  **El «Reporte de Equipo» va igual**, y por lo mismo se quedó sin radar y sin
  «Tabla de Posiciones»: calculaban con su propia regla —sólo
  `target_positions`, cualquier respuesta revisada sin mirar el periodo y un 0%
  en lo que sólo deja constancia— y daban cifras del equipo que no cuadraban con
  las que cada quien ve en su inicio. Se fueron también la foto grande del jefe
  (su perfil está en su tarjeta del inicio), la fila de caras y el desplegable
  de clasificación. Hoy son tres secciones:

  ```js
  window.pendientesDelEquipo(miembros)       // la suma de sus `statsPendientes`
  window.cargarEncuestasDelEquipo(activos)   // `filasDeEncuestasDeEmpleado` de cada quien
  window.clasificacionesDelEquipo(porMiembro)  window.listaDeEncuestasDelEquipo(porMiembro)
  window.pintarMiembrosDelEquipo()  window.abrirMiembroDelEquipo(i)
  ```

  - **Pendientes del equipo**, con la misma lista de la hoja de una persona
    (`listaDePendientesDePersona`) sobre la suma de su gente activa.
  - **Encuestas**, una clasificación por renglón con el icono de la peor
    encuesta de cualquiera, cuántos tienen pendientes y el promedio del equipo
    —la media del promedio de cada persona en esa clasificación, sin contar a
    quien no tiene nada calificado—; dentro, cada persona, la que más debe
    primero. El renglón de arriba promedia el `promedioPorClasificacion` de
    cada quien, que es la cifra de su tarjeta del inicio.
  - **Miembros**, de mejor promedio a peor —lo que era el ranking—, con su
    puesto, su cifra y su cuenta de pendientes; de baja al final. Cada fila
    lleva a la hoja de esa persona, y su flecha de volver, de regreso aquí.

  Las encuestas se piden **de seis en seis personas**: es una consulta por
  cabeza, la de su tarjeta del inicio, y lanzarlas todas a la vez desde un
  teléfono en 4G es la manera de que alguna se caiga por tiempo. Lo que llega
  tarde comprueba que la hoja siga en el equipo (`currentStatsEmpId ===
  'EQUIPO'`).

- **«Ver Resumen de mi Grupo» enseña toda la rama, no sólo la gente directa.**
  Es el botón de debajo de «Ver Mis Pendientes» y sólo lo ve quien tiene gente
  activa a su cargo (lo enseña `renderizarVistaRapidaEquipo`). Va en la hoja de
  una persona, como «Mi equipo» (`currentStatsEmpId === 'GRUPO'`): las cifras de
  la rama, lo mío y un `<details>` por mando con su gente dentro; tocar a alguien
  abre su hoja y la flecha regresa con lo que estaba abierto.

  ```js
  window.abrirResumenDeMiGrupo(isBack)        // 23-resumen-grupo.js
  await window.resumenDeLaRama(empleadoId)    // el árbol y sus cuentas, en 18-asistente.js
  ```

  Las cuentas son las de `estadoDelGrupo`, las del resumen de un departamento,
  con `calificarDeTodos` para no perder lo que alguien califica de gente de otra
  rama. **Cada pendiente sale una sola vez, con quien lo debe**: por eso no
  cuadra con el globo de la foto de un jefe, que además suma las encuestas sin
  contestar de su equipo directo. En quien no tiene gente sí coinciden. Los
  cursos por programar, las de modo jefe, los apoyos por vacaciones y elegir jefe
  no entran. Quien cuelga de un jefe dado de baja no aparece en la rama de nadie.

- **«Mi carpeta» son los registros de cada quien, como hojas impresas**, para
  enseñarlos en una auditoría: una carpeta manila en el inicio, «Documentos»;
  dentro, una carpeta por clasificación, de pie y con su pestaña, y en cada una, una hoja por respuesta suya (`25-carpeta.js`,
  `window.abrirMiCarpeta`, `#modal-carpeta`).

  - **La carpeta que se toca se abre a la vista** (`viajar`, `girarTapa`): cerrada,
    crece hasta donde va a quedar, y ahí la tapa gira sobre el lomo, como un
    libro, y se va de la pantalla por la izquierda. Es una copia suelta en
    `<body>`; lo de dentro es la pantalla de verdad, que no se mueve. Cerrar es lo
    mismo al revés. Un toque a medio camino la corta (`cortarVuelo`) y no falta
    nada; con «Reducir movimiento» no hay viaje. Por eso esta hoja no lleva la
    entrada de las demás (`animation: none`). A la tapa no se le pone `opacity`:
    dejaría de girar en tres dimensiones; se le pone a sus dos caras.
  - **No lleva encabezado ni buscador**, a petición del usuario: cada carpeta se
    cierra tocando su propia pestaña —la del tema vuelve a la pila, la de
    «Documentos» cierra todo—. La de un tema, abierta, ocupa el sitio de la
    grande (`con-tema`), así que ahí no se ve la de «Documentos»; o se cierra todo deslizando la hoja hacia abajo (`__cerrarHoja`).
  - **Las carpetas y las hojas van apiladas**, una encima de otra, y todo lo que hay
    que leer va en la franja que asoma. Al desplazar ninguna se corta por arriba:
    se detiene (`position: sticky`) y la siguiente se le encima. Por eso no es una
    rejilla, donde cada pieza sólo se detiene dentro de su renglón.
    Por abajo tampoco: la lista llega hasta la orilla de la pantalla (`medirHueco`) y
    lo que se jala sale de la carpeta. Las de los temas paran siempre con un nombre
    entero arriba (`.tope-tema`), nacen juntas, se reparten al girar la tapa
    (`repartir`) y se juntan antes de cerrarla.
  - **La carpeta abierta mide lo que una de verdad** (9 × 11¾, a media pantalla) y
    no la pantalla entera: las hojas que se jalan salen por abajo (`medirHueco`), la
    página que se quita, también, y ampliada ocupa toda la pantalla. No lleva
    tirador.
  - **El lomo va a la izquierda y la pestaña a la derecha**, con el nombre de
    arriba abajo, como en una carpeta de verdad puesta de pie. El nombre va
    además en la tapa, que es donde se lee sin girar la cabeza.
  - **No guarda nada**: la hoja se dibuja al abrirla (`window.hojasDeRegistro`)
    con la respuesta y sus preguntas, en lienzos de proporción carta. El folio es
    el `id` de la respuesta.
  - **Va en una sola hoja si se puede** (`TAMANOS`): se prueba en seco de más grande
    a más chico —primero encogen las fotos, después la letra, hasta 0.78, que
    impresa son ~11 puntos— y se queda el primero que cabe; si ninguno cabe, el más
    grande de los que dan menos hojas. La letra se encoge ensanchando la hoja, así
    que los márgenes y el pie no cambian. Las evidencias van centradas y tan grandes
    como deje la hoja (hasta 560 de alto).
  - **El documento se ve dentro de la carpeta**, no a pantalla completa: es el
    mismo `#modal-visor`, que `abrirHoja` mete en `.carpeta-abierta` con la clase
    `en-carpeta` y `guardarYa` devuelve a su sitio —sin eso, el visor de las demás
    pantallas se quedaría ahí dentro—. Las páginas van encimadas, la
    primera arriba, y al jalar hacia abajo cada una baja y sale de la carpeta, como las
    hojas del montón, descubriendo la siguiente (`position: sticky` con `top`). Por eso
    en el documento van al revés —la primera, la última— y se empieza por el final. Van
    de una en una: el tope va en un `.tope-pagina` delante de cada página, no en ella, y
    las orillas se acomodan con la hoja ya quieta (`alReposar`), que tocarlas a media
    bajada la deja fuera de su sitio; sólo se piden las tres de debajo; una pregunta tampoco se parte entre dos hojas. El zoom es el de siempre. Mientras está fuera, la pestaña se pone roja y dice «Documento abierto» (`rotular`). Se guarda tocándola (el primer toque guarda el
    documento, el segundo cierra la carpeta) o la cartulina. El montón se abre junto
    (`juntar`), con la más reciente al frente: jalándola hacia abajo se asoman las
    anteriores. Al cerrar la carpeta se recogen antes de que baje la tapa (`recoger`). Es la única que se ve entera y enseña su documento sin tocarla; de las
    demás no se baja nada hasta que se tocan.
  - **El material de la encuesta va detrás, como anexo**: al visor se le pasa
    `{ url, papel: true }`, que lo pone sobre una hoja con CSS y sólo baja la
    página a la que se llega.
  - **Las anuladas no salen**, y lo que falta por calificar dice «En revisión».
  - El puesto y el departamento son los de hoy, y la hoja lo dice («actual»): la
    respuesta no guarda los de aquel día.
  - Un tipo de pregunta nuevo hay que dibujarlo también aquí.

- **Un departamento puede tener encargados de seguimiento, sin límite**, que ven el
  resumen de todos sus integrantes sin ser sus jefes. Se definen **desde el
  asistente** (`definir_encargados_de_seguimiento`, con su tarjeta; `encargados_de_seguimiento`
  dice quiénes) y viven en `encargados_seguimiento`
  (`sql/encargados-seguimiento.sql`), con el departamento y la persona por
  llave. A cada uno le sale «Ver Resumen de ‹departamento›» debajo del
  de su grupo (`pintarBotonesDeSeguimiento`), que abre la misma hoja con
  `resumenDelDepartamento`: las cifras son las del `resumen_de_departamento` del
  asistente, no las de la rama de nadie, y añade las clasificaciones abajo de la
  meta y quién de fuera debe calificarles. No cambia a quién le reporta nadie ni
  quién califica. Renombrar el departamento desde «Gestionar información» lo
  arrastra.

- **Ya no hay hallazgos ni objetivos personales.** Se quitaron los cuadros
  «Nuevo Hallazgo», «Hallazgos» y «Objetivos» del panel con sus dos módulos
  (`8-hallazgos.js` y `5-objetivos.js`, de ahí los huecos en la numeración): en
  meses habían dejado cuatro hallazgos y quince metas de cuatro personas. **Las
  tablas `hallazgos` y `objectives` se quedan en la base con sus datos**, y por
  eso siguen en `RASTROS_DEL_EMPLEADO` —mientras existan, borrar una ficha tiene
  que barrerlas— y en las tablas que el asistente puede consultar y borrar, ya
  no crear ni modificar. No confundirlos con el **objetivo de cada
  clasificación** (`clasificaciones_objetivo`), que es otra cosa y sigue.

- **Ya no hay accesos directos.** El panel de inicio llevó una tarjeta
  «🚀 Accesos Directos» con dos cuadros —Encuestas y Capacitaciones— que
  abrían lo que el administrador hubiera marcado como destacado desde
  «⭐ Accesos Directos» del panel de administración, con su hoja de casillas y
  su campo para cambiarle el título a la tarjeta. Se quitó entera: nadie la
  usaba, y lo que enseñaba lo dicen mejor las dos tarjetas que hay debajo —las
  encuestas asignadas y las que uno revisa—, que salen solas y dicen además
  cómo va cada una, sin que nadie tenga que acordarse de marcar nada.

  Con ella se fueron `cargarAccesosDirectos`, `abrirModalAccesos`,
  `guardarTituloAccesos` y `toggleAccesoDestacado` (`2b-core-dashboard.js`), el
  hueco `#container-accesos-directos` del panel, la hoja
  `#modal-gestionar-accesos` y el botón que la abría.

  **En la base se quedan tres cosas que ya no lee nadie** y que se pueden
  borrar a mano cuando se quiera: las columnas `evaluations.destacado` e
  `incidents.destacado` y la fila `titulo_accesos_directos` de `system_config`.
  Es lo mismo que pasó con `evaluations.requires_certification`: el código deja
  de mirarlas y la base no se toca desde la aplicación.

- **El panel del usuario se pliega, y de entrada está contraído.** Contraído
  se ve sólo quién es —la foto y el nombre—, que es lo que se mira de pasada; el
  radar sale al tocar la tarjeta. En un
  iPhone 12 mini esa tarjeta medía 413px abiertos contra 128 cerrados, media
  pantalla del panel todos los días para algo que se consulta de vez en cuando
  y que empujaba abajo los pendientes y las encuestas asignadas, que es a lo
  que se entra.

  ```js
  window.panelUsuarioAbierto()        // lo que dejó elegido quien lo usa
  window.aplicarPanelUsuario(abierto) // pone la clase y el rótulo de la flecha
  window.alternarPanelUsuario()       // lo que llaman la tarjeta y la flecha
  ```

  Lo contrae la clase `esta-contraido` en `#main-user-header`, que esconde
  `.panel-usuario-detalle` —el radar— y quita el hueco de debajo del nombre; la flecha de `.panel-usuario-chevron` gira al abrirse. El
  estado se recuerda en `localStorage.panelUsuarioAbierto`: a quien le guste
  ver su radar no tiene que abrirlo en cada recarga, y con el botón de
  actualizar del encabezado recargar es cosa de todos los días. Un navegador
  que no deje escribir ahí se comporta como contraído, que es el estado de
  entrada.

  **Chart mide el lienzo al dibujarlo, y contraído mide cero.** El radar se
  crea al cargar el panel aunque esté plegado, así que nace con 0×0 y al abrirse
  habría salido en blanco.
  Por eso `aplicarPanelUsuario` le pide un `resize()` a
  `window.dashboardRadarInstance` cuando abre. Cualquier gráfica nueva que se
  meta ahí dentro necesita lo mismo.

  **La fila entera abre y cierra, así que lo que tenga acción propia corta la
  propagación**: la foto (`event.stopPropagation()` antes de
  `abrirStatsEmpleado`) y la propia flecha, que si no alternaría dos veces y se
  quedaría como estaba. Y **el esqueleto se pliega igual** que el panel de
  verdad —los dos llaman a `aplicarPanelUsuario` después de escribir su
  `innerHTML`—, o la tarjeta se abriría sola durante la carga para cerrarse de
  golpe al llegar los datos.

- **El contador de datos se enciende manteniendo pulsado «Cerrar Sesión».** La
  píldora de la esquina de abajo (`#egress-monitor`, en `1-config.js`) dice
  cuánto se lleva bajado de Supabase en esta pantalla: intercepta `fetch` y
  observa los recursos, y suma lo que viene de `supabase.co`.

  ```js
  window.monitorDeDatosEncendido()   // ¿se está viendo?
  window.alternarMonitorDeDatos()    // lo enciende y lo apaga
  ```

  **Lo veía sólo el administrador**, con un `setInterval` de medio segundo que
  miraba `modoAdminActivo`, y eso es al revés de lo que hace falta: el dato que
  interesa es cuánto gasta **un teléfono cualquiera en campo**, y ésos no entran
  nunca en modo administrador. Con el modo encendido, además, salía siempre: una
  píldora flotando sobre el panel todo el rato para quien estaba administrando
  otra cosa. Hoy lo enciende cualquiera con **tres segundos** sobre «Cerrar
  Sesión», y con el mismo gesto se apaga —si no, no habría manera de quitarlo—.

  **Y recargar la página lo apaga.** La marca es una variable de la propia
  función y nada más: es una herramienta de medir y no un ajuste, así que lo que
  vale por defecto es apagada y nadie tiene que acordarse de quitarla. Estuvo en
  `sessionStorage` —duraba lo que la pestaña y viajaba a refacciones y al mapa,
  como el modo administrador— y la contrapartida de quitarlo es justo ésa: la
  píldora ya no cruza de pantalla. El gesto tampoco lo hacía —sólo existe donde
  está el botón, o sea en el panel; en los otros dos documentos el enganche no
  encuentra a nadie y no pasa nada—, así que mirar el gasto de refacciones o
  del mapa pide encenderlo desde el panel y llegar hasta allá, que es un salto y
  no una recarga.

  Tres cosas que hay que mantener:

  - **La pulsación larga se come su click**, o encender el monitor cerraría
    además la sesión. Son **dos frenos y hacen falta los dos**: el
    `preventDefault` del `touchend` —que en un teléfono impide que iOS sintetice
    el click siquiera— y, para el ratón, tragarlo en la fase de captura y
    **desde `document`**: un oyente de captura sobre el propio botón no le gana a
    su `onclick` —en el destino los oyentes corren en el orden en que se
    registraron, lleven la marca de captura o no—, mientras que
    `stopPropagation` desde `document` impide que el evento llegue siquiera al
    botón.
  - **La marca de «aquí hubo una pulsación larga» caduca a los 400 ms**, que es
    exactamente lo que hace la del arrastre de las hojas y por lo mismo:
    dejándola puesta hasta el siguiente click, una pulsación larga que acabó con
    el dedo fuera del botón —y por tanto sin click— se comería el toque de
    después, que puede llegar mucho más tarde y ser el cierre de sesión de
    verdad. El click que sí sigue al gesto llega en el mismo suspiro.
  - **Pero el plazo empieza al soltar, no al saltar el gesto.** Contándolo desde
    el gesto, quien mantiene el dedo cinco segundos tenía la marca ya caducada al
    levantarlo y el click le cerraba la sesión —que es exactamente lo que el
    gesto venía a impedir, y no se nota probando con tres segundos y pico—. Tres
    segundos es el mínimo, no la medida: nadie suelta en el instante justo.

  El gesto va con eventos de toque y de ratón —lo segundo para poder probarlo en
  un escritorio—, y aquí el toque **sí es pasivo**: no se cancela ningún
  desplazamiento, sólo se cuenta el tiempo, y desplazar el dedo lo cancela
  porque entonces el gesto era otro. Lo que sí hace falta es apagarle el menú
  contextual al botón (`contextmenu` y `-webkit-touch-callout`), o mantener
  pulsado acaba en «Copiar» en vez de en la píldora.

- **Y lo que se baja se apunta siempre, lo mire alguien o no.** La píldora dice
  lo de **esta pantalla** y se apaga al recargar, así que por sí sola no
  contesta la única pregunta que esa cuota tiene: si la aplicación entera se va
  a pasar de los **5 GB al mes** del plan gratuito. Eso es la suma de lo que
  bajan todos los teléfonos, y cada uno, por separado, no puede saberlo.

  Por eso lo bajado se apunta siempre —la píldora es sólo el cristal por el que
  se mira— y se le manda a la base: una fila por **aparato y día**, que la
  pantalla de «Consumo» pide ya sumada para dibujar el ciclo.

  ```js
  window.CUOTA_EGRESO          // 5 GB, en 1-config.js
  window.DIA_CORTE_CONSUMO     // el día del mes en que Supabase pone el contador a cero
  window.cicloDeConsumo(fecha) // { inicio, fin, dias, transcurridos }; `fin` exclusivo
  window.diaLocal(fecha)       // 'YYYY-MM-DD' local, que no es el de toISOString()
  window.idDeDispositivo()     // el identificador al azar de este aparato
  window.datosDeLaPantalla()   // lo que lleva bajado esta pantalla: la píldora
  window.reportarConsumo(forzado)
  ```

  **Quien baja los datos es un aparato, no una persona.** La pregunta que esto
  contesta es cuánto gasta la aplicación, no quién; guardar el número de empleado
  obligaría además a meter la tabla en `RASTROS_DEL_EMPLEADO` —y a barrerla al
  eliminar a alguien— a cambio de un dato que no se vino a buscar. El
  identificador es al azar, vive en `localStorage` y no dice nada de nadie.

  **Y lo que se mide son los bytes del cable, no el tamaño del JSON.** Supabase
  cobra lo que va comprimido, y esto contaba `blob.size`, que es el cuerpo ya
  descomprimido: medido con doscientas filas de `evaluation_responses`, **45.981
  bytes de blob contra 1.705 por el cable, veintisiete veces más**. Sobre eso se
  dibujaba el mes.

  De mejor a peor, y comprobado con las cuatro combinaciones de cabeceras:

  | | `content-length` | `transferSize` | `blob.size` |
  |---|---|---|---|
  | sin TAO, comprimido | null | **0** | 45981 |
  | con TAO, comprimido | null | **1705** | 45981 |
  | sin TAO, comprimido + `Content-Length` | **1405** | 0 | 45981 |

  - **`transferSize`** es el cable con sus cabeceras, y es lo exacto, **pero
    sólo si el servidor manda `Timing-Allow-Origin`**: sin esa cabecera vale
    cero entre orígenes distintos.
  - **`Content-Length`** sí se lee entre orígenes —CORS la deja ver sin
    permiso— y con la respuesta comprimida trae los bytes comprimidos: 1.405
    contra 1.705, a un 18% en vez de a veintisiete veces.
  - **El cuerpo descomprimido** es el último recurso: se cuenta para no perder
    la respuesta, sabiendo que es un techo. `window.calidadDeLaMedida()` dice
    cuántas fueron así.

  **Y el fetch lo cuenta una sola función.** El observador miraba también
  `initiatorType === 'fetch'`, o sea lo mismo que ya contaba el interceptor: con
  `Timing-Allow-Origin` puesto, cada consulta se habría contado dos veces. Hoy
  el observador se queda con lo que no es fetch —las imágenes, que son lo que
  más pesa— y **sin esa cabecera no las puede medir de ninguna manera**: ahí no
  se inventa un número, se cuentan aparte en `calidadDeLaMedida().sinMedir`.

  **Reportar no puede costar lo que se está midiendo**: una llamada por minuto
  como mucho, sólo si hay algo que contar y por encima de 100 KB —un día ya
  cerrado se manda aunque sea poco, que no va a crecer más—, y lo que devuelve
  son unos bytes. Esa llamada se cuenta también, que tráfico es.

  Seis cosas que hay que mantener:

  - **El almacén es la verdad, y en memoria sólo va lo que falta por sumarle.**
    Con el mapa entero en memoria y escribiéndolo tal cual, dos pantallas
    abiertas a la vez —son tres documentos distintos, y saltar de una a otra es
    cargar otro— se pisaban: la última en escribir se llevaba por delante lo que
    la otra llevaba apuntado. **Toda escritura relee, suma y vuelve a escribir**,
    así que lo único que puede perderse es lo que caiga dentro de esa vuelta.
  - **Se descuenta antes de mandarlo y se devuelve si falla.** Al revés, lo que
    se apuntara mientras la petición va de camino se borraría con ella al
    confirmarla.
  - **El envío va con `keepalive`**, y por `pagehide` **y** `visibilitychange`:
    sin lo primero el navegador cancela la petición al descargar el documento y
    lo de la última sesión no llega nunca; sin lo segundo, una aplicación
    instalada que se *esconde* en vez de descargarse no cierra su cuenta. Lo que
    quedó de la vez anterior se manda al arrancar, que puede ser de un día que ya
    cerró.
  - **Sin la función en la base no se insiste.** PostgREST contesta a una rpc que
    no existe con su propio código, y ahí el script no está corrido: seguir
    llamando cada minuto sería gastar justo lo que se viene a medir. Se apunta lo
    bajado igual, y el día que se corra se manda entero.
  - **El día se comprueba, no se le mira la forma.** `2026-13-45` la tiene y no
    existe: la base rechaza esa fecha, el envío se planta ahí y el bucle se para
    en ella cada vez, así que una sola llave estropeada dejaría a ese teléfono
    sin reportar nunca más. Se arma la fecha y se comprueba que vuelva a decir lo
    mismo. Con eso y la poda a siete días, el mapa no puede crecer sin freno.
  - **Nadie escribe la tabla directamente, ni para sumar.** Se entra por
    `sumar_consumo`, que es `security definer` y lo único que sabe hacer es
    sumarle a una fila. Sin eso, cualquiera con la clave `anon` podría poner el
    consumo del mes a cero —y un `update` que la RLS rechaza **no da error**, así
    que la pantalla diría que vamos sobrados—. Comprobado: con la política
    puesta, `anon` lee, y su `update`, su `delete` y su `insert` no tocan nada.

  El script es `sql/consumo-datos.sql` y se corre a mano; se puede correr las
  veces que haga falta. Trae la tabla, `sumar_consumo` y `consumo_por_dia`, que
  devuelve **una fila por día y no una por aparato y día**: con ochenta teléfonos
  el mes son dos mil cuatrocientas filas, y traérselas al navegador para dibujar
  treinta puntos es gastar en la consulta justo lo que se está midiendo.

- **La tarjeta de «Datos descargados» va la primera y es la única con gráfica.**
  Es la tercera cuota y **la única con reloj**: los archivos y la base crecen
  despacio y se quedan donde estén, mientras que el tráfico se reinicia cada
  ciclo y se gasta solo. Por eso encabeza la hoja: es la que puede reventar este
  mes.

  Y por eso lleva gráfica y las otras dos no. Un total a mitad de mes no dice
  nada —2 GB el día 5 es un problema y el día 28 no lo es—, así que lo que hay
  que ver es **cómo se va acumulando contra la cuota** y a qué ritmo.

  ```js
  window.acumuladoDelCiclo(egreso, ciclo)   // un punto por día corrido
  window.proyeccionDeConsumo(total, ciclo, ahora)
  window.graficaDeConsumo(puntos, ciclo, cuota)
  window.colorDeCuota(bytes, cuota)   // los umbrales de `barraDeCuota`, sin barra
  window.tarjetaDeEgreso(c)
  window.MINIMO_PARA_PROYECTAR        // 1.5 días corridos
  ```

  Cinco cosas que hay que mantener:

  - **La línea sólo llega hasta hoy.** Dibujar los días que faltan con el
    acumulado de hoy trazaría una recta plana hasta fin de mes, que se lee como
    que la aplicación dejó de bajar datos. Lo que va del otro lado es la
    proyección, y ésa va **a trazos** porque no ha pasado.
  - **El aviso lo lleva la proyección, no la cifra.** La barra de arriba se pinta
    con lo que hay hoy, como las otras dos tarjetas; la proyección se pinta con
    **a dónde va a parar**, así que es lo único de la pantalla que sale en rojo
    *antes* de que el problema ocurra —que es para lo que está— y el pie lo dice
    además con todas las letras.
  - **Se divide por los días corridos de verdad, con su fracción.** Contando hoy
    como un día entero cuando van tres horas, la proyección sale optimista justo
    el día en que hay que reaccionar. Y **los primeros días no se proyecta**: con
    medio día corrido, una foto de más multiplica por sesenta.
  - **Cero no es «todavía es pronto».** Con el script corrido y sin un byte
    apuntado, lo que pasa es que ningún teléfono ha reportado aún; decir «a este
    ritmo» de un ritmo que no existe, o dibujar una línea plana en el suelo, se
    lee como que no se está gastando nada. Ahí no se dibuja gráfica y se dice lo
    que de verdad ocurre.
  - **El ciclo no empieza el día 1.** El corte es el del alta de la
    organización: el de este proyecto es el **13** —su página de uso lo dice,
    «13 Sep 2026 - 13 Oct 2026»— y no se puede preguntar desde el cliente, así
    que `DIA_CORTE_CONSUMO` se escribe a mano y se cambia ahí. Se acota a 28,
    que uno el 31 se saltaría febrero. De ahí sale además que **el eje lleve el
    mes donde cambia**: un ciclo del 13 al 13 cruza a otro mes por la mitad, y
    con el día a secas decía «22 27 2 7», que se lee como si volviera atrás.
  - **La cifra es un suelo, y por eso lleva el «Al menos» de archivos.** Esta
    aplicación no tiene servidor —ni Realtime, ni Edge Functions, ni pooler—,
    así que todo su tráfico nace en un navegador; lo que se escapa son las
    cabeceras de cada respuesta, las imágenes que no dejan medirse (justo
    debajo) y **lo que baje un teléfono con una versión anterior**, que no
    reporta nada y puede tardar semanas en ponerse al día. Las tres tiran hacia
    abajo. La duda va pegada a la cifra y no en el pie, que fue la lección del
    bucket de firmas, y aquí además evita que se compare de tú a tú con la
    página de uso de Supabase y parezca que una de las dos miente. Lo que no se
    resiente es para lo que está: la **pendiente** es la misma aunque falte una
    parte constante.

  La gráfica **se dibuja a mano en SVG**, como la de una clasificación y por lo
  mismo: Chart mide el lienzo al dibujarlo y aquí la hoja está en `display:none`
  hasta el instante anterior. Lo que no hace falta es la maquinaria de medir y
  redibujar de `graficaDeLinea` —esa vive en la tarjeta del panel, que en una
  laptop se estira hasta 890px—: ésta va dentro de una hoja topada a 560, así que
  con el `max-width` de `.consumo-grafica` el trazo no crece más de lo que crecía
  allí y no hay nada que volver a medir. Cada día lleva su globo en un `<rect>`
  transparente con un `<title>` dentro: la línea mide dos píxeles y no se acierta
  con el ratón.

  **Y `notaDeFallo` ya no manda a un solo script.** Lo dice
  `window.SCRIPT_DE_FUNCION`, porque `consumo_por_dia` es de
  `sql/consumo-datos.sql` y las otras cuatro del de siempre: mandar a correr el
  que no es se parece demasiado a lo que esa nota vino a evitar.

- **El asistente habla con Claude desde el navegador, con la clave del
  administrador.** **No tiene botón a la vista**: se abre **manteniendo pulsado
  dos segundos el encabezado del panel de administración**
  (`#encabezado-panel-admin`, entero y con el tirador, menos la cruz: sólo
  sobre las letras no se atinaba; el gesto, al final de `18-asistente.js`,
  delegado en `document`), así que sólo lo
  alcanza quien tiene el modo encendido; `abrirAsistente` además lo comprueba
  con `checkAdmin`, y `pintarBotonAdmin` cierra la hoja al apagar el modo. Mover
  el dedo más de 24 px cancela la cuenta —ahí empieza el gesto de deslizar la
  hoja—; menos no, que ningún dedo se queda quieto dos segundos y cancelar al
  primer `touchmove` hacía que casi nunca llegara. **No se enseña nada mientras se
  mantiene**: hubo una línea de avance y se quitó a petición del usuario, que la
  puerta va escondida. El
  `touchend` posterior se cancela para que el click sintetizado no caiga sobre
  lo de debajo. Fue antes un botón suelto en el encabezado y después «✨
  Asistente» dentro del panel; se escondió a petición del usuario. Vive en `18-asistente.js`, en
  `#modal-asistente`, montado la primera vez que se abre.

  **Va a pantalla completa, no como hoja**, a petición del usuario: es una
  conversación que se lee larga. La capa conserva la clase `hoja-overlay` —de
  ella cuelgan `--alto-teclado`, el anclaje del documento y la exclusión del
  relleno de los `modal-`— con el modificador `asistente-overlay`, que le quita
  el margen y el desenfoque; el
  interior es `.asistente-pantalla` y **no** `.hoja-contenido`, así que no lleva
  tirador ni esquinas ni el gesto de deslizar para cerrar: se cierra con la
  flecha. En pantalla ancha la conversación y el redactor se quedan en una
  columna centrada de 760px.

  **Y el teclado no se resta: la capa se pone encima del viewport visual.**
  `window.ajustarAsistenteAlTeclado()` le escribe a `#modal-asistente` el `top`
  y el `height` de `visualViewport` en cada `resize`, `scroll`, `focusin` y
  `focusout`, y `soltarAsistenteDelTeclado()` los quita al cerrar. No usa
  `--alto-teclado`, que sale de `innerHeight − visualViewport.height` y supone
  que `innerHeight` no cambia con el teclado: en el iPhone donde se probó salió
  en cero y el redactor se quedaba detrás del teclado. Con el campo enfocado la
  capa lleva `con-teclado`, que le quita al redactor el hueco del indicador de
  inicio, que entonces queda debajo del teclado.

  **Y en el teléfono el botón de enviar envía en cuanto el dedo lo toca**
  (`window.engancharBotonEnviarAsistente`, en el `touchstart`), no al
  levantarlo. Con un botón normal, tocarlo **sólo cerraba el teclado**: el
  teclado empieza a bajar, la pantalla baja con él por el ajuste de aquí arriba
  y el click llega cuando el botón ya no está bajo el dedo. Un `touchend` que
  mirara si el dedo seguía encima tampoco bastó —en el iPhone se seguía
  cerrando el teclado sin enviar—: todo lo que espera al final del toque llega
  tarde. El `preventDefault` del `touchstart` cancela el click de después (o se
  enviaría dos veces), y ya enviado **se suelta el foco a propósito**: el
  teclado baja y deja ver la respuesta, y ahí la pantalla ya puede moverse. Con
  el campo vacío el toque no hace nada y el teclado se queda. En un escritorio,
  `mousedown` con `preventDefault` y el envío lo hace el click del formulario.

  **El encabezado copia el de la aplicación de Claude**: botones redondos
  blancos que flotan (`.asistente-flotante`) —la flecha de cerrar a la
  izquierda, el título y el subtítulo detrás de ella, y a la derecha el círculo
  que gira mientras trabaja (`#asistente-actividad`) y el «…»—, sin línea de
  separación: la conversación pasa por debajo y la desvanece un degradado.
  Nueva conversación, copiarla y la clave de la API viven en el menú del «…»
  (`alternarMenuAsistente`, `opcionesDelMenuAsistente`), una tarjeta dentro de
  la misma pantalla que se arma al abrirla, así cada opción sale apagada cuando
  no vale; tocar fuera la cierra.

  **El fondo es el gris del panel (#f0f2f5) y no blanco**, y es a propósito: en
  un iPhone real la franja de la barra de estado de la app instalada se quedó en
  ese gris aunque se pintara `<html>` de blanco al abrir —la primera versión lo
  hizo con una clase `asistente-abierto` y la captura salió con la costura
  igual—. Con el mismo gris debajo no hay costura que depender de que iOS
  repinte esa franja.

  ```js
  window.abrirAsistente()  window.cerrarAsistente()
  window.preguntarAlAsistente(texto)   // el bucle: stream → herramientas → stream
  window.HERRAMIENTAS_ASISTENTE        // lo que el modelo puede pedir
  window.EJECUTAR_HERRAMIENTA          // cómo se contesta cada una, con `sb`
  window.MODELO_ASISTENTE  window.LIBRERIA_ANTHROPIC
  ```

  Siete cosas que hay que mantener:

  - **La clave se guarda en Supabase y basta con ser administrador para
    usarla**, desde cualquier aparato (`sql/clave-asistente.sql`, también en
    `supabase/migrations/`). La tabla `asistente_clave` lleva RLS sin políticas
    y sin permisos para `anon`: sólo se entra por cuatro funciones `security
    definer` —`estado_clave_asistente`, `guardar_clave_asistente(clave)`,
    `obtener_clave_asistente()` y `borrar_clave_asistente`—. Llevó un tiempo
    una frase de acceso y se quitó a petición del usuario: entrar como
    administrador basta. **Eso es una puerta abierta y hay que saberlo**: la
    clave `anon` y la contraseña de administrador están en el JavaScript, así
    que quien lea el código puede pedirle la clave a la base. Por eso el botón
    de eliminarla está siempre a mano, y una filtrada se revoca además en
    console.anthropic.com.

    ```js
    await window.sincronizarClaveAsistente()   // la copia local, de acuerdo con la base
    await window.traerClaveAsistente()         // la de Supabase a este aparato
    window.claveRemotaAsistente                // { disponible, guardada, huella, guardadaEn }
    window.abrirPantallaClave()                // el botón de la llave: cambiar, eliminar
    ```

    Cada aparato se queda una copia en `localStorage` con su **huella** (los 12
    primeros hex del sha256), y al abrir el asistente la compara con la de la
    base: si no tiene ninguna o la de la base es otra, la trae; si en la base
    ya no hay, borra la suya. Sin red o sin el script, la copia se queda —no se
    sabe si sigue valiendo— y una clave nueva se guarda sólo en ese aparato,
    diciéndolo. Un 401 de Anthropic lleva a la pantalla de la clave.
  - **Los nombres de arriba del archivo no pueden repetirse con los de otro
    script**: los `const` de nivel superior de todos los `<script>` clásicos
    comparten un mismo ámbito, y uno repetido revienta el archivo entero al
    cargar (pasó con `fechaCorta`). Los de aquí llevan nombres largos a
    propósito.
  - **Lee, crea, modifica y borra, y nada se escribe sin el «Aplicar» del
    administrador.** Las de leer acaban en un `.select()`; `consultar_tabla`
    admite sólo las tablas de `TABLAS_DEL_ASISTENTE`, nunca `signature_data`, y
    recorta lo que devuelve a `MAX_TEXTO_HERRAMIENTA`. Las tres que escriben
    —`crear_registros`, `modificar_registros` y `borrar_registros`— no escriben
    al llamarlas: dibujan en la conversación una tarjeta con el cambio exacto
    (tabla, filtros, las filas que toca contadas antes y los valores nuevos) y
    esperan a que se pulse «Aplicar» o «Cancelar»
    (el `ctx` que da `turno.loteDeEscrituras()`); sin esa tarjeta no escriben nunca.
    Detener la respuesta cancela la que esté esperando.

    ```js
    window.ESCRITURA_DEL_ASISTENTE   // { tabla: 'cmb' }: qué se puede crear, modificar y borrar
    window.MAX_FILAS_ESCRITURA       // 50 por llamada
    window.HERRAMIENTAS_QUE_ESCRIBEN
    ```

    Siete reglas que lo sostienen:

    - **Sin filtro no hay update ni delete**, que alcanzaría la tabla entera,
      y por encima de 50 filas se pide acotar.
    - **Se escribe contra los ids que se enseñaron** (`in('id', …)`), no
      contra los filtros: si entre medias entró otra fila que también los
      cumple, no se toca. Las tablas sin `id` vuelven a los filtros.
    - **Cuenta las filas del `.select()`** y la tarjeta dice lo que de verdad
      quedó —«Sólo cambiaron 1 de 2»—: una política de RLS que lo rechace no
      da error.
    - **Escribe con el cliente de la aplicación**, así que no puede más que
      ella.
    - **No se fabrica constancia**: las firmas de enterado y las actas de
      certificación no están en la lista, y en `evaluation_responses` no se
      crea nada (sí se modifica, para el estado de revisión, y se borra).
    - **Una persona se elimina por `eliminarEmpleadoConHistorial`**, de una en
      una, que hace el barrido de su historial y vuelve a preguntar con el
      detalle; un delete a secas dejaría su historial sin dueño. Al borrar una
      encuesta la tarjeta dice cuántas respuestas tiene. **Un registro de
      incidentes se elimina por `eliminarIncidenteCompleto`**, con sus firmas,
      sus fotos y sus archivos, y la tarjeta dice cuántas firmas y fotos se
      lleva: es lo que libera espacio (ver «Eliminar un registro de incidentes»).
    - **Una persona se da de alta por `alta_de_empleado`, y sólo por ahí**:
      `crear_registros` se niega con `employees`. Hace lo que la ficha de
      «Gestionar información»: el número no puede existir ya —tampoco entre las
      bajas, que se reactivan con `is_active`—; el jefe inmediato tiene que
      estar en la plantilla y activo; el área se resuelve por su nombre a su
      `area_id` y no vale una apagada. El departamento, el puesto y los encargos
      se comparan con los que ya llevan los activos: el que difiere sólo en
      acentos o mayúsculas se toma con la forma que ya existe —la aplicación
      compara letra por letra, y «Producción» al lado de «PRODUCCION» parte las
      estadísticas—, y el que no existe se rechaza con sus parecidos hasta que
      el administrador diga que es nuevo (parámetro `nuevos`). Un área nueva se
      crea antes que la ficha. La tarjeta dice lo que se corrigió y cómo
      entrará la primera vez: con su número si la entrada por número sigue
      abierta (`acceso_estado`), o con un PIN temporal si no. `hiring_date` es
      un dato de la ficha: para firmas y encuestas cuenta `created_at`, el día
      del alta.
    - **El puesto, el departamento y el jefe se cambian con
      `cambiar_puesto_o_jefe`, y sólo por ahí**: `modificar_registros` se niega
      con esas tres columnas. De ellas cuelga qué encuestas le tocan a cada
      quien, así que la tarjeta dice cuáles dejan de tocarle y cuáles empiezan,
      preguntando a `esCandidataDeEncuesta` con la ficha de hoy y con la que
      quedaría. Va una tarjeta para todas las personas, todas a la vista; el
      valor pasa por `resolverDeCatalogo`, el mismo del alta, y el jefe no puede
      depender de quien se cambia. Con `solo_revisar` dice el efecto sin
      proponer nada. Y en una captura, un nombre tachado es alguien que dejaron
      fuera: no se incluye ni se adivina quién es.
    - **Las de leer van a la vez; las que escriben, detrás, con todas sus
      tarjetas juntas** (`turno.loteDeEscrituras(cuantas)`). Salían de una en
      una —la siguiente no aparecía hasta terminar de escribir la anterior— y
      pasar varios incidentes era quedarse esperando. Hoy se preparan de cuatro
      en cuatro, salen en su orden y con dos o más va debajo la barra
      **«Confirmar todo» / «Cancelar todo»**, que aparece con todas ya listas y
      dice cuántas eliminan datos; cada tarjeta conserva sus dos botones. Las
      instrucciones le piden al modelo hacer juntas las llamadas que no
      dependan una de otra, y migrar en tandas de 15. Lo que hay que mantener:
      - **Se escribe de uno en uno**, en el orden en que se confirmó: `confirmar`
        no se cumple hasta que le toca su turno, y el turno lo suelta
        `ctx.terminar()`, haya salido bien o no. Un fallo no detiene a los demás.
      - **Una difusión que usa las fotos de su incidente va antes que él**
        (`registro` y `usaFotosDe` en `confirmar`): «Confirmar todo» las
        adelanta, el incidente no se deja confirmar mientras la otra espere, y si
        la difusión falla el incidente no se migra, que se llevaría sus fotos.
      - **Detener deja terminar la que se está escribiendo** y no empieza las
        demás.
      - **Lo comprobado al preparar pudo cambiar** con la tarjeta anterior: el
        alta de una persona vuelve a mirar el número y el área nueva antes de
        escribir.
      - Después de escribir se tiran las cachés (`despuesDeEscribir`): el panel,
        la plantilla y la tarjeta de encuestas, **una sola vez por tanda**
        (`asistente.refrescos`), que esa tarjeta baja las respuestas de toda la
        empresa. Por eso `migrarIncidenteAEncuesta` lleva `sinRefrescar`.

    Las instrucciones del modelo le piden escribir sólo cuando se le pida,
    consultar antes los ids y las columnas, preferir dar de baja y apagar antes
    que borrar, y decir lo que devolvió la herramienta y no lo que esperaba.
  - **Las cifras salen de las funciones de la tarjeta del panel**
    (`resumenDeEncuestaAdmin`, `padronDeLaEncuesta`, `preguntasEnPeriodo`,
    `respuestasDelPeriodoDeTodos`), con las mismas columnas y cachés
    (`prepararDatosDelAsistente`). Una herramienta que calcule por su cuenta
    acabaría dando otro número del que se lee en pantalla.
  - **El resumen de una persona sale de `resumen_de_persona`, y trae el mensaje
    para mandárselo.** Antes sólo estaba `historial_de_empleado`, que dice lo
    que ya contestó y no lo que le falta: de alguien con nueve semanas sin
    contestar se leía «100, 100, 100». Hoy usa las reglas del panel de esa
    persona (`filasDeEncuestasDeEmpleado`, `seExigeLaEncuesta`,
    `leTocaRevisar`…), así que no puede discrepar de
    él; las opcionales van aparte porque el badge no las cuenta. **El mensaje lo
    arma el código** (`window.mensajeParaPersona`), con el formato de
    WhatsApp, y el modelo lo copia tal cual. **Va corto, a petición del
    usuario**: sin saludo ni despedida, cada título con ❌ si hay algo
    atrasado, 🕒 si sigue en plazo o ✅ si está al día, y detalle sólo en lo que falla; las preguntas
    bajas, las opcionales y lo que espera se quedan en el resultado de la
    herramienta por si las pide. Va en un bloque
    ` ```mensaje `, que `markdownAsistente` dibuja como tarjeta con «Copiar» y
    «Compartir» (`tarjetaDeMensaje`); cualquier texto para enviar va igual.
  - **El de un departamento es `resumen_de_departamento`**, con el mismo
    formato (`window.mensajeParaDepartamento`): suma los pendientes del panel de
    cada quien y su resultado es el de la tarjeta de la empresa
    (`resumenDeEncuestaAdmin`, `promedioDeClasificaciones`) con sólo su gente en
    el padrón. **No es la cifra de la presentación**, que promedia persona por
    persona y en el corte de la semana. Las de modo jefe no entran.
    Debajo de «Sin jefe inmediato: N personas» van sus nombres, todos
    (`sin_jefe_quienes`), también en el resumen de la planta.
    El mensaje lleva la cifra, los pendientes sumados y **un renglón por
    supervisor general, por supervisor y por staff** (`mandosDeDepartamento`, un
    árbol: cada quien debajo del mando más cercano; el staff va siempre, tenga
    gente a cargo o no; el puesto no se dice, a petición del usuario; el icono, la cifra y el nombre van
    en un renglón, con el nombre acortado si no cabe (`nombreEnUnRenglon`), y lo que
    falta debajo, como cita `> `; el nombre no va en la cita, que WhatsApp separa
    igual todos sus renglones), cada uno con
    el resultado de toda su rama; ahí **❌ es que hay algo atrasado** en ella, no que
    esté abajo de 80%, y 🕒 que falta pero sigue en plazo (`sigueEnPlazo` y
    `calificarEnPlazo`: el periodo que corre, un reintento sin vencer o menos de
    `DIAS_PARA_CALIFICAR` sin calificar; una de «única vez» no tiene plazo).
    También en el mensaje de una persona. **Lo que falta sale una sola vez, con el mando más cercano
    a quien lo debe**: a los de arriba no se les repite, y si no tienen nada más
    va sólo su renglón. La cabeza dice sólo cuántos atrasados hay; de
    qué son va en el resultado de la herramienta (`atrasados_por_tipo`). **Lo que falta va por su nombre** —«falta 1
    observación», «1 observación, repetir 1 diagnosis»— y no como
    «N pendientes» (`faltaDe`, `NOMBRE_DE_LO_QUE_FALTA`; una clasificación nueva
    sale como «encuesta de ‹clasificación›»); con más de dos cosas, o si dos no caben, la mayor «y
    N más», y los nombres acortados con `enCorto` para que quepan en un renglón. El desglose por encuesta se queda en el resultado
    de la herramienta.
  - **El de toda la planta es `resumen_general`** (`window.mensajeParaPlanta`):
    la cifra de la tarjeta de la empresa, los pendientes sumados y **un bloque
    por jefe —los managers— con sus supervisores generales y 12T** debajo
    (`mandosDeLaPlanta`); los que no tienen manager encima van en «Sin jefe
    inmediato». Sin supervisores ni staff, que están en el de su departamento.
    Un Jr Manager sale en su propio bloque aunque cuelgue del Sr, cuya cifra
    incluye la de todos. **Las ramas cruzan departamentos**, así que la cifra de
    un mando puede no ser la del resumen de su departamento, que cuenta sólo a su
    gente de ahí. Los dos resúmenes salen del mismo cálculo (`estadoDelGrupo`);
    el de la planta va con `deTodos`, que suma a quien contestó y ya no está en
    el padrón, o no daría la cifra de la tarjeta.
  - **La hoja de reflexión es un PDF para firmar en papel** (`hoja_de_reflexion`;
    el dibujo, en `20-hoja-reflexion.js`): una por supervisor general —o quien
    haga su papel, los 12T— con el resultado y los pendientes de toda su rama,
    las encuestas que más debe su gente, las clasificaciones abajo de 80% y un
    recuadro con renglones y firma para él y para cada supervisor y staff
    suyo **que tenga algo atrasado**, propio o de su gente; el que va al día o sólo debe
    algo en plazo no firma, y la hoja entera cuenta sólo lo atrasado
    (`soloAtrasado` en `estadoDelGrupo`), y los técnicos nunca: responde su supervisor. Cada recuadro dice su
    **razón principal** en una línea (`razonDe`, en `estadoDelGrupo`): lo que más
    pesa de sus pendientes; si es de una sola persona dice «Falta de seguimiento a
    ‹persona›: debe 6 encuestas», aunque sea
    técnico y no firme. **Es de quien le reporta a él** (`razonDeMando`): lo que debe la gente
    de un supervisor suyo se dice como «Falta de seguimiento a ‹supervisor›:
    su grupo debe 6 encuestas» (sin lo de detrás de los dos puntos si no cabe), nunca con el nombre de quien debe. Lleva **desde cuándo**, en «hace 3 meses» (`textoDesde`; `desdeCuandoDebe`: el periodo más
    viejo sin contestar, y nunca antes de que le tocara;
    una que hay
    que **repetir** no se dice «sin contestar»: `claseDeDeuda` separa la anulada, la
    que sacó menos de 80% y la mal revisada, y la razón, las cifras y los mensajes
    de los resúmenes dicen cuál es —«debe repetir 6 anuladas»—, y si esa respuesta llevaba **foto de
    evidencia** va en miniatura con su resultado (`evidenciasDeRepetir`), una vez:
    en el recuadro de quien la mandó o, si no firma, en el de su mando más cercano;
    en una anulada, el día en que la contestó, que cuándo se anuló no se guarda), delante del título
    porque éste se recorta; la del grupo va junto a sus pendientes. Sin nombre se hacen
    sólo las de los grupos con pendientes. Al final **firma de enterado el jefe del
    general** (`jefeDelGeneral`: el manager más cercano por encima o, sin él, su
    jefe inmediato), sin recuadro de comentarios. Junto a cada nombre va su foto o, si no
    tiene, sus iniciales. **Cada grupo cabe en una
    página**: lo que queda se reparte entre los que firman, con la firma a la
    derecha de los renglones; sólo con más de unas once firmas pasa a otra. **Los renglones van
    divididos en «Causa», «Qué voy a hacer» y «Fecha compromiso»**: en las primeras
    que se llenaron a mano, sin división, casi nadie puso las tres cosas. Las cifras son
    las de `estadoDelGrupo`, como los resúmenes. **La tarjeta la pone la pantalla
    y no el modelo** (`turno.hoja(id)`, por el id del `tool_use`), y el PDF sólo
    vive en memoria (`window.hojasDeReflexion`). En el teléfono se imprime desde la
    hoja de compartir; por eso es un archivo y no `window.print()`.
  - **La gráfica por meses** (`grafica_por_meses`; el dibujo, en
    `21-grafica-asistente.js`) es de un departamento, de la rama de un jefe o de
    la planta, de todo o de una clasificación, de 2 a 12 meses (6 si no se dice).
    Las cifras son las de `historialDeRevision` con el padrón y las respuestas de
    ese grupo, así que **el último punto es la cifra de su resumen**; los meses de
    atrás se cuentan con la gente de hoy, y la imagen lo dice. Es un PNG con cada
    cifra escrita —se manda por WhatsApp, donde no hay globo que tocar— y, como la
    hoja de reflexión, la tarjeta la pone la pantalla (`turno.grafica(id)`) y vive
    en memoria (`window.graficasDelAsistente`).
  - **`buscar_empleados` busca palabra por palabra, en cualquier orden**
    (`buscarPorNombre`), y si así no sale nadie perdona una letra: «Omar Mungia»
    encuentra a «Munguia Reyes, Edgar Omar».
  - **Y también como imagen** («Copiar como imagen», `22-imagen-asistente.js`):
    la conversación entera tal como se ve, sin encabezado ni botones. Es un
    clon de `#asistente-mensajes` en un taller fuera de la vista
    (`.asistente-taller`) que pinta html2canvas, así que una tarjeta nueva sale
    sola; lo que html2canvas no sabe (`object-fit`) se resuelve en el taller. A
    `ClipboardItem` se le da la **promesa**, porque Safari sólo deja copiar
    dentro del toque. Si pasa de 16 millones de píxeles sale en varias, cortadas
    entre bloques; con varias, o si no deja copiar, sale una ficha con
    «Compartir» y «Descargar».
  - **La conversación se copia desde el menú del «…», entera**
    (`window.copiarConversacionAsistente`): sale de `asistente.registro`, que
    apunta todo lo que se vio y en su orden —«Tú:» y «Asistente:» con el
    Markdown tal cual, las consultas como renglones con «·» y cuántas veces
    fallaron, cada tarjeta de cambio con sus datos y lo que se decidió y quedó,
    y los avisos y errores—. **No sale de `asistente.mensajes`**, que se deshace
    cuando una pregunta falla: así se perdía justo la que hacía falta para saber
    qué pasó. El registro lo llena el turno (`nuevoTurnoAsistente(apunte)`) y
    sólo cuando se le pasa su entrada: al redibujar no se pasa, que ya está
    apuntado. La opción sale apagada sin conversación o mientras se escribe la
    respuesta. Sin `navigator.clipboard` —contexto no seguro o Safari viejo—
    copia con un textarea escondido y `execCommand`; el aviso va al subtítulo.
  - **Lo que contesta se lee en un teléfono, y eso decide cómo se dibuja.**
    Tres cosas que van juntas:

    - **Las instrucciones del modelo le piden hablar con las palabras de la
      pantalla** —«las preguntas», «Rango numérico», «por calificar»— y no con
      las de la base, preferir listas a tablas y no meter párrafos en una
      celda. Llevan además el catálogo de tipos de pregunta
      (`window.catalogoDeTiposParaAsistente`, sacado de `TIPOS_DE_PREGUNTA`),
      que es de donde saca los nombres: sin él contestaba con `range` y
      `list_match`.
    - **Las tablas de tres columnas o más pasan a tarjetas en un teléfono**
      (`.asistente-tabla--apilable`, por debajo de 560px): la primera celda es
      el título y las demás llevan encima el rótulo de su columna, que el
      Markdown pone en `data-etiqueta`. Y el texto parte las palabras con
      `overflow-wrap: break-word`, **nunca con `anywhere`**: ése le deja a una
      columna encoger hasta una letra, y la tabla salía «ran / ge».
    - **Los renglones de consulta dicen lo que se consultó en palabras**
      (`NOMBRE_DE_TABLA_ASISTENTE`: «Consultó las preguntas», no
      `evaluation_questions`), **la misma consulta seguida se cuenta en un solo
      renglón** («· 3 veces») y un fallo sólo pinta el punto, y sólo si fallaron
      todas: el modelo reintenta y acierta, y el renglón entero en rojo se leía
      como que algo se había roto. Las tarjetas de cambios nombran la tabla
      igual.
  - **Se le pueden pasar imágenes**: el botón de la izquierda del redactor
    (un `<label for>` sobre `#inp-adjunto-asistente`, por el toque fantasma de
    iOS) o pegarlas en el campo (`pegarEnRedactorAsistente`). Se encogen al
    elegirlas a 1568 px y 900 KB (`MAX_LADO_ADJUNTO_ASISTENTE`,
    `MAX_BYTES_ADJUNTO_ASISTENTE`, con `optimizarImagen`), esperan en
    `asistente.adjuntos` —cuatro como mucho— y viajan en el mensaje como bloques
    `image` en base64, delante del texto. **No se guardan en ningún sitio**
    —salvo las que se confirmen como material de una encuesta nueva—: sólo
    viven en el historial de la conversación, y lo que se pega sale hacia
    Anthropic, así que un documento confidencial no se pega. `redibujarHistorialAsistente`
    distingue un mensaje del usuario con imágenes de un `tool_result` porque
    trae bloques `image`; la copia de la conversación dice «[2 imágenes]».
  - **El historial sólo crece por el final**: la respuesta se guarda con sus
    bloques de pensamiento tal cual. Si algo falla a media pregunta se vuelve al
    historial de antes de ella, que un `tool_use` sin su resultado rompería la
    siguiente.
  - **El SDK es el oficial, como módulo ES del CDN** (`import()` dinámico,
    versión fija y sin `?v=`), con `dangerouslyAllowBrowser`.
  - **El modelo es Claude Haiku 5.5 y sólo él** (`MODELO_ASISTENTE`,
    `claude-haiku-5-5`). Va por `client.messages.stream` —sin `betas`— con
    pensamiento adaptativo y `effort: 'medium'` explícito, que es su valor por
    defecto. **No lleva `fallbacks`**: Haiku 5.5 no tiene respaldo en el
    servidor —con `"default"` una negativa se queda en negativa y una lista de
    modelos devuelve un 400—, así que una pregunta que rechace se dice como tal
    y no acaba contestada por otro modelo. Tampoco admite `temperature`,
    `top_p`, `top_k` ni un prefill del asistente: los cuatro son un 400.

- **Un selector por atributo `style` se rompe en cuanto se toca ese estilo.**
  `setGrade` buscaba la tarjeta de la pregunta con
  `closest('div[style*="border-radius:16px"]')` y le pintaba el borde. Al
  escribir `borderColor`, el navegador reescribe el atributo entero con su
  formato —`border-radius: 16px`, con espacio—, así que el selector dejaba de
  casar: la primera calificación funcionaba y de la segunda en adelante
  `closest` devolvía null y el `TypeError` abortaba el resto de la función sin
  aviso, dejando la insignia de la pregunta sin actualizar. Se busca por clase
  (`.pregunta-detalle`), y con guarda.
- **Un envoltorio que no devuelve la promesa del original rompe a quien la
  espera, y sólo a veces.** `6-calendario.js` envuelve tres funciones
  (`cargarVistaEvaluaciones`, `cancelarRespuesta`, `mostrarDashboard`) para
  desviarlas cuando se viene del calendario. El de `cargarVistaEvaluaciones`
  llamaba al original **sin devolver lo que devuelve**, así que quien hacía
  `await window.cargarVistaEvaluaciones()` seguía de largo con la lista aún sin
  dibujar.

  Se notaba en `window.abrirEncuestaDesdeInicio`, que monta la lista y **encima**
  pinta el detalle de una encuesta: el detalle se pintaba primero y la lista
  aterrizaba después, encima, de modo que tocar una encuesta desde el panel
  abría **la lista con el título de la encuesta en el encabezado**. Es una
  carrera, así que no fallaba siempre —con `evalCache` caliente la lista llega
  antes y gana el detalle—, y eso es lo que lo hacía parecer cosa de la pantalla
  y no del envoltorio. Se reprodujo poniéndole 250 ms de retraso a las consultas
  del cliente simulado.

  Todo envoltorio de una función `async` **devuelve lo que devuelve la
  original**, también en sus ramas propias —ahí, `Promise.resolve()`—. El de
  `mostrarDashboard` ya lo hacía (es `async` y hace `await`); el de
  `cancelarRespuesta` envuelve una función síncrona y nadie la espera.

- **IDs duplicados o huérfanos.** Al ser archivos grandes con JS inline, es
  fácil dejar una función definida dos veces (la segunda gana en silencio) o
  un `getElementById` apuntando a un elemento ya eliminado, que revienta con
  `TypeError` y aborta el resto de la función sin aviso visible. Al tocar
  estos archivos conviene verificar que los IDs referenciados existan.

## Verificación

No hay suite de pruebas. Para validar cambios en las pantallas:

- Sintaxis del JS inline: extraer el bloque `<script>` y pasarle `node --check`.
- Comportamiento y aspecto: Playwright está disponible y Chromium viene
  preinstalado en `/opt/pw-browsers`. Sirve para abrir la página con un cliente
  Supabase simulado, ejercitar el flujo y tomar capturas a tamaño de teléfono
  (375×812 aproxima el iPhone que se usa en campo).
