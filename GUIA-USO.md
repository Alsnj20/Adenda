# Guía de uso de Adenda

## 1. Levantar el entorno

Desde la raíz del repositorio:

```bash
cd apps
docker compose up -d --build
docker compose ps
```

Usa siempre `http://localhost:5173` durante la demo; los enlaces de invitación y las cookies usan ese host.

- App: <http://localhost:5173>
- Mailpit (códigos e invitaciones): <http://localhost:8025>
- Salud de la API: <http://localhost:3001/api/health>
- PostgreSQL: puerto `5439` (base y usuario locales: `adenda`)

Para detener los contenedores, desde `apps/` ejecuta `docker compose down`. No uses `down -v`: borra la base local.

## 2. Entrar y aprobar una empresa

1. En `/auth`, escribe el correo y pulsa **Enviar código**.
2. Abre Mailpit, copia el código de seis dígitos y vuelve a Adenda.
3. Una cuenta nueva pulsa **Solicitar cuenta de empresa**.
4. Cierra sesión y entra como `admin@adenda.test`; en **Solicitudes de empresa**, pulsa **Aprobar**.
5. Cierra sesión, vuelve a entrar con el correo de la empresa y crea un proyecto desde **Mis proyectos**.

## 3. Crear y ejecutar un proyecto

1. En la sala del proyecto, invita al cliente y al proveedor con sus correos.
2. Cada persona abre su invitación desde Mailpit e inicia sesión con el mismo correo invitado.
3. Para firmar en Stellar, conecta Varial u otra wallet compatible, selecciona **Testnet** y vincúlala al proyecto. No compartas la frase semilla ni claves privadas.
4. La empresa propone el alcance y los entregables; el cliente pulsa **Aprobar alcance**.
5. La empresa pulsa **Activar en Stellar**. El cliente deposita fondos en Bell.
6. El proveedor envía cada entrega con su evidencia; el cliente la aprueba o abre una disputa.
7. La empresa pulsa **Pagar entregables aprobados**. Repite entrega, aprobación y pago hasta completar el proyecto.
8. Cuando Bell indique que se puede cerrar, la wallet operadora firma **Firmar cierre del proyecto**.

Las acciones en Stellar requieren una wallet Testnet vinculada y fondos Testnet para cubrir las operaciones. Bell empieza a indexar desde el ledger actual; `BELL_START_LEDGER` solo se usa para reproducir historial.

## 4. Comprobaciones rápidas

```bash
docker compose ps
docker compose logs -f api bell-relayer
```

La API debe aparecer saludable y el relayer debe indicar que indexa en Testnet. Para probar permisos, entra a una sala con un correo que no fue invitado: debe mostrar **No tienes acceso a este proyecto**.
