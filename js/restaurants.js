// ==========================================
// Búsqueda, filtros y paginación de restaurantes
// ==========================================

(() => {
  "use strict";
  const {
    $: seleccionar,
    element: crearElemento,
    label: traducirEtiqueta,
    card: crearTarjetaDeRestaurante,
    state: mostrarEstado,
    paginate: mostrarPaginacion,
  } = MesaUI;
  const grid = seleccionar("#restaurant-grid");
  if (!grid) return;
  const home = !document.body.dataset.page;
  const size = home ? 8 : 6;
  const form = home
    ? seleccionar("#search-form")
    : seleccionar("#filters-form");
  const aliases = {
    Criolla: "CRIOLLA",
    Chifa: "CHIFA",
    Polleria: "POLLERIA",
    Pollería: "POLLERIA",
    Makis: "MAKIS",
    Cafeterias: "CAFETERIAS",
    Cafeterías: "CAFETERIAS",
    Tradicional: "PERUANA_TRADICIONAL",
    Fusión: "FUSION_ASIATICA",
    "Fusión asiática": "FUSION_ASIATICA",
    Internacional: "INTERNACIONAL",
    Mexicano: "MEXICANA",
    Mexicana: "MEXICANA",
    Italiana: "ITALIANA",
    Japonesa: "JAPONESA",
    "Peruana tradicional": "PERUANA_TRADICIONAL",
    Mariscos: "MARISCOS",
    Carnes: "CARNES",
    Desayunos: "DESAYUNOS",
  };
  const relatedTypes = {
    CRIOLLA: ["CRIOLLA", "PERUANA_TRADICIONAL"],
    PERUANA_TRADICIONAL: ["CRIOLLA", "PERUANA_TRADICIONAL"],
    FUSION_ASIATICA: ["FUSION_ASIATICA", "CHIFA", "MAKIS"],
    JAPONESA: ["JAPONESA", "MAKIS"],
  };
  document.querySelectorAll("select option").forEach((option) => {
    if (option.value === "Surco" || option.textContent === "Surco") {
      option.value = "Santiago de Surco";
      option.textContent = "Santiago de Surco";
    }
  });
  let category = "",
    records = [],
    page = 1,
    controller;
  const pagination =
    seleccionar("#pagination") || crearElemento("nav", "pagination");
  if (home) {
    pagination.setAttribute("aria-label", "Páginas de restaurantes");
    grid.after(pagination);
  }
  const errorBox = crearElemento("div");
  grid.before(errorBox);
  // ==========================================
  // Mostrar las tarjetas de la página de resultados
  // ==========================================
  function mostrarResultados() {
    const pages = Math.ceil(records.length / size);
    page = Math.max(1, Math.min(page, pages || 1));
    grid.replaceChildren(
      ...records
        .slice((page - 1) * size, page * size)
        .map(crearTarjetaDeRestaurante),
    );
    seleccionar("#empty-state").hidden = records.length > 0;
    seleccionar("#result-count").textContent =
      records.length +
      (records.length === 1
        ? " restaurante encontrado"
        : " restaurantes encontrados");
    mostrarPaginacion(pagination, page, pages, (value) => {
      page = value;
      mostrarResultados();
      seleccionar("#results-title").scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    window.AOS?.refreshHard();
  }
  // ==========================================
  // Consultar el catálogo con los filtros seleccionados
  // ==========================================
  async function buscarRestaurantes() {
    controller?.abort();
    controller = new AbortController();
    const current = controller;
    errorBox.replaceChildren();
    seleccionar("#empty-state").hidden = true;
    pagination.hidden = true;
    seleccionar("#result-count").textContent = "Buscando restaurantes…";
    const terminarCarga = MesaUI.skeleton(grid, "Buscando restaurantes…", {
      tipo: "restaurant", cantidad: home ? 4 : 3, cuadricula: true,
    });
    const values = new FormData(form);
    const query = home
      ? seleccionar("#query").value.trim()
      : String(values.get("query") || "").trim();
    const district = home
      ? seleccionar("#district").value
      : values.get("district");
    const cuisines = home
      ? category
        ? [category]
        : []
      : values.getAll("cuisine").map((v) => aliases[v] || v);
    // Criolla incluye la clasificación anterior; las demás categorías mantienen su identidad.
    const selectedTypes = new Set(
      cuisines.flatMap((code) => relatedTypes[code] || [code]),
    );
    const params = {
      q: query,
      district,
      ...window.MesaPriceRange?.params(),
    };
    // ==========================================
    // Normalizar la búsqueda para comparar categorías
    // ==========================================
    const normalizarBusqueda = (value) =>
      value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const typedCuisine = Object.entries(aliases).find(
      ([name]) => normalizarBusqueda(name) === normalizarBusqueda(query),
    )?.[1];
    const homeType = home ? category || typedCuisine : null;
    const homeTypes = homeType ? relatedTypes[homeType] || [homeType] : [];
    if (home && typedCuisine) params.q = "";
    if (homeType && homeTypes.length === 1) params.cuisine = homeType;
    try {
      let items = await MesaAPI.all("/restaurants", params, {
        signal: current.signal,
      });
      // Las categorías del inicio siguen encontrando los tipos nuevos durante el despliegue del backend.
      if (home && homeTypes.length)
        items = items.filter((item) =>
          item.cuisineTypes.some((code) => homeTypes.includes(code)),
        );
      if (!home && cuisines.length)
        items = items.filter((item) =>
          item.cuisineTypes.some((c) => selectedTypes.has(c)),
        );
      const sort = seleccionar("#sort")?.value || "rating";
      items.sort((a, b) =>
        sort === "name"
          ? a.name.localeCompare(b.name, "es")
          : sort === "price-asc"
            ? (a.displayBranch?.averagePricePerPersonCents ?? Infinity) -
              (b.displayBranch?.averagePricePerPersonCents ?? Infinity)
            : sort === "price-desc"
              ? (b.displayBranch?.averagePricePerPersonCents ?? -1) -
                (a.displayBranch?.averagePricePerPersonCents ?? -1)
              : (b.ratingSummary?.overall || 0) -
                (a.ratingSummary?.overall || 0),
      );
      if (current !== controller) return;
      records = items;
      page = 1;
      mostrarResultados();
    } catch (error) {
      if (current !== controller || error.name === "AbortError") return;
      grid.replaceChildren();
      seleccionar("#result-count").textContent = "";
      mostrarEstado(errorBox, error.message, buscarRestaurantes);
    } finally {
      terminarCarga();
    }
  }
  if (home) {
    const categories = [
      ["", "Todas", "layout-grid"],
      ["CRIOLLA", "Criolla", "cooking-pot"],
      ["CHIFA", "Chifa", "soup"],
      ["POLLERIA", "Pollería", "drumstick"],
      ["MAKIS", "Makis", "utensils"],
      ["MARISCOS", "Mariscos", "fish"],
      ["CARNES", "Carnes", "beef"],
      ["DESAYUNOS", "Desayunos", "egg-fried"],
      ["CAFETERIAS", "Cafeterías", "coffee"],
      ["PERUANA_TRADICIONAL", "Peruana tradicional", "chef-hat"],
      ["FUSION_ASIATICA", "Fusión asiática", "flame"],
      ["MEXICANA", "Mexicana", "sandwich"],
      ["ITALIANA", "Italiana", "pizza"],
      ["JAPONESA", "Japonesa", "utensils"],
      ["INTERNACIONAL", "Internacional", "globe"],
    ];
    const categoryGroup = seleccionar("#categories");
    categories.forEach(([value, text, icon]) => {
      const b = MesaUI.button(
        text,
        () => {
          category = value;
          categoryGroup
            .querySelectorAll("button")
            .forEach((node) =>
              node.setAttribute("aria-pressed", String(node === b)),
            );
          buscarRestaurantes();
        },
        "category",
      );
      b.setAttribute("aria-pressed", String(!value));
      b.prepend(MesaIcons.icon(icon));
      categoryGroup.append(b);
    });
  }
  if (!home) {
    const district = form.elements.district;
    const initialDistrict = new URLSearchParams(location.search).get("district");
    if ([...district.options].some((option) => option.value === initialDistrict))
      district.value = initialDistrict;
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    buscarRestaurantes();
    if (home) seleccionar("#results-title").scrollIntoView({ block: "start" });
  });
  seleccionar("#sort")?.addEventListener("change", buscarRestaurantes);
  seleccionar("#reset-filters").addEventListener("click", () => {
    form.reset();
    window.MesaPriceRange?.reset();
    category = "";
    if (home)
      seleccionar("#categories")
        .querySelectorAll("button")
        .forEach((node, i) =>
          node.setAttribute("aria-pressed", String(i === 0)),
        );
    buscarRestaurantes();
  });
  document
    .querySelectorAll('.price-range-track input[type="range"]')
    .forEach((slider) => slider.addEventListener("change", buscarRestaurantes));
  buscarRestaurantes();
})();
