// Variables globales
let ventas = JSON.parse(localStorage.getItem('ventas')) || [];
let prestamos = JSON.parse(localStorage.getItem('prestamos')) || [];
let productos = JSON.parse(localStorage.getItem('productos')) || [];
let ultimaDescargaAutomatica = localStorage.getItem('ultimaDescargaAutomatica') || '';
let proformaItems = []; // Almacena ítems para la proforma actual
let productoEditando = null;

// Inicialización
document.addEventListener('DOMContentLoaded', function() {
    actualizarDashboard();
    actualizarTablaVentas();
    actualizarListaPrestamos();
    actualizarConfiguracion();
    calcularProximaDescarga();
    
    // Inicializar la tabla de proformas con un ítem vacío
    agregarItemProforma(); 
    
    // Inicializar la tabla de items de venta con un ítem vacío
    agregarItemVenta(); 

    // Inicializar lista de productos
    actualizarListaProductos();
    
    // Cargar algunos productos de ejemplo si no hay ninguno
    if (productos.length === 0) {
        cargarProductosEjemplo();
    }

    // Verificar descarga automática cada minuto
    setInterval(verificarDescargaAutomatica, 60000);
    
    // Ejecutar limpieza automática al cargar (solo para préstamos devueltos)
    ejecutarLimpiezaAutomatica();
    
    // Iniciar en el Dashboard por defecto
    showTab('dashboard');
    
    // Asignar listeners a los formularios
    document.getElementById('venta-form').addEventListener('submit', registrarVenta);
    document.getElementById('prestamo-form').addEventListener('submit', registrarPrestamo);
});

// Funciones de navegación
function showTab(tabName) {
    // Ocultar todas las pestañas
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.add('hidden');
    });

    // Mostrar la pestaña solicitada
    document.getElementById(tabName).classList.remove('hidden');

    // Actualizar el estado activo del menú
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('bg-yellow-400', 'text-gray-800');
        item.classList.add('hover:bg-yellow-400/50');
    });
    
    const activeItem = document.querySelector(`.nav-item[onclick="showTab('${tabName}')"]`);
    if (activeItem) {
        activeItem.classList.remove('hover:bg-yellow-400/50');
        activeItem.classList.add('bg-yellow-400', 'text-gray-800');
    }

    // Acciones específicas al cambiar de pestaña
    if (tabName === 'proformas') {
        // Asegurar que el cálculo se actualice al abrir la pestaña
        actualizarTotalProforma();
    } else if (tabName === 'reportes') {
        // Renderizar el reporte al abrir la pestaña
        generarReporteHTML();
    } else if (tabName === 'lista-precios') {
        // Actualizar lista de productos
        actualizarListaProductos();
    }
}

// ----------------------------------------------------
// --- DASHBOARD Y ACTUALIZACIÓN DE ESTADÍSTICAS ---
// ----------------------------------------------------

function actualizarDashboard() {
    const totalVentas = ventas.reduce((sum, venta) => sum + venta.total, 0);
    
    // Equipos en préstamo pendientes
    const equiposEnPrestamo = prestamos.filter(p => p.estado === 'Pendiente').length;

    // Ventas del mes actual
    const mesActual = new Date().getMonth();
    const ventasMes = ventas.filter(v => new Date(v.fecha).getMonth() === mesActual)
                            .reduce((sum, venta) => sum + venta.total, 0);
                            
    // Total de registros (simplificado)
    const totalRegistrado = ventas.length + prestamos.length;

    // Actualizar las tarjetas del dashboard
    document.getElementById('dashboard-ventas').textContent = `S/ ${totalVentas.toFixed(2)}`;
    document.getElementById('dashboard-prestamos').textContent = equiposEnPrestamo;
    document.getElementById('dashboard-ventas-mes').textContent = `S/ ${ventasMes.toFixed(2)}`;
    document.getElementById('dashboard-stock').textContent = totalRegistrado;
}

// ----------------------------------------------------
// --- FUNCIONES DE REGISTRO DE VENTAS (MODIFICADO) ---
// ----------------------------------------------------

/**
 * Añade una nueva fila editable a la tabla de ítems de la Venta.
 */
function agregarItemVenta() {
    const cuerpo = document.getElementById('items-venta-cuerpo');
    
    const nuevaFila = document.createElement('tr');
    nuevaFila.className = 'border-b border-gray-100';
    nuevaFila.innerHTML = `
        <td>
            <input type="text" required class="venta-item-equipo w-full p-2 text-sm text-gray-800 focus:outline-none" placeholder="Nombre del producto o servicio">
        </td>
        <td>
            <input type="number" step="1" min="1" value="1" required class="venta-item-cantidad w-full p-2 text-sm text-gray-800 text-center focus:outline-none" oninput="actualizarTotalVenta()">
        </td>
        <td>
            <input type="number" step="0.01" min="0.01" value="0.00" required class="venta-item-precio w-full p-2 text-sm text-gray-800 text-right focus:outline-none" oninput="actualizarTotalVenta()">
        </td>
        <td class="text-right font-semibold text-gray-900 pr-2 total-item-venta">0.00</td>
    `;
    
    cuerpo.appendChild(nuevaFila);
    actualizarTotalVenta();
}

/**
 * Elimina la última fila de la tabla de ítems de la Venta.
 */
function eliminarUltimoItemVenta() {
    const cuerpo = document.getElementById('items-venta-cuerpo');
    if (cuerpo.children.length > 1) { // Mantener al menos 1 fila
        cuerpo.removeChild(cuerpo.lastChild);
        actualizarTotalVenta();
    } else {
        mostrarNotificacion('⚠️ Debes mantener al menos un ítem para registrar la venta.', 'info');
    }
}

/**
 * Calcula y muestra el total de la venta sumando todos los ítems.
 */
function actualizarTotalVenta() {
    let totalGeneral = 0;
    
    document.querySelectorAll('#items-venta-cuerpo tr').forEach((row) => {
        const cantidadStr = row.querySelector('.venta-item-cantidad').value.trim();
        const precioStr = row.querySelector('.venta-item-precio').value.trim();
        
        const cantidad = parseFloat(cantidadStr) || 0;
        const precio = parseFloat(precioStr) || 0;
        
        const totalItem = cantidad * precio;
        totalGeneral += totalItem;

        // Actualizar el campo Total de la fila
        const totalItemElement = row.querySelector('.total-item-venta');
        if (totalItemElement) {
            totalItemElement.textContent = totalItem.toFixed(2);
        }
    });

    // Actualizar el total general
    document.getElementById('total-venta-calculado').textContent = `S/ ${totalGeneral.toFixed(2)}`;
}


/**
 * Registra una nueva venta leyendo los múltiples ítems de la tabla.
 */
function registrarVenta(event) {
    event.preventDefault();
    
    const form = event.target;
    
    const items = [];
    let totalVenta = 0;

    // 1. Recoger los datos de los ítems
    document.querySelectorAll('#items-venta-cuerpo tr').forEach((row) => {
        const equipo = row.querySelector('.venta-item-equipo').value.trim();
        const cantidad = parseInt(row.querySelector('.venta-item-cantidad').value);
        const precioUnitario = parseFloat(row.querySelector('.venta-item-precio').value);
        const totalItem = cantidad * precioUnitario;

        if (equipo && cantidad > 0 && precioUnitario > 0) {
            items.push({
                equipo: equipo,
                cantidad: cantidad,
                precioUnitario: precioUnitario,
                total: totalItem
            });
            totalVenta += totalItem;
        }
    });

    if (items.length === 0) {
        mostrarNotificacion('❌ Error: La venta debe tener al menos un ítem válido con cantidad y precio.', 'error');
        return;
    }
    
    const nuevaVenta = {
        id: Date.now(),
        fecha: form.fecha.value,
        cliente: form.cliente.value,
        items: items, 
        total: totalVenta, 
        metodoPago: form.metodoPago.value,
        notas: form.notas.value
    };
    
    ventas.push(nuevaVenta);
    localStorage.setItem('ventas', JSON.stringify(ventas));
    
    // Limpiar formulario y restablecer la tabla
    form.reset();
    document.getElementById('items-venta-cuerpo').innerHTML = '';
    agregarItemVenta(); // Añadir la primera fila nuevamente
    
    actualizarDashboard();
    actualizarTablaVentas();
    mostrarNotificacion('✅ Venta de múltiples ítems registrada con éxito.');
}

function actualizarTablaVentas() {
    const tabla = document.getElementById('ventas-cuerpo');
    tabla.innerHTML = '';
    
    ventas.sort((a, b) => new Date(b.fecha) - new Date(a.fecha)); // Ordenar por fecha descendente
    
    ventas.forEach(venta => {
        const fila = tabla.insertRow();

        // Crear un resumen de los ítems para mostrar en la tabla principal
        const resumenItems = venta.items.map(item => 
            `${item.equipo} (x${item.cantidad})`
        ).join(' | ');

        fila.innerHTML = `
            <td class="px-3 py-4 whitespace-nowrap text-sm font-medium text-gray-900">${new Date(venta.fecha).toLocaleDateString('es-PE')}</td>
            <td class="px-3 py-4 whitespace-nowrap text-sm text-gray-500 max-w-xs overflow-hidden text-ellipsis whitespace-nowrap" title="${venta.cliente}">${venta.cliente}</td>
            <td class="px-3 py-4 text-sm text-gray-500 max-w-xs overflow-hidden text-ellipsis whitespace-nowrap" title="${resumenItems}">${resumenItems}</td>
            <td class="px-3 py-4 whitespace-nowrap text-sm text-gray-500 text-center">-</td>
            <td class="px-3 py-4 whitespace-nowrap text-sm font-bold text-gray-900 text-right">S/ ${venta.total.toFixed(2)}</td>
            <td class="px-3 py-4 text-sm text-gray-500 max-w-xs overflow-hidden text-ellipsis whitespace-nowrap" title="${venta.notas || 'N/A'}">${venta.notas || 'N/A'}</td>
            <td class="px-3 py-4 whitespace-nowrap text-right text-sm font-medium">
                <button onclick="mostrarAlertaEdicionCompleja()" class="text-gray-400 mr-2 cursor-not-allowed" title="Edición Desactivada"><i class="fa-solid fa-edit"></i></button>
                <button onclick="eliminarVenta(${venta.id})" class="text-red-600 hover:text-red-900"><i class="fa-solid fa-trash"></i></button>
            </td>
        `;
    });
}

function mostrarAlertaEdicionCompleja() {
     mostrarNotificacion('⚠️ Edición desactivada: Por la complejidad de los múltiples ítems, se recomienda ELIMINAR y VOLVER a REGISTRAR la venta si necesita modificarla.', 'info');
}

// **Funciones de Edición Deshabilitadas**
function editarVenta(id) {
    mostrarAlertaEdicionCompleja();
}
function cerrarModalEdicion() {
    document.getElementById('edit-venta-modal').classList.add('hidden');
}
function guardarEdicionVenta(event) {
    event.preventDefault();
    mostrarAlertaEdicionCompleja();
    cerrarModalEdicion();
}

function eliminarVenta(id) {
    if (confirm('¿Estás seguro de que quieres eliminar esta venta?')) {
        ventas = ventas.filter(v => v.id !== id);
        localStorage.setItem('ventas', JSON.stringify(ventas));
        actualizarDashboard();
        actualizarTablaVentas();
        mostrarNotificacion('🗑️ Venta eliminada.');
    }
}

// ----------------------------------------------------
// --- FUNCIONES DE PRÉSTAMOS ---
// ----------------------------------------------------

function registrarPrestamo(event) {
    event.preventDefault();
    
    const form = event.target;
    
    const nuevoPrestamo = {
        id: Date.now(),
        fechaInicio: form.fechaInicio.value,
        fechaDevolucion: form.fechaDevolucion.value,
        responsable: form.responsable.value,
        equipo: form.equipoPrestamo.value,
        estado: 'Pendiente', // Estado inicial
        notas: form.notasPrestamo.value // Se incluye la nota
    };
    
    prestamos.push(nuevoPrestamo);
    localStorage.setItem('prestamos', JSON.stringify(prestamos));
    
    form.reset();
    actualizarDashboard();
    actualizarListaPrestamos();
    mostrarNotificacion('✅ Préstamo registrado con éxito.');
}

function actualizarListaPrestamos() {
    const lista = document.getElementById('prestamos-lista');
    lista.innerHTML = '';
    
    prestamos.sort((a, b) => new Date(b.fechaInicio) - new Date(a.fechaInicio));
    
    prestamos.forEach(prestamo => {
        const esVencido = prestamo.estado === 'Pendiente' && new Date(prestamo.fechaDevolucion) < new Date();
        const estadoColor = prestamo.estado === 'Devuelto' ? 'bg-green-500' : esVencido ? 'bg-red-500' : 'bg-yellow-500';

        const item = document.createElement('div');
        item.className = 'p-4 rounded-lg shadow-md mb-3 transition-shadow hover:shadow-lg text-white ' + estadoColor;
        item.innerHTML = `
            <div class="flex justify-between items-start">
                <div class="flex-grow">
                    <p class="font-bold text-lg">${prestamo.equipo}</p>
                    <p class="text-sm">Responsable: ${prestamo.responsable}</p>
                    <p class="text-xs">Inicio: ${new Date(prestamo.fechaInicio).toLocaleDateString('es-PE')} | Devolución: ${new Date(prestamo.fechaDevolucion).toLocaleDateString('es-PE')}</p>
                    ${prestamo.notas ? `<p class="text-xs font-semibold mt-2 w-full">Notas: ${prestamo.notas}</p>` : ''}
                </div>
                <div class="text-right flex-shrink-0">
                    <span class="text-sm font-semibold">${prestamo.estado}</span>
                    <div class="mt-1">
                        ${prestamo.estado === 'Pendiente' ? 
                            `<button onclick="marcarDevuelto(${prestamo.id})" class="text-white bg-green-700 hover:bg-green-800 text-xs px-2 py-1 rounded transition-colors"><i class="fa-solid fa-check"></i> Devolver</button>` : ''
                        }
                        <button onclick="eliminarPrestamo(${prestamo.id})" class="text-white bg-red-700 hover:bg-red-800 text-xs px-2 py-1 rounded transition-colors"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
            </div>
            ${esVencido ? '<p class="text-sm font-bold mt-2 text-white">¡VENCIDO!</p>' : ''}
        `;
        lista.appendChild(item);
    });
}

function marcarDevuelto(id) {
    const index = prestamos.findIndex(p => p.id === id);
    if (index !== -1) {
        prestamos[index].estado = 'Devuelto';
        localStorage.setItem('prestamos', JSON.stringify(prestamos));
        actualizarDashboard();
        actualizarListaPrestamos();
        mostrarNotificacion('✔️ Préstamo marcado como devuelto.');
    }
}

function eliminarPrestamo(id) {
    if (confirm('¿Estás seguro de que quieres eliminar este registro de préstamo?')) {
        prestamos = prestamos.filter(p => p.id !== id);
        localStorage.setItem('prestamos', JSON.stringify(prestamos));
        actualizarDashboard();
        actualizarListaPrestamos();
        mostrarNotificacion('🗑️ Préstamo eliminado.');
    }
}

// ----------------------------------------------------
// --- FUNCIONES DE PROFORMAS (COTIZACIONES) ---
// ----------------------------------------------------

function agregarItemProforma() {
    const cuerpo = document.getElementById('pdf-proforma-cuerpo');
    const nuevoIndex = cuerpo.children.length + 1;
    
    const nuevaFila = document.createElement('tr');
    nuevaFila.innerHTML = `
        <td>${nuevoIndex}</td>
        <td>
            <input type="text" class="proforma-descripcion w-full bg-transparent border-b border-gray-300 focus:outline-none focus:border-blue-500" placeholder="Descripción del equipo o servicio">
        </td>
        <td class="text-right">
            <input type="number" step="1" min="1" value="1" class="proforma-cantidad w-full text-right bg-transparent border-b border-gray-300 focus:outline-none focus:border-blue-500" oninput="actualizarTotalProforma()">
        </td>
        <td class="text-right">
            <input type="number" step="0.01" min="0.01" value="0.00" class="proforma-precio w-full text-right bg-transparent border-b border-gray-300 focus:outline-none focus:border-blue-500" oninput="actualizarTotalProforma()">
        </td>
        <td class="text-right font-semibold proforma-total-item">0.00</td>
    `;
    
    cuerpo.appendChild(nuevaFila);
    actualizarTotalProforma();
}

function eliminarUltimoItemProforma() {
    const cuerpo = document.getElementById('pdf-proforma-cuerpo');
    if (cuerpo.children.length > 1) { // Mantener al menos 1 fila
        cuerpo.removeChild(cuerpo.lastChild);
        actualizarTotalProforma();
    } else {
        mostrarNotificacion('⚠️ Debes mantener al menos un ítem en la proforma.', 'info');
    }
}

function actualizarTotalProforma() {
    let subtotal = 0;
    
    document.querySelectorAll('#pdf-proforma-cuerpo tr').forEach((row) => {
        const cantidadInput = row.querySelector('.proforma-cantidad');
        const precioInput = row.querySelector('.proforma-precio');

        // Solo procesar si se encuentran los inputs
        if (cantidadInput && precioInput) {
            const cantidad = parseFloat(cantidadInput.value.trim()) || 0;
            const precio = parseFloat(precioInput.value.trim()) || 0;
            
            const totalItem = cantidad * precio;
            subtotal += totalItem;

            // Actualizar el campo Total de la fila
            const totalItemElement = row.querySelector('.proforma-total-item');
            if (totalItemElement) {
                totalItemElement.textContent = totalItem.toFixed(2);
            }
        }
    });

    const total = subtotal; 

    // Actualizar el pie de página de la tabla
    const pieHTML = `
        <tr class="pdf-totales-fila">
            <td colspan="4" class="text-right">TOTAL (S/)</td>
            <td class="text-right">${total.toFixed(2)}</td>
        </tr>
    `;

    document.getElementById('pdf-proforma-pie').innerHTML = pieHTML;
}

/**
 * Genera el PDF de la Proforma.
 */
function generarProformaPDF() {
    // 1. Actualizar el encabezado con datos del cliente
    document.getElementById('pdf-proforma-container-datos-cliente').innerHTML = `
        <p><strong>FECHA:</strong> ${new Date().toLocaleDateString('es-PE')}</p>
        <p><strong>CLIENTE:</strong> ${document.getElementById('proforma-cliente-nombre').value || 'Cliente General'}</p>
        <p><strong>RUC/DNI:</strong> ${document.getElementById('proforma-cliente-ruc-dni').value || '-'}</p>
        <p><strong>VALIDEZ DE LA OFERTA:</strong> ${document.getElementById('proforma-validez').value || '30'} DÍAS</p>
    `;

    // 2. Ejecutar la conversión a PDF
    const element = document.getElementById('pdf-proforma-container');
    const nombreCliente = document.getElementById('proforma-cliente-nombre').value || 'Cliente';
    const filename = `PROFORMA-${nombreCliente.replace(/\s/g, '_')}-${new Date().toLocaleDateString('es-PE').replace(/\//g, '-')}.pdf`;
    
    // Opciones CLAVE para manejar Tablas, Páginas y resolver el corte
    const opt = {
        // AJUSTE: MÁRGENES FINOS
        margin: [5, 5, 5, 5], 
        filename: filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
            scale: 2, 
            logging: false, 
            scrollY: 0, 
            useCORS: true 
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] } 
    };

    // Generar y descargar el PDF
    html2pdf().set(opt).from(element).save();
}

// ----------------------------------------------------
// --- FUNCIONES DE REPORTES ---
// ----------------------------------------------------

function generarReporteHTML() {
    // Esta función genera el HTML de los reportes en la pestaña 'reportes'
    const ventasHTML = generarTablaVentasHTML();
    const prestamosHTML = generarTablaPrestamosHTML();
    
    const reporteContainer = document.getElementById('reporte-completo-container');
    reporteContainer.innerHTML = `
        <div class="pdf-header text-center">
            <h1 class="text-3xl font-extrabold text-blue-800">REPORTE INTEGRAL DE GESTIÓN</h1>
            <p class="text-sm font-semibold text-gray-600">EsMas Inversiones - Generado el ${new Date().toLocaleDateString('es-PE')} a las ${new Date().toLocaleTimeString('es-PE')}</p>
        </div>
        
        <div class="mt-8">
            <h2 class="text-xl font-bold text-blue-600 border-b pb-2 mb-4">Registro de Ventas (${ventas.length} Transacciones)</h2>
            ${ventasHTML}
        </div>

        <div class="mt-8" style="page-break-before: always;">
            <h2 class="text-xl font-bold text-blue-600 border-b pb-2 mb-4">Registro de Préstamos (${prestamos.length} Equipos)</h2>
            ${prestamosHTML}
        </div>
        
        <div class="pdf-footer">
            EsMas Inversiones - Control de Equipos | Documento Generado Automáticamente.
        </div>
    `;
}

function generarTablaVentasHTML() {
    // MODIFICADO: Estructura para manejar múltiples ítems
    let html = `<table class="pdf-table w-full mb-8">
        <thead>
            <tr>
                <th style="width: 10%;">Fecha</th>
                <th style="width: 15%;">Cliente</th>
                <th style="width: 45%;" colspan="3">Detalle de Productos</th>
                <th class="text-right" style="width: 10%;">Total (S/)</th>
                <th style="width: 20%;">Notas</th>
            </tr>
        </thead>
        <tbody>`;
    
    ventas.sort((a, b) => new Date(b.fecha) - new Date(a.fecha)); 
    
    if (ventas.length === 0) {
        html += `<tr><td colspan="7" class="text-center">No hay ventas registradas.</td></tr>`;
    } else {
        ventas.forEach(venta => {
            const rowSpan = venta.items.length + 1; // Fila extra para el total de la venta

            // Fila de resumen de la venta (cliente, fecha, notas)
            html += `
                <tr class="venta-resumen-row">
                    <td rowspan="${rowSpan}" style="vertical-align: top; border-bottom: none !important;">${new Date(venta.fecha).toLocaleDateString('es-PE')}</td>
                    <td rowspan="${rowSpan}" style="vertical-align: top; border-bottom: none !important; font-weight: bold;">${venta.cliente}</td>
                    
                    <td colspan="3" class="pdf-detalle-header">Ítem (Cant x P. Unit.)</td>
                    <td class="text-right pdf-detalle-header">Subtotal</td>
                    
                    <td rowspan="${rowSpan}" style="vertical-align: top; border-bottom: none !important;">${venta.notas || 'N/A'}</td>
                </tr>
            `;

            // Filas de los ítems
            venta.items.forEach((item) => {
                html += `
                    <tr>
                        <td colspan="3" class="pdf-detalle-item">${item.equipo} (${item.cantidad} x ${item.precioUnitario.toFixed(2)})</td>
                        <td class="text-right pdf-detalle-item">${item.total.toFixed(2)}</td>
                        <td class="hidden"></td> <td class="hidden"></td> </tr>
                `;
            });

            // Fila de Total de Venta (subtotal en el contexto del reporte)
            html += `
                <tr class="pdf-subtotales-fila">
                    <td colspan="3" class="text-right" style="font-style: italic; font-weight: normal;">TOTAL VENTA</td>
                    <td class="text-right" style="font-weight: bold;">${venta.total.toFixed(2)}</td>
                    <td class="hidden"></td>
                    <td class="hidden"></td>
                </tr>
                <tr style="height: 10px; border: none;"><td colspan="7" style="background-color: #f3f4f6; border: none;"></td></tr> `;
        });
        
        // Total General Acumulado
        const totalGeneral = ventas.reduce((sum, venta) => sum + venta.total, 0).toFixed(2);
        html += `
            <tr class="pdf-totales-fila" style="background-color: #1d4ed8 !important;">
                <td colspan="5" class="text-right">TOTAL ACUMULADO VENTA (S/)</td>
                <td class="text-right">${totalGeneral}</td>
                <td></td>
            </tr>
        `;
    }

    html += `</tbody></table>`;
    return html;
}

function generarTablaPrestamosHTML() {
    // AJUSTADO: Se intercambió el ancho de "Equipo Prestado" (10%) con "Notas" (35%)
    let html = `<table class="pdf-table w-full">
        <thead>
            <tr>
                <th style="width: 15%;">Fecha Inicio</th>
                <th style="width: 15%;">Devolución Est.</th>
                <th style="width: 15%;">Responsable</th>
                <th style="width: 10%;">Equipo Prestado</th>
                <th style="width: 35%;">Notas</th>
                <th style="width: 10%;">Estado</th>
            </tr>
        </thead>
        <tbody>`;
    
    prestamos.sort((a, b) => new Date(b.fechaInicio) - new Date(a.fechaInicio));
    
    if (prestamos.length === 0) {
        html += `<tr><td colspan="6" class="text-center">No hay préstamos registrados.</td></tr>`;
    } else {
        prestamos.forEach(prestamo => {
            const estadoTexto = prestamo.estado;
            html += `
                <tr>
                    <td>${new Date(prestamo.fechaInicio).toLocaleDateString('es-PE')}</td>
                    <td>${new Date(prestamo.fechaDevolucion).toLocaleDateString('es-PE')}</td>
                    <td>${prestamo.responsable}</td>
                    <td>${prestamo.equipo}</td>
                    <td>${prestamo.notas || 'N/A'}</td> 
                    <td>${estadoTexto}</td>
                </tr>
            `;
        });
    }

    html += `</tbody></table>`;
    return html;
}

/**
 * Genera el Reporte Completo en PDF.
 */
function generarReporteCompleto() {
    // 1. Asegurarse de que el HTML del reporte esté actualizado
    generarReporteHTML(); 

    // 2. Ejecutar la conversión a PDF con las opciones mejoradas
    const element = document.getElementById('reporte-completo-container'); 
    const filename = `REPORTE_COMPLETO_${new Date().toLocaleDateString('es-PE').replace(/\//g, '-')}.pdf`;

    // Opciones CLAVE para manejar Tablas, Páginas y resolver el corte
    const opt = {
        // AJUSTE: MÁRGENES FINOS
        margin: [5, 5, 5, 5], 
        filename: filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
            scale: 2, 
            logging: false, 
            scrollY: 0, 
            useCORS: true 
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] } 
    };

    // Generar y descargar el PDF
    html2pdf().set(opt).from(element).save();
}

// ----------------------------------------------------
// --- FUNCIONES DE LISTA DE PRECIOS ---
// ----------------------------------------------------

function agregarProducto() {
    const categoria = document.getElementById('producto-categoria').value;
    const nombre = document.getElementById('producto-nombre').value.trim();
    const codigo = document.getElementById('producto-codigo').value.trim();
    const precio = parseFloat(document.getElementById('producto-precio').value);
    const descripcion = document.getElementById('producto-descripcion').value.trim();

    if (!nombre || !precio || precio <= 0) {
        mostrarNotificacion('❌ Error: Nombre y precio son obligatorios', 'error');
        return;
    }

    const nuevoProducto = {
        id: productoEditando ? productoEditando.id : Date.now(),
        categoria,
        nombre,
        codigo: codigo || `PROD-${Date.now()}`,
        precio,
        descripcion,
        fechaActualizacion: new Date().toISOString()
    };

    if (productoEditando) {
        // Editar producto existente
        const index = productos.findIndex(p => p.id === productoEditando.id);
        if (index !== -1) {
            productos[index] = nuevoProducto;
            mostrarNotificacion('✅ Producto actualizado correctamente');
        }
        productoEditando = null;
        document.querySelector('button[onclick="agregarProducto()"]').innerHTML = '<i class="fa-solid fa-plus mr-2"></i> Agregar Producto';
    } else {
        // Agregar nuevo producto
        productos.push(nuevoProducto);
        mostrarNotificacion('✅ Producto agregado correctamente');
    }

    localStorage.setItem('productos', JSON.stringify(productos));
    limpiarFormularioProducto();
    actualizarListaProductos();
}

function limpiarFormularioProducto() {
    document.getElementById('producto-categoria').value = 'Camaras inalambricas';
    document.getElementById('producto-nombre').value = '';
    document.getElementById('producto-codigo').value = '';
    document.getElementById('producto-precio').value = '';
    document.getElementById('producto-descripcion').value = '';
    productoEditando = null;
    document.querySelector('button[onclick="agregarProducto()"]').innerHTML = '<i class="fa-solid fa-plus mr-2"></i> Agregar Producto';
}

function editarProducto(id) {
    productoEditando = productos.find(p => p.id === id);
    if (productoEditando) {
        document.getElementById('producto-categoria').value = productoEditando.categoria;
        document.getElementById('producto-nombre').value = productoEditando.nombre;
        document.getElementById('producto-codigo').value = productoEditando.codigo;
        document.getElementById('producto-precio').value = productoEditando.precio;
        document.getElementById('producto-descripcion').value = productoEditando.descripcion || '';
        
        document.querySelector('button[onclick="agregarProducto()"]').innerHTML = '<i class="fa-solid fa-save mr-2"></i> Guardar Cambios';
        
        // Scroll al formulario
        document.getElementById('producto-nombre').focus();
    }
}

function eliminarProducto(id) {
    if (confirm('¿Estás seguro de que quieres eliminar este producto?')) {
        productos = productos.filter(p => p.id !== id);
        localStorage.setItem('productos', JSON.stringify(productos));
        actualizarListaProductos();
        mostrarNotificacion('🗑️ Producto eliminado');
    }
}

function actualizarListaProductos() {
    const container = document.getElementById('lista-productos-container');
    const buscarTexto = document.getElementById('buscar-producto').value.toLowerCase();
    const filtroCategoria = document.getElementById('filtro-categoria').value;

    let productosFiltrados = productos;

    // Aplicar filtros
    if (buscarTexto) {
        productosFiltrados = productosFiltrados.filter(p => 
            p.nombre.toLowerCase().includes(buscarTexto) ||
            (p.codigo && p.codigo.toLowerCase().includes(buscarTexto)) ||
            (p.descripcion && p.descripcion.toLowerCase().includes(buscarTexto))
        );
    }

    if (filtroCategoria) {
        productosFiltrados = productosFiltrados.filter(p => p.categoria === filtroCategoria);
    }

    // Generar HTML
    if (productosFiltrados.length === 0) {
        container.innerHTML = `
            <div class="col-span-full text-center py-8">
                <i class="fa-solid fa-box-open text-4xl text-gray-400 mb-4"></i>
                <p class="text-white text-lg">No se encontraron productos</p>
            </div>
        `;
        return;
    }

    container.innerHTML = productosFiltrados.map(producto => `
        <div class="bg-white rounded-lg shadow-lg overflow-hidden transition-transform hover:scale-105">
            <div class="p-4 border-l-4 ${getColorCategoria(producto.categoria)}">
                <div class="flex justify-between items-start mb-2">
                    <h4 class="font-bold text-lg text-gray-800">${producto.nombre}</h4>
                    <span class="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full">${producto.codigo}</span>
                </div>
                <p class="text-sm text-gray-600 mb-2">${producto.descripcion || 'Sin descripción'}</p>
                <div class="flex justify-between items-center">
                    <span class="text-2xl font-bold text-green-600">S/ ${producto.precio.toFixed(2)}</span>
                    <div class="flex space-x-2">
                        <button onclick="editarProducto(${producto.id})" class="text-blue-600 hover:text-blue-800 transition-colors">
                            <i class="fa-solid fa-edit"></i>
                        </button>
                        <button onclick="eliminarProducto(${producto.id})" class="text-red-600 hover:text-red-800 transition-colors">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
                <div class="mt-2">
                    <span class="inline-block bg-gray-100 text-gray-700 text-xs px-2 py-1 rounded">${producto.categoria}</span>
                </div>
            </div>
        </div>
    `).join('');
}

function getColorCategoria(categoria) {
    const colores = {
        'Camaras inalambricas': 'border-purple-500',
        'Camaras analogicas': 'border-blue-500',
        'Alarma contra incendio': 'border-red-500',
        'Alarma de intrusion': 'border-orange-500',
        'Cercos electricos': 'border-yellow-500',
        'Intercomunicadores': 'border-green-500',
        'Redes y Comunicacion': 'border-indigo-500',
        'Cables': 'border-gray-500',
        'Almacenamiento': 'border-pink-500',
        'Accesorios': 'border-teal-500'
    };
    return colores[categoria] || 'border-gray-400';
}

function filtrarProductos() {
    actualizarListaProductos();
}

function limpiarFiltros() {
    document.getElementById('buscar-producto').value = '';
    document.getElementById('filtro-categoria').value = '';
    actualizarListaProductos();
}

// ----------------------------------------------------
// --- FUNCIONES DE MODALES DE BÚSQUEDA ---
// ----------------------------------------------------

// Modal de Búsqueda para Ventas
function abrirModalBusquedaVenta() {
    document.getElementById('modal-buscar-producto-venta').classList.remove('hidden');
    document.getElementById('buscar-venta-producto').value = '';
    document.getElementById('filtro-categoria-venta').value = '';
    filtrarProductosVenta();
}

function cerrarModalBusquedaVenta() {
    document.getElementById('modal-buscar-producto-venta').classList.add('hidden');
}

function filtrarProductosVenta() {
    const container = document.getElementById('resultados-busqueda-venta');
    const buscarTexto = document.getElementById('buscar-venta-producto').value.toLowerCase();
    const filtroCategoria = document.getElementById('filtro-categoria-venta').value;

    let productosFiltrados = productos;

    if (buscarTexto) {
        productosFiltrados = productosFiltrados.filter(p => 
            p.nombre.toLowerCase().includes(buscarTexto) ||
            (p.codigo && p.codigo.toLowerCase().includes(buscarTexto)) ||
            (p.descripcion && p.descripcion.toLowerCase().includes(buscarTexto))
        );
    }

    if (filtroCategoria) {
        productosFiltrados = productosFiltrados.filter(p => p.categoria === filtroCategoria);
    }

    if (productosFiltrados.length === 0) {
        container.innerHTML = `
            <div class="col-span-full text-center py-8">
                <i class="fa-solid fa-search text-4xl text-gray-400 mb-4"></i>
                <p class="text-gray-600">No se encontraron productos</p>
            </div>
        `;
        return;
    }

    container.innerHTML = productosFiltrados.map(producto => `
        <div class="bg-white border rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow cursor-pointer" onclick="agregarProductoAVenta(${producto.id})">
            <div class="flex justify-between items-start mb-2">
                <h4 class="font-bold text-gray-800">${producto.nombre}</h4>
                <span class="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded">${producto.codigo}</span>
            </div>
            <p class="text-sm text-gray-600 mb-2">${producto.descripcion || 'Sin descripción'}</p>
            <div class="flex justify-between items-center">
                <span class="text-lg font-bold text-green-600">S/ ${producto.precio.toFixed(2)}</span>
                <span class="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">${producto.categoria}</span>
            </div>
        </div>
    `).join('');
}

function agregarProductoAVenta(productoId) {
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;

    // Agregar una nueva fila a la tabla de ventas
    agregarItemVenta();

    // Obtener la última fila agregada
    const cuerpo = document.getElementById('items-venta-cuerpo');
    const ultimaFila = cuerpo.lastChild;

    // Llenar los campos con los datos del producto
    ultimaFila.querySelector('.venta-item-equipo').value = producto.nombre;
    ultimaFila.querySelector('.venta-item-cantidad').value = 1;
    ultimaFila.querySelector('.venta-item-precio').value = producto.precio.toFixed(2);

    // Actualizar el total
    actualizarTotalVenta();

    // Cerrar el modal
    cerrarModalBusquedaVenta();

    mostrarNotificacion(`✅ ${producto.nombre} agregado a la venta`);
}

// Modal de Búsqueda para Proformas
function abrirModalBusquedaProforma() {
    document.getElementById('modal-buscar-producto-proforma').classList.remove('hidden');
    document.getElementById('buscar-proforma-producto').value = '';
    document.getElementById('filtro-categoria-proforma').value = '';
    filtrarProductosProforma();
}

function cerrarModalBusquedaProforma() {
    document.getElementById('modal-buscar-producto-proforma').classList.add('hidden');
}

function filtrarProductosProforma() {
    const container = document.getElementById('resultados-busqueda-proforma');
    const buscarTexto = document.getElementById('buscar-proforma-producto').value.toLowerCase();
    const filtroCategoria = document.getElementById('filtro-categoria-proforma').value;

    let productosFiltrados = productos;

    if (buscarTexto) {
        productosFiltrados = productosFiltrados.filter(p => 
            p.nombre.toLowerCase().includes(buscarTexto) ||
            (p.codigo && p.codigo.toLowerCase().includes(buscarTexto)) ||
            (p.descripcion && p.descripcion.toLowerCase().includes(buscarTexto))
        );
    }

    if (filtroCategoria) {
        productosFiltrados = productosFiltrados.filter(p => p.categoria === filtroCategoria);
    }

    if (productosFiltrados.length === 0) {
        container.innerHTML = `
            <div class="col-span-full text-center py-8">
                <i class="fa-solid fa-search text-4xl text-gray-400 mb-4"></i>
                <p class="text-gray-600">No se encontraron productos</p>
            </div>
        `;
        return;
    }

    container.innerHTML = productosFiltrados.map(producto => `
        <div class="bg-white border rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow cursor-pointer" onclick="agregarProductoAProforma(${producto.id})">
            <div class="flex justify-between items-start mb-2">
                <h4 class="font-bold text-gray-800">${producto.nombre}</h4>
                <span class="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded">${producto.codigo}</span>
            </div>
            <p class="text-sm text-gray-600 mb-2">${producto.descripcion || 'Sin descripción'}</p>
            <div class="flex justify-between items-center">
                <span class="text-lg font-bold text-green-600">S/ ${producto.precio.toFixed(2)}</span>
                <span class="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">${producto.categoria}</span>
            </div>
        </div>
    `).join('');
}

function agregarProductoAProforma(productoId) {
    const producto = productos.find(p => p.id === productoId);
    if (!producto) return;

    // Agregar una nueva fila a la tabla de proformas
    agregarItemProforma();

    // Obtener la última fila agregada
    const cuerpo = document.getElementById('pdf-proforma-cuerpo');
    const ultimaFila = cuerpo.lastChild;

    // Llenar los campos con los datos del producto
    ultimaFila.querySelector('.proforma-descripcion').value = producto.nombre;
    ultimaFila.querySelector('.proforma-cantidad').value = 1;
    ultimaFila.querySelector('.proforma-precio').value = producto.precio.toFixed(2);

    // Actualizar el total
    actualizarTotalProforma();

    // Cerrar el modal
    cerrarModalBusquedaProforma();

    mostrarNotificacion(`✅ ${producto.nombre} agregado a la proforma`);
}

function cargarProductosEjemplo() {
    const productosEjemplo = [
        {
            id: 1,
            categoria: 'Camaras inalambricas',
            nombre: 'Cámara WiFi 4MP Exterior',
            codigo: 'CAM-WIFI-4MP',
            precio: 289.00,
            descripcion: 'Cámara exterior 4MP con visión nocturna'
        },
        {
            id: 2,
            categoria: 'Alarma de intrusion',
            nombre: 'Kit Alarma Inalámbrica 8 Zonas',
            codigo: 'ALM-INAL-8Z',
            precio: 899.00,
            descripcion: 'Kit completo de alarma para hogar'
        },
        {
            id: 3,
            categoria: 'Cables',
            nombre: 'Cable UTP Cat6 305m',
            codigo: 'CAB-UTP-CAT6',
            precio: 450.00,
            descripcion: 'Cable de red categoría 6'
        }
    ];

    productos = productosEjemplo;
    localStorage.setItem('productos', JSON.stringify(productos));
    actualizarListaProductos();
}

// ----------------------------------------------------
// --- FUNCIONES DE CONFIGURACIÓN Y MANTENIMIENTO ---
// ----------------------------------------------------

function actualizarConfiguracion() {
    // Muestra la fecha de la última limpieza (solo la parte de la fecha)
    const ultimaLimpieza = localStorage.getItem('fechaUltimaLimpieza') || 'Nunca';
    document.getElementById('fecha-ultima-limpieza').textContent = ultimaLimpieza !== 'Nunca' ? new Date(ultimaLimpieza).toLocaleDateString('es-PE') : 'Nunca';
    
    // Muestra la fecha de la próxima descarga
    calcularProximaDescarga();
}

function calcularProximaDescarga() {
    const proximaDescargaElement = document.getElementById('proxima-descarga-automatica');
    
    const lastDownloadStr = localStorage.getItem('ultimaDescargaAutomatica');
    const now = new Date();
    
    let lastDownload = lastDownloadStr ? new Date(lastDownloadStr) : null;
    
    if (lastDownload && lastDownload.toDateString() === now.toDateString()) {
        const tomorrow = new Date(now);
        tomorrow.setDate(now.getDate() + 1);
        tomorrow.setHours(18, 0, 0, 0); 
        proximaDescargaElement.textContent = tomorrow.toLocaleDateString('es-PE') + ' a las 18:00';
        return;
    }
    
    const today6pm = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0);
    
    if (now.getTime() < today6pm.getTime()) {
        proximaDescargaElement.textContent = 'Hoy a las 18:00';
    } else {
        const tomorrow = new Date(now);
        tomorrow.setDate(now.getDate() + 1);
        tomorrow.setHours(18, 0, 0, 0); 
        proximaDescargaElement.textContent = tomorrow.toLocaleDateString('es-PE') + ' a las 18:00';
    }
}

function verificarDescargaAutomatica() {
    const now = new Date();
    const lastDownloadStr = localStorage.getItem('ultimaDescargaAutomatica');
    const lastDownload = lastDownloadStr ? new Date(lastDownloadStr) : new Date(0); 

    const today6pm = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0);

    if (now.getTime() >= today6pm.getTime() && lastDownload.toDateString() !== now.toDateString()) {
        generarReporteCompleto(); 
        
        ultimaDescargaAutomatica = now.toISOString();
        localStorage.setItem('ultimaDescargaAutomatica', ultimaDescargaAutomatica);
        mostrarNotificacion('⏰ Descarga automática de reporte completo ejecutada.', 'info');
        calcularProximaDescarga();
    }
}

// --- FUNCIONES DE LIMPIEZA MANUAL (NUEVAS) ---

function limpiarVentas() {
    if (confirm('⚠️ ¿Estás seguro de que quieres LIMPIAR TODO EL HISTORIAL DE VENTAS? Esta acción es irreversible.')) {
        ventas = [];
        localStorage.setItem('ventas', JSON.stringify(ventas));
        
        // Actualizar vistas
        actualizarDashboard();
        actualizarTablaVentas();
        mostrarNotificacion('🧹 Historial de Ventas limpiado con éxito.');
    }
}

function limpiarPrestamos() {
    if (confirm('⚠️ ¿Estás seguro de que quieres LIMPIAR TODO EL HISTORIAL DE PRÉSTAMOS (incluyendo activos y devueltos)? Esta acción es irreversible.')) {
        prestamos = [];
        localStorage.setItem('prestamos', JSON.stringify(prestamos));
        
        // Actualizar vistas
        actualizarDashboard();
        actualizarListaPrestamos();
        mostrarNotificacion('🧹 Historial de Préstamos limpiado con éxito.');
    }
}

function limpiarTodo() {
    if (confirm('🚨🚨 ADVERTENCIA: ¿Estás seguro de que quieres LIMPIAR TODO (Ventas, Préstamos y configuración de limpieza)? ¡ESTA ACCIÓN ELIMINARÁ TODOS LOS DATOS!')) {
        ventas = [];
        prestamos = [];
        productos = [];
        localStorage.removeItem('ventas');
        localStorage.removeItem('prestamos');
        localStorage.removeItem('productos');
        localStorage.removeItem('fechaUltimaLimpieza');
        
        // Actualizar vistas
        actualizarDashboard();
        actualizarTablaVentas();
        actualizarListaPrestamos();
        actualizarListaProductos();
        actualizarConfiguracion(); // Resetea la fecha de limpieza
        mostrarNotificacion('🔥 ¡TODOS los datos (Ventas, Préstamos y Productos) han sido eliminados!');
    }
}

// --- FUNCIÓN DE LIMPIEZA AUTOMÁTICA DE PRÉSTAMOS ANTIGUOS ---

function ejecutarLimpiezaAutomatica() {
    const diasLimite = parseInt(document.getElementById('dias-limpieza')?.value) || 30; // 30 días por defecto
    
    if (diasLimite <= 0) return;

    const fechaLimite = new Date();
    fechaLimite.setDate(fechaLimite.getDate() - diasLimite);
    
    // Filtrar préstamos devueltos que tienen más de N días de antigüedad
    const prestamosFiltrados = prestamos.filter(p => {
        if (p.estado !== 'Devuelto') {
            return true; // Mantener todos los pendientes
        }
        
        const fechaDevolucion = new Date(p.fechaDevolucion);
        
        // Si el préstamo devuelto es posterior a la fecha límite, se mantiene
        return fechaDevolucion.getTime() > fechaLimite.getTime();
    });
    
    const eliminadosCount = prestamos.length - prestamosFiltrados.length;
    
    if (eliminadosCount > 0) {
        prestamos = prestamosFiltrados;
        localStorage.setItem('prestamos', JSON.stringify(prestamos));
        // Solo mostramos notificación si la limpieza fue manual o al inicio, no en el intervalo
    }
    
    localStorage.setItem('fechaUltimaLimpieza', new Date().toISOString());
    actualizarConfiguracion();
    actualizarDashboard();
    actualizarListaPrestamos();
}

function limpiarDatosViejos() {
    if (confirm('⚠️ ¿Estás seguro de que quieres limpiar los préstamos devueltos más antiguos? Esto es irreversible.')) {
        ejecutarLimpiezaAutomatica();
        mostrarNotificacion('🧹 Limpieza de préstamos devueltos antiguos completada.');
    }
}

// ----------------------------------------------------
// --- FUNCIONES DE NOTIFICACIONES ---
// ----------------------------------------------------

function mostrarNotificacion(mensaje, tipo = 'success') {
    const notificacion = document.getElementById('notificacion');
    const texto = document.getElementById('notificacion-texto');
    
    texto.textContent = mensaje;
    
    notificacion.className = `fixed top-4 right-4 z-50 transition-colors ${
        tipo === 'success' ? 'bg-green-500' : 
        tipo === 'error' ? 'bg-red-500' : 
        'bg-blue-500'
    } px-6 py-3 rounded-lg shadow-2xl font-semibold text-white`;
    
    notificacion.classList.remove('hidden');
    
    setTimeout(() => {
        notificacion.classList.add('hidden');
    }, 3000);
}