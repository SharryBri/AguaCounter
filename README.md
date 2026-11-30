# Título del Proyecto y Descripción General

## Agua KT — Control de ventas

Aplicación web para que un negocio de agua purificada registre compras y métodos de pago, administre precios, controle gastos y deudas, y calcule balances diarios o semanales. Centraliza estas tareas en una interfaz sencilla, evitando llevar el control de cada operación manualmente.

Los registros y precios se guardan principalmente en una base de datos SQLite administrada por el servidor local incluido en el proyecto. `localStorage` se conserva como copia de respaldo y permite recuperar o migrar automáticamente los datos existentes.

# Tecnologías y Librerías Utilizadas

- **HTML5:** estructura semántica y formularios de la aplicación.
- **CSS3:** presentación visual y adaptación a pantallas pequeñas.
- **JavaScript nativo (ES6+):** lógica de ventas, validaciones, persistencia local y cálculos de cierre.
- **JSON:** serialización del estado para guardarlo y recuperarlo desde `localStorage`; el proyecto no requiere archivos JSON de datos.
- **`Intl.NumberFormat`:** formato de importes según la configuración regional `es-VE`.
- **Python 3.12:** ejecuta el servidor HTTP y la API sin frameworks ni librerías externas.
- **SQLite:** base de datos local integrada en Python para almacenar ventas, gastos, productos y precios.

No se utilizan frameworks ni dependencias de terceros.

# Recursos gratuitos

- **Python 3.12:** https://www.python.org/downloads/
- **SQLite:** base de datos incluida con Python. Documentación: https://sqlite.org/docs.html
- **DB Browser for SQLite:** https://sqlitebrowser.org/dl/
- **PythonAnywhere:** https://www.pythonanywhere.com/ (alojamiento gratuito limitado para Python y archivos persistentes)
- **Render:** https://render.com/ (web service gratuito, con posible suspensión por inactividad)
- **GitHub Pages:** https://pages.github.com/ (solo útil para la parte HTML/CSS/JS; no ejecuta `server.py` ni SQLite)
- **Supabase:** https://supabase.com/ (PostgreSQL gratuito si en el futuro se necesita migrar desde SQLite)
- **DBeaver Community:** https://dbeaver.io/download/ (consulta y administración visual de bases de datos)

Para mantener usuarios y permisos en una publicación pública, el siguiente recurso recomendado es una autenticación con cuentas; por ejemplo, Auth0 tiene un plan gratuito limitado: https://auth0.com/pricing

# Estructura del Repositorio

| Archivo o carpeta | Propósito |
| --- | --- |
| `aguacounter.html` | Página principal, estructura de los paneles, formularios y ventanas modales. |
| `aguacounter.css` | Estilos, componentes visuales y reglas de diseño adaptable. |
| `aguacounter.js` | Lógica de la aplicación, validación de datos, cálculos, eventos y almacenamiento local. |
| `server.py` | Servidor HTTP gratuito y API que administra la base SQLite. |
| `agua_kt.db` | Base de datos SQLite creada automáticamente al iniciar el servidor. |
| `data.json` | Plantilla inicial de precios y datos vacíos. Solo se carga si SQLite está completamente vacío. |
| `.vscode/launch.json` | Configuración opcional de VS Code para abrir la aplicación en Chrome desde un servidor local en el puerto `8080`. |
| `README.md` | Documentación del proyecto e instrucciones de uso. |

El panel muestra el agua disponible, iniciando en **8.000 L**. Cada botellón vendido descuenta su capacidad más **0,5 L**; las compras de envases vacíos no descuentan agua. El saldo se calcula desde las compras registradas, por lo que también se actualiza al editar o eliminar una compra.

# Instrucciones de Instalación y Configuración

## Ejecución local

1. Instala Python 3.12 o una versión posterior compatible.
2. Copia o descarga el proyecto y conserva todos los archivos juntos en la misma carpeta.
3. Abre una terminal en la carpeta del proyecto.
4. Inicia el servidor:

   ```powershell
   python server.py
   ```

5. Visita `http://localhost:8080/`.
6. Para detener el servidor, vuelve a la terminal y presiona `Ctrl+C`.

En el primer inicio, `server.py` crea automáticamente `agua_kt.db`. Si el navegador contiene datos antiguos en `localStorage`, la aplicación los detecta y los copia una sola vez a SQLite al cargar la página.

## Utilidad de `data.json`

`data.json` contiene los precios iniciales y listas vacías para compras y gastos. Cuando `agua_kt.db` se crea por primera vez y no tiene ventas, gastos ni precios, `server.py` carga automáticamente este archivo como plantilla inicial.

Puede editarse como configuración cuando no existan datos en SQLite. No reemplaza registros existentes: al iniciar el servidor, `data.json` solo se usa si las tres tablas principales están vacías. Para cargar nuevamente sus valores, elimina o vacía `agua_kt.db` y reinicia el servidor.

## Publicación en un hosting estático

El proyecto no requiere compilación. Para publicarlo en un hosting estático:

1. Sube los archivos del proyecto manteniendo juntos el HTML, CSS y JavaScript.
2. Configura la carpeta raíz del proyecto como directorio publicado; no hay comando de build ni carpeta de salida.
3. Abre la ruta `aguacounter.html` en el dominio asignado por el proveedor.

La publicación sirve la interfaz, pero no crea sincronización ni respaldo remoto de los datos. El almacenamiento del navegador depende del dominio y del dispositivo desde el que se acceda.

# Guía Rápida de Uso

1. Abre la aplicación y selecciona **Registrar compra**.
2. Elige la forma de pago y la fecha; completa los campos de cliente o referencia que correspondan.
3. Ingresa cantidades. Activa **¿Con delivery?** si aplica; los precios y el total se actualizan automáticamente.
4. Selecciona **Guardar compra**. Para revisar, editar o eliminar registros, usa el panel **Registro de compras** y su selector de fecha.
5. Consulta **Agua disponible** en el resumen. Inicia en 8.000 L y descuenta el volumen de cada botellón vendido más 0,5 L.
6. En **Configuración**, ajusta los precios. Los nuevos valores se aplican a las próximas compras; las anteriores conservan sus importes registrados.
7. Agrega los gastos, indicando monto, descripción, moneda y fecha.
8. En el cierre, selecciona **Cierre diario** o **Cierre semanal** e ingresa la tasa de cambio. El cierre semanal incluye los pagos fijos del equipo; el diario no.
9. Consulta **Deudas** para marcar como cobradas las compras pendientes o administrar sus registros.
10. Usa **Exportar JSON** para descargar una copia de seguridad de las compras, gastos y precios. **Importar JSON** carga una copia y reemplaza los datos actuales, después de pedir confirmación.
