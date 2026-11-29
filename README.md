# Vuelos Baratos

Web local que muestra precios de vuelos desde Lima / interior del Perú / Sudamérica, los compara con el
histórico de la misma ruta y avisa (celular + navegador) cuando una fecha está barata.

## Usar
```bash
node servidor.mjs        # abre http://localhost:4780
```
- **Explorar**: destinos ordenados por qué tan barato está cada uno frente a *su propio* histórico.
- **Ruta**: calendario de 11 meses con colores (chollo/barato/normal/caro), mejor ida y vuelta por noches de estadía,
  estacionalidad por mes y mejor día de la semana. Enlace a Google Flights para reservar.
- **Alertas**: ruta + rango de fechas + nivel (chollo / barato) + tope de precio. El servidor revisa cada 4–24 h aunque cierres la pestaña.
- **Ajustes**: tema de ntfy (aviso gratis al celular), soles/dólares, tipo de cambio.

## Datos: lo que es real y lo que no
- **Sin token = MODO DEMO**: precios simulados por un modelo (distancia, temporada, feriados peruanos, día de semana, anticipación). No son tarifas reales.
- **Histórico**: siempre ESTIMADO por el mismo modelo. No existe una fuente gratuita de históricos reales de tarifas.
- **Precios reales**: `TRAVELPAYOUTS_TOKEN=xxxx node servidor.mjs` (API de datos de Aviasales, caché de búsquedas recientes).
  Código escrito según la documentación pública, **no probado con un token real**. Si no devuelve datos, la ruta queda sin precios en vez de inventarlos.
- Los avisos de la alerta se calculan solo sobre la fecha de ida (aunque la vista Ruta muestre ida y vuelta).

## Compañías, ida y vuelta real y directos
- **Una oferta por fecha:** la API de Aviasales guarda solo la más barata de cada fecha (comprobado en LIM-CUZ, LIM-BOG, LIM-SCL). Por eso la web **no** puede mostrar varias compañías el mismo día lado a lado. Muestra «qué compañía tiene el mejor precio visto» (en cuántas fechas) y deja los botones a Aviasales, Google Flights, Skyscanner, Kayak y SKY para comparar el día exacto.
- **Ida y vuelta reales:** vienen del caché (solo combinaciones que alguien buscó, con su número de noches). Si no hay, se muestra la suma estimada con −8 %.
- **Solo directos:** filtra fechas y ida y vuelta. El veredicto «barato/caro» se sigue calculando contra todos los vuelos.

## Consejo de compra, evolución, presupuesto y feriados
- **Consejo (comprar / vigilar / esperar / cambiar de fecha):** regla orientativa según el veredicto contra el histórico y los días que faltan. No es una predicción; la confianza es «baja» hasta tener histórico real suficiente.
- **Evolución de una fecha:** gráfico del precio de esa salida en las fotos diarias guardadas (necesita 2 o más días).
- **Explorar:** presupuesto máximo y «Feriados y fines de semana largos» (calendario habitual; los puentes los decreta el Gobierno, verifícalos).
- **Enlaces a aerolíneas:** SKY verificado. LATAM usa su formato oficial pero no pude confirmar resultados desde mi navegador. JetSMART verificado (ida y ida y vuelta; los pasajeros se ajustan en su web). Avianca, Copa y otras van a su portada (su reserva no expone enlace de búsqueda). Selector de pasajeros: multiplica el total y pasa el número a Aviasales, SKY y LATAM.

## Pruebas
```bash
node --test pruebas/motor.test.mjs
```
Archivos: `public/motor.js` (modelo + detección, compartido por web y servidor), `servidor.mjs`, `data/estado.json` (alertas y ajustes; se crea solo).

## Diseño
Basado en `DESIGN.md` (estilo Fly.io): lienzo lavanda `#f1f2f9`, títulos serif, botones píldora violeta `#7c3aed`, bordes `#e7e6f4`, pie `#191034`. Fuentes desde Google Fonts: Fricolage Grotesque (cuerpo) y Source Serif 4 como sustituto de Mackinac (que es de pago); sin internet cae a fuentes del sistema. Los colores de veredicto salen de la misma paleta (chollo = violeta, barato = violeta suave, normal = lavanda, caro = rosa). La hoja anterior quedó en `/tmp/estilo-anterior.css` por si quieres volver.

## Poner en línea
- **Gratis (GitHub Pages + Actions, público, sin alertas):** `PUBLICAR.md`. Archivos: `recolectar.mjs`, `rutas.json`, `.github/workflows/actualizar.yml`, `public/estatico.js`.
- **Servidor con contraseña (de pago, con alertas):** `DESPLIEGUE.md` (Fly.io).
