import { obtenerProductosDestacados } from "../services/productService.js";
import { ProductGrid } from "../components/ProductGrid.js";
import { cartService } from "../services/cartService.js";
import { mostrarToast } from "../utils/mostrarToast.js";

export async function HomeView() {
    const destacados = await obtenerProductosDestacados(4);

    const html = `
        <!-- Banner Principal -->
        <header class="bg-white py-5 text-center border-bottom shadow-sm">
            <div class="container">
                <h1 class="display-5 fw-bold text-success">🥛 Lácteos Bonanza</h1>
                <p class="lead text-muted">Productos 100% frescos del campo a tu mesa.</p>
                <a href="./src/pages/productos.html" class="btn btn-success fw-bold px-4 py-2">Ver Catálogo Completo 🧀</a>
            </div>
        </header>

        <main class="container my-5">
            <!-- Productos Destacados -->
            <section class="mb-5">
                <div class="d-flex justify-content-between align-items-center mb-4">
                    <h3 class="fw-bold text-success mb-0">Productos Destacados</h3>
                    <a href="./src/pages/productos.html" class="text-success text-decoration-none fw-bold">Ver todos →</a>
                </div>
                <div class="row row-cols-1 row-cols-sm-2 row-cols-md-4 g-4" id="productosDestacados">
                    ${ProductGrid(destacados, "./src/pages/")}
                </div>
            </section>

        </main>
    `;

    setTimeout(() => {
        const productosDestacados = document.getElementById("productosDestacados");
        if (productosDestacados) {
            productosDestacados.addEventListener("click", (e) => {
                const button = e.target.closest(".btn-agregar-carrito");
                if (!button) return;
                const producto = destacados.find(item => item.id === button.dataset.productoId);
                if (!producto) return;

                cartService.addItem(producto);
                mostrarToast(`${producto.nombre} se agregó al carrito.`);
                button.innerHTML = '<i class="bi bi-check2 me-1"></i>Agregado';
                button.disabled = true;
                window.setTimeout(() => {
                    button.innerHTML = '<i class="bi bi-cart-plus me-1"></i>Agregar al carrito';
                    button.disabled = false;
                }, 900);
            });
        }

    }, 0);

    return html;
}