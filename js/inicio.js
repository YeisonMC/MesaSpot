// ==========================================
// Promociones destacadas en Inicio
// ==========================================

(() => {
  "use strict";
  const grid = document.querySelector("#home-promotions");
  if (!grid) return;
  const catalogo = "pages/promociones/promociones.html";
  const { element, image, link, money, skeleton, state } = MesaUI;

  // ==========================================
  // Obtener la foto de la promoción o usar la del restaurante
  // ==========================================
  async function obtenerFoto(promocion) {
    const { photoId, restaurantId, restaurant } = promocion;
    if (photoId && restaurantId) {
      const ruta = "/restaurants/" + encodeURIComponent(restaurantId) +
        "/photos/" + encodeURIComponent(photoId);
      const respuesta = await MesaAPI.request(ruta).catch(() => null);
      if (respuesta?.data?.url) return respuesta.data;
    }
    const imagen = restaurant?.thumbnailPhoto || restaurant?.coverPhoto;
    if (imagen?.url || !restaurantId) return imagen;
    const ruta = "/restaurants/" + encodeURIComponent(restaurantId);
    const respuesta = await MesaAPI.request(ruta).catch(() => null);
    return respuesta?.data?.thumbnailPhoto || respuesta?.data?.coverPhoto;
  }

  // ==========================================
  // Construir una tarjeta con enlace al detalle de la oferta
  // ==========================================
  async function crearTarjeta(promocion) {
    const foto = await obtenerFoto(promocion);
    const tarjeta = element("article", "home-promotion");
    const visual = element("div", "home-promotion__visual");
    visual.append(image(foto?.url, ""));
    const contenido = element("div", "home-promotion__content");
    const restaurante = element("p", "home-promotion__restaurant",
      promocion.restaurant?.name || "Promoción");
    restaurante.prepend(MesaIcons.icon("tag"));
    const detalle = link("Ver promoción",
      catalogo + "?promocion=" + encodeURIComponent(promocion._id), "text-link");
    detalle.append(MesaIcons.icon("arrow-right"));
    detalle.setAttribute("aria-label", "Ver promoción " + promocion.title);
    contenido.append(restaurante, element("h3", "", promocion.title));
    if (Number.isFinite(promocion.priceCents))
      contenido.append(element("p", "home-promotion__price", money(promocion.priceCents)));
    contenido.append(detalle);
    tarjeta.append(visual, contenido);
    return tarjeta;
  }

  // ==========================================
  // Cargar las ofertas publicadas y mostrar su estado
  // ==========================================
  async function cargarPromociones() {
    grid.replaceChildren();
    const terminarCarga = skeleton(grid, "Cargando promociones…", {
      tipo: "promotion", cantidad: 2, cuadricula: true,
    });
    try {
      const { data } = await MesaAPI.request("/promotions?availableNow=true&limit=2");
      const tarjetas = await Promise.all(data.filter(({ availableNow }) => availableNow === true).map(crearTarjeta));
      grid.replaceChildren(...tarjetas);
      if (!tarjetas.length)
        grid.append(element("p", "home-promotion-message", "Por ahora no hay promociones publicadas."));
    } catch {
      state(grid, "No pudimos cargar las promociones.", cargarPromociones);
      grid.firstElementChild.classList.add("home-promotion-message");
    } finally {
      terminarCarga();
    }
  }

  cargarPromociones();
})();
