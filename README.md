# EN LA NOTA. — frontend + backend

Servidor Node (Express) con base de datos SQLite. Sirve la página y una API en `/api`.

## Configuración
Datos en Neon (Postgres), archivos en Cloudinary. Variables obligatorias: `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `ADMIN_PASSWORD`.
Opcionales: `ADMIN_USER`, `JWT_SECRET`, `PORT`. Para correrlo: `npm install` y `npm start`.

## Entrar como administrador
Usuario `admin` (o el que pongas en `ADMIN_USER`) y la clave de `ADMIN_PASSWORD`.

## Publicarlo en Render
Build: `npm install`. Start: `npm start`. Cargá las variables en Environment. No hace falta disco.

## Qué hace
Registro e inicio de sesión (contraseñas con bcrypt, sesión en cookie httpOnly), un voto por persona, propuestas de temas, foto de perfil, y panel admin para álbumes, canciones (con audio), artistas y propuestas. Los archivos subidos se validan por tipo y tamaño.

## Revistas y shows
- **Tapas:** la primera vez que arranca se crean 3 revistas en blanco. En el panel admin, pestaña **Revistas**, elegí una y editala: agregá textos (tamaño, color, tipografía, giro y dirección vertical) e imágenes, arrastralos con el mouse, sumá páginas y guardá. El público elige cuál revista ver y pasa las páginas.
- **Shows:** pestaña **Shows** del panel: artista principal, telonero, fecha, lugar, duración, info, tracklist (un tema por línea), flyer y link de entradas.

## Estructura
- `server.js`: API y base de datos.
- `public/index.html`: la página.
- `public/api.js`: conecta la página con la API.
- `public/extra.js` y `public/extra.css`: revistas (visor y editor) y shows.
