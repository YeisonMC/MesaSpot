// ==========================================
// Asistente de reservas y catálogo del dueño
// ==========================================
(() => {
  "use strict";
  const U = MesaAdminUI;
  const { element: crear, link: enlace } = MesaUI;
  const raiz = crear("div", "assistant-root");
  raiz.id = "mesa-assistant";
  const lanzador = botonConIcono("Abrir asistente del propietario", "bot", "assistant-launcher", abrirAsistente);
  const panel = crear("dialog", "assistant-panel owner-assistant");
  panel.id = "owner-assistant-panel";
  panel.hidden = true;
  lanzador.setAttribute("aria-controls", panel.id);
  lanzador.setAttribute("aria-expanded", "false");
  const cabecera = crear("header", "assistant-header");
  const marca = crear("span", "assistant-mark");
  marca.append(MesaIcons.icon("bot"));
  const identidad = crear("div", "assistant-identity");
  const titulo = crear("h2", "", "Asistente de MesaSpot");
  titulo.id = "owner-assistant-title";
  const subtitulo = crear("p", "", "Panel del propietario");
  identidad.append(titulo, subtitulo);
  panel.setAttribute("aria-labelledby", titulo.id);
  cabecera.append(marca, identidad,
    botonConIcono("Nueva conversación", "message-square-plus", "assistant-icon-button", reiniciarConversacion),
    botonConIcono("Cerrar asistente", "x", "assistant-icon-button", cerrarAsistente));
  const cuerpo = crear("div", "assistant-content owner-assistant-body");
  const pie = crear("div");
  const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
  let dictado = null;
  const salida = crear("div", "owner-assistant-output");
  const aviso = crear("p", "owner-muted");
  aviso.setAttribute("role", "status");
  const historiales = new Map();
  const limiteConsultas = 5;
  let contexto;
  let operacion = 0;
  let guardando = false;
  panel.append(cabecera, cuerpo, pie);
  lanzador.hidden = true;
  raiz.append(panel, lanzador);
  document.body.append(raiz);
  panel.addEventListener("cancel", controlarCierre);
  window.addEventListener("pagehide", detenerDictado);
  window.visualViewport?.addEventListener("resize", ajustarVentana);
  window.visualViewport?.addEventListener("scroll", ajustarVentana);
  window.MesaAdminAsistente = { vincularRestaurante, limpiarHistoriales };

  // ==========================================
  // Vincular el asistente a la sesión y al restaurante seleccionados
  // ==========================================
  function vincularRestaurante(nuevo) {
    detenerDictado();
    operacion++;
    guardando = false;
    contexto = nuevo?.restaurante && nuevo.vigente() ? nuevo : null;
    lanzador.hidden = !contexto;
    ocultarPanel();
    salida.replaceChildren();
    cuerpo.replaceChildren();
    pie.replaceChildren();
  }

  // ==========================================
  // Eliminar las consultas privadas al cambiar de cuenta
  // ==========================================
  function limpiarHistoriales() {
    historiales.clear();
  }

  // ==========================================
  // Obtener la conversación del restaurante seleccionado
  // ==========================================
  function obtenerHistorial() {
    const id = contexto.restaurante._id;
    if (!historiales.has(id)) historiales.set(id, crear("div", "assistant-conversation"));
    return historiales.get(id);
  }

  // ==========================================
  // Iniciar una conversación nueva para el restaurante seleccionado
  // ==========================================
  function reiniciarConversacion() {
    if (guardando || !contexto?.vigente()) return;
    obtenerHistorial().replaceChildren();
    mostrarInicio();
  }

  // ==========================================
  // Agregar una pregunta y conservar las cinco consultas más recientes
  // ==========================================
  function agregarConsulta(texto) {
    const historial = obtenerHistorial();
    const consulta = crear("section", "owner-assistant-turn");
    const pregunta = crear("div", "assistant-message assistant-message--user");
    pregunta.append(crear("p", "assistant-bubble", texto));
    const estado = crear("p", "owner-muted");
    estado.setAttribute("role", "status");
    const resultados = crear("div", "owner-assistant-output");
    consulta.append(pregunta, estado, resultados);
    historial.append(consulta);
    while (historial.childElementCount > limiteConsultas) historial.firstElementChild.remove();
    cuerpo.querySelector(".assistant-welcome")?.setAttribute("hidden", "");
    const accesos = cuerpo.querySelector(".owner-assistant-shortcuts");
    if (accesos) {
      accesos.classList.remove("is-initial");
      accesos.open = false;
    }
    consulta.scrollIntoView({ block: "nearest" });
    return { consulta, estado, resultados };
  }

  // ==========================================
  // Abrir las opciones del restaurante autorizado
  // ==========================================
  function abrirAsistente() {
    if (!contexto?.vigente()) return;
    mostrarInicio();
    if (!panel.open) {
      ajustarVentana();
      panel.hidden = false;
      lanzador.setAttribute("aria-expanded", "true");
      panel.showModal();
      cabecera.querySelector("button:last-child").focus();
      obtenerHistorial().lastElementChild?.scrollIntoView({ block: "start" });
    }
  }

  // ==========================================
  // Cerrar y devolver el foco al acceso
  // ==========================================
  function cerrarAsistente() {
    if (guardando) return;
    operacion++;
    ocultarPanel();
    lanzador.focus();
  }

  // ==========================================
  // Ocultar el chat y cortar la escucha al salir
  // ==========================================
  function ocultarPanel() {
    detenerDictado();
    if (panel.open) panel.close();
    panel.hidden = true;
    lanzador.setAttribute("aria-expanded", "false");
  }

  // ==========================================
  // Adaptar el panel móvil al área visible cuando aparece el teclado
  // ==========================================
  function ajustarVentana() {
    const ventana = window.visualViewport;
    if (!ventana) return;
    raiz.style.setProperty("--assistant-viewport-height", ventana.height + "px");
    raiz.style.setProperty("--assistant-viewport-top", ventana.offsetTop + "px");
  }

  // ==========================================
  // Crear un control con un icono Lucide y un nombre accesible
  // ==========================================
  function botonConIcono(etiqueta, icono, clase, accion) {
    const boton = U.boton("", accion, icono, clase);
    boton.setAttribute("aria-label", etiqueta);
    boton.title = etiqueta;
    return boton;
  }

  // ==========================================
  // Conservar el formulario mientras se guarda
  // ==========================================
  function controlarCierre(evento) {
    evento.preventDefault();
    cerrarAsistente();
  }

  // ==========================================
  // Liberar el micrófono al cerrar el chat o cambiar de formulario
  // ==========================================
  function detenerDictado() {
    const activo = dictado;
    if (!activo) return;
    dictado = null;
    activo.limpiar();
    activo.motor.abort();
  }

  // ==========================================
  // Transcribir la voz en español de Perú y dejar que el dueño revise el texto
  // ==========================================
  function dictarPregunta(campo, boton, enviar, estado) {
    if (dictado) {
      boton.disabled = true;
      estado.textContent = "Terminando el dictado…";
      dictado.motor.stop();
      return;
    }
    const motor = new Reconocimiento();
    motor.lang = "es-PE";
    motor.continuous = false;
    motor.interimResults = false;
    const sesion = { motor, limpiar };
    let transcrito = false;
    let fallo = false;
    dictado = sesion;
    boton.setAttribute("aria-pressed", "true");
    boton.setAttribute("aria-label", "Detener dictado");
    boton.title = "Detener dictado";
    boton.replaceChildren(MesaIcons.icon("square"));
    enviar.disabled = true;
    estado.textContent = "Activando el micrófono…";
    motor.addEventListener("start", comenzarEscucha);
    motor.addEventListener("result", recibirTexto);
    motor.addEventListener("error", informarError);
    motor.addEventListener("end", finalizarEscucha);
    try { motor.start(); } catch { informarError({}); finalizarEscucha(); }

    // ==========================================
    // Restaurar los controles y permitir el envío manual
    // ==========================================
    function limpiar() {
      boton.disabled = false;
      enviar.disabled = false;
      boton.setAttribute("aria-pressed", "false");
      boton.setAttribute("aria-label", "Dictar pregunta");
      boton.title = "Dictar pregunta";
      boton.replaceChildren(MesaIcons.icon("mic"));
    }

    // ==========================================
    // Indicar que el micrófono está activo
    // ==========================================
    function comenzarEscucha() {
      if (dictado === sesion) estado.textContent = "Escuchando…";
    }

    // ==========================================
    // Adjuntar la transcripción final al borrador sin enviarlo
    // ==========================================
    function recibirTexto(evento) {
      if (dictado !== sesion) return;
      const texto = Array.from(evento.results).slice(evento.resultIndex)
        .filter(resultado => resultado.isFinal)
        .map(resultado => resultado[0].transcript.trim()).filter(Boolean).join(" ");
      if (!texto) return;
      campo.value = [campo.value.trimEnd(), texto].filter(Boolean).join(" ").slice(0, campo.maxLength);
      transcrito = true;
    }

    // ==========================================
    // Explicar por qué falló el dictado y conservar el borrador
    // ==========================================
    function informarError(evento) {
      if (dictado !== sesion) return;
      fallo = true;
      const mensajes = {
        "not-allowed": "El navegador no permitió usar el micrófono.",
        "audio-capture": "No se encontró un micrófono disponible.",
        "no-speech": "No se detectó voz. Intenta de nuevo.",
        network: "No se pudo conectar al servicio de dictado.",
      };
      estado.textContent = mensajes[evento.error] || "No se pudo activar el dictado. Puedes escribir tu pregunta.";
    }

    // ==========================================
    // Terminar el dictado y anunciar que el texto puede revisarse
    // ==========================================
    function finalizarEscucha() {
      if (dictado !== sesion) return;
      dictado = null;
      limpiar();
      if (!fallo) estado.textContent = transcrito ? "Revisa el texto antes de enviarlo." : "No se detectó voz.";
    }
  }

  // ==========================================
  // Calcular la fecha local de Lima para consultar turnos
  // ==========================================
  function fechaEnLima(dias = 0) {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Lima" })
      .format(new Date(Date.now() + dias * 86400000));
  }

  // ==========================================
  // Mostrar las consultas rápidas y el campo para preguntar
  // ==========================================
  function mostrarInicio() {
    if (guardando) return;
    operacion++;
    salida.replaceChildren();
    aviso.textContent = "";
    detenerDictado();
    subtitulo.textContent = contexto.restaurante.name;
    const bienvenida = crear("div", "assistant-welcome");
    const insignia = crear("div", "assistant-welcome-mark");
    insignia.append(MesaIcons.icon("bot"));
    bienvenida.append(insignia, crear("h3", "", "¿En qué te puedo ayudar?"),
      crear("p", "", "Consulta reservas y mesas o actualiza tu catálogo."));
    const acciones = crear("div", "assistant-starts");
    for (const [texto, accion, icono] of [
      ["¿Qué reservas tengo hoy?", consultarReservasDeHoy, "calendar-days"],
      ["Consultar mesas libres", pedirTurno, "armchair"],
      ["Buscar por código o cliente", pedirBusqueda, "search"],
      ["Agregar plato", pedirPlato, "utensils"],
      ["Crear promoción", pedirPromocion, "tag"],
    ]) {
      const boton = U.boton(texto, accion, icono, "assistant-start");
      boton.append(MesaIcons.icon("arrow-right"));
      acciones.append(boton);
    }
    const accesos = crear("details", "owner-assistant-shortcuts");
    accesos.append(crear("summary", "", "Consultas y acciones rápidas"));
    const historial = obtenerHistorial();
    const hayConsultas = historial.childElementCount > 0;
    bienvenida.hidden = hayConsultas;
    accesos.classList.toggle("is-initial", !hayConsultas);
    accesos.append(acciones);
    if (!hayConsultas) accesos.open = true;
    const formulario = crear("form", "assistant-form");
    const fila = crear("div", "assistant-compose-row");
    const pregunta = crear("input", "assistant-input");
    pregunta.name = "pregunta";
    pregunta.required = true;
    pregunta.maxLength = 240;
    pregunta.placeholder = "Escribe tu pregunta…";
    pregunta.setAttribute("aria-label", "Pregunta al asistente");
    const enviar = botonConIcono("Enviar pregunta", "arrow-up", "assistant-send");
    enviar.type = "submit";
    fila.append(pregunta);
    const estadoVoz = crear("p", "assistant-composer-help", "Consultas sobre el restaurante seleccionado.");
    estadoVoz.setAttribute("role", "status");
    if (Reconocimiento) {
      const microfono = botonConIcono("Dictar pregunta", "mic", "assistant-icon-button", alternarMicrofono);
      microfono.setAttribute("aria-pressed", "false");
      fila.append(microfono);

      // ==========================================
      // Dictar en el campo de preguntas al pulsar el micrófono
      // ==========================================
      function alternarMicrofono() {
        dictarPregunta(pregunta, microfono, enviar, estadoVoz);
      }
    }
    fila.append(enviar);
    formulario.append(fila, estadoVoz);
    formulario.addEventListener("submit", interpretarPregunta);
    cuerpo.replaceChildren(bienvenida, accesos, historial);
    pie.replaceChildren(formulario);
    cuerpo.scrollTop = 0;

    // ==========================================
    // Interpretar la pregunta escrita en el formulario
    // ==========================================
    function interpretarPregunta(evento) {
      evento.preventDefault();
      const texto = pregunta.value.trim();
      if (dictado || !texto) return;
      pregunta.value = "";
      estadoVoz.textContent = "Consultas sobre el restaurante seleccionado.";
      atenderPregunta(texto, agregarConsulta(texto));
    }
  }

  // ==========================================
  // Construir un botón que valida y envía su formulario
  // ==========================================
  function botonDeEnvio(texto, icono) {
    const boton = U.boton(texto, null, icono, "owner-button primary");
    boton.type = "submit";
    return boton;
  }

  // ==========================================
  // Preparar un formulario guiado dentro del asistente
  // ==========================================
  function prepararFormulario(texto) {
    detenerDictado();
    pie.replaceChildren();
    cuerpo.scrollTop = 0;
    operacion++;
    aviso.textContent = "";
    const ultima = obtenerHistorial().lastElementChild;
    if (ultima && !ultima.lastElementChild.childElementCount && !ultima.children[1].textContent) {
      ultima.children[1].textContent = "Formulario abierto · " + texto;
    }
    const formulario = crear("form", "owner-assistant-form");
    cuerpo.replaceChildren(U.boton("Volver a opciones", mostrarInicio, "arrow-left"), crear("h3", "", texto), formulario, aviso, salida);
    salida.replaceChildren();
    return formulario;
  }

  // ==========================================
  // Interpretar consultas frecuentes y pedir los datos que falten
  // ==========================================
  function atenderPregunta(texto, consulta) {
    const pregunta = normalizar(texto);
    const codigo = texto.match(/\bMS-[a-z0-9]+\b/i)?.[0];
    if (codigo) return consultarReservas({ q: codigo }, consulta);
    if (/\b(agrega|agregar|crea|crear|nuevo|nueva|anade|anadir)\b/.test(pregunta)) {
      if (/promocion|oferta/.test(pregunta)) return pedirPromocion();
      if (/plato/.test(pregunta)) return pedirPlato();
      const oferta = texto.match(/^crea(?:r)?\s+(?:una?\s+)?(.+?)\s+a\s+S\/?\s*(\d+(?:[.,]\d{1,2})?)[?.!]*$/i);
      if (oferta) return pedirContenido(true, oferta[1], oferta[2].replace(",", "."));
    }
    const hablaDeReservas = /\breservas?\b/.test(pregunta);
    const cliente = hablaDeReservas ? extraerNombreDeReserva(texto) : "";
    if (cliente) return consultarReservas({ customer: cliente }, consulta);
    if (/\b(?:mesas?|disponibilidad)\b/.test(pregunta)) {
      const nombre = texto.match(/\ben\s+(.+?)[?.!]*$/i)?.[1];
      const hora = pregunta.match(/\ba las?\s+(\d{1,2})(?::([0-5]\d))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?/);
      const horas = hora && Number(hora[1]);
      const periodo = hora?.[3];
      const valida = hora && (!hora[2] || hora[2] === "00") && (periodo ? horas >= 1 && horas <= 12 : horas < 24);
      const turno = valida ? String(periodo ? horas % 12 + (periodo.startsWith("p") ? 12 : 0) : horas).padStart(2, "0") + ":00" : "";
      const locales = obtenerLocales();
      const coincidencias = nombre ? locales.filter(local =>
        normalizar(local.name).includes(normalizar(nombre)) || normalizar(local.address?.district).includes(normalizar(nombre))) : locales;
      const fecha = pregunta.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] || fechaEnLima(pregunta.includes("manana") ? 1 : 0);
      const local = coincidencias.length === 1 ? coincidencias[0]._id : "";
      if (local && turno) return consultarMesas(local, fecha, turno, consulta);
      return pedirTurno(local, fecha, turno);
    }
    if (/\b(?:promocion(?:es)?|ofertas?)\b/.test(pregunta)) return consultarPromociones(consulta);
    if (hablaDeReservas) {
      const fecha = pregunta.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
      if (fecha) return consultarReservas({ date: fecha }, consulta);
      const dia = pregunta.match(/\b(hoy|manana|ayer)\b/)?.[1];
      if (dia) return consultarReservas({ date: fechaEnLima({ hoy: 0, manana: 1, ayer: -1 }[dia]) }, consulta);
      if (/\bmes\b/.test(pregunta)) return consultarReservas(rangoDelMes(/\bmes (?:pasado|anterior)\b/.test(pregunta)), consulta);
      if (/\b(?:estado|codigo|a nombre de|con el nombre)\b/.test(pregunta)) return pedirBusqueda();
      return consultarReservas({}, consulta);
    }
    consulta.estado.textContent = "Elige una opción. Puedo ayudarte con reservas, disponibilidad, platos y promociones.";
  }

  // ==========================================
  // Reconocer las formas habituales de consultar reservas por nombre
  // ==========================================
  function extraerNombreDeReserva(texto) {
    const coincidencia = texto.match(/\b(?:a nombre de|con (?:el )?nombre(?: de)?|registrad[ao]s? (?:para|por)|nombre\s*:)\s+(.+)/i)
      || texto.match(/\breservas?\s+(?:tiene|de|para)\s+(.+)/i);
    const nombre = coincidencia?.[1].trim().replace(/^["“«]|["”»?.!]+$/g, "").trim();
    if (!nombre || /^(?:mi|mis|el|los|nuestro|este|esta|confirmadas?|canceladas?|hoy|mañana|ayer|esta semana)\b/i.test(nombre)) return "";
    return nombre;
  }

  // ==========================================
  // Comparar nombres de sedes sin tildes ni mayúsculas
  // ==========================================
  function normalizar(texto = "") {
    return texto.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  }

  // ==========================================
  // Obtener las sedes activas del restaurante seleccionado
  // ==========================================
  function obtenerLocales() {
    return contexto.locales.filter(local => local.status === "ACTIVE");
  }

  // ==========================================
  // Consultar la agenda del día en Lima
  // ==========================================
  function consultarReservasDeHoy() {
    return consultarReservas({ date: fechaEnLima() }, agregarConsulta("¿Qué reservas tengo hoy?"));
  }

  // ==========================================
  // Calcular el primer y último día del mes de visita en Lima
  // ==========================================
  function rangoDelMes(anterior) {
    const [anio, mes] = fechaEnLima().split("-").map(Number);
    const indice = mes - (anterior ? 2 : 1);
    return {
      from: new Date(Date.UTC(anio, indice, 1)).toISOString().slice(0, 10),
      to: new Date(Date.UTC(anio, indice + 1, 0)).toISOString().slice(0, 10),
    };
  }

  // ==========================================
  // Listar las promociones del restaurante seleccionado
  // ==========================================
  async function consultarPromociones(turno, pagina = 1) {
    const { consulta, estado: aviso, resultados: salida } = turno;
    const origen = contexto;
    salida.replaceChildren();
    aviso.textContent = "Buscando promociones…";
    try {
      const { data, meta } = await origen.peticion("/promotions" + MesaAPI.query({ page: pagina, limit: 8 }));
      if (!consulta.parentElement || !origen.vigente()) return;
      aviso.textContent = data.length ? "Promociones de " + origen.restaurante.name : "Este restaurante aún no tiene promociones.";
      for (const promocion of data) {
        const tarjeta = crear("article", "owner-assistant-card");
        tarjeta.append(crear("strong", "", promocion.title),
          crear("p", "", [U.traducir(promocion.status), U.dinero(promocion.priceCents)].join(" · ")));
        if (promocion.description) tarjeta.append(crear("p", "", promocion.description));
        salida.append(tarjeta);
      }
      U.paginar(salida, meta, siguiente => consultarPromociones(turno, siguiente));

    } catch (error) {
      if (consulta.parentElement && origen.vigente()) aviso.textContent = error.message;
    }
  }

  // ==========================================
  // Pedir un código o nombre para localizar reservas
  // ==========================================
  function pedirBusqueda() {
    const formulario = prepararFormulario("Buscar una reserva");
    const campo = U.campo(formulario, "filtro", "Código de reserva o nombre del cliente", "", {
      required: true, minLength: 2, maxLength: 100,
    });
    formulario.append(botonDeEnvio("Buscar", "search"));
    formulario.addEventListener("submit", buscarReserva);

    // ==========================================
    // Aplicar el filtro apropiado al dato escrito
    // ==========================================
    function buscarReserva(evento) {
      evento.preventDefault();
      const valor = campo.value.trim();
      if (valor.length < 2) { aviso.textContent = "Escribe al menos dos caracteres."; return; }
      mostrarInicio();
      consultarReservas(/^MS-/i.test(valor) ? { q: valor } : { customer: valor }, agregarConsulta("Buscar reserva · " + valor));
    }
  }

  // ==========================================
  // Mostrar reservas y sus contadores con paginación
  // ==========================================
  async function consultarReservas(filtros, turno, pagina = 1) {
    const { consulta, estado: aviso, resultados: salida } = turno;
    const origen = contexto;
    salida.replaceChildren();
    aviso.textContent = "Buscando reservas…";
    try {
      const { data, meta } = await origen.peticion("/reservations" + MesaAPI.query({ ...filtros, page: pagina, limit: 8 }));
      if (!consulta.parentElement || !origen.vigente()) return;
      aviso.textContent = data.length ? "" : (filtros.customer ? "No encontré reservas a nombre de " + filtros.customer + " en " + origen.restaurante.name + "." : "No encontré reservas con esos datos.");
      if (!data.length) return;
      const conteo = meta.counts;
      salida.append(crear("p", "", (filtros.date ? filtros.date + " · " : filtros.from ? filtros.from + " al " + filtros.to + " · " : "") +
        conteo.confirmed + " confirmadas · " + conteo.cancelled + " canceladas"));
      for (const reserva of data) salida.append(crearTarjetaDeReserva(reserva, origen.restaurante._id));
      U.paginar(salida, meta, siguiente => consultarReservas(filtros, turno, siguiente));

    } catch (error) {
      if (consulta.parentElement && origen.vigente()) aviso.textContent = error.message;
    }
  }

  // ==========================================
  // Elegir la sede, fecha y hora de la consulta
  // ==========================================
  function pedirTurno(local = "", fecha = fechaEnLima(), turno = "") {
    const formulario = prepararFormulario("Consultar mesas libres");
    const sede = U.campo(formulario, "local", "Local", local, {
      required: true, opciones: [["", "Selecciona un local"], ...obtenerLocales().map(item => [item._id, item.name])],
    });
    const dia = U.campo(formulario, "fecha", "Fecha", fecha, { tipo: "date", required: true });
    const hora = U.campo(formulario, "hora", "Hora de Lima", turno, {
      required: true, opciones: [["", "Selecciona un turno"], ...Array.from({ length: 24 }, (_, n) => {
        const turno = String(n).padStart(2, "0") + ":00";
        return [turno, turno];
      })],
    });
    formulario.append(botonDeEnvio("Consultar", "search"));
    formulario.addEventListener("submit", buscarMesas);

    // ==========================================
    // Consultar el turno seleccionado
    // ==========================================
    function buscarMesas(evento) {
      evento.preventDefault();
      mostrarInicio();
      const consulta = agregarConsulta("Mesas libres · " + [sede.selectedOptions[0]?.text, dia.value, hora.value].join(" · "));
      consultarMesas(sede.value, dia.value, hora.value, consulta);
    }
  }

  // ==========================================
  // Mostrar números y capacidades de las mesas libres
  // ==========================================
  async function consultarMesas(local, fecha, turno, respuesta) {
    const { consulta, estado: aviso, resultados: salida } = respuesta;
    const origen = contexto;
    salida.replaceChildren();
    aviso.textContent = "Consultando disponibilidad…";
    try {
      const { data } = await origen.peticion("/branches/" + encodeURIComponent(local) + "/reservation-availability" + MesaAPI.query({ date: fecha }));
      if (!consulta.parentElement || !origen.vigente()) return;
      const franja = data.slots.find(item => item.time === turno);
      if (!data.enabled || !franja) { aviso.textContent = "El local no ofrece reservas en ese turno."; return; }
      const mesas = data.tables.filter(mesa => franja.availableTableNumbers.includes(mesa.number));
      const sede = obtenerLocales().find(item => item._id === local);
      aviso.textContent = [sede?.name, fecha, turno, mesas.length + " mesas libres"].filter(Boolean).join(" · ");
      for (const mesa of mesas) salida.append(crear("p", "owner-assistant-card", "Mesa " + mesa.number + " · Capacidad: " + mesa.capacity));

    } catch (error) {
      if (consulta.parentElement && origen.vigente()) aviso.textContent = error.message;
    }
  }

  // ==========================================
  // Presentar el estado, la visita y los importes de una reserva
  // ==========================================
  function crearTarjetaDeReserva(reserva, restauranteId) {
    const tarjeta = crear("article", "owner-assistant-card owner-assistant-reservation");
    const nombre = [reserva.userId?.firstName, reserva.userId?.lastName].filter(Boolean).join(" ") || "Cliente sin nombre";
    const cancelada = reserva.status === "CANCELLED";
    const encabezado = crear("header", "owner-assistant-reservation-head");
    const identidad = crear("div");
    identidad.append(crear("strong", "", nombre), crear("p", "owner-muted", reserva.code));
    const estado = crear("span", "owner-assistant-status" + (cancelada ? " is-cancelled" : ""));
    estado.append(MesaIcons.icon(cancelada ? "circle-x" : "check"), cancelada ? "Cancelada" : "Confirmada");
    encabezado.append(identidad, estado);

    const datos = crear("dl", "owner-assistant-reservation-grid");
    const fecha = reserva.date ? reserva.date.split("-").reverse().join("/") : "";
    datos.append(crearDatoDeReserva("calendar-days", "Fecha y hora", [fecha, reserva.time].filter(Boolean).join(" · ")),
      crearDatoDeReserva("map-pin", "Local", reserva.branch?.name),
      crearDatoDeReserva("armchair", "Mesa", reserva.tableNumber),
      crearDatoDeReserva("users", "Personas", reserva.partySize));
    tarjeta.append(encabezado, datos);
    if (reserva.pricing) {
      const importes = crear("dl", "owner-assistant-reservation-grid owner-assistant-payment");
      importes.append(crearDatoDeReserva("receipt", "Total", U.dinero(reserva.pricing.totalCents)),
        crearDatoDeReserva("wallet", "Adelanto previsto", U.dinero(reserva.pricing.advanceCents)));
      const estadoDePago = reserva.payment?.status === "TEST_PAID" ? "Adelanto confirmado en Stripe (modo prueba)" : "Pago sin verificar";
      tarjeta.append(importes, crear("p", "owner-muted", estadoDePago));
    }

    const url = new URL(location.href);
    url.searchParams.set("restaurante", restauranteId);
    url.searchParams.set("codigoReserva", reserva.code);
    url.hash = "reservas";
    const detalle = enlace("Ver en el panel", url.href, "owner-button secondary");
    detalle.append(MesaIcons.icon("arrow-up-right"));
    tarjeta.append(detalle);
    return tarjeta;
  }

  // ==========================================
  // Crear un dato de reserva con un icono y una etiqueta
  // ==========================================
  function crearDatoDeReserva(icono, etiqueta, valor) {
    const dato = crear("div");
    const termino = crear("dt");
    termino.append(MesaIcons.icon(icono), etiqueta);
    dato.append(termino, crear("dd", "", valor === undefined || valor === null || valor === "" ? "—" : String(valor)));
    return dato;
  }

  // ==========================================
  // Preparar la creación guiada de un plato
  // ==========================================
  function pedirPlato() {
    pedirContenido(false);
  }

  // ==========================================
  // Preparar la creación guiada de una promoción
  // ==========================================
  function pedirPromocion() {
    pedirContenido(true);
  }

  // ==========================================
  // Reunir los requisitos del catálogo y preparar una vista previa
  // ==========================================
  function pedirContenido(promocion, nombreInicial = "", precioInicial = "") {
    const origen = contexto;
    const formulario = prepararFormulario(promocion ? "Crear promoción" : "Agregar plato");
    const locales = obtenerLocales();
    if (!locales.length) { aviso.textContent = "Activa un local antes de continuar."; return; }
    const nombre = U.campo(formulario, "nombre", promocion ? "Título" : "Nombre del plato", nombreInicial, { required: true, maxLength: 150 });
    const descripcion = U.campo(formulario, "descripcion", "Descripción (opcional)", "", { tipo: "textarea", maxLength: 1500 });
    const categoria = !promocion && U.campo(formulario, "categoria", "Categoría", "MAIN", {
      required: true, opciones: origen.metadata.menuCategories.map(codigo => [codigo, U.traducir(codigo)]),
    });
    const sedes = crear("fieldset", "owner-assistant-sedes");
    sedes.append(crear("legend", "", "Locales donde se ofrece"));
    const opciones = locales.map(crearOpcionDeLocal);
    formulario.append(sedes);
    const promo = promocion && pedirVigencia(formulario, precioInicial);
    const platosIncluidos = promocion ? pedirPlatosIncluidos(formulario, origen.platos) : [];
    const alergenos = !promocion && U.campo(formulario, "alergenos", "Alérgenos separados por coma (opcional)", "");
    const selector = U.campo(formulario, "foto", "Foto de la galería (opcional)", "", {
      opciones: [["", "Sin foto de galería"], ...origen.fotos.filter(foto => foto.status === "PUBLISHED").map(foto => [foto._id, foto.title])],
    });
    const archivo = U.campo(formulario, "archivo", "O adjunta una imagen JPG, PNG o WebP (hasta 3 MB)", "", { tipo: "file" });
    archivo.accept = "image/jpeg,image/png,image/webp";
    formulario.append(botonDeEnvio("Revisar antes de guardar", "eye"));
    formulario.addEventListener("submit", revisarContenido);

    // ==========================================
    // Mostrar el local con su precio y disponibilidad por plato
    // ==========================================
    function crearOpcionDeLocal(local) {
      const fila = crear("div", "owner-assistant-sede");
      const usar = U.casilla(fila, "usar", local.name);
      const precio = !promocion && U.campo(fila, "precio", "Precio (S/)", "", {
        tipo: "number", min: 0, max: 1000000, step: 0.01,
      });
      const disponible = !promocion && U.casilla(fila, "disponible", "Disponible", true);
      sedes.append(fila);
      return { local, usar, precio, disponible };
    }

    // ==========================================
    // Validar los datos elegidos y mostrar el resumen editable
    // ==========================================
    function revisarContenido(evento) {
      evento.preventDefault();
      aviso.textContent = "";
      try {
        if (!nombre.value.trim()) throw new Error("Escribe un nombre o título.");
        const elegidos = opciones.filter(opcion => opcion.usar.checked);
        if (!elegidos.length) throw new Error("Selecciona al menos un local.");
        const imagen = archivo.files[0];
        if (imagen && (!["image/jpeg", "image/png", "image/webp"].includes(imagen.type) || imagen.size > 3 * 1024 * 1024))
          throw new Error("Adjunta un JPG, PNG o WebP de hasta 3 MB.");
        if (imagen && selector.value) throw new Error("Elige una foto de galería o adjunta un archivo.");
        const comun = { description: descripcion.value.trim() || null, photoId: selector.value || null };
        const datos = promocion ? {
          ...comun, ...promo.leer(), title: nombre.value.trim(), branchIds: elegidos.map(opcion => opcion.local._id),
          items: platosIncluidos.filter(item => item.marcado.checked).map(item => ({
            menuItemId: item.plato._id, quantity: Number(item.cantidad.value),
          })),
        } : {
          ...comun, name: nombre.value.trim(), category: categoria.value, status: "ACTIVE",
          allergens: alergenos.value.split(",").map(valor => valor.trim()).filter(Boolean),
          branchOffers: elegidos.map(opcion => ({
            branchId: opcion.local._id, priceCents: leerImporte(opcion.precio), available: opcion.disponible.checked,
          })),
        };
        confirmarContenido(formulario, promocion, datos, elegidos, imagen, selector.selectedOptions[0]?.textContent);
      } catch (error) { aviso.textContent = error.message; }
    }
  }

  // ==========================================
  // Convertir soles ingresados a céntimos enteros
  // ==========================================
  function leerImporte(campo) {
    if (!campo.value.trim() || !campo.checkValidity()) throw new Error("Completa un precio válido para cada oferta.");
    return Math.round(Number(campo.value) * 100);
  }

  // ==========================================
  // Permitir incorporar platos del catálogo con sus cantidades
  // ==========================================
  function pedirPlatosIncluidos(formulario, platos) {
    const grupo = crear("details", "owner-assistant-card");
    grupo.append(crear("summary", "", "Platos incluidos (opcional)"));
    const opciones = [];
    for (const plato of platos.filter(item => item.status === "ACTIVE")) {
      const fila = crear("div", "owner-assistant-sede");
      const marcado = U.casilla(fila, "plato", plato.name);
      const cantidad = U.campo(fila, "cantidad", "Cantidad", "1", { tipo: "number", min: 1, max: 100, step: 1, required: true });
      cantidad.disabled = true;
      marcado.addEventListener("change", alternarCantidad);
      grupo.append(fila);
      opciones.push({ plato, marcado, cantidad });

      // ==========================================
      // Exigir la cantidad solamente al incluir el plato
      // ==========================================
      function alternarCantidad() {
        cantidad.disabled = !marcado.checked;
      }
    }
    if (opciones.length) formulario.append(grupo);
    return opciones;
  }

  // ==========================================
  // Pedir precio, unidad de venta y vigencia de la promoción
  // ==========================================
  function pedirVigencia(formulario, precioInicial) {
    const precio = U.campo(formulario, "precio", "Precio (S/)", precioInicial, { tipo: "number", required: true, min: 0, max: 1000000, step: 0.01 });
    const unidad = U.campo(formulario, "unidad", "Unidad de venta", "PERSON", {
      opciones: [["PERSON", "Por persona"], ["COUPLE", "Por pareja"], ["PACKAGE", "Por paquete"]],
    });
    const personas = U.campo(formulario, "personas", "Personas por paquete", "2", { tipo: "number", min: 1, max: 100, step: 1 });
    const inicio = U.campo(formulario, "inicio", "Inicio (hora de Lima)", fechaEnLima() + "T00:00", { tipo: "datetime-local", required: true });
    const fin = U.campo(formulario, "fin", "Fin (hora de Lima)", "", { tipo: "datetime-local", required: true });
    const dias = crear("fieldset", "owner-assistant-actions");
    dias.append(crear("legend", "", "Días aplicables"));
    const semana = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((dia, indice) => {
      return U.casilla(dias, "dia-" + indice, dia, true);
    });
    formulario.append(dias);
    const desde = U.campo(formulario, "desde", "Desde (opcional)", "", { tipo: "time" });
    const hasta = U.campo(formulario, "hasta", "Hasta (opcional)", "", { tipo: "time" });
    const terminos = U.campo(formulario, "terminos", "Condiciones (opcional)", "", { tipo: "textarea", maxLength: 2000 });
    sincronizarUnidad();
    unidad.addEventListener("change", sincronizarUnidad);
    return { leer };

    // ==========================================
    // Solicitar cantidad solo en promociones por paquete
    // ==========================================
    function sincronizarUnidad() {
      personas.closest(".owner-field").hidden = unidad.value !== "PACKAGE";
      personas.disabled = unidad.value !== "PACKAGE";
      personas.required = unidad.value === "PACKAGE";
    }

    // ==========================================
    // Construir la vigencia usando la hora de Lima
    // ==========================================
    function leer() {
      const validDays = semana.flatMap((campo, indice) => campo.checked ? [indice + 1] : []);
      if (!validDays.length) throw new Error("Selecciona al menos un día de la semana.");
      if (fin.value <= inicio.value) throw new Error("El fin debe ser posterior al inicio.");
      if (Boolean(desde.value) !== Boolean(hasta.value) || (desde.value && desde.value === hasta.value))
        throw new Error("Completa un horario de inicio y fin válido.");
      return {
        priceCents: leerImporte(precio), pricingUnit: unidad.value,
        peopleCount: unidad.value === "PERSON" ? 1 : unidad.value === "COUPLE" ? 2 : Number(personas.value),
        startsAt: inicio.value + ":00-05:00", endsAt: fin.value + ":00-05:00",
        validDays, validTimeRanges: desde.value ? [{ opens: desde.value, closes: hasta.value, closesNextDay: hasta.value < desde.value }] : [],
        terms: terminos.value.trim() || null,
      };
    }
  }

  // ==========================================
  // Revisar el contenido y guardar solo al confirmar
  // ==========================================
  function confirmarContenido(formulario, promocion, datos, sedes, imagen, fotoGaleria) {
    const origen = contexto;
    const nombre = datos.title || datos.name;
    formulario.hidden = true;
    salida.replaceChildren(crear("h3", "", "Vista previa"), crear("strong", "", nombre));
    if (datos.description) salida.append(crear("p", "", datos.description));
    if (promocion) {
      salida.append(crear("p", "", MesaUI.money(datos.priceCents) + " " + U.traducir(datos.pricingUnit) + " · " + datos.peopleCount + " personas"),
        crear("p", "", datos.startsAt.slice(0, 16).replace("T", " ") + " → " + datos.endsAt.slice(0, 16).replace("T", " ") + " (Lima)"),
        crear("p", "", "Días: " + datos.validDays.map(dia => ["", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"][dia]).join(", ")));
      if (datos.validTimeRanges.length) {
        const { opens, closes, closesNextDay } = datos.validTimeRanges[0];
        salida.append(crear("p", "", opens + "–" + closes + (closesNextDay ? " (día siguiente)" : "")));
      }
      if (datos.terms) salida.append(crear("p", "", datos.terms));
      for (const item of datos.items) {
        const plato = origen.platos.find(registro => registro._id === item.menuItemId);
        salida.append(crear("p", "", item.quantity + " × " + plato.name));
      }
    } else {
      salida.append(crear("p", "", U.traducir(datos.category)));
      if (datos.allergens.length) salida.append(crear("p", "", "Alérgenos: " + datos.allergens.join(", ")));
    }
    for (const [indice, { local }] of sedes.entries()) {
      const oferta = datos.branchOffers?.[indice];
      salida.append(crear("p", "", local.name + (oferta ? " · " + MesaUI.money(oferta.priceCents) + " · " + (oferta.available ? "Disponible" : "No disponible") : "")));
    }
    if (imagen || datos.photoId) {
      salida.append(crear("p", "", "Foto: " + (imagen?.name || fotoGaleria)));
      const foto = origen.fotos.find(item => item._id === datos.photoId);
      if (foto) salida.append(MesaUI.image(foto.url, foto.altText || nombre, "owner-assistant-preview"));
      if (imagen) {
        const miniatura = crear("img", "owner-assistant-preview");
        miniatura.alt = nombre;
        const lector = new FileReader();
        lector.addEventListener("load", mostrarFotoAdjunta);
        lector.readAsDataURL(imagen);
        salida.append(miniatura);

        // ==========================================
        // Mostrar la foto local sin subirla antes de confirmar
        // ==========================================
        function mostrarFotoAdjunta() {
          miniatura.src = lector.result;
        }
      }
    }
    const acciones = crear("div", "owner-assistant-actions");
    acciones.append(U.boton("Editar", volverAEditar, "pencil"),
      U.boton(promocion ? "Guardar borrador" : "Guardar plato", guardarBorrador, "check", "owner-button primary"));
    if (promocion) acciones.append(U.boton("Publicar promoción", publicar, "send"));
    salida.append(acciones);
    acciones.querySelector("button")?.focus();

    // ==========================================
    // Regresar al formulario conservando los datos introducidos
    // ==========================================
    function volverAEditar() {
      if (guardando) return;
      salida.replaceChildren();
      aviso.textContent = "";
      formulario.hidden = false;
      formulario.querySelector("input")?.focus();
    }

    // ==========================================
    // Confirmar un plato activo o una promoción en borrador
    // ==========================================
    function guardarBorrador() {
      return guardar(promocion ? "DRAFT" : "ACTIVE");
    }

    // ==========================================
    // Confirmar la publicación de una promoción
    // ==========================================
    function publicar() {
      return guardar("PUBLISHED");
    }

    // ==========================================
    // Subir la foto elegida y guardar mediante la API del catálogo
    // ==========================================
    async function guardar(status) {
      if (guardando || contexto !== origen || !origen.vigente()) return;
      const actual = ++operacion;
      guardando = true;
      const botones = [...acciones.querySelectorAll("button")];
      botones.forEach(boton => { boton.disabled = true; });
      aviso.textContent = "Guardando…";
      try {
        if (imagen && !datos.photoId) {
          const carga = new FormData();
          carga.append("image", imagen);
          carga.append("title", nombre);
          carga.append("type", promocion ? "OTHER" : "DISH");
          const foto = (await origen.peticion("/photos/upload", { method: "POST", body: carga })).data;
          if (actual !== operacion || !origen.vigente()) return;
          datos.photoId = foto._id;
          origen.fotos.push(foto);
        }
        const { data } = await origen.peticion(promocion ? "/promotions" : "/menu-items", { method: "POST", body: { ...datos, status } });
        if (actual !== operacion || !origen.vigente()) return;
        if (!promocion) origen.platos.push(data);
        const mensaje = promocion ? (status === "DRAFT" ? "Promoción guardada como borrador." : "Promoción publicada.") : "Plato guardado.";
        // El contexto del panel se renueva para mostrar el nuevo contenido en el catálogo.
        guardando = false;
        await origen.actualizar();
        U.confirmarExito(mensaje);
      } catch (error) {
        if (actual !== operacion || !origen.vigente()) return;
        aviso.textContent = error.message + (imagen && datos.photoId ? " La foto ya está en la galería y se reutilizará al reintentar." : "");
      } finally {
        if (actual === operacion) {
          guardando = false;
          botones.forEach(boton => { boton.disabled = false; });
        }
      }
    }
  }
})();
