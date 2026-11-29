# Publicar gratis en GitHub (web en línea + precios que se actualizan solos)

Resultado: `https://TU-USUARIO.github.io/vuelos-baratos/` abre en cualquier celular o computadora, **sin costo ni tarjeta**.
GitHub corre un trabajo cada día a las 09:00 (hora de Lima): pide los precios a Travelpayouts, guarda el histórico en el repositorio
y vuelve a publicar la web. Tu Mac no tiene que estar encendida.

## Lo que debes saber antes
- **El sitio es público**: cualquiera con el enlace lo ve (son precios de vuelos; no hay datos personales). Es el precio de lo gratis: GitHub Pages privado es de pago.
- **No hay alertas ni avisos** en esta versión (no hay servidor). Tus ajustes (moneda, tasa) se guardan en cada navegador.
- **Tu token no se expone**: va como *secreto* de GitHub Actions y nunca aparece en el código ni en la web. Si algún día lo ves en un archivo, regenéralo en Travelpayouts (Profile → API token → Update token).
- **El repositorio debe ser público** (Pages gratis lo exige). Eso hace público también el histórico (`datos-crudos/`).
- Solo se recolectan las rutas desde Lima (y sus vueltas). Para otros orígenes, agrégalos en `rutas.json`.

## Pasos (una sola vez)
1. En https://github.com/new crea un repositorio **público** llamado `vuelos-baratos`, **vacío** (sin README ni .gitignore).
2. Sube el código. Con GitHub Desktop: *File → Add local repository…* → carpeta `~/VuelosBaratos` → *Publish repository* (desmarca «Keep this code private»).
   O con terminal (te pedirá iniciar sesión en el navegador):
   ```bash
   cd ~/VuelosBaratos
   git remote add origin https://github.com/TU-USUARIO/vuelos-baratos.git
   git push -u origin main
   ```
3. En el repositorio: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. **Settings → Secrets and variables → Actions → New repository secret**:
   nombre `TRAVELPAYOUTS_TOKEN`, valor: tu token (el contenido de `data/token.txt`).
5. Pestaña **Actions → "Actualizar precios y publicar" → Run workflow**. Tarda unos 10–20 minutos la primera vez.
6. Cuando termine en verde, abre `https://TU-USUARIO.github.io/vuelos-baratos/`.

## Después
- Se actualiza solo cada día. Para forzarlo: Actions → Run workflow.
- El histórico real crece cada día en `datos-crudos/`; las etiquetas «barato/caro» dejan de ser preliminares con el tiempo.
- Si el trabajo falla (rojo): abre el registro del trabajo. Lo más común: el token mal pegado en el secreto, o Travelpayouts sin respuesta.
- Los 60 000 minutos mensuales gratis de Actions sobran: cada ejecución usa pocos minutos.
- Si prefieres privado con contraseña, mira `DESPLIEGUE.md` (servidor de pago).
