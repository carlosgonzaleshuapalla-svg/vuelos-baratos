# Poner Vuelos Baratos en línea (Fly.io)

Resultado: una dirección `https://TU-NOMBRE.fly.dev` que abre en cualquier celular o computadora, con contraseña,
y que sigue guardando el histórico aunque tu Mac esté apagada.

> **Costo y cuenta:** Fly.io pide crear cuenta y una tarjeta. La máquina chica (256 MB) más 1 GB de disco cuesta unos
> pocos dólares al mes; confirma el precio vigente en https://fly.io/docs/about/pricing/ antes de pagar.
> Usa **una sola máquina**: el disco es único y si hubiera dos, cada una guardaría un histórico distinto.

## 1. Instalar e iniciar sesión (una vez)
```bash
curl -L https://fly.io/install.sh | sh      # instala flyctl (o `brew install flyctl` si usas Homebrew)
export PATH="$HOME/.fly/bin:$PATH"             # para que el comando `fly` funcione en esta terminal
fly auth signup                              # o `fly auth login` si ya tienes cuenta
```

## 2. Crear la app y el disco
Elige un nombre único (minúsculas, números, guiones) y edita la primera línea `app = ...` de `fly.toml` con ese mismo nombre.
```bash
cd ~/VuelosBaratos
fly apps create TU-NOMBRE
fly volumes create datos --region scl --size 1
```

## 3. Contraseña y token (como secretos; no quedan en la imagen)
Elige una contraseña larga. El token se lee de tu archivo sin mostrarlo en pantalla.
```bash
fly secrets set APP_PASSWORD='ELIGE-UNA-CONTRASEÑA-LARGA' TRAVELPAYOUTS_TOKEN="$(tr -d '[:space:]' < data/token.txt)" --stage
```

## 4. Publicar
```bash
fly deploy --ha=false
fly scale count 1
```

## 5. Llevar tu histórico actual (para no empezar de cero)
```bash
fly ssh sftp shell
# dentro, escribe:
put data/historial.json /data/historial.json
put data/estado.json /data/estado.json
exit
fly apps restart TU-NOMBRE
```

## 6. Abrir
`https://TU-NOMBRE.fly.dev` → el navegador pide usuario y contraseña: el usuario puede ser cualquier cosa; la contraseña es la del paso 3.
Guárdala en el llavero del navegador de cada dispositivo.

## 7. Apagar la copia de tu Mac
Para que no haya dos servidores guardando históricos distintos:
```bash
~/VuelosBaratos/quitar-arranque.sh
```
(Si algún día vuelves a la Mac: `~/VuelosBaratos/instalar-arranque.sh`.)

## Mantenimiento
- **Actualizar la web:** `cd ~/VuelosBaratos && fly deploy --ha=false`
- **Respaldo del histórico:** `fly ssh sftp shell` → `get /data/historial.json historial-respaldo.json`
- **Ver errores:** `fly logs`
- **Cambiar contraseña:** `fly secrets set APP_PASSWORD='nueva'`
- **Seguridad:** la contraseña protege todo (web, alertas, token). Tras 10 intentos fallidos desde una misma dirección se bloquea 10 minutos.
  Si compartes el enlace, comparten también tus alertas y ajustes: no hay cuentas por persona.
