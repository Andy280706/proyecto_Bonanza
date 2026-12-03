import { obtenerCategorias, crearCategoria, eliminarCategoria } from "./services/categoryService.js";
import { obtenerProductos, crearProducto, actualizarProducto, eliminarProducto } from "./services/productService.js";
import { actualizarEstadoPedido, escucharPedidos } from "./services/orderService.js";
import { escapeHTML } from "./utils/escapeHTML.js";
import { Header, inicializarHeaderAuth } from "./components/Header.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth } from "./firebase/config.js";
import { obtenerPerfilUsuario } from "./services/authService.js";

/* ==========================================================================
   ELEMENTOS DEL DOM
   ========================================================================== */
const adminTabs = document.getElementById("adminTabs");

// Categorías
const formCat = document.getElementById("formCategoria");
const tablaCat = document.getElementById("tablaCategorias");
const selectCat = document.getElementById("prodCategoria");

// Productos
const formProd = document.getElementById("formProducto");
const tablaProd = document.getElementById("tablaProductos");
const buscarProductosAdmin = document.getElementById("buscarProductosAdmin");
const filtroCategoriaProductos = document.getElementById("filtroCategoriaProductos");

const adminFeedback = document.getElementById("adminFeedback");
const siteHeader = document.getElementById("siteHeader");

if (siteHeader) {
    siteHeader.innerHTML = Header();
    inicializarHeaderAuth();
}

function mostrarError(mensaje) {
    if (adminFeedback) {
        adminFeedback.innerHTML = `<div class="alert alert-danger" role="alert">${escapeHTML(mensaje)}</div>`;
    }
}

function mostrarCarga(tabla, columnas, mensaje) {
    tabla.innerHTML = `<tr><td colspan="${columnas}" class="text-center py-3"><span class="spinner-border spinner-border-sm text-success" role="status"></span> ${mensaje}</td></tr>`;
}

let accionPendiente = null;
const modalConfirmarEliminar = document.getElementById("modalConfirmarEliminar");
const textoConfirmarEliminar = document.getElementById("textoConfirmarEliminar");

function solicitarConfirmacion(mensaje, accion) {
    accionPendiente = accion;
    textoConfirmarEliminar.textContent = mensaje;
    window.bootstrap.Modal.getOrCreateInstance(modalConfirmarEliminar).show();
}

document.getElementById("btnConfirmarEliminar")?.addEventListener("click", async () => {
    const accion = accionPendiente;
    accionPendiente = null;
    if (!accion) return;

    window.bootstrap.Modal.getOrCreateInstance(modalConfirmarEliminar).hide();
    try {
        await accion();
    } catch (error) {
        console.error("No se pudo eliminar el elemento:", error);
        mostrarError("No se pudo eliminar el elemento. Inténtalo nuevamente.");
    }
});

/* ==========================================================================
   INICIALIZACIÓN
   ========================================================================== */
document.addEventListener("DOMContentLoaded", () => {
    let adminInitialized = false;
    onAuthStateChanged(auth, async user => {
        if (!user) {
            window.location.href = "../login.html";
            return;
        }

        try {
            const perfil = await obtenerPerfilUsuario(user.uid);
            if (auth.currentUser?.uid !== user.uid) return;
            if (perfil?.rol !== "admin") {
                window.location.href = "../login.html";
                return;
            }

            if (adminInitialized) return;
            adminInitialized = true;
            document.getElementById("adminContent")?.removeAttribute("hidden");
            configurarPestanas();
            cargarTodo();
        } catch (error) {
            console.error("No se pudo verificar el acceso administrativo:", error);
            document.getElementById("adminFeedbackContainer")?.removeAttribute("hidden");
            mostrarError("No se pudo verificar tu acceso. Inténtalo nuevamente.");
        }
    });
});

async function cargarTodo() {
    try {
        await Promise.all([
            renderCategorias(),
            renderProductos(),
            cargarPedidosTiempoReal()
        ]);
    } catch (error) {
        console.error("No se pudieron cargar los datos de administración:", error);
        mostrarError("No se pudieron cargar algunos datos. Inténtalo nuevamente.");
    }
}

/* ==========================================================================
   CONTROL DE PESTAÑAS (TAB SWITCHING)
   ========================================================================== */
function configurarPestanas() {
    if (!adminTabs) return;

    adminTabs.addEventListener("click", (e) => {
        const btn = e.target.closest(".nav-link");
        if (!btn) return;

        // Quitar estado activo de todas las pestañas y ocultar paneles
        document.querySelectorAll("#adminTabs .nav-link").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("show", "active"));

        // Activar la pestaña y el panel seleccionado
        btn.classList.add("active");
        const targetId = btn.getAttribute("data-bs-target");
        const panel = document.querySelector(targetId);
        if (panel) panel.classList.add("show", "active");
    });
}

/* ==========================================================================
   1. MÓDULO DE CATEGORÍAS
   ========================================================================== */
async function renderCategorias() {
    if (!tablaCat) return;
    mostrarCarga(tablaCat, 3, "Cargando categorías...");
    const categorias = await obtenerCategorias();

    tablaCat.innerHTML = categorias.length === 0 
        ? `<tr><td colspan="3" class="text-center text-muted py-3">No hay categorías registradas.</td></tr>`
        : categorias.map(c => `
            <tr>
                <td class="fw-bold">${escapeHTML(c.nombre)}</td>
                <td>${escapeHTML(c.descripcion || '-')}</td>
                <td class="text-center">
                    <button data-id="${escapeHTML(c.id)}" class="btn btn-sm btn-danger del-cat">Eliminar</button>
                </td>
            </tr>
        `).join('');

    if (selectCat) {
        selectCat.innerHTML = '<option value="">Seleccione categoría...</option>' + 
            categorias.map(c => `<option value="${escapeHTML(c.nombre)}">${escapeHTML(c.nombre)}</option>`).join('');
    }
}

if (formCat) {
    formCat.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await crearCategoria({
                nombre: document.getElementById("catNombre").value.trim(),
                descripcion: document.getElementById("catDescripcion").value.trim()
            });
            formCat.reset();
            await renderCategorias();
        } catch (error) {
            console.error("No se pudo guardar la categoría:", error);
            mostrarError("No se pudo guardar la categoría. Inténtalo nuevamente.");
        }
    });
}

if (tablaCat) {
    tablaCat.addEventListener("click", async (e) => {
        const boton = e.target.closest(".del-cat");
        if (boton) {
            solicitarConfirmacion("¿Eliminar esta categoría?", async () => {
                await eliminarCategoria(boton.dataset.id);
                await renderCategorias();
            });
        }
    });
}

/* ==========================================================================
   2. MÓDULO DE PRODUCTOS
   ========================================================================== */
async function renderProductos() {
    if (!tablaProd) return;
    mostrarCarga(tablaProd, 4, "Cargando productos...");
    const productos = await obtenerProductos();
    const categorias = [...new Set(productos.map(producto => producto.categoria || "Sin categoría"))]
        .sort((a, b) => a.localeCompare(b, "es"));
    const categoriaSeleccionada = filtroCategoriaProductos?.value || "";
    if (filtroCategoriaProductos) {
        filtroCategoriaProductos.innerHTML = '<option value="">Todas las categorías</option>' +
            categorias.map(categoria => `<option value="${escapeHTML(categoria)}">${escapeHTML(categoria)}</option>`).join("");
        filtroCategoriaProductos.value = categorias.includes(categoriaSeleccionada) ? categoriaSeleccionada : "";
    }

    const termino = (buscarProductosAdmin?.value || "").trim().toLocaleLowerCase("es");
    const productosFiltrados = productos.filter(producto => {
        const categoria = producto.categoria || "Sin categoría";
        return (!filtroCategoriaProductos?.value || categoria === filtroCategoriaProductos.value)
            && (!termino || String(producto.nombre || "").toLocaleLowerCase("es").includes(termino));
    });
    const grupos = new Map();
    productosFiltrados.forEach(producto => {
        const categoria = producto.categoria || "Sin categoría";
        if (!grupos.has(categoria)) grupos.set(categoria, []);
        grupos.get(categoria).push(producto);
    });

    tablaProd.innerHTML = grupos.size === 0
        ? `<tr><td colspan="4" class="text-center text-muted py-3">${productos.length ? "No hay productos que coincidan con el filtro." : "No hay productos registrados."}</td></tr>`
        : [...grupos.entries()].sort(([a], [b]) => a.localeCompare(b, "es"))
            .map(([categoria, productosCategoria]) => `
                <tr class="table-success">
                    <th colspan="4" scope="rowgroup">${escapeHTML(categoria)} <span class="badge text-bg-secondary">${productosCategoria.length} productos</span></th>
                </tr>
                ${productosCategoria.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map(p => `
                    <tr>
                        <td><img src="${escapeHTML(p.imagen || '/img/logo.png')}" width="40" height="40" class="rounded object-fit-cover" alt="${escapeHTML(p.nombre)}"></td>
                        <td class="fw-bold">${escapeHTML(p.nombre)}${p.descripcion ? `<div class="small text-muted fw-normal">${escapeHTML(p.descripcion)}</div>` : ""}</td>
                        <td class="text-success fw-bold text-nowrap">S/ ${Number(p.precio).toFixed(2)}</td>
                        <td class="text-center">
                            <div class="d-flex flex-wrap justify-content-center gap-1">
                                <button data-id="${escapeHTML(p.id)}" class="btn btn-sm btn-outline-primary edit-prod" title="Editar">Editar</button>
                                <button data-id="${escapeHTML(p.id)}" class="btn btn-sm btn-outline-danger del-prod" title="Eliminar">Eliminar</button>
                            </div>
                        </td>
                    </tr>
                `).join("")}
            `).join("");
}

buscarProductosAdmin?.addEventListener("input", renderProductos);
filtroCategoriaProductos?.addEventListener("change", renderProductos);

if (formProd) {
    formProd.addEventListener("submit", async (e) => {
        e.preventDefault();
        const nombreInput = document.getElementById("prodNombre");
        const inputPrecio = document.getElementById("prodPrecio");
        const precio = Number(inputPrecio.value);
        const nombre = nombreInput.value.trim();
        if (!nombre) {
            nombreInput.setCustomValidity("El nombre del producto es obligatorio.");
            nombreInput.reportValidity();
            return;
        }
        nombreInput.setCustomValidity("");
        if (!Number.isFinite(precio) || precio <= 0) {
            inputPrecio.setCustomValidity("El precio debe ser un número mayor que 0.");
            inputPrecio.reportValidity();
            return;
        }
        inputPrecio.setCustomValidity("");
        if (!selectCat?.value) {
            selectCat?.setCustomValidity("Selecciona una categoría.");
            selectCat?.reportValidity();
            return;
        }
        selectCat.setCustomValidity("");

        try {
            const productoId = document.getElementById("prodId").value;
            const datos = {
                nombre,
                precio,
                categoria: selectCat ? selectCat.value : "",
                imagen: document.getElementById("prodImagen").value.trim(),
                descripcion: document.getElementById("prodDescripcion").value.trim()
            };
            if (productoId) {
                await actualizarProducto(productoId, datos);
                mostrarProductoModoRegistro();
            } else {
                await crearProducto(datos);
            }
            formProd.reset();
            await renderProductos();
        } catch (error) {
            console.error("No se pudo guardar el producto:", error);
            mostrarError("No se pudo guardar el producto. Inténtalo nuevamente.");
        }
    });
    document.getElementById("prodPrecio").addEventListener("input", (e) => e.target.setCustomValidity(""));
    document.getElementById("prodNombre").addEventListener("input", (e) => e.target.setCustomValidity(""));
    selectCat?.addEventListener("change", () => selectCat.setCustomValidity(""));
}

if (tablaProd) {
    tablaProd.addEventListener("click", async (e) => {
        const editar = e.target.closest(".edit-prod");
        if (editar) {
            const productos = await obtenerProductos();
            const producto = productos.find(p => p.id === editar.dataset.id);
            if (!producto) return;
            document.getElementById("prodId").value = producto.id;
            document.getElementById("prodNombre").value = producto.nombre || "";
            document.getElementById("prodPrecio").value = producto.precio || "";
            document.getElementById("prodImagen").value = producto.imagen || "";
            document.getElementById("prodDescripcion").value = producto.descripcion || "";
            if (selectCat) selectCat.value = producto.categoria || "";
            document.querySelector("#formProducto .card-title").textContent = "Actualizar producto";
            document.getElementById("btnGuardarProducto").textContent = "Guardar cambios";
            document.getElementById("btnGuardarProducto").classList.replace("btn-success", "btn-primary");
            document.getElementById("btnCancelarEdicionProducto").classList.remove("d-none");
            formProd.scrollIntoView({ behavior: "smooth", block: "start" });
            return;
        }
        const boton = e.target.closest(".del-prod");
        if (boton) {
            solicitarConfirmacion("¿Eliminar este producto?", async () => {
                await eliminarProducto(boton.dataset.id);
                await renderProductos();
            });
        }
    });
}

function mostrarProductoModoRegistro() {
    if (!formProd) return;
    formProd.reset();
    document.getElementById("prodId").value = "";
    document.querySelector("#formProducto .card-title").textContent = "Nuevo Producto Lácteo";
    const boton = document.getElementById("btnGuardarProducto");
    boton.textContent = "Guardar Producto";
    boton.classList.replace("btn-primary", "btn-success");
    document.getElementById("btnCancelarEdicionProducto").classList.add("d-none");
}

document.getElementById("btnCancelarEdicionProducto")?.addEventListener("click", mostrarProductoModoRegistro);

/* ==========================================================================
    3. MÓDULO DE PEDIDOS Y REPORTE DE VENTAS
    ========================================================================== */
const tablaPedidos = document.getElementById("tablaPedidos");
let pedidosAdministracion = [];
let filtroPedidos = "Todos";
let unsubscribePedidos = null;

function obtenerFechaPedido(fecha) {
    if (fecha?.toDate) return fecha.toDate();
    return new Date(fecha);
}

function etiquetaEstadoPedido(estado) {
    const clases = {
        "Recibido": "text-bg-secondary",
        "En preparación": "text-bg-warning",
        "Listo para recojo": "text-bg-info",
        "Entregado": "text-bg-success",
        "Cancelado": "text-bg-danger"
    };
    return `<span class="badge ${clases[estado] || "text-bg-secondary"}">${escapeHTML(estado || "Recibido")}</span>`;
}

function opcionesEstadoPedido(estadoActual) {
    if (estadoActual === "Entregado" || estadoActual === "Cancelado") {
        return `<option value="${escapeHTML(estadoActual)}" selected>${escapeHTML(estadoActual)}</option>`;
    }
    const siguientes = {
        "Recibido": ["Recibido", "En preparación", "Cancelado"],
        "En preparación": ["En preparación", "Listo para recojo", "Cancelado"],
        "Listo para recojo": ["Listo para recojo", "Entregado", "Cancelado"]
    };
    return (siguientes[estadoActual] || [estadoActual])
        .map(estado => `<option value="${escapeHTML(estado)}" ${estado === estadoActual ? "selected" : ""}>${escapeHTML(estado)}</option>`)
        .join("");
}

function renderPedidos() {
    if (!tablaPedidos) return;
    const pedidosFiltrados = filtroPedidos === "Todos"
        ? pedidosAdministracion
        : pedidosAdministracion.filter(pedido => pedido.estado === filtroPedidos);
    const totalSolicitado = pedidosAdministracion
        .filter(pedido => pedido.estado !== "Cancelado")
        .reduce((total, pedido) => total + Number(pedido.total || 0), 0);
    const pendientes = pedidosAdministracion.filter(pedido => !["Entregado", "Cancelado"].includes(pedido.estado)).length;
    const entregados = pedidosAdministracion.filter(pedido => pedido.estado === "Entregado").length;

    document.getElementById("resumenPedidos").textContent = pedidosAdministracion.length;
    document.getElementById("resumenIngresos").textContent = `S/ ${totalSolicitado.toFixed(2)}`;
    document.getElementById("resumenPendientes").textContent = pendientes;
    document.getElementById("resumenEntregados")?.replaceChildren(document.createTextNode(entregados));

    tablaPedidos.innerHTML = pedidosFiltrados.length === 0
        ? '<tr><td colspan="8" class="text-center text-muted py-4">Aún no hay pedidos registrados.</td></tr>'
        : pedidosFiltrados.map(pedido => {
            const productos = (pedido.productos || []).map(item =>
                `${escapeHTML(item.cantidad)} x ${escapeHTML(item.nombre)}`
            ).join("<br>");
            const fecha = obtenerFechaPedido(pedido.creadoEn);
            const fechaTexto = Number.isNaN(fecha.getTime()) ? "-" : fecha.toLocaleString("es-PE");
            const estado = pedido.estado || "Recibido";
            const estadoBloqueado = estado === "Entregado" || estado === "Cancelado"
                || !["Recibido", "En preparación", "Listo para recojo"].includes(estado);
            return `
                <tr>
                    <td><span class="fw-bold small">${escapeHTML(pedido.id)}</span></td>
                    <td class="small">${escapeHTML(fechaTexto)}</td>
                    <td><strong>${escapeHTML(pedido.cliente)}</strong><br><small>${escapeHTML(pedido.telefono)}</small></td>
                    <td>${escapeHTML(pedido.tipoEntrega || "Recojo en tienda")}</td>
                    <td>${productos || "-"}</td>
                    <td class="fw-bold text-success">S/ ${Number(pedido.total || 0).toFixed(2)}</td>
                    <td>${escapeHTML(pedido.metodoPago || "-")}<br><small class="text-muted">${escapeHTML(pedido.pagoEstado || "Pendiente")}</small></td>
                    <td>
                        <select class="form-select form-select-sm estado-pedido" data-id="${escapeHTML(pedido.id)}" data-estado="${escapeHTML(estado)}" aria-label="Estado del pedido" ${estadoBloqueado ? "disabled" : ""}>
                            ${opcionesEstadoPedido(estado)}
                        </select>
                        ${estadoBloqueado ? etiquetaEstadoPedido(estado) : ""}
                    </td>
                </tr>`;
        }).join("");
}

async function cargarPedidosTiempoReal() {
    if (!tablaPedidos) return;
    mostrarCarga(tablaPedidos, 8, "Cargando pedidos...");
    if (unsubscribePedidos) unsubscribePedidos();
    unsubscribePedidos = escucharPedidos(
        snapshot => {
            pedidosAdministracion = snapshot.docs.map(documento => ({
                ...documento.data(),
                id: documento.id
            })).sort((a, b) => obtenerFechaPedido(b.creadoEn).getTime() - obtenerFechaPedido(a.creadoEn).getTime());
            renderPedidos();
        },
        error => {
            console.error("No se pudieron escuchar los pedidos:", error);
            mostrarError("No se pudieron actualizar los pedidos en tiempo real.");
        }
    );
}

if (tablaPedidos) {
    tablaPedidos.addEventListener("change", async event => {
        const selector = event.target.closest(".estado-pedido");
        if (!selector) return;
        const estadoAnterior = selector.dataset.estado;
        const nuevoEstado = selector.value;
        try {
            await actualizarEstadoPedido(selector.dataset.id, nuevoEstado);
        } catch (error) {
            console.error("No se pudo actualizar el pedido:", error);
            mostrarError("No se pudo actualizar el estado del pedido.");
            selector.value = estadoAnterior;
        }
    });

    document.getElementById("filtrosPedidos")?.addEventListener("click", event => {
        const boton = event.target.closest("[data-filtro]");
        if (!boton) return;
        filtroPedidos = boton.dataset.filtro;
        document.querySelectorAll("#filtrosPedidos [data-filtro]").forEach(b => b.classList.remove("active"));
        boton.classList.add("active");
        renderPedidos();
    });
}