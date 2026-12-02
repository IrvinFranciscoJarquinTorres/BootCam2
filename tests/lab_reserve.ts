import * as anchor from "@coral-xyz/anchor";
import { Keypair, LAMPORTS_PER_SOL, SystemProgram } from "@solana/web3.js";
import BN from "bn.js";
import { expect } from "chai";
import { LabReserveClient } from "../client/labReserveClient";

describe("lab_reserve", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const client = new LabReserveClient(provider);
  const authority = (provider.wallet as anchor.Wallet).payer;
  const student = Keypair.generate();
  const intruder = Keypair.generate();

  const resourceId = 101;
  const reservationId = 1;

  const registryPda = client.getRegistryPda(authority.publicKey);
  const resourcePda = client.getResourcePda(registryPda, resourceId);
  const reservationPda = client.getReservationPda(resourcePda, student.publicKey, reservationId);

  before(async () => {
    const airdropStudent = await provider.connection.requestAirdrop(
      student.publicKey,
      2 * LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(airdropStudent);

    const airdropIntruder = await provider.connection.requestAirdrop(
      intruder.publicKey,
      LAMPORTS_PER_SOL
    );
    await provider.connection.confirmTransaction(airdropIntruder);
  });

  it("1. Crea el registro del laboratorio y un recurso (PDA relacionadas)", async () => {
    await client.initializeRegistry(authority.publicKey, "Laboratorio de Ingenieria");
    const registryAccount = await client.fetchRegistry(authority.publicKey);
    expect(registryAccount.labName).to.equal("Laboratorio de Ingenieria");
    expect(registryAccount.totalResources.toNumber()).to.equal(0);

    await client.createResource(
      authority.publicKey,
      resourceId,
      "Sala de Servidores A",
      "Edificio A - Piso 2",
      20
    );

    const resourceAccount = await (client.program.account as any).resource.fetch(resourcePda);
    expect(resourceAccount.name).to.equal("Sala de Servidores A");
    expect(resourceAccount.capacity).to.equal(20);
    expect(resourceAccount.isAvailable).to.equal(true);
    expect(resourceAccount.activeReservations.toNumber()).to.equal(0);
  });

  it("2. Rechaza la modificacion de un recurso por un usuario sin permisos", async () => {
    let failed = false;
    try {
      await client.program.methods
        .updateResource("Hackeado", "X", 5, false)
        .accountsPartial({
          registry: registryPda,
          resource: resourcePda,
          authority: intruder.publicKey,
        })
        .signers([intruder])
        .rpc();
    } catch {
      failed = true;
    }
    expect(failed).to.equal(true);
  });

  it("3. Modifica un recurso con el authority legitimo y crea una reserva como estudiante", async () => {
    await client.updateResource(
      authority.publicKey,
      resourcePda,
      "Sala de Servidores A - Renovada",
      "Edificio A - Piso 2",
      30,
      true
    );

    const updatedResource = await (client.program.account as any).resource.fetch(resourcePda);
    expect(updatedResource.capacity).to.equal(30);

    await client.program.methods
      .createReservation(new BN(reservationId), "2026-12-15 09:00-11:00", "Practica de Solana")
      .accountsPartial({
        registry: registryPda,
        resource: resourcePda,
        reservation: reservationPda,
        requester: student.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([student])
      .rpc();

    const reservationAccount = await (client.program.account as any).reservation.fetch(reservationPda);
    expect(reservationAccount.purpose).to.equal("Practica de Solana");
    expect("active" in reservationAccount.status).to.equal(true);
  });

  it("4. Bloquea el cierre de reserva activa y el cierre de recurso con reservas activas", async () => {
    let closeReservationFailed = false;
    try {
      await client.program.methods
        .closeReservation()
        .accountsPartial({
          registry: registryPda,
          resource: resourcePda,
          reservation: reservationPda,
          requester: student.publicKey,
          signer: student.publicKey,
        })
        .signers([student])
        .rpc();
    } catch {
      closeReservationFailed = true;
    }
    expect(closeReservationFailed).to.equal(true);

    let closeResourceFailed = false;
    try {
      await client.closeResource(authority.publicKey, resourcePda);
    } catch {
      closeResourceFailed = true;
    }
    expect(closeResourceFailed).to.equal(true);
  });

  it("5. Rechaza cambio de estado por tercero no autorizado", async () => {
    let intruderFailed = false;
    try {
      await client.program.methods
        .updateReservationStatus({ cancelled: {} })
        .accountsPartial({
          registry: registryPda,
          resource: resourcePda,
          reservation: reservationPda,
          signer: intruder.publicKey,
        })
        .signers([intruder])
        .rpc();
    } catch {
      intruderFailed = true;
    }
    expect(intruderFailed).to.equal(true);
  });

  it("6. Completa la reserva y permite el cierre condicionado de reserva y recurso", async () => {
    await client.program.methods
      .updateReservationStatus({ completed: {} })
      .accountsPartial({
        registry: registryPda,
        resource: resourcePda,
        reservation: reservationPda,
        signer: student.publicKey,
      })
      .signers([student])
      .rpc();

    await client.program.methods
      .closeReservation()
      .accountsPartial({
        registry: registryPda,
        resource: resourcePda,
        reservation: reservationPda,
        requester: student.publicKey,
        signer: student.publicKey,
      })
      .signers([student])
      .rpc();

    const closedReservationInfo = await provider.connection.getAccountInfo(reservationPda);
    expect(closedReservationInfo).to.equal(null);

    await client.closeResource(authority.publicKey, resourcePda);

    const closedResourceInfo = await provider.connection.getAccountInfo(resourcePda);
    expect(closedResourceInfo).to.equal(null);
  });
});
