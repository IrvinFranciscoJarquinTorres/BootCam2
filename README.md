# ReservaLab — Proyecto Final WayLearn | Solana Foundation

## Ruta elegida
**Proyecto propio** — Sistema descentralizado de gestion de reservas de laboratorios y recursos academicos sobre **Solana Devnet**.

## Identificacion
- **Nombre para el certificado:** Irvin Francisco Jarquin Torres
- **Correo utilizado en el registro:** `[REEMPLAZA_CON_TU_CORREO_DE_REGISTRO]`

## Proposito y aporte propio
**ReservaLab** reemplaza la tematica del proyecto guiado (Registro, Cliente y Venta) por un caso de uso real de administracion de laboratorios universitarios. Permite que un administrador inicialice el catalogo de su laboratorio, registre y actualice recursos fisicos (salas, estaciones, equipos), y que cualquier usuario con wallet cree, gestione y cierre reservas en cadena.

### Aporte propio y decisiones tecnicas
1. **Jerarquia de 3 cuentas PDA relacionadas:**
   - `LabRegistry`: seeds `["registry", authority]` — cuenta raiz del laboratorio que concentra contadores de recursos y reservas.
   - `Resource`: seeds `["resource", registry, resource_id]` — recurso reservable vinculado al `LabRegistry` mediante `has_one = registry`.
   - `Reservation`: seeds `["reservation", resource, requester, reservation_id]` — reserva vinculada tanto al `Resource` como al `LabRegistry` y al usuario solicitante (`requester`).
2. **Control de permisos estricto on-chain:**
   - Solo el `authority` del laboratorio puede crear, modificar o dar de baja recursos.
   - Solo el `requester` o el `authority` del laboratorio pueden cambiar el estado de una reserva o cerrar su cuenta.
3. **Doble cierre condicionado por reglas de negocio (con reembolso de rent):**
   - `close_reservation`: devuelve la renta en SOL al `requester`, **unicamente** si la reserva ya no esta en estado `Active` (debe haber sido marcada como `Completed` o `Cancelled`).
   - `close_resource`: devuelve la renta en SOL al `authority`, **unicamente** si `active_reservations == 0`, evitando dejar reservas activas huerfanas.
4. **Coherencia de cliente e IDL:**
   - El IDL (`idl/lab_reserve.json` y `app/src/idl/lab_reserve.json`) corresponde exactamente a las instrucciones, cuentas, discriminadores y errores del programa Anchor `0.30.1`.
   - El cliente tipado (`client/labReserveClient.ts`) encapsula la derivacion de PDAs y las 7 instrucciones del programa.

## Despliegue en Devnet
- **Red:** Solana Devnet
- **Program ID:** `[PEGA_AQUI_TU_PROGRAM_ID_DE_DEVNET]`
- **Solana Explorer:** `https://explorer.solana.com/address/[PEGA_AQUI_TU_PROGRAM_ID_DE_DEVNET]?cluster=devnet`



## Estructura del repositorio
```text
solana-lab-reserve/
├── Anchor.toml
├── Cargo.toml
├── package.json
├── tsconfig.json
├── programs/
│   └── lab_reserve/
│       ├── Cargo.toml
│       └── src/lib.rs
├── idl/
│   └── lab_reserve.json
├── client/
│   ├── pda.ts
│   ├── labReserveClient.ts
│   └── demo.ts
├── tests/
│   └── lab_reserve.ts
├── app/
│   ├── .env.example
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx
│       ├── components/WalletContextProvider.tsx
│       ├── idl/lab_reserve.json
│       └── lib/
│           ├── anchorClient.ts
│           └── pda.ts
└── docs/
    └── evidencias/
```

## Configuracion y pasos de ejecucion

### Requisitos previos
- Node.js 20+
- Wallet en navegador (Phantom o Solflare) configurada en **Devnet** con SOL de prueba (`https://faucet.solana.com`)
- Anchor CLI `0.30.1` + Solana CLI + Rust (o bien **Solana Playground** en `https://beta.solpg.io`)

### 1. Compilar y desplegar el programa en Devnet
Con Anchor CLI:
```bash
solana config set --url devnet
solana airdrop 2
anchor keys sync
anchor build
anchor deploy --provider.cluster devnet
```
Copia el archivo generado `target/idl/lab_reserve.json` hacia `idl/lab_reserve.json` y `app/src/idl/lab_reserve.json`.

### 2. Ejecutar pruebas automatizadas
```bash
npm install
anchor test
```

### 3. Ejecutar el cliente TypeScript contra Devnet
```bash
npm run demo
```

### 4. Ejecutar el Frontend con Wallet
```bash
cd app
cp .env.example .env
npm install
npm run dev
```
Edita `app/.env` para colocar tu `VITE_PROGRAM_ID` real de Devnet y abre `http://localhost:5173`.

## Correspondencia con Pruebas y Evidencias

| Caso requerido | Operacion en ReservaLab | Cuenta / PDA involucrada | Resultado esperado |
| --- | --- | --- | --- |
| Creacion de cuentas relacionadas | `initialize_registry`, `create_resource`, `create_reservation` | `LabRegistry`, `Resource`, `Reservation` | Se crean las 3 PDAs enlazadas y se incrementan los contadores |
| Lectura de cuentas | `fetchRegistry`, `fetchAllResources`, `fetchAllReservations` y UI React | `LabRegistry`, `Resource`, `Reservation` | Se muestran estados, capacidades y reservas desde Devnet |
| Modificacion de cuentas | `update_resource`, `update_reservation_status` | `Resource`, `Reservation` | Cambia disponibilidad/capacidad y actualiza estado a `Completed` o `Cancelled` |
| Validacion de permisos | Intento de `update_resource` o `update_reservation_status` por tercero | `Resource`, `Reservation` | Falla con error `UnauthorizedAccess` (6003) |
| Cierre condicionado (bloqueo) | `close_reservation` en estado `Active` / `close_resource` con reservas activas | `Reservation`, `Resource` | Falla con `ReservationStillActive` (6009) o `ResourceHasActiveReservations` (6010) |
| Cierre condicionado (exito) | `close_reservation` tras completar/cancelar y `close_resource` con 0 activas | `Reservation`, `Resource` | Se cierran las cuentas y se devuelve la renta en SOL al propietario |

## Evidencias en Devnet
Coloca tus capturas de pantalla en `docs/evidencias/` y agrega aqui tus enlaces verificables de Solana Explorer:

- **Transaccion `initialize_registry`:** `https://explorer.solana.com/tx/[FIRMA_TX_1]?cluster=devnet`
- **Transaccion `create_resource`:** `https://explorer.solana.com/tx/[FIRMA_TX_2]?cluster=devnet`
- **Transaccion `create_reservation`:** `https://explorer.solana.com/tx/[FIRMA_TX_3]?cluster=devnet`
- **Transaccion `update_reservation_status`:** `https://explorer.solana.com/tx/[FIRMA_TX_4]?cluster=devnet`
- **Transaccion `close_reservation` / `close_resource`:** `https://explorer.solana.com/tx/[FIRMA_TX_5]?cluster=devnet`
