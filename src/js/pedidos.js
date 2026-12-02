import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { Header, inicializarHeaderAuth } from "./components/Header.js";
import { Footer } from "./components/Footer.js";
import { auth } from "./firebase/config.js";
import { escapeHTML } from "./utils/escapeHTML.js";
import { formatCurrency } from "./utils/formatCurrency.js";
import { escucharPedidosPorUsuario, cancelarPedidoCliente } from "./services/orderService.js";

const app = document.getElementById("app");

function obtenerFecha(fecha) {
    if (fecha?.toDate) return fecha.toDate();
    return new Date(fecha);
}

function renderPedido(pedido) {
    const fecha = obtenerFecha(pedido.creadoEn);
    const fechaTexto = Number.isNaN(fecha.getTime())
        ? "Fecha no disponible"
        : fecha.toLocaleString("es-PE");
    const productos = Array.isArray(pedido.productos) ? pedido.productos : [];
    const productosHTML = productos.length
        ? productos.map(producto => `
            <li class="d-flex justify-content-between gap-3 py-2 border-bottom">
                <span>${escapeHTML(producto.cantidad)} x ${escapeHTML(producto.nombre)}</span>
                <span class="text-nowrap">${formatCurrency(Number(producto.precio) * Number(producto.cantidad))}</span>
            </li>
        `).join("")
        : '<li class="text-muted py-2">No hay detalle de productos.</li>';

    const estado = pedido.estado || "Recibido";
    const fechaCreacion = obtenerFecha(pedido.creadoEn);
    const tieneMarcaTimestamp = typeof pedido.creadoEn?.toMillis === "function";
    const tiempoTranscurrido = tieneMarcaTimestamp ? Date.now() - pedido.creadoEn.toMillis() : Infinity;
    const puedeCancelar = estado === "Recibido" && tiempoTranscurrido <= 15 * 60 * 1000;
    const clasesEstado = {
        "Recibido": "text-bg-secondary",
        "En preparación": "text-bg-warning",
        "Listo para recojo": "text-bg-info",
        "Entregado": "text-bg-success",
        "Cancelado": "text-bg-danger"
    };
    const botonCancelar = puedeCancelar
        ? `<button class="btn btn-outline-danger btn-sm cancelar-pedido" data-id="${escapeHTML(pedido.id)}"><i class="bi bi-x-circle me-1"></i>Cancelar pedido</button>`
        : "";

    return `
        <article class="card shadow-sm border-0 mb-3">
            <div class="card-body">
                <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                    <div>
                        <h2 class="h5 mb-1">Pedido #${escapeHTML(pedido.id)}</h2>
                        <p class="text-muted small mb-0">${escapeHTML(fechaTexto)}</p>
                    </div>
                    <span class="badge ${clasesEstado[estado] || "text-bg-secondary"}">${escapeHTML(estado)}</span>
                </div>
                <ul class="list-unstyled mb-3">${productosHTML}</ul>
                <div class="border-top pt-3">
                    <div class="d-flex justify-content-between mb-2"><span>Modalidad</span><strong>${escapeHTML(pedido.tipoEntrega || "Recojo en tienda")}</strong></div>
                    <div class="d-flex justify-content-between mb-2"><span>Método de pago</span><strong>${escapeHTML(pedido.metodoPago || "-")}</strong></div>
                    <div class="d-flex justify-content-between border-top pt-3 fw-bold">
                        <span>Total solicitado</span>
                        <span>${formatCurrency(pedido.total)}</span>
                    </div>
                    ${estado === "Recibido" && !puedeCancelar
                        ? '<p class="small text-muted mt-3 mb-0">El pedido ya no puede cancelarse por haber excedido el tiempo permitido o haber cambiado su estado.</p>'
                        : ""}
                    ${botonCancelar ? `<div class="mt-3">${botonCancelar}</div>` : ""}
                </div>
            </div>
        </article>
    `;
}

function mostrarMensaje(contenedor, texto, clase = "info") {
    contenedor.innerHTML = `<div class="alert alert-${clase}" role="status">${escapeHTML(texto)}</div>`;
}

if (app) {
    app.innerHTML = `
        ${Header()}
        <main class="container py-4">
            <h1 class="h2 mb-4">Mis Pedidos</h1>
            <div id="pedidosContenido" aria-live="polite">
                <div class="text-center py-5" role="status">
                    <div class="spinner-border text-success" aria-hidden="true"></div>
                    <p class="mt-2 mb-0">Cargando tus pedidos...</p>
                </div>
            </div>
        </main>
        ${Footer()}
    `;
    inicializarHeaderAuth();

    const pedidosContenido = document.getElementById("pedidosContenido");

    let unsubscribePedidos = null;

    onAuthStateChanged(auth, user => {
        if (!user) {
            if (unsubscribePedidos) unsubscribePedidos();
            window.location.href = "./login.html";
            return;
        }

        if (unsubscribePedidos) unsubscribePedidos();
        unsubscribePedidos = escucharPedidosPorUsuario(
            user.uid,
            snapshot => {
                if (auth.currentUser?.uid !== user.uid) return;
                const pedidos = snapshot.docs.map(documento => ({
                    ...documento.data(),
                    id: documento.id
                })).sort((a, b) =>
                    obtenerFecha(b.creadoEn).getTime() - obtenerFecha(a.creadoEn).getTime()
                );

                if (pedidos.length === 0) {
                    mostrarMensaje(pedidosContenido, "Aún no cuentas con compras registradas.");
                    return;
                }
                pedidosContenido.innerHTML = pedidos.map(renderPedido).join("");
            },
            error => {
                console.error("No se pudieron cargar los pedidos del usuario:", error);
                mostrarMensaje(pedidosContenido, "No se pudieron cargar tus pedidos. Inténtalo nuevamente.", "danger");
            }
        );
    });

    pedidosContenido.addEventListener("click", async event => {
        const boton = event.target.closest(".cancelar-pedido");
        if (!boton) return;
        if (!window.confirm("¿Deseas cancelar este pedido? Esta acción no se podrá revertir.")) return;
        try {
            boton.disabled = true;
            await cancelarPedidoCliente(boton.dataset.id);
            mostrarMensaje(pedidosContenido, "El pedido fue cancelado correctamente.", "success");
        } catch (error) {
            console.error("No se pudo cancelar el pedido:", error);
            boton.disabled = false;
            mostrarMensaje(pedidosContenido, "El pedido ya no puede cancelarse o ocurrió un error. Actualiza la página e intenta nuevamente.", "danger");
        }
    });
}
