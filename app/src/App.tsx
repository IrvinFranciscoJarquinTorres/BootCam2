import { FormEvent, useCallback, useEffect, useState } from "react";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import BN from "bn.js";
import { getAnchorProgram, getConfiguredProgramId } from "./lib/anchorClient";
import { deriveRegistryPda, deriveReservationPda, deriveResourcePda } from "./lib/pda";

interface RegistryAccountData {
  publicKey: PublicKey;
  authority: PublicKey;
  labName: string;
  totalResources: number;
  totalReservations: number;
}

interface ResourceItem {
  publicKey: PublicKey;
  registry: PublicKey;
  authority: PublicKey;
  resourceId: number;
  name: string;
  location: string;
  capacity: number;
  isAvailable: boolean;
  activeReservations: number;
}

interface ReservationItem {
  publicKey: PublicKey;
  registry: PublicKey;
  resource: PublicKey;
  requester: PublicKey;
  reservationId: number;
  timeSlot: string;
  purpose: string;
  status: "Active" | "Completed" | "Cancelled";
  createdAt: number;
}

interface TxLog {
  action: string;
  signature: string;
  timestamp: string;
}

function parseStatus(statusObj: Record<string, unknown>): "Active" | "Completed" | "Cancelled" {
  if ("completed" in statusObj) return "Completed";
  if ("cancelled" in statusObj) return "Cancelled";
  return "Active";
}

function shorten(pubkey: string): string {
  return `${pubkey.slice(0, 4)}...${pubkey.slice(-4)}`;
}

export default function App() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const programId = getConfiguredProgramId();

  const [registry, setRegistry] = useState<RegistryAccountData | null>(null);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [txLogs, setTxLogs] = useState<TxLog[]>([]);

  const [labName, setLabName] = useState("Laboratorio de Ingenieria en Sistemas");
  const [resId, setResId] = useState("1");
  const [resName, setResName] = useState("Estacion Redes 01");
  const [resLocation, setResLocation] = useState("Edificio B - Aula 102");
  const [resCapacity, setResCapacity] = useState("20");

  const [selectedResourceKey, setSelectedResourceKey] = useState("");
  const [reservationId, setReservationId] = useState("1");
  const [timeSlot, setTimeSlot] = useState("2026-12-10 10:00-12:00");
  const [purpose, setPurpose] = useState("Practica de desarrollo en Solana");

  const addLog = (action: string, signature: string) => {
    setTxLogs((prev) => [
      { action, signature, timestamp: new Date().toLocaleTimeString() },
      ...prev,
    ]);
  };

  const refreshData = useCallback(async () => {
    if (!wallet) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const program = getAnchorProgram(connection, wallet);
      const registryPda = deriveRegistryPda(wallet.publicKey, program.programId);

      try {
        const reg = await (program.account as any).labRegistry.fetch(registryPda);
        setRegistry({
          publicKey: registryPda,
          authority: reg.authority,
          labName: reg.labName,
          totalResources: reg.totalResources.toNumber(),
          totalReservations: reg.totalReservations.toNumber(),
        });
      } catch {
        setRegistry(null);
      }

      const rawResources = await (program.account as any).resource.all();
      const parsedResources: ResourceItem[] = rawResources.map((r: any) => ({
        publicKey: r.publicKey,
        registry: r.account.registry,
        authority: r.account.authority,
        resourceId: r.account.resourceId.toNumber(),
        name: r.account.name,
        location: r.account.location,
        capacity: r.account.capacity,
        isAvailable: r.account.isAvailable,
        activeReservations: r.account.activeReservations.toNumber(),
      }));
      setResources(parsedResources);
      if (parsedResources.length > 0 && !selectedResourceKey) {
        setSelectedResourceKey(parsedResources[0].publicKey.toBase58());
      }

      const rawReservations = await (program.account as any).reservation.all();
      const parsedReservations: ReservationItem[] = rawReservations.map((b: any) => ({
        publicKey: b.publicKey,
        registry: b.account.registry,
        resource: b.account.resource,
        requester: b.account.requester,
        reservationId: b.account.reservationId.toNumber(),
        timeSlot: b.account.timeSlot,
        purpose: b.account.purpose,
        status: parseStatus(b.account.status),
        createdAt: b.account.createdAt.toNumber(),
      }));
      setReservations(parsedReservations);
    } catch (err: any) {
      setErrorMsg(err?.message || "Error al consultar cuentas en Devnet.");
    } finally {
      setLoading(false);
    }
  }, [connection, wallet, selectedResourceKey]);

  useEffect(() => {
    if (wallet) {
      refreshData();
    } else {
      setRegistry(null);
      setResources([]);
      setReservations([]);
    }
  }, [wallet, refreshData]);

  const handleInitRegistry = async (e: FormEvent) => {
    e.preventDefault();
    if (!wallet) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const program = getAnchorProgram(connection, wallet);
      const registryPda = deriveRegistryPda(wallet.publicKey, program.programId);
      const sig = await program.methods
        .initializeRegistry(labName)
        .accountsPartial({
          registry: registryPda,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
      addLog("initializeRegistry", sig);
      await refreshData();
    } catch (err: any) {
      setErrorMsg(err?.message || "No se pudo inicializar el registro.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateResource = async (e: FormEvent) => {
    e.preventDefault();
    if (!wallet || !registry) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const program = getAnchorProgram(connection, wallet);
      const numericId = Number(resId);
      const resourcePda = deriveResourcePda(registry.publicKey, numericId, program.programId);
      const sig = await program.methods
        .createResource(new BN(numericId), resName, resLocation, Number(resCapacity))
        .accountsPartial({
          registry: registry.publicKey,
          resource: resourcePda,
          authority: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
      addLog(`createResource #${numericId}`, sig);
      setResId(String(numericId + 1));
      await refreshData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Error al crear recurso.");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAvailability = async (item: ResourceItem) => {
    if (!wallet) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const program = getAnchorProgram(connection, wallet);
      const sig = await program.methods
        .updateResource(item.name, item.location, item.capacity, !item.isAvailable)
        .accountsPartial({
          registry: item.registry,
          resource: item.publicKey,
          authority: wallet.publicKey,
        })
        .rpc();
      addLog(`updateResource #${item.resourceId}`, sig);
      await refreshData();
    } catch (err: any) {
      setErrorMsg(err?.message || "No se pudo actualizar el recurso.");
    } finally {
      setLoading(false);
    }
  };

  const handleCloseResource = async (item: ResourceItem) => {
    if (!wallet) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const program = getAnchorProgram(connection, wallet);
      const sig = await program.methods
        .closeResource()
        .accountsPartial({
          registry: item.registry,
          resource: item.publicKey,
          authority: wallet.publicKey,
        })
        .rpc();
      addLog(`closeResource #${item.resourceId}`, sig);
      await refreshData();
    } catch (err: any) {
      setErrorMsg(err?.message || "No se pudo cerrar el recurso.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateReservation = async (e: FormEvent) => {
    e.preventDefault();
    if (!wallet || !selectedResourceKey) return;
    const targetResource = resources.find(
      (r) => r.publicKey.toBase58() === selectedResourceKey
    );
    if (!targetResource) return;

    setErrorMsg(null);
    setLoading(true);
    try {
      const program = getAnchorProgram(connection, wallet);
      const numericId = Number(reservationId);
      const reservationPda = deriveReservationPda(
        targetResource.publicKey,
        wallet.publicKey,
        numericId,
        program.programId
      );
      const sig = await program.methods
        .createReservation(new BN(numericId), timeSlot, purpose)
        .accountsPartial({
          registry: targetResource.registry,
          resource: targetResource.publicKey,
          reservation: reservationPda,
          requester: wallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
      addLog(`createReservation #${numericId}`, sig);
      setReservationId(String(numericId + 1));
      await refreshData();
    } catch (err: any) {
      setErrorMsg(err?.message || "No se pudo crear la reserva.");
    } finally {
      setLoading(false);
    }
  };

  const handleChangeReservationStatus = async (
    item: ReservationItem,
    nextStatus: "completed" | "cancelled"
  ) => {
    if (!wallet) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const program = getAnchorProgram(connection, wallet);
      const variant = nextStatus === "completed" ? { completed: {} } : { cancelled: {} };
      const sig = await program.methods
        .updateReservationStatus(variant)
        .accountsPartial({
          registry: item.registry,
          resource: item.resource,
          reservation: item.publicKey,
          signer: wallet.publicKey,
        })
        .rpc();
      addLog(`updateReservationStatus (${nextStatus})`, sig);
      await refreshData();
    } catch (err: any) {
      setErrorMsg(err?.message || "No se pudo actualizar el estado de la reserva.");
    } finally {
      setLoading(false);
    }
  };

  const handleCloseReservation = async (item: ReservationItem) => {
    if (!wallet) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const program = getAnchorProgram(connection, wallet);
      const sig = await program.methods
        .closeReservation()
        .accountsPartial({
          registry: item.registry,
          resource: item.resource,
          reservation: item.publicKey,
          requester: item.requester,
          signer: wallet.publicKey,
        })
        .rpc();
      addLog(`closeReservation #${item.reservationId}`, sig);
      await refreshData();
    } catch (err: any) {
      setErrorMsg(err?.message || "No se pudo cerrar la reserva.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container">
      <header className="header">
        <div>
          <h1>ReservaLab</h1>
          <p className="subtitle">
            Gestion de reservas de laboratorios en Solana Devnet
          </p>
          <a
            className="program-badge"
            href={`https://explorer.solana.com/address/${programId.toBase58()}?cluster=devnet`}
            target="_blank"
            rel="noreferrer"
          >
            Program ID: {shorten(programId.toBase58())}
          </a>
        </div>
        <div className="header-actions">
          {wallet && (
            <button className="btn-secondary" onClick={refreshData} disabled={loading}>
              Actualizar
            </button>
          )}
          <WalletMultiButton />
        </div>
      </header>

      {errorMsg && <div className="alert-error">{errorMsg}</div>}

      {!wallet ? (
        <section className="card empty-state">
          <h2>Conecta tu wallet en Devnet</h2>
          <p>
            Usa Phantom o Solflare configurada en red Devnet para crear tu registro,
            administrar recursos y gestionar reservas con PDAs.
          </p>
        </section>
      ) : (
        <main className="grid">
          <section className="card">
            <h2>1. Registro del Laboratorio (PDA)</h2>
            {registry ? (
              <div className="stats-box">
                <p><strong>Nombre:</strong> {registry.labName}</p>
                <p><strong>PDA:</strong> <code>{registry.publicKey.toBase58()}</code></p>
                <p><strong>Recursos activos:</strong> {registry.totalResources}</p>
                <p><strong>Reservas acumuladas:</strong> {registry.totalReservations}</p>
              </div>
            ) : (
              <form className="form" onSubmit={handleInitRegistry}>
                <label>
                  Nombre del laboratorio
                  <input
                    value={labName}
                    onChange={(e) => setLabName(e.target.value)}
                    maxLength={64}
                    required
                  />
                </label>
                <button className="btn-primary" type="submit" disabled={loading}>
                  Inicializar Registro
                </button>
              </form>
            )}
          </section>

          <section className="card">
            <h2>2. Registrar Recurso</h2>
            <form className="form" onSubmit={handleCreateResource}>
              <label>
                ID numerico del recurso
                <input
                  type="number"
                  min={1}
                  value={resId}
                  onChange={(e) => setResId(e.target.value)}
                  required
                />
              </label>
              <label>
                Nombre del recurso
                <input
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  maxLength={64}
                  required
                />
              </label>
              <label>
                Ubicacion
                <input
                  value={resLocation}
                  onChange={(e) => setResLocation(e.target.value)}
                  maxLength={64}
                  required
                />
              </label>
              <label>
                Capacidad
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={resCapacity}
                  onChange={(e) => setResCapacity(e.target.value)}
                  required
                />
              </label>
              <button
                className="btn-primary"
                type="submit"
                disabled={loading || !registry}
              >
                Crear Recurso
              </button>
            </form>
          </section>

          <section className="card full-width">
            <h2>3. Catalogo de Recursos ({resources.length})</h2>
            {resources.length === 0 ? (
              <p className="muted">Aun no hay recursos registrados en este programa.</p>
            ) : (
              <div className="list">
                {resources.map((item) => (
                  <div className="list-item" key={item.publicKey.toBase58()}>
                    <div>
                      <strong>#{item.resourceId} {item.name}</strong>
                      <p className="muted">
                        {item.location} | Capacidad: {item.capacity} | Reservas activas:{" "}
                        {item.activeReservations}
                      </p>
                      <span className={`pill ${item.isAvailable ? "pill-ok" : "pill-warn"}`}>
                        {item.isAvailable ? "Disponible" : "No disponible"}
                      </span>
                    </div>
                    <div className="item-actions">
                      <button
                        className="btn-secondary"
                        onClick={() => handleToggleAvailability(item)}
                        disabled={loading}
                      >
                        {item.isAvailable ? "Pausar" : "Habilitar"}
                      </button>
                      <button
                        className="btn-danger"
                        onClick={() => handleCloseResource(item)}
                        disabled={loading}
                      >
                        Dar de baja
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <h2>4. Crear Reserva</h2>
            <form className="form" onSubmit={handleCreateReservation}>
              <label>
                Recurso
                <select
                  value={selectedResourceKey}
                  onChange={(e) => setSelectedResourceKey(e.target.value)}
                  required
                >
                  <option value="">Selecciona un recurso</option>
                  {resources.map((r) => (
                    <option key={r.publicKey.toBase58()} value={r.publicKey.toBase58()}>
                      #{r.resourceId} - {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                ID de reserva
                <input
                  type="number"
                  min={1}
                  value={reservationId}
                  onChange={(e) => setReservationId(e.target.value)}
                  required
                />
              </label>
              <label>
                Horario
                <input
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  maxLength={48}
                  required
                />
              </label>
              <label>
                Proposito
                <input
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  maxLength={120}
                  required
                />
              </label>
              <button
                className="btn-primary"
                type="submit"
                disabled={loading || !selectedResourceKey}
              >
                Reservar
              </button>
            </form>
          </section>

          <section className="card">
            <h2>5. Transacciones Recientes (Evidencias)</h2>
            {txLogs.length === 0 ? (
              <p className="muted">
                Aqui apareceran las firmas verificables en Solana Explorer.
              </p>
            ) : (
              <div className="list">
                {txLogs.map((log) => (
                  <div className="tx-item" key={log.signature}>
                    <span>
                      <strong>{log.action}</strong> ({log.timestamp})
                    </span>
                    <a
                      href={`https://explorer.solana.com/tx/${log.signature}?cluster=devnet`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {shorten(log.signature)}
                    </a>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card full-width">
            <h2>6. Reservas Registradas ({reservations.length})</h2>
            {reservations.length === 0 ? (
              <p className="muted">No hay reservas creadas actualmente.</p>
            ) : (
              <div className="list">
                {reservations.map((item) => (
                  <div className="list-item" key={item.publicKey.toBase58()}>
                    <div>
                      <strong>
                        Reserva #{item.reservationId} | {item.timeSlot}
                      </strong>
                      <p className="muted">{item.purpose}</p>
                      <p className="muted">
                        Solicitante: <code>{shorten(item.requester.toBase58())}</code>
                      </p>
                      <span
                        className={`pill ${
                          item.status === "Active"
                            ? "pill-active"
                            : item.status === "Completed"
                            ? "pill-ok"
                            : "pill-warn"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="item-actions">
                      {item.status === "Active" && (
                        <>
                          <button
                            className="btn-secondary"
                            onClick={() => handleChangeReservationStatus(item, "completed")}
                            disabled={loading}
                          >
                            Completar
                          </button>
                          <button
                            className="btn-secondary"
                            onClick={() => handleChangeReservationStatus(item, "cancelled")}
                            disabled={loading}
                          >
                            Cancelar
                          </button>
                        </>
                      )}
                      <button
                        className="btn-danger"
                        onClick={() => handleCloseReservation(item)}
                        disabled={loading}
                      >
                        Cerrar cuenta
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
