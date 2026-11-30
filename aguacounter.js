(function () {
  "use strict";

  // Configuracion inicial y datos base utilizados por toda la aplicacion.
  var STORAGE_KEY = "agua-kt-counter-v1";
  var INITIAL_WATER_LITERS = 8000;
  var EXTRA_LITERS_PER_BOTTLE = 0.5;
  var products = [
    { id: "18LTS", name: "Botellón 18 L", liters: 18, regular: 400, delivery: 800 },
    { id: "15LTS", name: "Botellón 15 L", liters: 15, regular: 350, delivery: 600 },
    { id: "12LTS", name: "Botellón 12 L", liters: 12, regular: 250, delivery: 500 },
    { id: "8LTS", name: "Botellón 8 L", liters: 8, regular: 170, delivery: 200 },
    { id: "5LTS", name: "Botellón 5 L", liters: 5, regular: 150, delivery: 200 }
  ];
  var extraItems = [
    { id: "bottle18", label: "Botellón 18 L (compra)", priceKey: "bottle18", currency: "$" },
    { id: "bottle12", label: "Botellón 12 L (compra)", priceKey: "bottle12", currency: "$" },
    { id: "maintenance", label: "Mantenimiento de botellón", priceKey: "maintenance", currency: "Bs" },
    { id: "lid", label: "Tapa nueva", priceKey: "lid", currency: "Bs" }
  ];
  var priceSettings = [
    { key: "18LTS.regular", label: "18 L (sin delivery)", currency: "Bs" },
    { key: "18LTS.delivery", label: "18 L (con delivery)", currency: "Bs" },
    { key: "15LTS.regular", label: "15 L (sin delivery)", currency: "Bs" },
    { key: "15LTS.delivery", label: "15 L (con delivery)", currency: "Bs" },
    { key: "12LTS.regular", label: "12 L (sin delivery)", currency: "Bs" },
    { key: "12LTS.delivery", label: "12 L (con delivery)", currency: "Bs" },
    { key: "8LTS.regular", label: "8 L (sin delivery)", currency: "Bs" },
    { key: "8LTS.delivery", label: "8 L (con delivery)", currency: "Bs" },
    { key: "5LTS.regular", label: "5 L (sin delivery)", currency: "Bs" },
    { key: "5LTS.delivery", label: "5 L (con delivery)", currency: "Bs" },
    { key: "bottle18", label: "Botellón 18 L", currency: "$" },
    { key: "bottle12", label: "Botellón 12 L", currency: "$" },
    { key: "maintenance", label: "Mantenimiento de botellón", currency: "Bs" },
    { key: "lid", label: "Tapa nueva", currency: "Bs" }
  ];
  var EMPLOYEE_USD = 195;
  var state = { sales: [], expenses: [], prices: {} };
  var editingSaleId = null;
  var closeMode = "weekly";
  var toastTimer = null;

  // Referencias a las ventanas principales; se usan al abrir y cerrar modales.
  var saleModal = document.getElementById("saleModal");
  var saleForm = document.getElementById("saleForm");
  var settingsModal = document.getElementById("settingsModal");
  var settingsForm = document.getElementById("settingsForm");

  // Convierte una fecha del navegador al formato ISO usado internamente: aaaa-mm-dd.
  function localDate(date) {
    var d = date || new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  }

  // Convierte una fecha ISO en texto visible con formato dd/mm/aaaa.
  function formatDateDisplay(isoDate) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || "");
    return match ? match[3] + "/" + match[2] + "/" + match[1] : "";
  }

  // Valida el texto dd/mm/aaaa y lo convierte al formato ISO aaaa-mm-dd.
  function parseDateDisplay(displayDate) {
    var match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(displayDate || "");
    if (!match) return null;
    var day = Number(match[1]);
    var month = Number(match[2]);
    var year = Number(match[3]);
    if (year < 1000 || year > 9999) return null;
    // Date normaliza fechas imposibles; comparar sus componentes evita aceptar ese ajuste.
    var parsed = new Date(year, month - 1, day);
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) return null;
    return localDate(parsed);
  }

  // Mantiene sincronizados el calendario oculto y el campo visible de fecha.
  function syncDateDisplay(dateId) {
    var nativeInput = document.getElementById(dateId);
    var displayInput = document.querySelector('[data-date-display-for="' + dateId + '"]');
    if (!nativeInput || !displayInput) return;
    displayInput.value = formatDateDisplay(nativeInput.value);
    displayInput.setCustomValidity("");
    displayInput.removeAttribute("aria-invalid");
  }

  // Asigna una fecha ISO a un control y actualiza su texto visible.
  function setDateValue(dateId, isoDate) {
    document.getElementById(dateId).value = isoDate;
    syncDateDisplay(dateId);
  }

  // Valida el texto escrito por el usuario y notifica cambios a los controles relacionados.
  function onDateDisplayInput(event) {
    var displayInput = event.currentTarget;
    var dateId = displayInput.dataset.dateDisplayFor;
    var isoDate = parseDateDisplay(displayInput.value.trim());
    if (!isoDate) {
      displayInput.setCustomValidity("Ingresa una fecha válida en formato dd/mm/aaaa.");
      displayInput.setAttribute("aria-invalid", "true");
      return;
    }
    displayInput.setCustomValidity("");
    displayInput.removeAttribute("aria-invalid");
    var nativeInput = document.getElementById(dateId);
    nativeInput.value = isoDate;
    nativeInput.dispatchEvent(new Event("input", { bubbles: true }));
    nativeInput.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // Formatea un importe con separadores regionales y su moneda.
  function money(amount, currency) {
    return new Intl.NumberFormat("es-VE", { maximumFractionDigits: 2 }).format(Number(amount) || 0) + " " + (currency || "Bs");
  }

  // Formatea una cantidad de agua con la unidad de litros.
  function formatLiters(amount) {
    return new Intl.NumberFormat("es-VE", { maximumFractionDigits: 2 }).format(amount) + " L";
  }

  // Escapa caracteres especiales antes de insertar datos como HTML.
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  // Construye el objeto con todos los precios predeterminados.
  function defaultPrices() {
    var defaults = {};
    products.forEach(function (product) {
      defaults[product.id] = { regular: product.regular, delivery: product.delivery };
    });
    defaults.bottle18 = 9;
    defaults.bottle12 = 7;
    defaults.maintenance = 200;
    defaults.lid = 50;
    return defaults;
  }

  // Obtiene un precio regular/delivery o un precio de producto extra.
  function getPrice(key) {
    var parts = key.split(".");
    var value = parts.length === 2 ? state.prices[parts[0]][parts[1]] : state.prices[key];
    return Number(value);
  }

  // Guarda un precio nuevo dentro del objeto, incluyendo claves con un punto.
  function setPrice(prices, key, value) {
    var parts = key.split(".");
    if (parts.length === 2) prices[parts[0]][parts[1]] = value;
    else prices[key] = value;
  }

  // Carga compras, gastos y precios desde la API/SQLite; mantiene localStorage como respaldo.
  async function loadState() {
    try {
      var response = await fetch("/api/state");
      if (!response.ok) throw new Error("No se pudo consultar la base de datos.");
      state = await response.json();

      // Si SQLite esta vacia, migra automaticamente la copia existente de localStorage.
      if ((!state.sales || state.sales.length === 0) &&
          (!state.expenses || state.expenses.length === 0)) {
        var saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          try {
            var localState = JSON.parse(saved);
            if (localState && (localState.sales.length || localState.expenses.length ||
                localState.prices && Object.keys(localState.prices).length)) {
              state = localState;
              await saveState();
              showToast("Datos migrados a SQLite.");
            }
          } catch (migrationError) {
            showToast("No se pudo migrar el respaldo local: " + migrationError.message);
          }
        }
      }
    } catch (apiError) {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          var parsed = JSON.parse(saved);
          if (!parsed || !Array.isArray(parsed.sales) || !Array.isArray(parsed.expenses)) {
            throw new Error("Formato de datos no válido.");
          }
          state = parsed;
        } catch (error) {
          showToast("No se pudieron cargar los datos guardados: " + error.message);
          state = { sales: [], expenses: [], prices: defaultPrices() };
        }
      } else {
        state = { sales: [], expenses: [], prices: defaultPrices() };
      }
    }

    // Completa precios nuevos con sus valores iniciales y conserva los ya personalizados.
    var defaults = defaultPrices();
    state.prices = state.prices && typeof state.prices === "object" ? state.prices : {};
    Object.keys(defaults).forEach(function (key) {
      if (typeof defaults[key] === "object") {
        state.prices[key] = Object.assign({}, defaults[key], state.prices[key] || {});
      } else if (!Number.isFinite(Number(state.prices[key])) || Number(state.prices[key]) < 0) {
        state.prices[key] = defaults[key];
      }
    });
  }

  // Sincroniza el estado completo con SQLite y conserva una copia local.
  async function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    try {
      var response = await fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(state)
      });
      if (!response.ok) {
        var result = await response.json();
        throw new Error(result.error || "La base de datos rechazó los datos.");
      }
      return true;
    } catch (error) {
      showToast("Se guardó una copia local, pero no se pudo sincronizar: " + error.message);
      return false;
    }
  }

  // Comprueba que una fecha tenga formato ISO válido y pueda mostrarse correctamente.
  function isValidIsoDate(value) {
    return typeof value === "string" && parseDateDisplay(formatDateDisplay(value)) === value;
  }

  // Valida y normaliza los datos de un respaldo JSON antes de reemplazar el estado.
  function normalizeImportedState(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        !Array.isArray(data.sales) || !Array.isArray(data.expenses)) {
      throw new Error("El archivo no contiene compras y gastos válidos.");
    }

    data.sales.forEach(function (sale) {
      if (!sale || typeof sale !== "object" || typeof sale.id !== "string" ||
          !isValidIsoDate(sale.date) || ["cash", "mobile", "debt"].indexOf(sale.payment) === -1 ||
          (sale.items != null && (!Array.isArray(sale.items) || sale.items.some(function (item) {
            return !item || typeof item !== "object" || typeof item.name !== "string" ||
              !Number.isFinite(Number(item.qty)) || Number(item.qty) < 0;
          })))) {
        throw new Error("El archivo contiene una compra con datos inválidos.");
      }
    });

    data.expenses.forEach(function (expense) {
      if (!expense || typeof expense !== "object" || typeof expense.id !== "string" ||
          !isValidIsoDate(expense.date) || !Number.isFinite(Number(expense.amount)) ||
          Number(expense.amount) <= 0 || typeof expense.note !== "string" ||
          ["BS", "USD"].indexOf(expense.currency) === -1) {
        throw new Error("El archivo contiene un gasto con datos inválidos.");
      }
    });

    if (data.prices != null && (typeof data.prices !== "object" || Array.isArray(data.prices))) {
      throw new Error("El archivo contiene precios inválidos.");
    }

    var defaults = defaultPrices();
    var importedPrices = data.prices || {};
    Object.keys(defaults).forEach(function (key) {
      var defaultValue = defaults[key];
      var importedValue = importedPrices[key];
      if (typeof defaultValue === "object") {
        if (importedValue != null && (typeof importedValue !== "object" || Array.isArray(importedValue))) {
          throw new Error("El archivo contiene precios inválidos.");
        }
        defaults[key] = {};
        Object.keys(defaultValue).forEach(function (mode) {
          var value = importedValue && importedValue[mode];
          if (value == null) value = defaultValue[mode];
          if (!Number.isFinite(Number(value)) || Number(value) < 0) {
            throw new Error("El archivo contiene precios inválidos.");
          }
          defaults[key][mode] = Number(value);
        });
      } else {
        if (importedValue == null) importedValue = defaultValue;
        if (!Number.isFinite(Number(importedValue)) || Number(importedValue) < 0) {
          throw new Error("El archivo contiene precios inválidos.");
        }
        defaults[key] = Number(importedValue);
      }
    });

    return { sales: data.sales, expenses: data.expenses, prices: defaults };
  }

  // Genera y descarga una copia de seguridad JSON de todos los datos actuales.
  function exportData() {
    try {
      var backup = {
        format: "agua-kt-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        data: state
      };
      var blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = "agua-kt-respaldo-" + localDate() + ".json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 0);
      showToast("Respaldo JSON descargado.");
    } catch (error) {
      showToast("No se pudo exportar el respaldo: " + error.message);
    }
  }

  // Lee un archivo JSON, valida su contenido y reemplaza los datos tras confirmar.
  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (parsed && parsed.format === "agua-kt-backup") {
          if (parsed.version !== 1) throw new Error("La versión del respaldo no es compatible.");
          parsed = parsed.data;
        }

        var importedState = normalizeImportedState(parsed);
        if (!window.confirm("Importar este archivo reemplazará todas las compras, gastos y precios actuales. ¿Deseas continuar?")) {
          return;
        }

        var previousState = state;
        state = importedState;
        if (!saveState()) {
          state = previousState;
          return;
        }
        renderAll();
        renderProducts(false);
        showToast("Datos importados correctamente.");
      } catch (error) {
        showToast("No se pudo importar el archivo: " + error.message);
      } finally {
        document.getElementById("importDataFile").value = "";
      }
    };
    reader.onerror = function () {
      document.getElementById("importDataFile").value = "";
      showToast("No se pudo leer el archivo seleccionado.");
    };
    reader.readAsText(file);
  }

  // Muestra una notificacion temporal en la esquina inferior de la pantalla.
  function showToast(message) {
    var toast = document.getElementById("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 3500);
  }

  // Extrae los importes en bolivares y dolares de una compra.
  function saleAmounts(sale) {
    return {
      bs: Number(sale.totalBs != null ? sale.totalBs : sale.total) || 0,
      usd: Number(sale.bottleUsd) || 0
    };
  }

  // Construye el texto combinado de total en bolivares y, si existe, dolares.
  function saleDisplay(sale) {
    var amounts = saleAmounts(sale);
    return money(amounts.bs) + (amounts.usd > 0 ? " + " + money(amounts.usd, "$") : "");
  }

  // Calcula el lunes correspondiente a la semana de una fecha dada.
  function weekStart(dateString) {
    var d = new Date(dateString + "T12:00:00");
    var offset = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - offset);
    return localDate(d);
  }

  // Calcula el domingo sumando seis dias al inicio de una semana.
  function weekEnd(startString) {
    var d = new Date(startString + "T12:00:00");
    d.setDate(d.getDate() + 6);
    return localDate(d);
  }

  // Filtra las compras cuyo rango de fecha esta dentro de la semana indicada.
  function currentWeekSales(start, end) {
    return state.sales.filter(function (sale) { return sale.date >= start && sale.date <= end; });
  }

  // Filtra los gastos cuyo rango de fecha esta dentro de la semana indicada.
  function currentWeekExpenses(start, end) {
    return state.expenses.filter(function (expense) { return expense.date >= start && expense.date <= end; });
  }

  // Genera el HTML de una compra, incluyendo detalles y botones de accion.
  function saleRecordMarkup(sale, showDate) {
    var details = (sale.items || [])
      .filter(function (item) { return item.qty > 0; })
      .map(function (item) { return item.qty + " × " + item.name; });
    if (sale.bottleQty) details.push(sale.bottleQty + " × Botellón 18 L");
    if (sale.bottle12Qty) details.push(sale.bottle12Qty + " × Botellón 12 L");
    if (sale.maintenanceQty) details.push(sale.maintenanceQty + " × Mantenimiento");
    if (sale.lidQty) details.push(sale.lidQty + " × Tapa nueva");

    var isDebt = sale.payment === "debt";
    var payment = sale.payment === "mobile" ? "Pago móvil" : isDebt ? "Por pagar" : "Efectivo";
    var extra = sale.payment === "mobile"
      ? (sale.reference ? " · Ref. " + sale.reference : "") + (sale.mobileName ? " · " + sale.mobileName : "")
      : (sale.customer ? " · " + sale.customer : "");
    if (isDebt) extra += " · Pendiente de pago";
    if (sale.delivery) extra += " · Con delivery";

    var dateText = showDate ? escapeHtml(formatDateDisplay(sale.date)) + " · " : "";
    var badge = isDebt ? '<span class="debt-badge">Pendiente</span>' : "";
    var summaryText = details.length ? details.join(", ") : "Sin productos";

    return (
      '<article class="record' + (isDebt ? " is-debt" : "") + '" data-sale-id="' + escapeHtml(sale.id) + '">' +
        '<div class="record-main">' +
          '<div class="record-title">' + escapeHtml(payment) + badge + '</div>' +
          '<div class="record-meta">' + dateText + escapeHtml(summaryText + extra) + '</div>' +
        '</div>' +
        '<div class="record-end">' +
          '<div class="record-price">' + escapeHtml(saleDisplay(sale)) + '</div>' +
          '<div class="record-actions">' +
            (isDebt ? '<button class="button button-secondary" type="button" data-action="pay-debt" data-id="' + escapeHtml(sale.id) + '">Cobrar</button>' : '') +
            '<button class="button button-quiet" type="button" data-action="edit-sale" data-id="' + escapeHtml(sale.id) + '" aria-label="Editar compra">✎</button>' +
            '<button class="button button-quiet" type="button" data-action="delete-sale" data-id="' + escapeHtml(sale.id) + '" aria-label="Eliminar compra">🗑</button>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  // Dibuja los productos y extras aplicando el precio segun delivery.
  function renderProducts(preserveSelection) {
    var container = document.getElementById("products");
    var delivery = document.getElementById("deliveryToggle").checked;
    var mode = delivery ? "delivery" : "regular";
    var selectedQuantities = {};
    var html = "";

    if (preserveSelection) {
      Array.prototype.forEach.call(container.querySelectorAll("[data-product-qty], [data-extra-qty]"), function (input) {
        var type = input.hasAttribute("data-product-qty") ? "product" : "extra";
        selectedQuantities[type + ":" + input.dataset[type + "Qty"]] = input.value;
      });
    }

    products.forEach(function (product) {
      var unitPrice = getPrice(product.id + "." + mode);
      html +=
        '<div class="product-row">' +
          '<div><strong>' + escapeHtml(product.name) + '</strong> <small>(' + money(unitPrice, "Bs") + ')</small></div>' +
          '<input class="qty-input" type="number" min="0" step="1" value="0" data-product-qty="' + escapeHtml(product.id) + '" aria-label="Cantidad de ' + escapeHtml(product.name) + '">' +
          '<div class="product-price" data-product-subtotal="' + escapeHtml(product.id) + '">' + money(0, "Bs") + '</div>' +
        '</div>';
    });

    extraItems.forEach(function (item) {
      var unitPrice = getPrice(item.priceKey);
      html +=
        '<div class="product-row">' +
          '<div><strong>' + escapeHtml(item.label) + '</strong> <small>(' + money(unitPrice, item.currency) + ')</small></div>' +
          '<input class="qty-input" type="number" min="0" step="1" value="0" data-extra-qty="' + escapeHtml(item.id) + '" aria-label="Cantidad de ' + escapeHtml(item.label) + '">' +
          '<div class="product-price" data-extra-subtotal="' + escapeHtml(item.id) + '">' + money(0, item.currency) + '</div>' +
        '</div>';
    });

    container.innerHTML = html;
    Array.prototype.forEach.call(container.querySelectorAll("[data-product-qty], [data-extra-qty]"), function (input) {
      var type = input.hasAttribute("data-product-qty") ? "product" : "extra";
      var key = type + ":" + input.dataset[type + "Qty"];
      if (Object.prototype.hasOwnProperty.call(selectedQuantities, key)) {
        input.value = selectedQuantities[key];
      }
    });
    updateOrderTotal();
  }

  // Lee las cantidades del formulario y calcula totales, productos y extras.
  function calculateFormTotals() {
    // Los productos usan el precio con/sin delivery; los extras en dólares se mantienen separados del total en Bs.
    var delivery = document.getElementById("deliveryToggle").checked;
    var mode = delivery ? "delivery" : "regular";
    var totalBs = 0;
    var totalUsd = 0;
    var items = [];
    var bottleQty = 0;
    var bottle12Qty = 0;
    var maintenanceQty = 0;
    var lidQty = 0;

    products.forEach(function (product) {
      var input = saleForm.querySelector('[data-product-qty="' + product.id + '"]');
      var qty = Math.max(0, Math.floor(Number(input ? input.value : 0) || 0));
      var unitPrice = getPrice(product.id + "." + mode);
      var subtotal = qty * unitPrice;
      totalBs += subtotal;
      items.push({ id: product.id, name: product.name, qty: qty, unitPrice: unitPrice });
      var subEl = saleForm.querySelector('[data-product-subtotal="' + product.id + '"]');
      if (subEl) subEl.textContent = money(subtotal, "Bs");
    });

    extraItems.forEach(function (item) {
      var input = saleForm.querySelector('[data-extra-qty="' + item.id + '"]');
      var qty = Math.max(0, Math.floor(Number(input ? input.value : 0) || 0));
      var unitPrice = getPrice(item.priceKey);
      var subtotal = qty * unitPrice;
      if (item.currency === "$") totalUsd += subtotal;
      else totalBs += subtotal;

      if (item.id === "bottle18") bottleQty = qty;
      if (item.id === "bottle12") bottle12Qty = qty;
      if (item.id === "maintenance") maintenanceQty = qty;
      if (item.id === "lid") lidQty = qty;

      var subEl = saleForm.querySelector('[data-extra-subtotal="' + item.id + '"]');
      if (subEl) subEl.textContent = money(subtotal, item.currency);
    });

    return {
      totalBs: totalBs,
      bottleUsd: totalUsd,
      items: items,
      bottleQty: bottleQty,
      bottle12Qty: bottle12Qty,
      maintenanceQty: maintenanceQty,
      lidQty: lidQty,
      delivery: delivery
    };
  }

  // Recalcula y muestra el total actual del formulario de compra.
  function updateOrderTotal() {
    var calc = calculateFormTotals();
    var text = money(calc.totalBs, "Bs") + (calc.bottleUsd > 0 ? " + " + money(calc.bottleUsd, "$") : "");
    document.getElementById("orderTotal").textContent = text;
  }

  // Muestra o oculta los campos segun efectivo, pago movil o deuda.
  function syncPaymentFields() {
    var method = document.getElementById("paymentMethod").value;
    var customerField = document.getElementById("customerField");
    var referenceField = document.getElementById("referenceField");
    var mobileNameField = document.getElementById("mobileNameField");

    // El cliente se conserva y puede editarse aunque se cambie entre métodos de pago.
    customerField.classList.add("visible");
    referenceField.classList.toggle("visible", method === "mobile");
    mobileNameField.classList.toggle("visible", method === "mobile");
  }

  // Abre el modal de compra en modo nuevo o precarga los datos para editar.
  function openSaleModal(sale) {
    editingSaleId = sale ? sale.id : null;
    document.getElementById("modalTitle").textContent = sale ? "Editar compra" : "Registrar compra";
    document.getElementById("saveSale").textContent = sale ? "Guardar cambios" : "Guardar compra";
    document.getElementById("deliveryToggle").checked = sale ? Boolean(sale.delivery) : false;
    renderProducts(false);

    document.getElementById("paymentMethod").value = sale ? sale.payment : "cash";
    setDateValue("saleDate", sale ? sale.date : (document.getElementById("salesDate").value || localDate()));
    document.getElementById("customerName").value = sale && sale.customer ? sale.customer : "";
    document.getElementById("paymentReference").value = sale && sale.reference ? sale.reference : "";
    document.getElementById("mobileName").value = sale && sale.mobileName ? sale.mobileName : "";

    if (sale) {
      (sale.items || []).forEach(function (item) {
        var input = saleForm.querySelector('[data-product-qty="' + item.id + '"]');
        if (input) input.value = item.qty || 0;
      });
      var extrasMap = {
        bottle18: sale.bottleQty || 0,
        bottle12: sale.bottle12Qty || 0,
        maintenance: sale.maintenanceQty || 0,
        lid: sale.lidQty || 0
      };
      Object.keys(extrasMap).forEach(function (key) {
        var input = saleForm.querySelector('[data-extra-qty="' + key + '"]');
        if (input) input.value = extrasMap[key];
      });
    }

    syncPaymentFields();
    updateOrderTotal();
    saleModal.classList.add("open");
  }

  // Cierra el modal de compra y limpia el identificador de edicion.
  function closeSaleModal() {
    saleModal.classList.remove("open");
    editingSaleId = null;
  }

  // Abre la configuracion y crea los campos con los precios actuales.
  function openSettingsModal() {
    var list = document.getElementById("priceSettings");
    list.innerHTML = priceSettings.map(function (item) {
      return (
        '<div class="price-setting">' +
          '<label for="price-' + escapeHtml(item.key) + '">' + escapeHtml(item.label) + '</label>' +
          '<input id="price-' + escapeHtml(item.key) + '" data-price-key="' + escapeHtml(item.key) + '" type="number" min="0" step="0.01" value="' + escapeHtml(getPrice(item.key)) + '" required>' +
          '<span class="price-currency">' + escapeHtml(item.currency) + '</span>' +
        '</div>'
      );
    }).join("");
    settingsModal.classList.add("open");
  }

  // Cierra el modal de configuracion de precios.
  function closeSettingsModal() {
    settingsModal.classList.remove("open");
  }

  // Actualiza resumen y lista de compras para la fecha seleccionada.
  function renderDaily() {
    var selectedDate = document.getElementById("salesDate").value || localDate();
    var daySales = state.sales.filter(function (sale) { return sale.date === selectedDate; });
    var totalBs = 0;
    var totalUsd = 0;
    var bottles = 0;

    daySales.forEach(function (sale) {
      var amounts = saleAmounts(sale);
      totalBs += amounts.bs;
      totalUsd += amounts.usd;
      (sale.items || []).forEach(function (item) { bottles += Number(item.qty) || 0; });
    });

    document.getElementById("dailyTotal").textContent = money(totalBs, "Bs") + (totalUsd > 0 ? " + " + money(totalUsd, "$") : "");
    document.getElementById("dailyCount").textContent = String(daySales.length);
    document.getElementById("dailyBottles").textContent = String(bottles);

    var list = document.getElementById("salesList");
    if (!daySales.length) {
      list.innerHTML = '<div class="empty">No hay compras registradas en esta fecha.</div>';
    } else {
      list.innerHTML = daySales.map(function (sale) { return saleRecordMarkup(sale, false); }).join("");
    }
  }

  // Calcula el agua restante y actualiza la barra visual de disponibilidad.
  function renderWaterAvailable() {
    var litersSold = 0;
    state.sales.forEach(function (sale) {
      (sale.items || []).forEach(function (item) {
        var product = products.find(function (entry) {
          return entry.id === item.id || entry.name === item.name;
        });
        if (product) {
          var qty = Math.max(0, Number(item.qty) || 0);
          litersSold += qty * (product.liters + EXTRA_LITERS_PER_BOTTLE);
        }
      });
    });
    var availableLiters = INITIAL_WATER_LITERS - litersSold;
    var displayedLiters = Math.max(0, Math.min(INITIAL_WATER_LITERS, availableLiters));
    var waterLevel = document.getElementById("waterLevelBar");
    document.getElementById("waterAvailable").textContent = formatLiters(availableLiters);
    waterLevel.setAttribute("aria-valuenow", String(displayedLiters));
    waterLevel.setAttribute("aria-valuetext", formatLiters(availableLiters));
    document.getElementById("waterLevelFill").style.width =
      (displayedLiters / INITIAL_WATER_LITERS * 100) + "%";
  }

  // Lista los gastos del dia o de la semana segun el modo de cierre activo.
  function renderExpenses() {
    var refDate = document.getElementById("weekDate").value || localDate();
    var start = weekStart(refDate);
    var end = weekEnd(start);
    var weekExpenses = closeMode === "daily"
      ? state.expenses.filter(function (expense) { return expense.date === refDate; })
      : currentWeekExpenses(start, end);

    var container = document.getElementById("expenseList");
    if (!weekExpenses.length) {
      container.innerHTML = '<div class="empty">Sin gastos registrados en este período.</div>';
      return;
    }

    container.innerHTML = weekExpenses.map(function (expense) {
      return (
        '<div class="expense">' +
          '<div>' +
            '<strong>' + escapeHtml(expense.note) + '</strong>' +
            '<small>' + escapeHtml(formatDateDisplay(expense.date)) + '</small>' +
          '</div>' +
          '<div style="display:flex;align-items:center">' +
            '<strong>' + escapeHtml(money(expense.amount, expense.currency === "USD" ? "$" : "Bs")) + '</strong>' +
            '<button class="delete-expense" type="button" data-delete-expense="' + escapeHtml(expense.id) + '" aria-label="Eliminar gasto">✕</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  // Convierte ingresos y gastos y calcula el balance diario o semanal.
  function renderClosure() {
    var refDate = document.getElementById("weekDate").value || localDate();
    var rateInput = document.getElementById("exchangeRate").value;
    var rate = Number(rateInput);
    var hasRate = Number.isFinite(rate) && rate > 0;

    var isDaily = closeMode === "daily";
    document.getElementById("closeTitle").textContent = isDaily ? "Cierre diario" : "Cierre semanal";
    document.getElementById("closeSubtitle").textContent = isDaily
      ? "Ingresos de la fecha seleccionada menos gastos del día."
      : "Ingresos de lunes a domingo menos gastos y pagos del equipo.";
    document.getElementById("closeDateLabel").textContent = isDaily ? "Día que se va a cerrar" : "Semana que se va a cerrar";
    document.getElementById("employeeCosts").hidden = isDaily;

    var periodSales;
    var periodExpenses;
    if (isDaily) {
      periodSales = state.sales.filter(function (sale) { return sale.date === refDate; });
      periodExpenses = state.expenses.filter(function (expense) { return expense.date === refDate; });
    } else {
      var start = weekStart(refDate);
      var end = weekEnd(start);
      periodSales = currentWeekSales(start, end);
      periodExpenses = currentWeekExpenses(start, end);
    }

    var salesBs = 0;
    var salesUsd = 0;
    periodSales.forEach(function (sale) {
      var amounts = saleAmounts(sale);
      salesBs += amounts.bs;
      salesUsd += amounts.usd;
    });

    var expBs = 0;
    var expUsd = 0;
    periodExpenses.forEach(function (exp) {
      if (exp.currency === "USD") expUsd += Number(exp.amount) || 0;
      else expBs += Number(exp.amount) || 0;
    });

    // Los pagos fijos del equipo solo forman parte del cierre semanal y se convierten con la tasa indicada.
    var employeesUsd = isDaily ? 0 : EMPLOYEE_USD;
    var summaryEl = document.getElementById("closureSummary");

    if (!hasRate) {
      summaryEl.innerHTML =
        '<div class="summary-row"><span>Ingresos en Bs</span><strong>' + escapeHtml(money(salesBs, "Bs")) + '</strong></div>' +
        '<div class="summary-row"><span>Ingresos en $</span><strong>' + escapeHtml(money(salesUsd, "$")) + '</strong></div>' +
        '<div class="summary-row"><span>Gastos en Bs / $</span><strong>' + escapeHtml(money(expBs, "Bs") + " · " + money(expUsd, "$")) + '</strong></div>' +
        '<div class="summary-row total"><span>Balance neto</span><strong>Ingresa la tasa</strong></div>';
      return;
    }

    var totalIncomeBs = salesBs + salesUsd * rate;
    var totalExpensesBs = expBs + expUsd * rate + employeesUsd * rate;
    var netBs = totalIncomeBs - totalExpensesBs;

    summaryEl.innerHTML =
      '<div class="summary-row"><span>Ingresos totales (convertidos a Bs)</span><strong>' + escapeHtml(money(totalIncomeBs, "Bs")) + '</strong></div>' +
      '<div class="summary-row"><span>Gastos' + (isDaily ? '' : ' + equipo') + ' (en Bs)</span><strong>-' + escapeHtml(money(totalExpensesBs, "Bs")) + '</strong></div>' +
      '<div class="summary-row total"><span>Balance neto</span><strong>' + escapeHtml(money(netBs, "Bs")) + '</strong></div>';
  }

  // Muestra todas las compras pendientes de cobro y actualiza su resumen.
  function renderDebts() {
    var debts = state.sales.filter(function (sale) { return sale.payment === "debt"; });
    var list = document.getElementById("debtList");
    var summary = document.getElementById("debtSummary");

    summary.textContent = debts.length
      ? debts.length + (debts.length === 1 ? " compra pendiente por cobrar." : " compras pendientes por cobrar.")
      : "No hay compras pendientes por pagar.";

    if (!debts.length) {
      list.innerHTML = '<div class="empty">No hay deudas registradas.</div>';
      return;
    }

    list.innerHTML = debts.map(function (sale) { return saleRecordMarkup(sale, true); }).join("");
  }

  // Ejecuta todas las funciones que refrescan la interfaz principal.
  function renderAll() {
    renderDaily();
    renderWaterAvailable();
    renderExpenses();
    renderClosure();
    renderDebts();
  }

  // Inicializa todas las fechas con hoy y conecta su selector nativo o texto visible.
  function initDates() {
    var today = localDate();
    document.getElementById("todayLabel").textContent = "Hoy: " + formatDateDisplay(today);
    ["salesDate", "expenseDate", "weekDate", "saleDate"].forEach(function (id) {
      setDateValue(id, today);
      var nativeInput = document.getElementById(id);
      nativeInput.addEventListener("change", function () {
        syncDateDisplay(id);
        if (id === "salesDate") renderDaily();
        if (id === "weekDate") { renderExpenses(); renderClosure(); }
      });
    });

    document.querySelectorAll("[data-date-display-for]").forEach(function (input) {
      input.addEventListener("input", onDateDisplayInput);
      input.addEventListener("blur", onDateDisplayInput);
    });

    document.querySelectorAll("[data-open-date]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var targetId = btn.dataset.openDate;
        var nativeInput = document.getElementById(targetId);
        if (nativeInput && typeof nativeInput.showPicker === "function") {
          nativeInput.showPicker();
        } else if (nativeInput) {
          nativeInput.focus();
        }
      });
    });
  }

  // Conecta botones, formularios y acciones para controlar toda la interfaz.
  function bindEvents() {
    document.getElementById("exportDataButton").addEventListener("click", exportData);
    document.getElementById("importDataButton").addEventListener("click", function () {
      document.getElementById("importDataFile").click();
    });
    document.getElementById("importDataFile").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (file) importData(file);
    });

    document.getElementById("heroIncomeButton").addEventListener("click", function () {
      document.getElementById("dailyPanel").scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("newSaleButton").addEventListener("click", function () { openSaleModal(null); });
    document.getElementById("closeModal").addEventListener("click", closeSaleModal);
    document.getElementById("cancelSale").addEventListener("click", closeSaleModal);

    document.getElementById("openSettingsButton").addEventListener("click", openSettingsModal);
    document.getElementById("closeSettings").addEventListener("click", closeSettingsModal);
    document.getElementById("cancelSettings").addEventListener("click", closeSettingsModal);

    document.getElementById("paymentMethod").addEventListener("change", function () {
      syncPaymentFields();
      renderProducts(true);
    });
    document.getElementById("deliveryToggle").addEventListener("change", function () {
      renderProducts(true);
    });

    saleForm.addEventListener("input", function (event) {
      if (event.target.matches("[data-product-qty], [data-extra-qty]")) {
        updateOrderTotal();
      }
    });

    saleForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var calc = calculateFormTotals();
      // Se rechaza una compra vacía antes de guardarla, incluso si hay método de pago o cliente indicado.
      var totalUnits = calc.bottleQty + calc.bottle12Qty + calc.maintenanceQty + calc.lidQty +
        calc.items.reduce(function (acc, item) { return acc + item.qty; }, 0);

      if (totalUnits <= 0) {
        showToast("Agrega al menos un producto o servicio.");
        return;
      }

      var method = document.getElementById("paymentMethod").value;
      var date = document.getElementById("saleDate").value || localDate();
      var record = {
        id: editingSaleId || ("sale_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)),
        date: date,
        payment: method,
        customer: document.getElementById("customerName").value.trim(),
        reference: document.getElementById("paymentReference").value.trim(),
        mobileName: document.getElementById("mobileName").value.trim(),
        items: calc.items,
        bottleQty: calc.bottleQty,
        bottle12Qty: calc.bottle12Qty,
        maintenanceQty: calc.maintenanceQty,
        lidQty: calc.lidQty,
        delivery: calc.delivery,
        totalBs: calc.totalBs,
        bottleUsd: calc.bottleUsd
      };

      if (editingSaleId) {
        state.sales = state.sales.map(function (s) { return s.id === editingSaleId ? record : s; });
        showToast("Compra actualizada.");
      } else {
        state.sales.unshift(record);
        showToast("Compra registrada.");
      }

      saveState();
      closeSaleModal();
      renderAll();
    });

    settingsForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var updated = JSON.parse(JSON.stringify(state.prices));
      var valid = true;

      settingsForm.querySelectorAll("[data-price-key]").forEach(function (input) {
        var num = Number(input.value);
        if (!Number.isFinite(num) || num < 0) valid = false;
        else setPrice(updated, input.dataset.priceKey, num);
      });

      if (!valid) {
        showToast("Verifica que todos los precios sean números válidos.");
        return;
      }

      state.prices = updated;
      var savedToDatabase = await saveState();
      closeSettingsModal();
      renderProducts(false);
      if (savedToDatabase) showToast("Precios guardados en la base de datos.");
    });

    document.getElementById("expenseForm").addEventListener("submit", function (event) {
      event.preventDefault();
      var amount = Number(document.getElementById("expenseAmount").value);
      var note = document.getElementById("expenseNote").value.trim();
      var currency = document.getElementById("expenseCurrency").value;
      var date = document.getElementById("expenseDate").value || localDate();

      if (!Number.isFinite(amount) || amount <= 0 || !note) return;

      state.expenses.unshift({
        id: "exp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        amount: amount,
        note: note,
        currency: currency,
        date: date
      });

      saveState();
      event.target.reset();
      document.getElementById("expenseCurrency").value = currency;
      setDateValue("expenseDate", date);
      renderExpenses();
      renderClosure();
      showToast("Gasto agregado.");
    });

    document.getElementById("expenseList").addEventListener("click", function (event) {
      var btn = event.target.closest("[data-delete-expense]");
      if (!btn) return;
      var id = btn.dataset.deleteExpense;
      state.expenses = state.expenses.filter(function (exp) { return exp.id !== id; });
      saveState();
      renderExpenses();
      renderClosure();
      showToast("Gasto eliminado.");
    });

    document.getElementById("weeklyCloseButton").addEventListener("click", function () {
      closeMode = "weekly";
      this.setAttribute("aria-pressed", "true");
      document.getElementById("dailyCloseButton").setAttribute("aria-pressed", "false");
      renderExpenses();
      renderClosure();
    });

    document.getElementById("dailyCloseButton").addEventListener("click", function () {
      closeMode = "daily";
      this.setAttribute("aria-pressed", "true");
      document.getElementById("weeklyCloseButton").setAttribute("aria-pressed", "false");
      renderExpenses();
      renderClosure();
    });

    document.getElementById("exchangeRate").addEventListener("input", renderClosure);

    document.addEventListener("click", function (event) {
      var actionBtn = event.target.closest("[data-action]");
      if (!actionBtn) return;
      var action = actionBtn.dataset.action;
      var id = actionBtn.dataset.id;
      var sale = state.sales.find(function (item) { return item.id === id; });
      if (!sale) return;

      if (action === "edit-sale") {
        openSaleModal(sale);
      } else if (action === "delete-sale") {
        state.sales = state.sales.filter(function (item) { return item.id !== id; });
        saveState();
        renderAll();
        showToast("Compra eliminada.");
      } else if (action === "pay-debt") {
        sale.payment = "cash";
        saveState();
        renderAll();
        showToast("Deuda marcada como cobrada.");
      }
    });
  }

  // Inicia la aplicación después de cargar el estado desde SQLite o desde el respaldo local.
  async function initializeApp() {
    await loadState();
    initDates();
    bindEvents();
    renderAll();
  }

  initializeApp();
})();