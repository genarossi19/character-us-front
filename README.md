# CharacterUs · Frontend

Juego social del impostor en React 19, TypeScript, Vite, Tailwind, Zustand y Socket.IO. El backend vive en el repositorio vecino `../character-us-server`.

| Si trabajás en… | Consultá |
| --- | --- |
| Rutas, stores, autenticación o recuperación | [Arquitectura](docs/ARCHITECTURE.md) |
| Componentes y diseño adaptable | [Guía de interfaz](docs/UI_GUIDELINES.md) |
| Eventos, ACK y privacidad | [Contrato del servidor](https://github.com/genarossi19/character-us-server/blob/developer/frontend.md) y [tipos del cliente](src/types/game.ts) |
| Cambios de protocolo en curso | [Coordinación con el backend](FOR_BACKEND.md) |

Para cambios de integración, priorizá el código de ambos checkouts. El contrato remoto refleja lo publicado en `developer`.

## Desarrollo local

Usá Node 20.19+ o 22.12+ y el lockfile. Creá `.env.development` a partir de [`.env.example`](.env.example) y ajustá las URLs al backend local.

```sh
npm ci
npm run dev
```

- `npm run dev` lee solo `.env.development` y sirve el frontend en `http://localhost:5173`. Para trabajar en la misma computadora, usá `VITE_API_URL=http://localhost:3000/api` y `VITE_SOCKET_URL=http://localhost:3000`.
- `npm run build` lee solo `.env` y las variables del proceso. Usá [`.env.example`](.env.example) como plantilla de producción. Es el único archivo de variables versionado.
- `VITE_GOOGLE_CLIENT_ID`: ID OAuth web público. Debe coincidir con `GOOGLE_CLIENT_ID` del servidor. Habilitá el origen del frontend en Google y en el CORS del servidor. Probá el login local en `http://localhost:5173`. En una IP de la red sin HTTPS, usá el acceso por correo y contraseña.

Reiniciá Vite al cambiar variables. Para probar desde un celular, definí las URLs del backend con la IP de la red local en `.env.development` y habilitá el origen LAN en el backend. Vite publica el origen LAN para que los QR generados desde localhost funcionen en la red.

## Verificación

| Comando | Alcance |
| --- | --- |
| `npm run build` | TypeScript y bundle Vite en `dist/` |
| `npm run lint` | ESLint global. Compará con la base de la rama para identificar regresiones. |
| `npx tsc -p tsconfig.app.json --noEmit --incremental false` | Tipos de la aplicación |
| `node --test tests/*.test.mjs` | Regresiones con dependencias simuladas |

`/test` es un diagnóstico manual incluido en el build. Para verificar la integración, usá dos pestañas y el backend real. Probá crear, unirse, confirmar preparación, jugar, recuperar la sala al recargar y volver al mismo lobby. Probá Google con un origen autorizado y una cuenta real si el cambio afecta el acceso.

## Versiones

En `developer` con el árbol limpio, ejecutá `npm version patch`, `npm version minor` o `npm version major`. npm actualiza ambos archivos de paquete y crea el commit `release: vX.Y.Z` y el tag `vX.Y.Z`. El build toma la versión de `package.json` para la etiqueta `application-version` del HTML.

Usá el mismo incremento en ambos repositorios, verificá los builds y publicá `developer` y el tag. Promové a `main` cuando corresponda desplegar.

## Render

El frontend se sirve como Static Site. [Producción](https://characterus-front.onrender.com/) · [Configuración del Blueprint](render.yaml).

En v1.0.1 se actualizó Tailwind para retirar `tar` de su cadena de compilación y se fijó `cross-spawn` en una versión corregida para ESLint. El build mantiene el comando del Blueprint.

- Build `npm ci --include=dev && npm run build` y publicación de `dist`. En **Environment**, cargá las variables de `.env.example`, incluidas las URLs HTTPS y el ID público de Google. Las variables de Render tienen prioridad sobre `.env` y se incorporan al bundle durante el build.
- Configurá el rewrite `/*` → `/index.html` para abrir y recargar rutas de BrowserRouter. Un servicio creado manualmente requiere agregar la regla en **Redirects/Rewrites**. El Blueprint ya la declara.
- Las invitaciones y los QR usan `/join/:roomId` con el UUID de la sala. El código de seis dígitos se ingresa en `/join`. Después de desplegar ambos servicios, verificá la apertura directa de `/login` y de una invitación válida.
