# Firmador HTTP Wrapper (para Easypanel)

Este proyecto envuelve tu firmador Java (XAdES-BES) y lo expone vía HTTP (`POST /sign`) para que **n8n u otras apps** puedan firmar XML en contenedor.

## Requisitos previos
- Tu carpeta `dist/` del firmador **(copiarla junto a este Dockerfile)**. Debe contener:
  - `QuijoteLuiFirmador.jar` (o el nombre que tengas)
  - `lib/` con las dependencias
- Un certificado `.p12` y su contraseña.

## Cómo preparar el repo (local)
1. Copia tu **carpeta `dist/`** del firmador al **mismo nivel** que el `Dockerfile`.
2. (Opcional) Prueba local con Docker:
   ```bash
   docker build -t firmador-http .
   docker run -p 8080:8080 -e P12_PASSWORD=MiSecreta firmador-http
   curl http://localhost:8080/health
   ```

## Parámetros configurables (ENV)
- `P12_PASSWORD`: contraseña del `.p12` (puedes omitirla en el body si la defines aquí).
- `DEFAULT_P12_PATH`: ruta del `.p12` montado por volumen (default: `/certs/cert.p12`).
- `SIGN_CMD`: comando base (default: `java -jar /app/dist/QuijoteLuiFirmador.jar`).
- `SIGN_ARGS`: cómo se pasan los argumentos al firmador (default: `"{xmlIn} {p12} {password} {xmlOut}"`).  
  Placeholders disponibles: `{xmlIn}`, `{xmlOut}`, `{p12}`, `{password}`.

> **Ejemplos de `SIGN_ARGS` según tu firmador**  
> - Si tu jar espera: `java -jar ... <xmlIn> <p12> <pwd> <xmlOut>` → deja el default.  
> - Si espera: `java -jar ... <xmlIn> <p12> <pwd>` y **reescribe el archivo** → usa `"{xmlIn} {p12} {password}"`.  
> - Si necesita flags: `--in={xmlIn} --p12={p12} --pass={password} --out={xmlOut}`.

## Endpoint
### `POST /sign`
Body (JSON):
```json
{
  "xmlBase64": "PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0i...",
  "password": "MiSecreta",
  "p12Base64": "Opcional: base64 del .p12 si no usas volumen",
  "fileName": "opcional.xml"
}
```
Respuesta:
```json
{ "ok": true, "xmlBase64": "..." }
```

## Despliegue en **Easypanel**
1. Sube este proyecto a un **repo Git** (sin el `.p12`). Asegúrate de colocar tu `dist/` dentro.
2. En Easypanel → **New App** → **Dockerfile** (conecta tu repo).
3. **Build & Run**: deja el Dockerfile por defecto.
4. **Environment**: agrega `P12_PASSWORD` (Secret).
5. **Storage**: crea un volumen y **móntalo en** `/certs` → sube ahí tu `cert.p12`.
6. **Port**: 8080. Healthcheck ya está incluido.
7. Deploy. Prueba con `GET /health`.

## Ejemplo con `curl`
```bash
XML_B64=$(base64 -w0 factura.xml)
curl -X POST http://TU_DOMINIO/ sign   -H "Content-Type: application/json"   -d "{\"xmlBase64\": \"$XML_B64\", \"password\": \"$P12_PASSWORD\"}"
```

## Uso desde **n8n**
- Nodo **HTTP Request**  
  - Method: `POST`  
  - URL: `https://tu-dominio/sign`  
  - Content Type: `JSON`  
  - Body: `{ "xmlBase64": {{$binary.data.data}}, "password": "{{$env.P12_PASSWORD}}"} `  
  - Response Format: `JSON`  
  Luego decodifica `items[0].json.xmlBase64` a binario si necesitas un archivo.

---

> Si tu jar no se llama `QuijoteLuiFirmador.jar` ajusta `SIGN_CMD`.  
> Si los argumentos no coinciden, cambia `SIGN_ARGS` en Easypanel sin recompilar.
