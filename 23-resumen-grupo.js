// 23-resumen-grupo.js — «Ver Resumen de mi Grupo».
//
// Lo abre quien tiene gente a su cargo y enseña a **toda** su rama, no sólo a
// quien le reporta: un supervisor general ve lo suyo, lo de sus supervisores y
// lo de los técnicos de cada uno. Las cuentas salen de `window.resumenDeLaRama`
// (18-asistente.js), las mismas del resumen de un departamento.
//
// Va en la hoja de una persona (`#modal-stats-empleado`), como «Mi equipo»:
// tocar a alguien abre su hoja ahí mismo y la flecha regresa aquí, con los
// grupos que se habían abierto y a la misma altura.
(() => {
    // Lo último que se calculó, para volver sin pedirlo otra vez.
    let guardado = null;   // { de, datos, abiertos: Set, desplazamiento }
    let vuelta = 0;

    const esc = (t) => window.sanitizeForHTML(String(t ?? ''));
    const usuario = () => { try { return JSON.parse(localStorage.getItem('usuarioLogueado') || 'null'); } catch (e) { return null; } };
    const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
    const colorDe = (p) => p === null ? '#94a3b8' : window.getColorScore(p);
    const cosas = (l) => l.map(x => `${x.n} ${esc(x.que)}`).join(', ');

    const marca = (atrasados, enPlazo) => atrasados + enPlazo
        ? `<span class="persona-cuenta" style="background:${atrasados ? '#ef4444' : '#d97706'};">${(atrasados || enPlazo) > 99 ? '99+' : (atrasados || enPlazo)}</span>`
        : '<svg viewBox="0 0 24 24" width="22" height="22" style="flex-shrink:0;" role="img" aria-label="Al día"><circle cx="12" cy="12" r="10" fill="#22c55e"/><path d="M7.5 12.4l3 3 6-6.6" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const cara = (n) => `<span class="persona-miniatura">${n.avatar
        ? `<img src="${esc(window.procesarUrlImagen(n.avatar))}" loading="lazy" alt="">` : '<span aria-hidden="true">👤</span>'}</span>`;

    // Lo que debe una persona ella sola. Tocarla abre su hoja, con el detalle.
    const filaDePersona = (n, { titulo, conCifra } = {}) => {
        const s = n.suyo, suma = (l) => l.reduce((t, x) => t + x.n, 0);
        const detalle = [
            s.atrasado.length && `<span class="grupo-atrasado">Atrasado: ${cosas(s.atrasado)}</span>`,
            s.en_plazo.length && `<span class="grupo-en-plazo">En plazo: ${cosas(s.en_plazo)}</span>`,
            s.sin_decir && `<span class="grupo-en-plazo">Falta decir si le aplica: ${cuantos(s.sin_decir, 'encuesta', 'encuestas')}</span>`
        ].filter(Boolean);
        const cabeza = [n.puesto && esc(n.puesto), conCifra && n.resultado !== null && `<span style="color:${colorDe(n.resultado)}; font-weight:700;">${n.resultado}%</span>`]
            .filter(Boolean).join(' · ');
        return `
            <button type="button" class="fila-ios grupo-persona" data-persona="${esc(n.id)}">
                ${cara(n)}
                <span class="fila-ios-texto">
                    <span class="fila-ios-titulo">${esc(titulo || n.nombre)}</span>
                    ${[cabeza, ...detalle].filter(Boolean).map(x => `<span class="fila-ios-detalle">${x}</span>`).join('')}
                </span>
                ${marca(suma(s.atrasado), suma(s.en_plazo) + s.sin_decir)}
                <span class="fila-ios-chevron" aria-hidden="true">&rsaquo;</span>
            </button>`;
    };

    // Un mando: su renglón suma a toda su gente, él incluido, y dentro va lo suyo
    // primero y después cada quien.
    const filaDeMando = (n) => {
        if (!n.a_cargo.length) return filaDePersona(n, { conCifra: true });
        const estado = [
            n.atrasados && `<span class="grupo-atrasado">${cuantos(n.atrasados, 'atrasado', 'atrasados')}</span>`,
            n.en_plazo && `<span class="grupo-en-plazo">${n.en_plazo} en plazo</span>`
        ].filter(Boolean).join(' · ') || 'Todo al día';
        return `
            <details class="grupo-mando" data-mando="${esc(n.id)}"${guardado.abiertos.has(n.id) ? ' open' : ''}>
                <summary class="fila-ios grupo-persona">
                    ${cara(n)}
                    <span class="fila-ios-texto">
                        <span class="fila-ios-titulo">${esc(n.nombre)}</span>
                        <span class="fila-ios-detalle">Su grupo: ${cuantos(n.personas, 'persona', 'personas')}${n.resultado === null ? '' : ` · <span style="color:${colorDe(n.resultado)}; font-weight:700;">${n.resultado}%</span>`}</span>
                        <span class="fila-ios-detalle">${estado}</span>
                    </span>
                    ${marca(n.atrasados, n.en_plazo)}
                    <svg class="grupo-flecha" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
                </summary>
                <div class="grupo-dentro">
                    ${filaDePersona(n, { titulo: 'Lo suyo' })}
                    ${n.a_cargo.map(filaDeMando).join('')}
                </div>
            </details>`;
    };

    const cifra = (valor, rotulo, color) => `<div class="grupo-cifra"><strong style="color:${color};">${valor}</strong>${rotulo}</div>`;

    const pintar = (cuerpo) => {
        const d = guardado.datos;
        document.getElementById('stats-emp-subtitulo').textContent = `${cuantos(d.personas, 'persona', 'personas')}, contándote`;
        cuerpo.innerHTML = `
            <div class="lista-ios persona-seccion">
                <div class="grupo-cifras">
                    ${cifra(d.resultado === null ? '—' : d.resultado + '%', 'Resultado', colorDe(d.resultado))}
                    ${cifra(d.atrasados, d.atrasados === 1 ? 'Atrasado' : 'Atrasados', d.atrasados ? '#dc2626' : '#16a34a')}
                    ${cifra(d.en_plazo, 'En plazo', d.en_plazo ? '#b45309' : '#16a34a')}
                </div>
                ${d.faltaAtrasado.length ? `<div class="grupo-falta"><strong class="grupo-atrasado">Atrasado:</strong> ${cosas(d.faltaAtrasado)}</div>` : ''}
                ${d.faltaEnPlazo.length ? `<div class="grupo-falta"><strong class="grupo-en-plazo">En plazo:</strong> ${cosas(d.faltaEnPlazo)}</div>` : ''}
            </div>

            <div class="hoja-grupo-titulo">Lo mío</div>
            <div class="lista-ios persona-seccion">${filaDePersona(d)}</div>

            <div class="hoja-grupo-titulo">Mi gente</div>
            <div class="lista-ios persona-seccion">${d.a_cargo.map(filaDeMando).join('') || '<div class="persona-vacio" style="padding:12px 14px;">No tienes gente activa a tu cargo.</div>'}</div>`;

        cuerpo.querySelectorAll('[data-mando]').forEach(x => x.addEventListener('toggle', () => {
            guardado.abiertos[x.open ? 'add' : 'delete'](x.dataset.mando);
        }));
        cuerpo.querySelectorAll('[data-persona]').forEach(x => x.addEventListener('click', () => {
            guardado.desplazamiento = cuerpo.scrollTop;
            const emp = window.todosLosEmpleadosData.find(e => String(e.id) === x.dataset.persona);
            if (emp) window.abrirStatsEmpleado(emp.id, emp.name, emp.puesto);
        }));
        cuerpo.scrollTop = guardado.desplazamiento;
    };

    window.abrirResumenDeMiGrupo = async (isBack = false) => {
        const user = usuario();
        const modal = document.getElementById('modal-stats-empleado');
        const cuerpo = document.getElementById('stats-persona-cuerpo');
        if (!user || !modal || !cuerpo) return;

        if (!isBack) window.statsHistoryStack = [];
        window.currentStatsEmpId = 'GRUPO';
        document.getElementById('stats-emp-name').textContent = 'Resumen de mi grupo';
        document.getElementById('stats-emp-subtitulo').textContent = '';
        const volver = document.getElementById('btn-volver-stats');
        volver.hidden = true;
        volver.onclick = null;
        cuerpo.hidden = false;
        modal.style.display = 'flex';

        if (isBack && guardado && guardado.de === String(user.id)) return pintar(cuerpo);

        // Cada vez que se abre desde el inicio se vuelve a pedir: es lo que hay ahora.
        const esta = ++vuelta;
        const sigue = () => esta === vuelta && window.currentStatsEmpId === 'GRUPO';
        cuerpo.scrollTop = 0;
        cuerpo.innerHTML = '<div class="persona-vacio">Calculando el resumen de tu grupo…</div>';
        try {
            const datos = await window.resumenDeLaRama(user.id);
            if (!sigue()) return;
            if (!datos) { cuerpo.innerHTML = '<div class="persona-vacio">No apareces activo en la plantilla.</div>'; return; }
            guardado = { de: String(user.id), datos, abiertos: new Set(), desplazamiento: 0 };
            pintar(cuerpo);
        } catch (e) {
            console.warn('No se pudo calcular el resumen del grupo:', e.message);
            if (!sigue()) return;
            cuerpo.innerHTML = `<div class="persona-vacio">No se pudo calcular el resumen. Revisa tu conexión.</div>
                <div class="lista-ios"><button type="button" class="fila-ios" onclick="window.abrirResumenDeMiGrupo()"><span class="fila-ios-texto"><span class="fila-ios-titulo">Reintentar</span></span></button></div>`;
        }
    };
})();
