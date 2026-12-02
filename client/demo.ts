import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, clusterApiUrl } from "@solana/web3.js";
import fs from "fs";
import os from "os";
import path from "path";
import { LabReserveClient } from "./labReserveClient";

async function main() {
  const rpcUrl = process.env.SOLANA_RPC_URL || clusterApiUrl("devnet");
  const walletPath =
    process.env.SOLANA_WALLET || path.join(os.homedir(), ".config", "solana", "id.json");

  const secretKey = Uint8Array.from(JSON.parse(fs.readFileSync(walletPath, "utf-8")));
  const keypair = Keypair.fromSecretKey(secretKey);
  const connection = new Connection(rpcUrl, "confirmed");
  const wallet = new anchor.Wallet(keypair);
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });

  const client = new LabReserveClient(provider);
  const authority = wallet.publicKey;
  const registryPda = client.getRegistryPda(authority);

  console.log("Program ID:", client.programId.toBase58());
  console.log("Authority:", authority.toBase58());
  console.log("Registry PDA:", registryPda.toBase58());

  try {
    const existing = await client.fetchRegistry(authority);
    console.log("Registro encontrado:", existing.labName);
  } catch {
    const tx = await client.initializeRegistry(authority, "Laboratorio de Sistemas TESH");
    console.log("initializeRegistry tx:", tx);
  }

  const resourceId = Math.floor(Date.now() / 1000);
  const txRes = await client.createResource(
    authority,
    resourceId,
    "Estacion Linux DevOps",
    "Edificio B - Aula 204",
    25
  );
  console.log("createResource tx:", txRes);

  const resourcePda = client.getResourcePda(registryPda, resourceId);
  const reservationId = 1;
  const txBook = await client.createReservation(
    registryPda,
    resourcePda,
    authority,
    reservationId,
    "2026-12-10 10:00-12:00",
    "Practica de redes y despliegue"
  );
  console.log("createReservation tx:", txBook);

  const reservationPda = client.getReservationPda(resourcePda, authority, reservationId);
  const txStatus = await client.updateReservationStatus(
    registryPda,
    resourcePda,
    reservationPda,
    authority,
    "completed"
  );
  console.log("updateReservationStatus tx:", txStatus);

  const txCloseReservation = await client.closeReservation(
    registryPda,
    resourcePda,
    reservationPda,
    authority,
    authority
  );
  console.log("closeReservation tx:", txCloseReservation);

  const txCloseResource = await client.closeResource(authority, resourcePda);
  console.log("closeResource tx:", txCloseResource);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
